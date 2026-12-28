// ─────────────────────────────────────────────────────────────
// v27 분기 기록 만들기 (순수 함수 — 받아 오고 저장하는 일은 scripts/sync_history.js)
//
//   guru_quarterly_holdings(최근 6개 분기) → 세 가지 파일
//     public/data/quarters/<id>.json   거장 10곳의 분기별 포트폴리오 (예전 기록 위에 덧붙인다)
//     public/data/quarters/index.json  분기마다 거장들이 가장 많이 사고판 종목 (덧붙인다)
//     public/data/stock-history.json   종목별 보유 거장 수 추이 (최근 분기만, 매번 새로)
//
//   DB 는 새 분기가 들어오면 가장 오래된 분기를 지운다. 그래서 파일에 이미 있는 기록은 지우지 않고,
//   DB 쪽 기록이 더 부실해졌을 때(비교할 직전 분기가 사라짐 · 일부 거장이 빠짐)는 예전 기록을 그대로 둔다.
// ─────────────────────────────────────────────────────────────
import { applyCorporateEventsToQuarters } from '../../src/lib/corporateEvents.js';
import { TINY_HELD_WEIGHT, buildStockIndex, consensusHoldings, isStock, mapQuarterRow, rankMostHeld, rankTopBuys, rankTopSells } from '../../src/lib/consensus.js';
import { isUnmappedCusip } from '../../src/lib/krFormat.js';
import { ARCHIVE_GURUS, ARCHIVE_VERSION, countsForTrend } from '../../src/lib/quarters.js';

export const TOP_ROWS = 30;
export const TOP_MOVES = 20;
export const TOP_CHANGES = 8;
export const COMPLETE_SHARE = 0.8; // 거장의 이 비율 이상이 신고한 분기만 '끝난 분기'로 본다
export const TREND_QUARTERS = 6;
export const TREND_MIN_HOLDERS = 3;
const r2 = (n) => Math.round(Number(n || 0) * 100) / 100;

/**
 * 거장 → 분기 → 현물 보유 행 (같은 종목이 두 줄이면 합친다)
 * v33: 인수·합병·분사는 매매와 떼어 놓는다. events: false 면 공시를 비교한 값 그대로 (읽을거리 통계용)
 */
export function groupRows(rawRows, { events = true } = {}) {
  const out = new Map();
  for (const raw of rawRows || []) {
    const r = mapQuarterRow(raw);
    if (!r.ticker) continue;
    if (!out.has(r.guruId)) out.set(r.guruId, new Map());
    const periods = out.get(r.guruId);
    if (!periods.has(r.period)) periods.set(r.period, { stocks: new Map(), options: [], url: null });
    const q = periods.get(r.period);
    q.url ||= r.filingUrl;
    if (!isStock(r)) {
      if (r.shares > 0) q.options.push(r);
      continue;
    }
    const same = q.stocks.get(r.ticker);
    if (same) {
      same.shares += r.shares;
      same.valueUsd += r.valueUsd;
      same.weight += r.weight;
    } else q.stocks.set(r.ticker, { ...r });
  }
  if (events) {
    for (const [id, periods] of out) {
      const fixed = applyCorporateEventsToQuarters(new Map([...periods].map(([p, q]) => [p, [...q.stocks.values()]])), id);
      for (const [p, rows] of fixed) periods.get(p).stocks = new Map(rows.map((r) => [r.ticker, r]));
    }
  }
  // DB 행 순서는 동기화할 때마다 달라진다 → 거장 순서를 고정해야 같은 자료에서 늘 같은 파일이 나온다
  return new Map([...out].sort(([x], [y]) => x.localeCompare(y)));
}

export const periodsOf = (byPeriod) => [...byPeriod.keys()].sort();

/** 정정 공시가 아닌 첫 신고일 { guruId: { period: date } } */
export function firstFilingDates(filings) {
  const out = {};
  for (const f of filings || []) {
    const cur = (out[f.guru_id] ||= {});
    if (!cur[f.period_of_report] || f.filing_date < cur[f.period_of_report]) cur[f.period_of_report] = f.filing_date;
  }
  return out;
}

const cell = (r) => [r.ticker, r.companyName || r.ticker];

/** 거장 한 곳의 한 분기 기록 */
export function guruQuarterRecord(q, prev, { filed = null } = {}) {
  const all = [...q.stocks.values()];
  const held = all.filter((r) => r.shares > 0).sort((a, b) => b.valueUsd - a.valueUsd || a.ticker.localeCompare(b.ticker));
  if (!held.length) return null;
  const rec = {
    filed,
    url: q.url,
    total: held.reduce((s, r) => s + r.valueUsd, 0),
    count: held.length,
    // 옵션은 현물과 섞지 않고 따로 적는다 (금액은 기초자산 명목가치라 현물과 더할 수 없다)
    ...(q.options.length ? { options: q.options.length, opts: [...q.options].sort((a, b) => b.valueUsd - a.valueUsd || a.ticker.localeCompare(b.ticker)).slice(0, TOP_CHANGES).map((r) => [...cell(r), r.positionType, r.valueUsd]) } : {}),
    rows: held.slice(0, TOP_ROWS).map((r) => [...cell(r), r2(r.weight), r.valueUsd, prev ? r.changeCode : null, prev && ['ADD', 'REDUCE'].includes(r.changeCode) ? r2(r.pct) : null]),
  };
  if (!prev) return rec; // 비교할 직전 분기가 없으면 매매를 말하지 않는다
  const prevValue = (r) => prev.stocks.get(r.ticker)?.valueUsd || 0;
  const by = (code) => all.filter((r) => r.changeCode === code);
  const bought = by('NEW').filter((r) => r.shares > 0).sort((a, b) => b.valueUsd - a.valueUsd);
  const sold = by('SOLD').sort((a, b) => prevValue(b) - prevValue(a) || a.ticker.localeCompare(b.ticker));
  const merged = by('MERGED').sort((a, b) => prevValue(b) - prevValue(a) || a.ticker.localeCompare(b.ticker));
  const added = by('ADD').filter((r) => r.pct > 0);
  const cut = by('REDUCE').filter((r) => r.pct > 0 && r.pct < 100);
  // 늘리고 줄인 크기: 그 분기 말 가격으로 친 금액 (주식 수 변화율에서 거꾸로 계산)
  const addValue = (r) => (r.valueUsd * r.pct) / (100 + r.pct);
  const cutValue = (r) => (r.valueUsd * r.pct) / (100 - r.pct);
  return {
    ...rec,
    counts: { new: bought.length, add: added.length, reduce: cut.length, sold: sold.length, ...(merged.length ? { merged: merged.length } : {}) },
    bought: bought.slice(0, TOP_MOVES).map((r) => [...cell(r), r2(r.weight)]),
    added: added.sort((a, b) => addValue(b) - addValue(a)).slice(0, TOP_CHANGES).map((r) => [...cell(r), r2(r.pct), r2(r.weight)]),
    cut: cut.sort((a, b) => cutValue(b) - cutValue(a)).slice(0, TOP_CHANGES).map((r) => [...cell(r), r2(r.pct), r2(r.weight)]),
    sold: sold.slice(0, TOP_MOVES).map(cell),
    ...(merged.length ? { merged: merged.slice(0, TOP_MOVES).map(cell) } : {}),
  };
}

/** 예전 기록 위에 새 기록을 얹는다 */
export function mergeGuruQuarters(existing = {}, fresh = {}) {
  const out = { ...existing };
  for (const [p, q] of Object.entries(fresh)) {
    if (existing[p]?.counts && !q.counts) continue; // 비교할 직전 분기가 DB 에서 지워졌다 → 예전 기록이 더 자세하다
    out[p] = { ...q, filed: q.filed || existing[p]?.filed || null };
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

/** 거의 모든 거장이 신고를 마친 분기 (과거 → 최신) */
export function completePeriods(grouped) {
  const n = new Map();
  for (const byPeriod of grouped.values()) for (const p of byPeriod.keys()) n.set(p, (n.get(p) || 0) + 1);
  const max = Math.max(0, ...n.values());
  return [...n].filter(([, c]) => c >= max * COMPLETE_SHARE).map(([p]) => p).sort();
}

const toHoldings = (guruId, q, first) =>
  [...q.stocks.values()].map((r) => ({
    guruId,
    ticker: r.ticker,
    companyName: r.companyName,
    positionType: 'STOCK',
    weight: r.shares > 0 ? Math.max(r.weight, TINY_HELD_WEIGHT) : 0,
    kind: first ? 'hold' : r.kind || 'hold',
    pct: r.pct,
  }));

/** 한 분기의 결산: 컨센서스 화면과 같은 규칙(기관·초대형 퀀트 제외, 현물만) */
export function marketQuarterRecord(grouped, period, gurusById) {
  const holdings = [];
  const seen = new Set();
  let compared = 0;
  for (const [id, byPeriod] of grouped) {
    const q = byPeriod.get(period);
    const g = gurusById[id];
    if (!q || !g) continue;
    const first = periodsOf(byPeriod)[0] === period;
    const list = consensusHoldings(toHoldings(id, q, first), gurusById, { secOnly: false });
    if (!list.length) continue;
    seen.add(id);
    if (!first) compared += 1;
    holdings.push(...list);
  }
  if (!seen.size) return null;
  const stocks = buildStockIndex(holdings).filter((s) => !isUnmappedCusip(s.ticker));
  const row = (s, n, m) => [s.ticker, s.companyName, n, ...(m === undefined ? [] : [m])];
  const comparable = compared >= seen.size * COMPLETE_SHARE;
  return {
    panel: seen.size,
    compared,
    held: rankMostHeld(stocks, TOP_MOVES).map((s) => row(s, s.holderCount)),
    bought: comparable ? rankTopBuys(stocks, 15).map((s) => row(s, s.buyCount, s.newCount)) : [],
    sold: comparable ? rankTopSells(stocks, 15).map((s) => row(s, s.sellCount, s.exitCount)) : [],
  };
}

export function mergeMarketQuarters(existing = {}, fresh = {}) {
  const out = { ...existing };
  for (const [p, q] of Object.entries(fresh)) {
    const old = existing[p];
    // 공시 시즌에 거장이 하나둘 새 분기를 내면 DB 의 옛 분기는 구멍이 난다 → 더 온전한 쪽을 남긴다
    if (old && (old.panel > q.panel || old.compared > q.compared)) continue;
    out[p] = { ...q, gurus: { ...(old?.gurus || {}), ...q.gurus } };
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

/** 추이에 쓸 분기와 거장: 최신 분기를 낸 거장의 95% 이상이 모두 가진 가장 긴 구간 */
export function trendWindow(grouped, gurusById, { quarters = TREND_QUARTERS } = {}) {
  const complete = completePeriods(grouped).slice(-quarters);
  const latest = complete[complete.length - 1];
  const base = [...grouped].filter(([id, p]) => gurusById[id] && countsForTrend(gurusById[id]) && p.has(latest)).map(([id]) => id).sort();
  for (let i = 0; i < complete.length - 1; i += 1) {
    const periods = complete.slice(i);
    const ids = base.filter((id) => periods.every((p) => grouped.get(id).has(p)));
    if (ids.length >= base.length * 0.95) return { periods, ids };
  }
  return null;
}

export function buildStockHistory(grouped, gurusById) {
  const win = trendWindow(grouped, gurusById);
  if (!win) return null;
  const { periods, ids } = win;
  const stocks = {};
  const blank = () => ({ h: periods.map(() => 0), b: periods.map(() => 0), s: periods.map(() => 0), v: periods.map(() => 0), n: periods.map(() => []), x: periods.map(() => []) });
  ids.forEach((id, k) => {
    const byPeriod = grouped.get(id);
    const oldest = periodsOf(byPeriod)[0];
    periods.forEach((p, i) => {
      for (const r of byPeriod.get(p).stocks.values()) {
        if (isUnmappedCusip(r.ticker)) continue;
        const s = (stocks[r.ticker] ||= blank());
        if (r.shares > 0) {
          s.h[i] += 1;
          s.v[i] += r.valueUsd;
        }
        if (p === oldest) continue;
        if (r.changeCode === 'NEW' || r.changeCode === 'ADD') s.b[i] += 1;
        if (r.changeCode === 'REDUCE' || r.changeCode === 'SOLD') s.s[i] += 1;
        if (r.changeCode === 'NEW') s.n[i].push(k);
        if (r.changeCode === 'SOLD') s.x[i].push(k);
      }
    });
  });
  // 가장 오래된 분기는 직전 분기가 없어 매매를 알 수 없다 → null
  const firstKnown = ids.some((id) => periodsOf(grouped.get(id))[0] < periods[0]);
  const out = {};
  for (const t of Object.keys(stocks).sort()) {
    const s = stocks[t];
    if (Math.max(...s.h) < TREND_MIN_HOLDERS) continue;
    out[t] = {
      h: s.h,
      b: s.b.map((x, i) => (i === 0 && !firstKnown ? null : x)),
      s: s.s.map((x, i) => (i === 0 && !firstKnown ? null : x)),
      v: s.v.map((x) => Math.round(x / 1e6)),
      n: s.n,
      x: s.x,
    };
  }
  return { version: ARCHIVE_VERSION, periods, panel: ids.length, ids, stocks: out };
}

/**
 * @param existing { gurus: { id: 파일 내용 }, index: 파일 내용 }
 * @returns {{ gurus: { id: 파일 }, index: 파일, stocks: 파일|null }}
 */
export function buildHistory({ rows, filings = [], gurus = [], existing = {} }) {
  const gurusById = Object.fromEntries(gurus.map((g) => [g.id, { id: g.id, category: g.category || 'guru' }]));
  const grouped = groupRows(rows);
  const filed = firstFilingDates(filings);
  const outGurus = {};
  for (const id of ARCHIVE_GURUS) {
    const byPeriod = grouped.get(id);
    const fresh = {};
    if (byPeriod) {
      const ps = periodsOf(byPeriod);
      ps.forEach((p, i) => {
        const rec = guruQuarterRecord(byPeriod.get(p), i ? byPeriod.get(ps[i - 1]) : null, { filed: filed[id]?.[p] || null });
        if (rec) fresh[p] = rec;
      });
    }
    const quarters = mergeGuruQuarters(existing.gurus?.[id]?.quarters, fresh);
    if (Object.keys(quarters).length) outGurus[id] = { version: ARCHIVE_VERSION, guruId: id, quarters };
  }
  const market = {};
  for (const p of completePeriods(grouped)) {
    const rec = marketQuarterRecord(grouped, p, gurusById);
    if (rec) market[p] = { ...rec, gurus: {} };
  }
  for (const [id, a] of Object.entries(outGurus)) {
    for (const [p, q] of Object.entries(a.quarters)) {
      if (!market[p]) continue;
      const [ticker, name, weight] = q.rows[0];
      market[p].gurus[id] = [q.total, q.count, ticker, name, weight, q.counts?.new ?? null, q.counts?.sold ?? null];
    }
  }
  return {
    gurus: outGurus,
    index: { version: ARCHIVE_VERSION, quarters: mergeMarketQuarters(existing.index?.quarters, market) },
    stocks: buildStockHistory(grouped, gurusById),
  };
}

