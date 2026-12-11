// ─────────────────────────────────────────────────────────────
// 컨센서스 · 역검색 · 구루 포트폴리오 통계 (순수 함수, 단위 테스트 대상)
// ─────────────────────────────────────────────────────────────
import { normalizeChange, KIND, isBuyKind, isSellKind } from './activity.js';
import { KOREAN_STOCK_META, getStockMeta, normalizeTicker, sectorOf } from '../data/koreanStockMeta.js';

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const numOrNull = (v) => (v === null || v === undefined || v === '' ? null : num(v));

// ── Supabase 행 → 앱 모델 ─────────────────────────────────────
export function mapGuruRow(g) {
  return {
    id: g.id,
    nameEn: g.name_en,
    nameKr: g.name_kr || g.name_en,
    firmName: g.firm_name,
    mbtiType: g.mbti_type,
    description: g.description,
    quarter: g.quarter || null,
    portfolioDate: g.portfolio_date || null,
    holdingsCount: g.holdings_count ?? null,
    portfolioValueUsd: g.portfolio_value_usd ?? null,
    lastSyncedAt: g.last_synced_at || null,
  };
}

export function mapHoldingRow(p) {
  const { kind, pct } = normalizeChange(p.change_type, p.change_percent);
  return {
    guruId: p.guru_id,
    ticker: normalizeTicker(p.ticker),
    companyName: p.company_name || p.ticker,
    weight: num(p.weight),
    sharesHeld: numOrNull(p.shares_held),
    valueUsd: numOrNull(p.value_usd),
    reportedPrice: numOrNull(p.reported_price),
    kind,
    pct,
    quarter: p.quarter || null,
    syncedAt: p.synced_at || null,
  };
}

/**
 * insert → delete 교체 중간 시점이나 레거시 행이 섞인 경우를 대비해
 * 구루별로 가장 최신 스냅샷(synced_at 최대)만 남긴다.
 */
export function latestSnapshotOnly(holdings) {
  const latest = new Map();
  for (const h of holdings) {
    const cur = latest.get(h.guruId);
    if (h.syncedAt && (!cur || h.syncedAt > cur)) latest.set(h.guruId, h.syncedAt);
  }
  return holdings.filter((h) => {
    const l = latest.get(h.guruId);
    return !l || h.syncedAt === l;
  });
}

// ── 종목 인덱스 (동일 종목 다수 구루 보유 집계) ────────────────
/**
 * @returns {Array<StockAgg>} StockAgg = {
 *   ticker, companyName, nameKr, sector, desc,
 *   holders: [{guruId, weight, kind, pct}],   // 청산(weight 0) 포함
 *   holderCount, buyCount, newCount, addCount, sellCount, reduceCount, exitCount,
 *   avgWeight, maxWeight }
 */
export function buildStockIndex(holdings) {
  const map = new Map();
  for (const h of holdings) {
    const t = normalizeTicker(h.ticker);
    if (!t) continue;
    let s = map.get(t);
    if (!s) {
      const meta = getStockMeta(t);
      s = {
        ticker: t,
        companyName: h.companyName || t,
        nameKr: meta?.nameKr || null,
        sector: meta?.sector || '기타',
        desc: meta?.desc || null,
        holders: [],
        _guruSeen: new Set(),
      };
      map.set(t, s);
    }
    // 한 구루가 같은 티커를 중복 보고한 경우 비중 합산
    if (s._guruSeen.has(h.guruId)) {
      const ex = s.holders.find((x) => x.guruId === h.guruId);
      ex.weight += num(h.weight);
      continue;
    }
    s._guruSeen.add(h.guruId);
    s.holders.push({ guruId: h.guruId, weight: num(h.weight), kind: h.kind || KIND.HOLD, pct: h.pct ?? null });
  }

  return [...map.values()].map(({ _guruSeen, ...s }) => {
    const live = s.holders.filter((x) => x.weight > 0);
    const count = (pred) => s.holders.filter(pred).length;
    s.holders.sort((a, b) => b.weight - a.weight);
    return {
      ...s,
      holderCount: live.length,
      buyCount: count((x) => isBuyKind(x.kind)),
      newCount: count((x) => x.kind === KIND.NEW),
      addCount: count((x) => x.kind === KIND.ADD),
      sellCount: count((x) => isSellKind(x.kind)),
      reduceCount: count((x) => x.kind === KIND.REDUCE),
      exitCount: count((x) => x.kind === KIND.SELL),
      avgWeight: live.length ? round2(live.reduce((a, x) => a + x.weight, 0) / live.length) : 0,
      maxWeight: live.length ? Math.max(...live.map((x) => x.weight)) : 0,
    };
  });
}

/** 신규 매수 + 비중 확대 구루 수 기준 Top N */
export function rankTopBuys(stocks, limit = 20) {
  return stocks
    .filter((s) => s.buyCount > 0)
    .sort(
      (a, b) =>
        b.buyCount - a.buyCount ||
        b.newCount - a.newCount ||
        b.holderCount - a.holderCount ||
        b.avgWeight - a.avgWeight ||
        a.ticker.localeCompare(b.ticker),
    )
    .slice(0, limit);
}

/** 비중 축소 + 전량 매도 구루 수 기준 Top N */
export function rankTopSells(stocks, limit = 20) {
  return stocks
    .filter((s) => s.sellCount > 0)
    .sort(
      (a, b) =>
        b.sellCount - a.sellCount ||
        b.exitCount - a.exitCount ||
        b.holderCount - a.holderCount ||
        a.ticker.localeCompare(b.ticker),
    )
    .slice(0, limit);
}

/** 가장 많은 구루가 보유한 종목 */
export function rankMostHeld(stocks, limit = 20) {
  return stocks
    .filter((s) => s.holderCount > 0)
    .sort((a, b) => b.holderCount - a.holderCount || b.avgWeight - a.avgWeight || a.ticker.localeCompare(b.ticker))
    .slice(0, limit);
}

/** 특정 구루 집합(예: 같은 MBTI)이 이번 분기 가장 많이 담은 종목 */
export function topPicksForGurus(holdings, guruIds, limit = 5) {
  const set = new Set(guruIds);
  const stocks = buildStockIndex(holdings.filter((h) => set.has(h.guruId)));
  const buys = rankTopBuys(stocks, limit);
  if (buys.length >= limit) return { mode: 'buys', items: buys };
  // 매수 종목이 부족하면 많이 보유한 종목으로 채움
  const seen = new Set(buys.map((s) => s.ticker));
  const fill = rankMostHeld(stocks, limit * 2).filter((s) => !seen.has(s.ticker));
  return { mode: buys.length ? 'mixed' : 'held', items: [...buys, ...fill].slice(0, limit) };
}

// ── 종목 역검색 (티커 & 한글명) ───────────────────────────────
const squash = (s) => String(s || '').toLowerCase().replace(/[\s.\-/&,()]/g, '');

/**
 * 티커/한글명/별칭/영문 회사명으로 종목을 찾는다.
 * 사전에만 있고 아무 구루도 보유하지 않은 종목도 holderCount 0 으로 반환한다.
 */
export function searchStocks(query, stocks, limit = 20) {
  const q = squash(query);
  if (!q) return [];
  const byTicker = new Map(stocks.map((s) => [s.ticker, s]));
  // 사전에만 있는 종목 보충
  for (const meta of Object.values(KOREAN_STOCK_META)) {
    if (!byTicker.has(meta.ticker)) byTicker.set(meta.ticker, emptyStock(meta));
  }

  const scored = [];
  for (const s of byTicker.values()) {
    const tk = squash(s.ticker);
    const kr = [s.nameKr, ...(getStockMeta(s.ticker)?.aliases || [])].filter(Boolean).map(squash);
    const en = squash(s.companyName);
    let score = 0;
    if (tk === q) score = 100;
    else if (kr.some((k) => k === q)) score = 90;
    else if (tk.startsWith(q)) score = 70;
    else if (kr.some((k) => k.startsWith(q))) score = 60;
    else if (kr.some((k) => k.includes(q))) score = 50;
    else if (q.length >= 2 && en.includes(q)) score = 40;
    if (score) scored.push({ s, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || b.s.holderCount - a.s.holderCount || a.s.ticker.localeCompare(b.s.ticker))
    .slice(0, limit)
    .map((x) => x.s);
}

function emptyStock(meta) {
  return {
    ticker: meta.ticker,
    companyName: meta.nameKr,
    nameKr: meta.nameKr,
    sector: meta.sector,
    desc: meta.desc,
    holders: [],
    holderCount: 0,
    buyCount: 0,
    newCount: 0,
    addCount: 0,
    sellCount: 0,
    reduceCount: 0,
    exitCount: 0,
    avgWeight: 0,
    maxWeight: 0,
  };
}

// ── 구루 상세 ────────────────────────────────────────────────
export function guruPortfolioStats(holdings) {
  const live = holdings.filter((h) => h.weight > 0).sort((a, b) => b.weight - a.weight);
  const top5Weight = round1(live.slice(0, 5).reduce((s, h) => s + h.weight, 0));
  const totalValueUsd = live.reduce((s, h) => s + (h.valueUsd || 0), 0);
  const sectors = {};
  for (const h of live) {
    const sec = sectorOf(h.ticker);
    sectors[sec] = (sectors[sec] || 0) + h.weight;
  }
  const total = Object.values(sectors).reduce((a, b) => a + b, 0) || 1;
  const sectorMix = Object.entries(sectors)
    .map(([name, w]) => ({ name, value: round1((w / total) * 100) }))
    .sort((a, b) => b.value - a.value);
  return {
    count: live.length,
    top5Weight,
    totalValueUsd,
    buys: holdings.filter((h) => isBuyKind(h.kind)).length,
    sells: holdings.filter((h) => isSellKind(h.kind)).length,
    sectorMix,
  };
}

/**
 * @param {'weight'|'buy'|'sell'} sort
 * @param {'all'|'buy'|'sell'} filter
 */
export function sortGuruHoldings(holdings, sort = 'weight', filter = 'all') {
  let rows = holdings;
  if (filter === 'buy') rows = rows.filter((h) => isBuyKind(h.kind));
  if (filter === 'sell') rows = rows.filter((h) => isSellKind(h.kind));
  if (filter === 'all') rows = rows.filter((h) => h.weight > 0 || h.kind === KIND.SELL);

  const buyRank = { new: 0, add: 1 };
  const sellRank = { sell: 0, reduce: 1 };
  const byWeight = (a, b) => b.weight - a.weight || a.ticker.localeCompare(b.ticker);
  const cmp = {
    weight: byWeight,
    buy: (a, b) => (buyRank[a.kind] ?? 9) - (buyRank[b.kind] ?? 9) || (b.pct || 0) - (a.pct || 0) || byWeight(a, b),
    sell: (a, b) => (sellRank[a.kind] ?? 9) - (sellRank[b.kind] ?? 9) || (b.pct || 0) - (a.pct || 0) || byWeight(a, b),
  }[sort] || byWeight;
  return [...rows].sort(cmp);
}

/** 전체 데이터셋에서 가장 흔한 분기 라벨 */
export function datasetQuarter(gurus, holdings) {
  const c = {};
  for (const x of [...gurus.map((g) => g.quarter), ...holdings.map((h) => h.quarter)]) {
    if (x) c[x] = (c[x] || 0) + 1;
  }
  return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}

export function quarterLabelKr(q) {
  const m = String(q || '').match(/^(\d{4})-Q([1-4])$/);
  return m ? `${m[1]}년 ${m[2]}분기` : q || '최근 분기';
}

function round1(n) {
  return Math.round(n * 10) / 10;
}
function round2(n) {
  return Math.round(n * 100) / 100;
}
