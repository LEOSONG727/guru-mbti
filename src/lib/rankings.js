// ─────────────────────────────────────────────────────────────
// v6 RANKING (전체 순위) — SEC 13F 공식 데이터 (+ v16 return1y 주가 비교)
// ─────────────────────────────────────────────────────────────
import { matchesStyle, sortGurus } from './filters.js';
import { portfolioChangePct } from './dex.js';
import { normalizeTicker } from '../data/koreanStockMeta.js';
import { isUnmappedCusip } from './krFormat.js';

export const RANKING_TABS = [
  { key: 'aum', label: '운용 규모 TOP', en: 'AUM' }, // 기본 탭 (12-17: 운용규모가 먼저)
  { key: 'latest', label: '최신 공시 순', en: 'LATEST' },
  { key: 'growth', label: '분기 성장률 TOP', en: 'QoQ' },
  { key: 'concentration', label: '초집중 몰빵 TOP', en: 'FOCUS' },
  { key: 'newbuys', label: '신규 매수 활발 TOP', en: 'NEW' },
  { key: 'return1y', en: 'RETURN', label: '따라 샀다면? (1년 수익률)' },
];

const isStock = (h) => (h.positionType || 'STOCK') === 'STOCK';
const round1 = (n) => Math.round(n * 10) / 10;

function resolvePriceLookup(priceSource) {
  if (!priceSource || typeof priceSource !== 'object') return { map: {}, benchmarks: {} };
  if (priceSource.prices && typeof priceSource.prices === 'object') {
    return { map: priceSource.prices, benchmarks: priceSource.benchmarks || {} };
  }
  return { map: priceSource, benchmarks: {} };
}

/**
 * 구루 보유 현물 상위 종목의 최근 1년 주가 수익률 가중 평균 추정치
 * (가격 커버리지가 minCoveragePct(기본 45%) 미만이면 null 반환)
 */
export function estimateGuruReturn1y(holdings, priceMap, { minCoveragePct = 45 } = {}) {
  const { map, benchmarks } = resolvePriceLookup(priceMap);
  const activeStocks = (holdings || []).filter(
    (h) => isStock(h) && Number(h.weight) > 0 && !isUnmappedCusip(normalizeTicker(h.ticker)),
  );
  const totalWeight = activeStocks.reduce((s, h) => s + Number(h.weight || 0), 0);
  if (!(totalWeight > 0)) return null;

  let coveredWeight = 0;
  let weightedReturnSum = 0;
  let coveredCount = 0;

  for (const h of activeStocks) {
    const t = normalizeTicker(h.ticker);
    const quote = map[t] || benchmarks[t];
    const r1y = quote?.r1y;
    if (r1y === null || r1y === undefined || !Number.isFinite(Number(r1y))) continue;
    const w = Number(h.weight);
    coveredWeight += w;
    weightedReturnSum += w * Number(r1y);
    coveredCount += 1;
  }

  const coveragePct = round1((coveredWeight / totalWeight) * 100);
  if (coveredWeight <= 0 || coveragePct < minCoveragePct) return null;

  const return1y = round1(weightedReturnSum / coveredWeight);
  const spyR1y = benchmarks?.SPY?.r1y ?? map?.SPY?.r1y;
  const qqqR1y = benchmarks?.QQQ?.r1y ?? map?.QQQ?.r1y;

  return {
    return1y,
    coveragePct,
    coveredCount,
    totalCount: activeStocks.length,
    vsSpy: spyR1y !== null && spyR1y !== undefined && Number.isFinite(Number(spyR1y)) ? round1(return1y - Number(spyR1y)) : null,
    vsQqq: qqqR1y !== null && qqqR1y !== undefined && Number.isFinite(Number(qqqR1y)) ? round1(return1y - Number(qqqR1y)) : null,
  };
}

/** 구루별 신규 매수 수와 대표 신규 티커(비중 큰 순 2개) */
export function newBuySummary(holdings) {
  const news = (holdings || []).filter((h) => isStock(h) && h.kind === 'new').sort((a, b) => (b.weight || 0) - (a.weight || 0));
  return { count: news.length, tickers: news.slice(0, 2).map((h) => h.ticker) };
}

/**
 * @returns [{ rank, guru, value, qoq, newBuys }] — value 는 탭의 정렬 기준값
 */
export function buildRanking(data, tab = 'latest', { style = 'all', limit = 50, prices = null } = {}) {
  const pool = data.gurus.filter((g) => !g.isLegacy && matchesStyle(g, style, { latestPeriod: data.latestPeriod }));
  const enrich = (g) => ({
    guru: g,
    qoq: portfolioChangePct(g),
    newBuys: newBuySummary(data.holdingsByGuru[g.id]),
  });
  let rows;
  switch (tab) {
    case 'aum':
      rows = pool.filter((g) => g.portfolioValueUsd > 0).map(enrich).map((r) => ({ ...r, value: r.guru.portfolioValueUsd }));
      rows.sort((a, b) => b.value - a.value);
      break;
    case 'growth':
      rows = pool.filter((g) => !g.isStale).map(enrich).filter((r) => r.qoq !== null).map((r) => ({ ...r, value: r.qoq }));
      rows.sort((a, b) => b.value - a.value || (b.guru.portfolioValueUsd || 0) - (a.guru.portfolioValueUsd || 0));
      break;
    case 'concentration':
      rows = pool.filter((g) => Number.isFinite(Number(g.top5Weight)) && g.top5Weight !== null).map(enrich).map((r) => ({ ...r, value: Number(r.guru.top5Weight) }));
      rows.sort((a, b) => b.value - a.value);
      break;
    case 'newbuys':
      rows = pool.filter((g) => !g.isStale).map(enrich).filter((r) => r.newBuys.count > 0).map((r) => ({ ...r, value: r.newBuys.count }));
      rows.sort((a, b) => b.value - a.value || String(b.guru.filingDate || '').localeCompare(String(a.guru.filingDate || '')));
      break;
    case 'return1y':
      rows = pool
        .map((g) => {
          const est = estimateGuruReturn1y(data.holdingsByGuru[g.id], prices);
          if (!est) return null;
          return {
            ...enrich(g),
            value: est.return1y,
            coveragePct: est.coveragePct,
            coveredCount: est.coveredCount,
            vsSpy: est.vsSpy,
            vsQqq: est.vsQqq,
          };
        })
        .filter(Boolean);
      rows.sort((a, b) => b.value - a.value || b.coveragePct - a.coveragePct || (b.guru.portfolioValueUsd || 0) - (a.guru.portfolioValueUsd || 0));
      break;
    case 'latest':
    default:
      rows = sortGurus(pool.filter((g) => g.filingDate), 'latest').map(enrich).map((r) => ({ ...r, value: r.guru.filingDate }));
  }
  return rows.slice(0, limit).map((r, i) => ({ ...r, rank: i + 1 }));
}
