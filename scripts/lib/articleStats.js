// ─────────────────────────────────────────────────────────────
// v28 읽을거리에 쓴 숫자 계산 (순수 함수)
//   글마다 '어떻게 계산했나'를 적어 두고, 같은 자료로 다시 돌려 볼 수 있게 계산을 코드로 남긴다.
//   실행: node scripts/article_stats.js  → docs/articles/<분기>.json
//   글의 표는 tests/v28_articles.test.jsx 가 이 결과와 대조한다.
// ─────────────────────────────────────────────────────────────
import { isBroadQuantOrIndex } from '../../src/data/guruStyles.js';
import { groupRows, periodsOf } from './history.js';
import { buildMoreStats } from './articleStatsMore.js';

const r1 = (n) => Math.round(n * 10) / 10;
export const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null;
};
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const change = (series) => (series[series.length - 1] / series[0] - 1) * 100;
/** 고점에서 가장 많이 떨어진 폭 (%) */
export function maxDrop(series) {
  let peak = series[0];
  let low = 0;
  for (const x of series) {
    peak = Math.max(peak, x);
    low = Math.min(low, x / peak - 1);
  }
  return low * 100;
}
/** 순위 상관 (-1 ~ 1) */
export function rankCorrelation(xs, ys) {
  const rank = (a) => {
    const order = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]);
    const out = [];
    order.forEach(([, i], k) => (out[i] = k));
    return out;
  };
  const [a, b] = [rank(xs), rank(ys)];
  const n = xs.length;
  return 1 - (6 * a.reduce((s, x, i) => s + (x - b[i]) ** 2, 0)) / (n * (n * n - 1));
}

const held = (q) => [...(q?.stocks.values() || [])].filter((r) => r.shares > 0);
const total = (q) => held(q).reduce((s, r) => s + r.valueUsd, 0);
const weights = (q) => {
  const t = total(q);
  return new Map(held(q).map((r) => [r.ticker, (r.valueUsd / t) * 100]));
};
const topShare = (q, n) => [...weights(q).values()].sort((a, b) => b - a).slice(0, n).reduce((s, x) => s + x, 0);
const byCode = (q, code) => [...(q?.stocks.values() || [])].filter((r) => r.changeCode === code);

/** 그 분기 말의 주가: 여러 기관이 신고한 평가액 ÷ 주식 수의 가운데 값 */
export function impliedPrices(grouped) {
  const all = {};
  for (const byPeriod of grouped.values()) {
    for (const [p, q] of byPeriod) for (const r of held(q)) if (r.shares > 100) ((all[p] ||= {})[r.ticker] ||= []).push(r.valueUsd / r.shares);
  }
  return (p, t) => (all[p]?.[t] ? median(all[p][t]) : null);
}

export function copyStats(tm, grouped) {
  const rows = Object.entries(tm.gurus).map(([id, g]) => {
    const periods = periodsOf(grouped.get(id)).slice(1);
    const turnover = periods.slice(1).map((p, i) => {
      const [a, b] = [weights(grouped.get(id).get(periods[i])), weights(grouped.get(id).get(p))];
      return [...new Set([...a.keys(), ...b.keys()])].reduce((s, t) => s + Math.abs((a.get(t) || 0) - (b.get(t) || 0)), 0) / 2;
    });
    // 집중도: 이 계산에 쓰인 다섯 분기 (작년 9월 말 ~ 올해 9월 말 보유분) 평균. v31: 마지막 분기도 공시 뒤 한 달 남짓 들고 있었다
    const top5 = mean(periods.map((p) => topShare(grouped.get(id).get(p), 5)));
    return { id, filed: change(g.filed), instant: change(g.instant), drop: maxDrop(g.filed), turnover: mean(turnover), top5 };
  });
  const spy = change(tm.spy);
  const qqq = change(tm.qqq);
  const gap = (x) => x.filed - x.instant;
  const byTurn = [...rows].sort((a, b) => a.turnover - b.turnover);
  const third = (a, b) => ({ n: b - a, from: r1(byTurn[a].turnover), to: r1(byTurn[b - 1].turnover), gap: r1(median(byTurn.slice(a, b).map((x) => Math.abs(gap(x))))) });
  const bucket = (list) => ({ n: list.length, median: r1(median(list.map((x) => x.filed))), best: r1(Math.max(...list.map((x) => x.filed))), worst: r1(Math.min(...list.map((x) => x.filed))), drop: r1(median(list.map((x) => x.drop))) });
  return {
    from: tm.dates[0], to: tm.dates[tm.dates.length - 1], n: rows.length, spy: r1(spy), qqq: r1(qqq), spyDrop: r1(maxDrop(tm.spy)),
    median: r1(median(rows.map((x) => x.filed))), medianInstant: r1(median(rows.map((x) => x.instant))),
    beatSpy: rows.filter((x) => x.filed > spy).length, beatQqq: rows.filter((x) => x.filed > qqq).length, negative: rows.filter((x) => x.filed < 0).length,
    late: { median: r1(median(rows.map(gap))), worse: rows.filter((x) => gap(x) < 0).length, better: rows.filter((x) => gap(x) > 0).length, corr: Math.round(rankCorrelation(rows.map((x) => x.turnover), rows.map((x) => Math.abs(gap(x)))) * 100) / 100, groups: [third(0, 12), third(12, 23), third(23, rows.length)] },
    concentration: { over60: bucket(rows.filter((x) => x.top5 >= 60)), mid: bucket(rows.filter((x) => x.top5 >= 40 && x.top5 < 60)), under40: bucket(rows.filter((x) => x.top5 < 40)) },
    gurus: Object.fromEntries(rows.sort((a, b) => b.filed - a.filed).map((x) => [x.id, { filed: r1(x.filed), instant: r1(x.instant), drop: r1(x.drop), turnover: r1(x.turnover), top5: r1(x.top5) }])),
  };
}

/** 가장 많이 산(판) 10종목의 '공시가 모두 나온 뒤 첫 분기 말 → 그다음 분기 말' 수익률 */
export function crowdStats(index, grouped, periods) {
  const price = impliedPrices(grouped);
  const ret = (t, a, b) => (price(a, t) && price(b, t) ? (price(b, t) / price(a, t) - 1) * 100 : null);
  return periods.slice(0, -2).flatMap((p, i) => {
    const q = index.quarters[p];
    if (!q?.bought.length) return [];
    const [a, b] = [periods[i + 1], periods[i + 2]];
    const list = (rows) => rows.slice(0, 10).map(([ticker, , n]) => ({ ticker, n, ret: ret(ticker, a, b) === null ? null : r1(ret(ticker, a, b)) }));
    const avg = (rows) => r1(mean(rows.slice(0, 10).map(([t]) => ret(t, a, b)).filter((x) => x !== null)));
    return [{ period: p, from: a, to: b, bought: list(q.bought), sold: list(q.sold), boughtAvg: avg(q.bought), soldAvg: avg(q.sold), spy: r1(ret('SPY', a, b)), both: q.bought.slice(0, 10).map(([t]) => t).filter((t) => q.sold.slice(0, 10).some(([s]) => s === t)) }];
  });
}

/** 신규 매수가 몇 분기나 남아 있나 (끊기지 않고 계속 보유한 것만) */
export function lifespanStats(grouped, gurusById, periods) {
  const skip = new Set(['ken-fisher', 'joel-greenblatt', 'ray-dalio']); // 종목이 수백~수천 개인 분산형
  const ids = [...grouped.keys()].filter((id) => gurusById[id]?.category === 'guru' && !isBroadQuantOrIndex(gurusById[id]) && !skip.has(id) && periods.every((p) => grouped.get(id).has(p)));
  const life = [1, 2, 3, 4].map((k) => ({ quarters: k, kept: 0, n: 0 }));
  const size = { big: [0, 0], mid: [0, 0], small: [0, 0] };
  const perGuru = {};
  for (const id of ids) {
    const q = periods.map((p) => grouped.get(id).get(p));
    const has = q.map((x) => new Set(held(x).map((r) => r.ticker)));
    for (let i = 1; i < periods.length - 1; i += 1) {
      const w = weights(q[i]);
      for (const r of byCode(q[i], 'NEW')) {
        const kept1 = has[i + 1].has(r.ticker);
        const s = size[w.get(r.ticker) >= 1 ? 'big' : w.get(r.ticker) >= 0.1 ? 'mid' : 'small'];
        s[0] += kept1 ? 1 : 0;
        s[1] += 1;
        const g = (perGuru[id] ||= [0, 0]);
        g[0] += kept1 ? 0 : 1;
        g[1] += 1;
        for (const l of life) {
          if (i + l.quarters >= periods.length) continue;
          l.n += 1;
          if (Array.from({ length: l.quarters }, (_, k) => has[i + 1 + k].has(r.ticker)).every(Boolean)) l.kept += 1;
        }
      }
    }
  }
  const pct = ([a, b]) => ({ n: b, pct: Math.round((a / b) * 100) });
  return {
    panel: ids.length,
    life: life.map((l) => ({ ...l, pct: Math.round((l.kept / l.n) * 100) })),
    size: { big: pct(size.big), mid: pct(size.mid), small: pct(size.small) },
    soldNext: Object.fromEntries(Object.entries(perGuru).filter(([, [, n]]) => n >= 10).map(([id, x]) => [id, pct(x)]).sort((a, b) => b[1].pct - a[1].pct)),
  };
}

export function fundStats(byPeriod, periods, tickers = []) {
  return periods.map((p) => {
    const q = byPeriod.get(p);
    const adds = byCode(q, 'ADD').filter((r) => r.pct > 0);
    const w = weights(q);
    return {
      period: p, count: held(q).length, totalUsd: total(q), top10: r1(topShare(q, 10)),
      add: byCode(q, 'ADD').length, reduce: byCode(q, 'REDUCE').length, isNew: byCode(q, 'NEW').length, sold: byCode(q, 'SOLD').length,
      addMedian: adds.length ? r1(median(adds.map((r) => r.pct))) : null, small: adds.filter((r) => r.pct <= 5).length,
      tickers: Object.fromEntries(tickers.map((t) => [t, { shares: q.stocks.get(t)?.shares || 0, weight: r1(w.get(t) || 0) }])),
    };
  });
}

/**
 * 분사로 생긴 회사: '신규'로 잡힌 기관 가운데 직전 분기에 모회사 주주였던 곳(heldParent)과,
 * 새 회사 주식이 받을 수 있는 최대치를 넘지 않는 곳(received).
 * ratio 는 모회사 1주당 받는 새 회사 주식 (모회사 주식 수는 병합을 보정한 단위라, 분사 뒤 1:2 로 합친 허니웰은 발표 비율의 두 배, 1:3 으로 합친 듀폰은 세 배)
 */
export function spinoffStats(grouped, periods, pairs) {
  return pairs.map(([child, parent, ratio]) => {
    const i = periods.findIndex((p) => [...grouped.values()].some((b) => held(b.get(p)).some((r) => r.ticker === child)));
    const ids = [...grouped].filter(([, b]) => byCode(b.get(periods[i]), 'NEW').some((r) => r.ticker === child)).map(([id]) => id);
    const shares = (id, p, t) => grouped.get(id).get(p)?.stocks.get(t)?.shares || 0;
    const rows = ids.map((id) => {
      const max = Math.max(shares(id, periods[i - 1], parent), shares(id, periods[i], parent)) * ratio;
      return { id, shares: shares(id, periods[i], child), max: Math.round(max), parentBefore: shares(id, periods[i - 1], parent) };
    });
    return { child, parent, ratio, period: periods[i], marked: ids.length, heldParent: rows.filter((r) => r.parentBefore > 0).length, received: rows.filter((r) => r.shares <= r.max * 1.001).length, rows };
  });
}

export function buildArticleStats({ rows, gurus, filings, tm, index }) {
  const gurusById = Object.fromEntries(gurus.map((g) => [g.id, { id: g.id, category: g.category || 'guru' }]));
  const grouped = groupRows(rows, { events: false }); // 발행한 글의 숫자는 공시를 비교한 값 그대로 다시 나와야 한다
  const periods = [...new Set([...grouped.values()].flatMap((b) => periodsOf(b)))].filter((p) => p >= '2025-06-30').sort().slice(0, 6);
  const last = periods[periods.length - 1];
  const optionIds = ['citadel', 'millennium', 'point72', 'two-sigma', 'renaissance'];
  const burry = grouped.get('michael-burry').get('2025-09-30');
  return {
    periods,
    copy: copyStats(tm, grouped),
    crowd: crowdStats(index, grouped, periods),
    lifespan: lifespanStats(grouped, gurusById, periods),
    nps: fundStats(grouped.get('nps'), periods, ['NVDA', 'AAPL', 'MSFT', 'IVV', 'PBUS']),
    kic: fundStats(grouped.get('kic'), periods, ['NVDA', 'AAPL', 'MSFT', 'IVV']),
    berkshire: fundStats(grouped.get('warren-buffett'), periods, ['AAPL', 'AXP', 'KO', 'BAC', 'GOOGL', 'GOOG', 'CVX', 'OXY', 'DAL', 'AMZN', 'V', 'MA', 'UNH']),
    options: optionIds.map((id) => {
      const f = filings.find((x) => x.guru_id === id && x.period_of_report === last);
      const g = gurus.find((x) => x.id === id);
      return { id, lines: f.entry_count, reportedUsd: f.total_value_usd, stockUsd: g.portfolio_value_usd, stockPct: Math.round((g.portfolio_value_usd / f.total_value_usd) * 100), stockCount: g.holdings_count };
    }),
    burry: { stockUsd: total(burry), options: burry.options.map((r) => [r.ticker, r.positionType, r.shares, r.valueUsd]).sort((a, b) => b[3] - a[3]) },
    spinoffs: spinoffStats(grouped, periods, [['FDXF', 'FDX', 1 / 2], ['HONA', 'HON', 1], ['Q', 'DD', 3 / 2], ['SOLS', 'HON', 1 / 2], ['VSNT', 'CMCSA', 1 / 25]]),
    more: buildMoreStats({ grouped, gurusById, filings, periods, price: impliedPrices(grouped) }), // v30: 11~20편
  };
}
