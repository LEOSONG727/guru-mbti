// ─────────────────────────────────────────────────────────────
// 컨센서스 · 역검색 · 구루 포트폴리오 통계 (순수 함수, 단위 테스트 대상)
// ─────────────────────────────────────────────────────────────
import { isBroadQuantOrIndex } from '../data/guruStyles.js';
import { normalizeChange, KIND, isBuyKind, isGoneKind, isSellKind } from './activity.js';
import { KOREAN_STOCK_META, getStockMeta, normalizeTicker, sectorOf } from '../data/koreanStockMeta.js';
import { round1, round2 } from './numberFormat.js';
import { guruNameKr } from './guruNames.js';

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
    nameKr: guruNameKr(g.id, g.name_kr || g.name_en),
    firmName: g.firm_name,
    mbtiType: g.mbti_type,
    description: g.description,
    quarter: g.quarter || null,
    portfolioDate: g.portfolio_date || null,
    holdingsCount: g.holdings_count ?? null,
    portfolioValueUsd: g.portfolio_value_usd ?? null,
    lastSyncedAt: g.last_synced_at || null,
    // v3 (SEC 13F)
    category: g.category || 'guru',
    cik: g.cik || null,
    periodOfReport: g.period_of_report || g.portfolio_date || null,
    filingDate: g.filing_date || null,
    filingUrl: g.filing_url || null,
    top5Weight: g.top5_weight === null || g.top5_weight === undefined ? null : Number(g.top5_weight),
    prevTop5Weight: g.prev_top5_weight === null || g.prev_top5_weight === undefined ? null : Number(g.prev_top5_weight),
    isStale: Boolean(g.is_stale),
    // v4
    prevPortfolioValueUsd: numOrNull(g.prev_portfolio_value_usd),
    historyQuarters: g.history_quarters ?? null,
  };
}

const CODE_TO_KIND = { NEW: KIND.NEW, ADD: KIND.ADD, REDUCE: KIND.REDUCE, SOLD: KIND.SELL, HOLD: KIND.HOLD };

/**
 * v18.6: 종목 수가 많은 기관의 아주 작은 포지션은 비중이 소수 둘째 자리에서 0.00 으로 반올림돼 저장된다
 * (DB weight NUMERIC(5,2)). 사이트 곳곳이 weight > 0 을 '보유 중'으로 보므로, 실제로 보유한 행
 * (청산이 아니고 주식 수나 평가액이 있음)은 이 아주 작은 양수로 둔다. 화면에는 0% 로 보인다.
 */
export const TINY_HELD_WEIGHT = 0.001;

export function mapHoldingRow(p) {
  const code = String(p.change_code || '').toUpperCase();
  const { kind, pct } = CODE_TO_KIND[code]
    ? { kind: CODE_TO_KIND[code], pct: code === 'HOLD' || code === 'NEW' ? null : numOrNull(p.change_percent) }
    : normalizeChange(p.change_type, p.change_percent);
  const rawWeight = num(p.weight);
  const isHeld = kind !== KIND.SELL && ((numOrNull(p.shares_held) || 0) > 0 || (numOrNull(p.value_usd) || 0) > 0);
  return {
    guruId: p.guru_id,
    ticker: normalizeTicker(p.ticker),
    companyName: p.company_name || p.ticker,
    weight: rawWeight > 0 || !isHeld ? rawWeight : TINY_HELD_WEIGHT,
    sharesHeld: numOrNull(p.shares_held),
    valueUsd: numOrNull(p.value_usd),
    reportedPrice: numOrNull(p.reported_price),
    kind,
    pct,
    quarter: p.quarter || null,
    syncedAt: p.synced_at || null,
    // v3 (SEC 13F)
    positionType: p.position_type || 'STOCK',
    cusip: p.cusip || null,
    prevShares: numOrNull(p.prev_shares),
    prevValueUsd: numOrNull(p.prev_value_usd),
    periodOfReport: p.period_of_report || null,
    filingUrl: p.filing_url || null,
    source: p.source || null,
    // v4 (4~6분기 히스토리 지표)
    buyingStreak: p.buying_streak ?? null,
    sellingStreak: p.selling_streak ?? null,
    holdingQuarters: p.holding_quarters ?? null,
    firstHeldQuarter: p.first_held_quarter || null,
    firstHeldBeforeWindow: Boolean(p.first_held_before_window),
    peakWeight: numOrNull(p.peak_weight),
    peakWeightQuarter: p.peak_weight_quarter || null,
    historyQuarters: p.history_quarters ?? null,
  };
}

/** 분기 히스토리 행 → 앱 모델 */
export function mapQuarterRow(r) {
  const code = String(r.change_code || '').toUpperCase();
  return {
    guruId: r.guru_id,
    period: r.period_of_report,
    quarter: r.quarter,
    ticker: normalizeTicker(r.ticker),
    cusip: r.cusip || null,
    companyName: r.company_name,
    positionType: r.position_type || 'STOCK',
    shares: num(r.shares),
    valueUsd: num(r.value_usd),
    weight: num(r.weight),
    changeCode: code || null,
    kind: CODE_TO_KIND[code] || null,
    pct: numOrNull(r.change_percent),
    filingUrl: r.filing_url || null,
  };
}

/** 구루×종목 분기 시계열 (과거→최신, 현물만) + 요약 지표 */
export function buildTickerSeries(quarterRows, { positionType = 'STOCK' } = {}) {
  const rows = quarterRows.filter((r) => r.positionType === positionType).sort((a, b) => (a.period < b.period ? -1 : 1));
  const byPeriod = new Map();
  for (const r of rows) {
    const cur = byPeriod.get(r.period);
    if (!cur || r.syncedAt > cur.syncedAt) byPeriod.set(r.period, r);
  }
  const series = [...byPeriod.values()];
  const peak = series.reduce((best, r) => (r.weight > (best?.weight ?? -1) ? r : best), null);
  return {
    series,
    peakWeight: peak?.weight ?? 0,
    peakQuarter: peak?.quarter ?? null,
    firstHeld: series.find((r) => r.shares > 0)?.quarter ?? null,
    latest: series[series.length - 1] || null,
  };
}

/** 이번 분기 지표별 Top N (신규매수 / 추가매수) */
export function rankTopNew(stocks, limit = 5) {
  return stocks
    .filter((s) => s.newCount > 0)
    .sort((a, b) => b.newCount - a.newCount || b.buyCount - a.buyCount || b.avgWeight - a.avgWeight || a.ticker.localeCompare(b.ticker))
    .slice(0, limit);
}
export function rankTopAdd(stocks, limit = 5) {
  return stocks
    .filter((s) => s.addCount > 0)
    .sort((a, b) => b.addCount - a.addCount || b.holderCount - a.holderCount || b.avgWeight - a.avgWeight || a.ticker.localeCompare(b.ticker))
    .slice(0, limit);
}

/** Position Streaks: 연속 매수 / 연속 매도 / 장기 보유 (2분기 이상만) */
export function positionStreaks(holdings, limit = 10) {
  const stock = holdings.filter((h) => (h.positionType || 'STOCK') === 'STOCK');
  const by = (key) => (a, b) => (b[key] || 0) - (a[key] || 0) || b.weight - a.weight;
  return {
    buying: stock.filter((h) => (h.buyingStreak || 0) >= 2).sort(by('buyingStreak')).slice(0, limit),
    selling: stock.filter((h) => (h.sellingStreak || 0) >= 2).sort(by('sellingStreak')).slice(0, limit),
    holding: stock.filter((h) => (h.holdingQuarters || 0) >= 2 && h.weight > 0).sort(by('holdingQuarters')).slice(0, limit),
  };
}

/** 현물만 (Put/Call 옵션 제외) */
export const isStock = (h) => (h.positionType || 'STOCK') === 'STOCK';
export const optionPositions = (holdings) => holdings.filter((h) => !isStock(h) && (h.weight > 0 || h.kind === KIND.SELL));

/**
 * "이번 분기" 구루 컨센서스에 쓰는 보유분:
 *  - 현물만 / 기관(국민연금 등)·오래된(stale) 공시 제외
 */
export function consensusHoldings(holdings, gurusById, { secOnly = holdings.some((h) => h.source === 'sec'), includeBroad = false } = {}) {
  return holdings.filter((h) => {
    const g = gurusById[h.guruId];
    if (secOnly && h.source !== 'sec') return false; // SEC 공식 공시가 있으면 구 데이터(Dataroma)는 집계 제외
    // v6: 수천 종목을 기계적으로 담는 초대형 퀀트·인덱스형은 기본 "거장 확신 매수" 집계에서 제외
    if (!includeBroad && isBroadQuantOrIndex(g)) return false;
    return isStock(h) && g?.category !== 'institution' && !g?.isStale && !g?.isLegacy;
  });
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
 * @param gurusById 넘기면 지난 분기 자료에 멈춘 구루(isStale)를 이번 분기 집계(holders·각종 count)에서 빼고 pastHolders 로 따로 담는다
 * @returns {Array<StockAgg>} StockAgg = {
 *   ticker, companyName, nameKr, sector, desc,
 *   holders: [{guruId, weight, kind, pct}],   // 청산(weight 0) 포함
 *   pastHolders: [{guruId, weight, kind, pct, period}],   // 지난 분기 자료 기준 보유 (weight > 0)
 *   holderCount, buyCount, newCount, addCount, sellCount, reduceCount, exitCount,
 *   avgWeight, maxWeight }
 */
export function buildStockIndex(holdings, { gurusById = null } = {}) {
  const map = new Map();
  for (const h of holdings) {
    if (!isStock(h)) continue; // 옵션은 현물 집계에 섞지 않는다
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
        pastHolders: [],
        _guruSeen: new Set(),
      };
      map.set(t, s);
    }
    const g = gurusById?.[h.guruId];
    if (g?.isStale) {
      if (!(num(h.weight) > 0)) continue; // 지난 분기의 전량 매도는 지금 볼 정보가 아니다
      const ex = s.pastHolders.find((x) => x.guruId === h.guruId);
      if (ex) ex.weight += num(h.weight);
      else s.pastHolders.push({ guruId: h.guruId, weight: num(h.weight), kind: h.kind || KIND.HOLD, pct: h.pct ?? null, period: h.periodOfReport || g.periodOfReport || null });
      continue;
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
    s.pastHolders.sort((a, b) => b.weight - a.weight);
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

/** 의견 대립: 같은 분기에 매수한 구루와 매도한 구루가 동시에 있는 종목 */
export function rankDisputed(stocks, limit = 20) {
  return stocks
    .filter((s) => s.buyCount > 0 && s.sellCount > 0)
    .sort(
      (a, b) =>
        Math.min(b.buyCount, b.sellCount) - Math.min(a.buyCount, a.sellCount) ||
        b.buyCount + b.sellCount - (a.buyCount + a.sellCount) ||
        b.holderCount - a.holderCount ||
        a.ticker.localeCompare(b.ticker),
    )
    .slice(0, limit);
}

/**
 * 국민연금 vs 월가 구루: 국민연금이 보유(또는 이번 분기 전량 매도)한 종목과 구루 집계를 나란히 비교
 * @param mode 'nps' = 국민연금 보유 전 종목 / 'overlap' = 구루도 1명 이상 보유한 종목만
 */
export function npsComparison(holdings, stocks, npsId = 'nps', mode = 'overlap', limit = 50) {
  const byTicker = new Map(stocks.map((s) => [s.ticker, s]));
  const rows = holdings
    .filter((h) => h.guruId === npsId && isStock(h) && (h.weight > 0 || h.kind === KIND.SELL))
    .map((h) => {
      const s = byTicker.get(normalizeTicker(h.ticker));
      const gBuy = s?.buyCount || 0;
      const gSell = s?.sellCount || 0;
      const npsDir = isBuyKind(h.kind) ? 1 : isSellKind(h.kind) ? -1 : 0;
      const guruDir = gBuy > gSell ? 1 : gSell > gBuy ? -1 : 0;
      return {
        ticker: normalizeTicker(h.ticker),
        companyName: h.companyName,
        nameKr: getStockMeta(h.ticker)?.nameKr || null,
        sector: sectorOf(h.ticker),
        nps: { weight: h.weight, kind: h.kind, pct: h.pct, valueUsd: h.valueUsd },
        guruHolderCount: s?.holderCount || 0,
        guruBuyCount: gBuy,
        guruSellCount: gSell,
        alignment: npsDir === 0 || guruDir === 0 ? 'neutral' : npsDir === guruDir ? 'same' : 'opposite',
      };
    })
    .filter((r) => mode === 'nps' || r.guruHolderCount > 0)
    .sort((a, b) => b.guruHolderCount - a.guruHolderCount || b.nps.weight - a.nps.weight);
  return rows.slice(0, limit);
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
    pastHolders: [],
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
export function guruPortfolioStats(allHoldings) {
  const holdings = allHoldings.filter(isStock);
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
    news: holdings.filter((h) => h.kind === KIND.NEW).length,
    exits: holdings.filter((h) => h.kind === KIND.SELL).length,
    options: optionPositions(allHoldings).filter((h) => h.weight > 0).length,
    sectorMix,
  };
}

/**
 * @param {'weight'|'buy'|'sell'} sort
 * @param {'all'|'buy'|'sell'} filter
 */
export function sortGuruHoldings(holdings, sort = 'weight', filter = 'all') {
  let rows = holdings.filter(isStock);
  if (filter === 'buy') rows = rows.filter((h) => isBuyKind(h.kind));
  if (filter === 'sell') rows = rows.filter((h) => isSellKind(h.kind));
  if (filter === 'all') rows = rows.filter((h) => h.weight > 0 || isGoneKind(h.kind));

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

/** 데이터셋의 최신 공시 기준일(period_of_report) */
export function datasetLatestPeriod(gurus) {
  return gurus.map((g) => g.periodOfReport).filter(Boolean).sort().pop() || null;
}

/** 가장 많은 구루가 신고한 분기(period_of_report). 같은 수면 최신 분기 — 화면의 "이번 분기" 기준 */
export function datasetMainPeriod(gurus) {
  const c = new Map();
  for (const g of gurus) if (g.periodOfReport) c.set(g.periodOfReport, (c.get(g.periodOfReport) || 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1))[0]?.[0] || null;
}

/** '2025-09-30' → '2025-Q3' */
export function periodQuarter(period) {
  const m = String(period || '').match(/^(\d{4})-(\d{2})-\d{2}$/);
  return m ? `${m[1]}-Q${Math.ceil(Number(m[2]) / 3)}` : null;
}

export function quarterLabelKr(q) {
  const m = String(q || '').match(/^(\d{4})-Q([1-4])$/);
  return m ? `${m[1]}년 ${m[2]}분기` : q || '최근 분기';
}

