// ─────────────────────────────────────────────────────────────
// v6 RANKING (전체 순위) — SEC 13F 공식 데이터 (+ return1y 는 따라사기 타임머신 계산)
// ─────────────────────────────────────────────────────────────
import { matchesStyle, sortGurus } from './filters.js';
import { portfolioChangePct } from './dex.js';
import { timeMachineRanking } from './timeMachine.js';
import { round1 } from './numberFormat.js';

export const RANKING_TABS = [
  { key: 'aum', label: '운용 규모 TOP', en: 'AUM' }, // 기본 탭 (12-17: 운용규모가 먼저)
  { key: 'latest', label: '최신 공시 순', en: 'LATEST' },
  { key: 'growth', label: '분기 성장률 TOP', en: 'QoQ' },
  { key: 'concentration', label: '초집중 몰빵 TOP', en: 'FOCUS' },
  { key: 'newbuys', label: '신규 매수 활발 TOP', en: 'NEW' },
  { key: 'return1y', en: 'RETURN', label: '따라 샀다면? (1년 수익률)' },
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
export function buildRanking(data, tab = 'latest', { style = 'all', limit = 50, timeMachine = null } = {}) {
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
    case 'return1y': {
      // v31: 타임머신과 같은 값을 쓴다. 전에는 '지금 보유 종목의 지난 1년 상승률'을 '따라 샀다면'이라고 보여 줘 두 화면의 답이 달랐다
      const byId = new Map(pool.map((g) => [g.id, g]));
      const spy = timeMachine?.status === 'ready' ? round1((timeMachine.spy.at(-1) / timeMachine.spy[0] - 1) * 100) : null;
      rows = timeMachineRanking(timeMachine)
        .filter((r) => byId.has(r.id))
        .map((r) => ({ ...enrich(byId.get(r.id)), value: r.ret, coveragePct: r.coverage, vsSpy: round1(r.ret - spy) }));
      break;
    }
    case 'latest':
    default:
      rows = sortGurus(pool.filter((g) => g.filingDate), 'latest').map(enrich).map((r) => ({ ...r, value: r.guru.filingDate }));
  }
  return rows.slice(0, limit).map((r, i) => ({ ...r, rank: i + 1 }));
}
