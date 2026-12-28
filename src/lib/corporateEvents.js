// ─────────────────────────────────────────────────────────────
// v33 인수·합병·이름 변경·분사를 매매와 떼어 놓기 (순수 함수, 화면·빌드·메일·분기 기록 공용)
//
//   DB 에는 SEC 공시를 그대로 비교한 값(신규·추가·축소·청산)이 들어 있다. 그 값은 고치지 않고,
//   화면에 쓰기 직전에 src/data/corporateEvents.js 에 적힌 일만 다시 분류한다.
//
//   - 사라진 쪽: 주식이 현금이나 상대 회사 주식으로 바뀐 것이므로 '인수·합병'(merged). 매도로 세지 않는다.
//   - 받은 쪽: 직전 분기 주식 수에 '합병으로 받은 몫'을 더한 값과 비교해 신규·추가·축소를 다시 정한다.
//     (국민연금 빌마크: 38,971주 + 아발론베이 244,469주 × 2.793 → 745,788주 = +1,814% 가 아니라 +3.3%)
//   - 주식을 받는 합병인데 분기 말에 상대 종목이 없으면 정말로 판 것이다 → '청산'을 그대로 둔다.
//   - 분사: 받을 수 있는 몫을 넘지 않으면 '분사로 받음'(spunoff). 넘으면 시장에서도 산 것이므로 그대로 둔다.
//     받을 수 있는 몫 = 직전 분기 말과 이번 분기 말의 원래 회사 주식 수 가운데 많은 쪽 × 비율
//   13F 는 분기 말 숫자뿐이라 거래가 끝나기 전에 시장에서 먼저 팔았는지는 알 수 없다.
// ─────────────────────────────────────────────────────────────
import { CORPORATE_EVENTS } from '../data/corporateEvents.js';
import { getStockMeta } from '../data/koreanStockMeta.js';

/** 단주(1주 미만)를 현금으로 받아 생기는 차이는 같은 주식 수로 본다 */
const sameShares = (a, b) => Math.abs(a - b) <= Math.max(2, b * 0.0005);
const SPIN_SLACK = 1.01; // 받을 수 있는 몫의 계산 오차 (분기 중간의 매매는 알 수 없다)
const r2 = (n) => Math.round(n * 100) / 100;

export function classifyAgainst(now, before) {
  if (!(before > 0)) return { code: 'NEW', pct: null };
  if (sameShares(now, before)) return { code: 'HOLD', pct: null };
  return { code: now > before ? 'ADD' : 'REDUCE', pct: Math.max(0.01, r2(Math.abs((now - before) / before) * 100)) };
}

const byPeriod = new Map();
for (const e of CORPORATE_EVENTS) {
  if (!byPeriod.has(e.q)) byPeriod.set(e.q, []);
  byPeriod.get(e.q).push(e);
}

const isTarget = (r, e) => (r.cusip ? r.cusip === e.cusip : r.ticker === e.ticker);
const isSuccessor = (r, e) => !isTarget(r, e) && (e.toCusip && r.cusip ? r.cusip === e.toCusip : r.ticker === e.to);

/**
 * 한 거장의 한 분기에서 다시 분류할 행을 찾는다.
 * @param rows [{ ticker, cusip, option, code, shares, prevShares, prevValue }] 그 분기의 모든 행 (code: NEW/ADD/REDUCE/SOLD/HOLD)
 * @returns Map<행 번호, { code, pct?, prevShares?, prevValue?, event, drop? }> 바뀌는 행만
 */
export function planCorporateEvents(rows, period, guruId = null) {
  const plan = new Map();
  const events = byPeriod.get(period);
  if (!events) return plan;
  const find = (pred) => rows.findIndex((r) => !r.option && pred(r));
  const received = new Map(); // 받은 쪽 행 → { shares, value, from: [] }

  for (const e of events) {
    if (e.type === 'spinoff') {
      const child = find((r) => r.ticker === e.to && r.shares > 0 && (r.code === 'NEW' || r.code === 'ADD'));
      const parent = rows[find((r) => r.ticker === e.from)];
      if (child < 0 || !parent) continue;
      const r = rows[child];
      const share = Math.max(parent.prevShares || 0, parent.shares || 0) * e.ratio;
      if (!(share > 0)) continue;
      const before = (r.code === 'ADD' && r.prevShares) || 0;
      const event = { type: 'spinoff', date: e.date, from: [{ ticker: e.from, name: e.fromName }] };
      if (r.shares <= (before + share) * SPIN_SLACK) plan.set(child, { code: 'SPUNOFF', pct: null, event });
      else if (before) plan.set(child, { ...classifyAgainst(r.shares, before + share), prevShares: Math.round(before + share), event });
      continue;
    }

    const target = find((r) => isTarget(r, e) && r.code === 'SOLD');
    if (target < 0) continue;
    const event = { type: e.type, date: e.date, by: e.by || null, to: e.to || null, toName: e.toName || null, bought: Boolean(guruId && e.buyers?.includes(guruId)) };
    if (e.type === 'cash' || e.type === 'election') {
      plan.set(target, { code: 'MERGED', pct: null, event });
      // 주주마다 고른 비율이 달라 받은 몫을 알 수 없다 → 분류는 그대로 두되 증감률은 말하지 않는다
      const to = e.type === 'election' && e.to ? find((r) => isSuccessor(r, e) && r.shares > 0 && (r.code === 'NEW' || r.code === 'ADD')) : -1;
      if (to >= 0) plan.set(to, { code: rows[to].code, pct: null, event: { type: 'election', date: e.date, from: [{ ticker: e.ticker, name: getStockMeta(rows[target].ticker)?.nameKr || rows[target].name || e.ticker }] } });
      // 현금으로 끝난 인수는 그 종목의 옵션도 함께 끝난다
      if (e.type === 'cash') rows.forEach((r, i) => r.option && isTarget(r, e) && r.code === 'SOLD' && plan.set(i, { code: 'MERGED', pct: null, event }));
      continue;
    }
    const to = find((r) => isSuccessor(r, e) && r.shares > 0);
    if (to < 0) {
      plan.set(target, { code: 'SOLD', pct: 100, event }); // 바뀐 주식까지 없으니 정말로 판 것
      continue;
    }
    const t = rows[target];
    if (!(t.prevShares > 0)) continue;
    plan.set(target, { code: 'MERGED', pct: null, event, ...(e.type === 'rename' ? { drop: true } : {}) });
    const got = received.get(to) || { type: e.type, date: e.date, shares: 0, value: 0, from: [] };
    got.shares += t.prevShares * e.ratio;
    got.value += t.prevValue || 0;
    got.from.push({ ticker: e.ticker, name: e.fromName || getStockMeta(t.ticker)?.nameKr || t.name || e.ticker });
    received.set(to, got);
  }

  for (const [i, got] of received) {
    const r = rows[i];
    const before = (r.code === 'NEW' ? 0 : r.prevShares || 0) + got.shares;
    plan.set(i, { ...classifyAgainst(r.shares, before), prevShares: Math.round(before), prevValue: (r.prevValue || 0) + got.value, event: { type: got.type, date: got.date, from: got.from } });
  }
  return plan;
}

const CODE_OF = { new: 'NEW', add: 'ADD', reduce: 'REDUCE', sell: 'SOLD', hold: 'HOLD' };
export const KIND_OF_CODE = Object.freeze({ NEW: 'new', ADD: 'add', REDUCE: 'reduce', SOLD: 'sell', HOLD: 'hold', MERGED: 'merged', SPUNOFF: 'spunoff' });

/** 방향이 뒤집히면 연속 매수·매도 기록은 이어지지 않는다 */
const streakAfter = (code, had, want) => (code === want ? had || 1 : 0);

function groupIndexes(rows, keyOf) {
  const groups = new Map();
  rows.forEach((r, i) => {
    const k = keyOf(r);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(i);
  });
  return groups;
}

function applyWith(rows, { keyOf, periodOf, guruOf, view, patch }) {
  if (!rows?.length) return rows || [];
  const out = [...rows];
  let changed = false;
  for (const idx of groupIndexes(rows, keyOf).values()) {
    const first = rows[idx[0]];
    const plan = planCorporateEvents(idx.map((i) => view(rows[i])), periodOf(first), guruOf(first));
    for (const [k, p] of plan) {
      changed = true;
      out[idx[k]] = p.drop ? null : patch(rows[idx[k]], p);
    }
  }
  return changed ? out.filter(Boolean) : rows;
}

/** 화면 모델(mapHoldingRow 결과) */
export const applyCorporateEvents = (holdings) =>
  applyWith(holdings, {
    keyOf: (h) => `${h.guruId}|${h.periodOfReport}`,
    periodOf: (h) => h.periodOfReport,
    guruOf: (h) => h.guruId,
    view: (h) => ({ ticker: h.ticker, cusip: h.cusip, name: h.companyName, option: (h.positionType || 'STOCK') !== 'STOCK', code: CODE_OF[h.kind], shares: h.sharesHeld || 0, prevShares: h.prevShares || 0, prevValue: h.prevValueUsd || 0 }),
    patch: (h, p) => ({
      ...h,
      kind: KIND_OF_CODE[p.code],
      pct: p.pct,
      event: p.event,
      ...(p.prevShares !== undefined ? { prevShares: p.prevShares, prevValueUsd: p.prevValue ?? h.prevValueUsd } : {}),
      ...(p.code === 'SOLD' ? {} : { buyingStreak: streakAfter(p.code, h.kind === 'add' ? h.buyingStreak : null, 'ADD'), sellingStreak: streakAfter(p.code, h.kind === 'reduce' ? h.sellingStreak : null, 'REDUCE') }),
    }),
  });

/** DB 행 그대로(메일·소셜 문구). guru_portfolios 의 cusip·period_of_report 가 있어야 한다 */
export const applyCorporateEventsToRows = (rows) =>
  applyWith(rows, {
    keyOf: (h) => `${h.guru_id}|${h.period_of_report}`,
    periodOf: (h) => h.period_of_report,
    guruOf: (h) => h.guru_id,
    view: (h) => ({ ticker: h.ticker, cusip: h.cusip, name: h.company_name, option: (h.position_type || 'STOCK') !== 'STOCK', code: h.change_code, shares: Number(h.shares_held) || 0, prevShares: Number(h.prev_shares) || 0, prevValue: Number(h.prev_value_usd) || 0 }),
    patch: (h, p) => ({ ...h, change_code: p.code, change_percent: p.pct, ...(p.prevShares !== undefined ? { prev_shares: p.prevShares, prev_value_usd: p.prevValue ?? h.prev_value_usd } : {}) }),
  });

/**
 * 분기 기록(mapQuarterRow 결과, 한 거장). 이 표에는 직전 분기 주식 수가 없어 앞 분기 행에서 찾는다.
 * @param rowsByPeriod Map<period, row[]>
 * @returns Map<period, row[]> 바뀐 분기만 새 배열
 */
export function applyCorporateEventsToQuarters(rowsByPeriod, guruId) {
  const periods = [...rowsByPeriod.keys()].sort();
  const out = new Map(rowsByPeriod);
  periods.forEach((p, i) => {
    if (!i || !byPeriod.has(p)) return;
    const keyOf = (r) => `${r.ticker}|${r.positionType || 'STOCK'}`;
    const before = new Map(rowsByPeriod.get(periods[i - 1]).map((r) => [keyOf(r), r]));
    const rows = rowsByPeriod.get(p);
    const plan = planCorporateEvents(
      rows.map((r) => {
        const b = before.get(keyOf(r));
        return { ticker: r.ticker, cusip: r.cusip, name: r.companyName, option: (r.positionType || 'STOCK') !== 'STOCK', code: r.changeCode, shares: r.shares, prevShares: b?.shares || 0, prevValue: b?.valueUsd || 0 };
      }),
      p,
      guruId,
    );
    if (!plan.size) return;
    out.set(p, rows.map((r, k) => {
      const x = plan.get(k);
      if (!x) return r;
      return x.drop ? null : { ...r, changeCode: x.code, kind: KIND_OF_CODE[x.code], pct: x.pct, event: x.event };
    }).filter(Boolean));
  });
  return out;
}

/** 한 종목의 분기 추이를 계산할 때 함께 받아야 하는 티커 (합병 상대·분사 전 회사) */
export function relatedEventTickers(ticker) {
  const out = new Set();
  for (const e of CORPORATE_EVENTS) {
    if (e.type === 'spinoff') {
      if (e.to === ticker) out.add(e.from);
    } else if (e.to === ticker || e.ticker === ticker || e.cusip === ticker || e.toCusip === ticker) {
      for (const t of [e.to, e.toCusip, e.ticker, e.cusip]) if (t) out.add(t);
    }
  }
  out.delete(ticker);
  return [...out];
}

const dateKr = (iso) => {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일` : '';
};
const nameWithTicker = (ticker, name) => {
  const n = getStockMeta(ticker)?.nameKr || name || ticker;
  return n === ticker ? n : `${n}(${ticker})`;
};

/** 행 아래에 붙는 설명 한 줄. 매매가 아닌 까닭을 말한다. 없으면 null */
export function eventNote(h) {
  const e = h?.event;
  if (!e) return null;
  if (h.kind === 'merged') {
    const mine = e.bought ? ' 이 거장 쪽도 인수에 참여했어요.' : '';
    if (e.type === 'cash') return `${dateKr(e.date)} ${e.by ? `${e.by}에 ` : ''}인수돼 상장이 끝났고, 주식은 현금으로 바뀌었어요.${mine}`;
    if (e.type === 'election') return `${dateKr(e.date)} 인수가 끝나 주식이 현금${e.to ? `이나 ${nameWithTicker(e.to, e.toName)} 주식` : ''}으로 바뀌었어요.${mine}`;
    return `${dateKr(e.date)} 합병으로 주식이 ${e.type === 'mixed' ? '현금과 ' : ''}${nameWithTicker(e.to, e.toName)} 주식으로 바뀌었어요.`;
  }
  if (h.kind === 'spunoff') return `${nameWithTicker(e.from[0].ticker, e.from[0].name)} 분사로 받은 주식이에요. 시장에서 샀다는 흔적은 없어요.`;
  if (h.kind === 'sell') return `${dateKr(e.date)} ${nameWithTicker(e.to, e.toName)} 쪽과 합병했지만, 바뀐 주식도 분기 말에 남아 있지 않아 매도로 봤어요.`;
  if (!e.from?.length) return null;
  if (e.type === 'rename') return e.from[0].name && e.from[0].name !== h.companyName ? `증권 코드가 바뀐 종목이에요(이전 이름 ${e.from[0].name}). 이어서 비교했어요.` : '증권 코드가 바뀐 종목이라 이어서 비교했어요.';
  const from = e.from.map((x) => x.name).join('·');
  if (e.type === 'election') return `${from} 합병으로 받은 주식이 섞여 있을 수 있어요. 받은 양은 주주마다 달라 증감률은 적지 않았어요.`;
  return `${from} ${e.type === 'spinoff' ? '분사로' : '합병으로'} 받은 주식은 빼고 계산했어요.`;
}
