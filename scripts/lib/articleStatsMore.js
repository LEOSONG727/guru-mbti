// ─────────────────────────────────────────────────────────────
// v30 읽을거리 11~20편에 쓴 숫자 계산 (순수 함수). 앞의 10편은 articleStats.js
//   실행은 같은 명령: node scripts/article_stats.js  → docs/articles/<분기>.json 의 more
// ─────────────────────────────────────────────────────────────
import { isBroadQuantOrIndex } from '../../src/data/guruStyles.js';
import { median } from './articleStats.js';

const r1 = (n) => Math.round(n * 10) / 10;
const pct = (a, b) => Math.round((a / b) * 100);
const held = (q) => [...(q?.stocks.values() || [])].filter((r) => r.shares > 0);
const total = (rows) => rows.reduce((s, r) => s + r.valueUsd, 0);
const code = (q, c) => [...(q?.stocks.values() || [])].filter((r) => r.changeCode === c);
const weights = (q) => {
  const h = held(q);
  const t = total(h);
  return new Map(h.map((r) => [r.ticker, (r.valueUsd / t) * 100]));
};
const sharesOf = (q, t) => q?.stocks.get(t)?.shares || 0;

/** 한 분기에 바뀐 비중의 평균 (늘어난 비중과 줄어든 비중을 더해 반으로 나눈 값) */
export function turnoverOf(byPeriod, periods) {
  const out = [];
  for (let i = 1; i < periods.length; i += 1) {
    if (!byPeriod.has(periods[i - 1]) || !byPeriod.has(periods[i])) continue;
    const [a, b] = [weights(byPeriod.get(periods[i - 1])), weights(byPeriod.get(periods[i]))];
    out.push([...new Set([...a.keys(), ...b.keys()])].reduce((s, t) => s + Math.abs((a.get(t) || 0) - (b.get(t) || 0)), 0) / 2);
  }
  return out.length ? out.reduce((s, x) => s + x, 0) / out.length : null;
}

/** 분기 사이 주가 변화 구간별로, 들고 있던 곳이 주식 수를 어떻게 바꿨나 (비중 minWeight% 이상만) */
export const MOVES = [
  ['30% 넘게 오름', 0.3, Infinity],
  ['10~30% 오름', 0.1, 0.3],
  ['-10~+10%', -0.1, 0.1],
  ['10~30% 내림', -0.3, -0.1],
  ['30% 넘게 내림', -Infinity, -0.3],
];
export function reactionStats(grouped, ids, periods, price, { minWeight = 0.5 } = {}) {
  const out = MOVES.map(([label]) => ({ label, n: 0, add: 0, keep: 0, cut: 0, sold: 0, changes: [] }));
  for (const id of ids) {
    for (let i = 0; i + 1 < periods.length; i += 1) {
      const [a, b] = [grouped.get(id).get(periods[i]), grouped.get(id).get(periods[i + 1])];
      for (const [t, w] of weights(a)) {
        if (w < minWeight) continue;
        const [p0, p1] = [price(periods[i], t), price(periods[i + 1], t)];
        if (!p0 || !p1) continue; // 인수·상장폐지로 다음 분기 주가가 없는 종목
        const move = p1 / p0 - 1;
        const row = out[MOVES.findIndex(([, lo, hi]) => move >= lo && move < hi)];
        const change = sharesOf(b, t) / sharesOf(a, t) - 1;
        row.n += 1;
        row.changes.push(change);
        if (change === -1) row.sold += 1;
        else if (change > 0.005) row.add += 1;
        else if (change < -0.005) row.cut += 1;
        else row.keep += 1;
      }
    }
  }
  return out.map(({ changes, ...x }) => ({ ...x, addPct: pct(x.add, x.n), keepPct: pct(x.keep, x.n), cutPct: pct(x.cut, x.n), soldPct: pct(x.sold, x.n), medianChange: changes.length ? r1(median(changes) * 100) : null }));
}

export const M7 = ['AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'GOOG', 'META', 'TSLA'];
export const INSTITUTIONS = ['nps', 'kic', 'saudi-pif', 'temasek', 'swiss-national-bank', 'harvard-management', 'bill-gates', 'dell-foundation'];

export function buildMoreStats({ grouped, gurusById, filings, periods, price }) {
  const last = periods[periods.length - 1];
  const of = (id) => periods.map((p) => grouped.get(id).get(p));
  const inst = new Set(INSTITUTIONS);
  const guruIds = [...grouped.keys()].filter((id) => !inst.has(id) && !isBroadQuantOrIndex(gurusById[id] || { id, category: 'guru' }));
  const panel = guruIds.filter((id) => periods.every((p) => grouped.get(id).has(p)));

  // 빌 게이츠 재단
  const gates = of('bill-gates');
  const first = held(gates[0]);
  // 드러켄밀러
  const dq = of('stanley-druckenmiller');
  const has = dq.map((q) => new Set(held(q).map((r) => r.ticker)));
  const ever = [...new Set(has.flatMap((s) => [...s]))];
  // 애크먼
  const ack = of('bill-ackman');
  const own = new Set(['PS', 'PSUS']);
  const ackFilings = filings.filter((f) => f.guru_id === 'bill-ackman' && f.period_of_report === periods[4]);
  // 브리지워터
  const bw = of('ray-dalio');
  const etf = ['SPY', 'IVV', 'VOO'];
  const addMedian = (q) => r1(median(code(q, 'ADD').filter((r) => r.pct > 0).map((r) => r.pct)));

  const contested = periods.slice(1).map((p) => {
    const m = {};
    for (const id of guruIds) {
      for (const r of grouped.get(id).get(p)?.stocks.values() || []) {
        const x = (m[r.ticker] ||= { buy: 0, sell: 0 });
        if (r.changeCode === 'NEW' || r.changeCode === 'ADD') x.buy += 1;
        if (r.changeCode === 'REDUCE' || r.changeCode === 'SOLD') x.sell += 1;
      }
    }
    const busy = Object.entries(m).filter(([, x]) => x.buy + x.sell >= 8);
    const low = (x) => Math.min(x.buy, x.sell);
    return {
      period: p, busy: busy.length, split: busy.filter(([, x]) => low(x) >= 3).length,
      oneSided: busy.filter(([, x]) => low(x) <= 1).map(([t, x]) => [t, x.buy, x.sell]),
      top: busy.sort((a, b) => low(b[1]) - low(a[1]) || b[1].buy + b[1].sell - a[1].buy - a[1].sell).slice(0, 5).map(([t, x]) => [t, x.buy, x.sell]),
    };
  });

  const m7 = M7.map((t) => {
    const sum = (ids) => periods.map((p) => ids.reduce((s, id) => s + sharesOf(grouped.get(id).get(p), t), 0));
    // 처음과 끝을 비교해 가장 크게 움직인 한 곳. 그곳을 빼도 결론이 같은지 본다
    const moved = panel.map((id) => ({ id, from: sharesOf(grouped.get(id).get(periods[0]), t), to: sharesOf(grouped.get(id).get(last), t) }));
    const mover = [...moved].sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from))[0];
    return { ticker: t, up: moved.filter((x) => x.to > x.from).length, down: moved.filter((x) => x.to < x.from).length, mover, exMover: sum(panel.filter((id) => id !== mover.id)), holders: periods.map((p) => panel.filter((id) => sharesOf(grouped.get(id).get(p), t) > 0).length), shares: sum(panel), exBerkshire: sum(panel.filter((id) => id !== 'warren-buffett')) };
  });
  const m7Weight = (id, p) => { const w = weights(grouped.get(id).get(p)); return M7.reduce((s, t) => s + (w.get(t) || 0), 0); };

  const filingStats = periods.slice(-2).map((p) => {
    const rows = filings.filter((f) => f.period_of_report === p && !f.amendment_type).map((f) => ({ id: f.guru_id, date: f.filing_date, turnover: turnoverOf(grouped.get(f.guru_id), periods) }));
    const deadline = rows.map((r) => r.date).sort().pop();
    const days = (r) => Math.round((Date.parse(deadline) - Date.parse(r.date)) / 864e5);
    const med = (list) => r1(median(list.map((r) => r.turnover).filter((x) => x !== null)));
    const early = rows.filter((r) => days(r) >= 5).sort((a, b) => a.date.localeCompare(b.date));
    const lastDay = rows.filter((r) => days(r) === 0);
    return { period: p, deadline, n: rows.length, lastDay: lastDay.length, lastDayTurnover: med(lastDay), earlyTurnover: med(early), early: early.map((r) => [r.id, r.date, r1(r.turnover)]), lastDayIds: lastDay.map((r) => r.id).sort() };
  });

  // 여섯 분기 동안 주식 수가 한 주도 안 바뀐 보유: 그동안 '보고가'가 얼마나 달라졌나
  const still = panel.flatMap((id) => held(grouped.get(id).get(periods[0])).filter((r) => periods.every((p) => sharesOf(grouped.get(id).get(p), r.ticker) === r.shares)).map((r) => {
    const x = periods.map((p) => { const z = grouped.get(id).get(p).stocks.get(r.ticker); return z.valueUsd / z.shares; });
    return { id, ticker: r.ticker, range: (Math.max(...x) / Math.min(...x) - 1) * 100 };
  }));
  const brk = of('warren-buffett');

  return {
    panel: panel.length,
    gates: {
      count: gates.map((q) => held(q).length), totalUsd: gates.map((q) => total(held(q))),
      brk: gates.map((q) => sharesOf(q, 'BRK.B')), msft: gates.map((q) => sharesOf(q, 'MSFT')), brkPrice: periods.map((p) => Math.round(price(p, 'BRK.B'))),
      msftWeight: r1(weights(gates[0]).get('MSFT')), brkWeight: r1(weights(gates[5]).get('BRK.B')),
      adds: gates.slice(1).reduce((s, q) => s + code(q, 'ADD').length, 0), news: gates.slice(1).flatMap((q) => code(q, 'NEW').map((r) => r.ticker)),
      untouched: first.filter((r) => gates.every((q) => sharesOf(q, r.ticker) === r.shares)).length, firstCount: first.length,
    },
    druckenmiller: {
      count: has.map((s) => s.size), ever: ever.length, allSix: ever.filter((t) => has.every((s) => s.has(t))).length,
      kept: has.slice(1).map((s) => [...has[0]].filter((t) => s.has(t)).length), isNew: dq.slice(1).map((q) => code(q, 'NEW').length), sold: dq.slice(1).map((q) => code(q, 'SOLD').length),
      ntra: dq.map((q, i) => ({ shares: sharesOf(q, 'NTRA'), weight: r1(weights(q).get('NTRA')), price: Math.round(price(periods[i], 'NTRA')) })),
      turnover: r1(turnoverOf(grouped.get('stanley-druckenmiller'), periods)),
    },
    ackman: {
      // 6월 말 공시를 처음 냈을 때의 총액과, 자기 회사 주식을 더한 정정 공시일
      firstTotal: ackFilings.find((f) => !f.amendment_type)?.total_value_usd ?? null, amended: ackFilings.find((f) => f.amendment_type === 'NEW HOLDINGS')?.filing_date ?? null,
      total: ack.map((q) => total(held(q))), without: ack.map((q) => total(held(q).filter((r) => !own.has(r.ticker)))), count: ack.map((q) => held(q).length),
      ps: ack.map((q) => ({ shares: sharesOf(q, 'PS'), weight: r1(weights(q).get('PS') || 0) })), first: held(ack[0]).length,
      kept: held(ack[0]).map((r) => r.ticker).filter((t) => sharesOf(ack[5], t) > 0),
      moves: ack.slice(1).map((q) => ({ isNew: code(q, 'NEW').map((r) => r.ticker), sold: code(q, 'SOLD').map((r) => r.ticker) })),
      msft: ack.map((q) => sharesOf(q, 'MSFT')),
      uber: [r1(weights(ack[5]).get('UBER')), r1((ack[5].stocks.get('UBER').valueUsd / total(held(ack[5]).filter((r) => !own.has(r.ticker)))) * 100)],
    },
    bridgewater: {
      count: bw.map((q) => held(q).length), index: bw.map((q) => r1(etf.reduce((s, t) => s + (weights(q).get(t) || 0), 0))), tiny: bw.map((q) => [...weights(q).values()].filter((x) => x < 0.1).length),
      medianWeight: Math.round(median([...weights(bw[5]).values()]) * 1000) / 1000, addMedian: bw.slice(1).map(addMedian), npsAddMedian: of('nps').slice(1).map(addMedian), turnover: r1(turnoverOf(grouped.get('ray-dalio'), periods)),
      isNew: bw.slice(1).map((q) => code(q, 'NEW').length), sold: bw.slice(1).map((q) => code(q, 'SOLD').length),
    },
    ark: {
      count: of('cathie-wood').map((q) => held(q).length), reaction: reactionStats(grouped, ['cathie-wood'], periods, price),
      tsla: of('cathie-wood').map((q, i) => ({ shares: sharesOf(q, 'TSLA'), price: Math.round(price(periods[i], 'TSLA')), weight: r1(weights(q).get('TSLA')) })),
    },
    reaction: reactionStats(grouped, panel, periods, price),
    institutions: INSTITUTIONS.map((id) => {
      const rows = held(grouped.get(id).get(last)).sort((a, b) => b.valueUsd - a.valueUsd);
      // 종목이 아주 많은 곳은 상위 종목만 저장한다 (스위스 중앙은행 150종목). 그때는 공시 표지의 종목 수·총액을 쓰고 회전율은 내지 않는다
      const f = filings.find((x) => x.guru_id === id && x.period_of_report === last && x.amendment_type !== 'NEW HOLDINGS');
      const partial = Boolean(f) && total(rows) < f.total_value_usd * 0.98;
      const totalUsd = partial ? f.total_value_usd : total(rows);
      const w = (r) => (r.valueUsd / totalUsd) * 100;
      return { id, partial, count: partial ? f.entry_count : rows.length, totalUsd, top5: r1(rows.slice(0, 5).reduce((s, r) => s + w(r), 0)), first: [rows[0].ticker, r1(w(rows[0]))], turnover: partial ? null : r1(turnoverOf(grouped.get(id), periods)) };
    }),
    institutionsWith: Object.fromEntries(['SPCX', 'NVDA', 'AAPL', 'MSFT'].map((t) => [t, INSTITUTIONS.filter((id) => sharesOf(grouped.get(id).get(last), t) > 0)])),
    m7, m7Median: periods.map((p) => r1(median(panel.map((id) => m7Weight(id, p))))), m7Never: panel.filter((id) => periods.every((p) => m7Weight(id, p) === 0)),
    contested, filings: filingStats,
    price: { still: still.length, stillGurus: new Set(still.map((x) => x.id)).size, medianRange: Math.round(median(still.map((x) => x.range))), over50: still.filter((x) => x.range >= 50).length, berkshire: Object.fromEntries(['AXP', 'KO', 'OXY'].map((t) => [t, brk.map((q) => Math.round((q.stocks.get(t).valueUsd / q.stocks.get(t).shares) * 100) / 100)])) },
  };
}
