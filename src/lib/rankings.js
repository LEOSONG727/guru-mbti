// ─────────────────────────────────────────────────────────────
// v6 RANKING (전체 순위) — SEC 13F 공식 데이터만으로 산출 (외부 주가 API 없음)
// ─────────────────────────────────────────────────────────────
import { matchesStyle, sortGurus } from './filters.js';
import { portfolioChangePct } from './dex.js';

export const RANKING_TABS = [
  { key: 'aum', label: '운용 규모 TOP', en: 'AUM' }, // 기본 탭 (12-17: 운용규모가 먼저)
  { key: 'latest', label: '최신 공시 순', en: 'LATEST' },
  { key: 'growth', label: '분기 성장률 TOP', en: 'QoQ' },
  { key: 'concentration', label: '초집중 몰빵 TOP', en: 'FOCUS' },
  { key: 'newbuys', label: '신규 매수 활발 TOP', en: 'NEW' },
];

const isStock = (h) => (h.positionType || 'STOCK') === 'STOCK';

/** 구루별 신규 매수 수와 대표 신규 티커(비중 큰 순 2개) */
export function newBuySummary(holdings) {
  const news = (holdings || []).filter((h) => isStock(h) && h.kind === 'new').sort((a, b) => (b.weight || 0) - (a.weight || 0));
  return { count: news.length, tickers: news.slice(0, 2).map((h) => h.ticker) };
}

/**
 * @returns [{ rank, guru, value, qoq, newBuys }] — value 는 탭의 정렬 기준값
 */
export function buildRanking(data, tab = 'latest', { style = 'all', limit = 50 } = {}) {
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
    case 'latest':
    default:
      rows = sortGurus(pool.filter((g) => g.filingDate), 'latest').map(enrich).map((r) => ({ ...r, value: r.guru.filingDate }));
  }
  return rows.slice(0, limit).map((r, i) => ({ ...r, rank: i + 1 }));
}
