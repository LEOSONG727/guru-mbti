// ─────────────────────────────────────────────────────────────
// v23 따라사기 타임머신 데이터 만들기 (순수 로직 + 주입 가능한 fetch)
//
//   질문: "거장의 13F 를 1년 전부터 그대로 따라 샀다면?"
//   * 실제 과거 분기 보유 내역(guru_quarterly_holdings)과 일별 수정 종가(배당·분할 반영)로 계산한다.
//     지금 보유 종목에 지난 1년 수익률을 곱하는 방식이 아니라서, 나중에 산 종목이 과거 수익에 섞이지 않는다.
//   * filed   : 공시가 나온 다음 거래일 종가에 그 공시대로 갈아탄다 (실제로 따라 할 수 있는 방법)
//   * instant : 분기 마지막 거래일 종가에 바로 갈아탄다 (공시 전이라 불가능 — 늦은 공시의 대가를 재는 비교용)
//   * 비중은 13F 평가액 비중, 갈아탄 뒤에는 다음 공시까지 그대로 들고 간다. 세금·수수료·환율은 넣지 않는다.
//   * 나중에 추가 공시(13F-HR/A NEW HOLDINGS)로 드러난 종목은 그 추가 공시일부터만 산다 (공개 전 정보를 쓰지 않게).
//   * 가격을 못 구한 종목은 빼고 나머지 비중을 100%로 맞춘다. 빠진 비중이 크면(coverage) 그 거장은 싣지 않는다.
// ─────────────────────────────────────────────────────────────
import { normalizeTicker } from '../../src/data/koreanStockMeta.js';
import { isValidStockTicker, toYahooSymbol } from './prices.js';
import { filingDeadline } from '../../src/lib/season.js';

export const TM_VERSION = 1;
export const MIN_COVERAGE = 70;
export const CUM_WEIGHT_TARGET = 90; // 비중 합이 이만큼 되면 아주 작은 종목은 넣지 않는다 (국민연금 500여 종목)
export const MAX_NAMES = 700; // v31: 150 이면 그린블라트(1,170종목)는 절반만 담고도 '77% 반영'으로 적혔다
export const BIG_MISSING = 3; // 이 비중(%)이 넘는데 가격이 없으면 로그에 적는다
export const MAX_OPTION_SHARE = 50; // 옵션이 보고액의 절반을 넘는 분기가 있으면 주식만 따라 사는 계산이 그 기관을 대표하지 못한다
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const r2 = (n) => Math.round(n * 100) / 100;
const r1 = (n) => Math.round(n * 10) / 10;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** DB 행 → { guruId: { period: [{ ticker, weight, price }] } } (현물·보유 중, 비중 큰 순) */
export function groupHoldings(rows) {
  const out = {};
  for (const r of rows || []) {
    if ((r.position_type || 'STOCK') !== 'STOCK' || !(Number(r.shares) > 0) || !(Number(r.weight) > 0)) continue;
    const ticker = normalizeTicker(r.ticker);
    const list = ((out[r.guru_id] ||= {})[r.period_of_report] ||= []);
    const same = list.find((x) => x.ticker === ticker);
    const price = Number(r.value_usd) / Number(r.shares);
    if (same) {
      same.weight += Number(r.weight);
      same.value += Number(r.value_usd) || 0;
    } else list.push({ ticker, weight: Number(r.weight), value: Number(r.value_usd) || 0, price: Number.isFinite(price) ? price : null });
  }
  for (const periods of Object.values(out)) {
    for (const p of Object.keys(periods)) {
      const sorted = periods[p].sort((a, b) => b.weight - a.weight);
      const total = sorted.reduce((s, x) => s + x.weight, 0);
      let cum = 0;
      const kept = [];
      for (const x of sorted) {
        if (kept.length >= MAX_NAMES || (kept.length >= 30 && cum >= (total * CUM_WEIGHT_TARGET) / 100)) break;
        kept.push(x);
        cum += x.weight;
      }
      periods[p] = { rows: kept, total };
    }
  }
  return out;
}

/** 콜·풋 옵션이 보고액의 절반을 넘은 분기가 있는 기관 */
export function optionHeavy(rows) {
  const sums = new Map();
  for (const r of rows || []) {
    const key = `${r.guru_id}|${r.period_of_report}`;
    const cur = sums.get(key) || { id: r.guru_id, opt: 0, all: 0 };
    const v = Number(r.value_usd) || 0;
    cur.all += v;
    if ((r.position_type || 'STOCK') !== 'STOCK') cur.opt += v;
    sums.set(key, cur);
  }
  return new Set([...sums.values()].filter((x) => x.all > 0 && (x.opt / x.all) * 100 > MAX_OPTION_SHARE).map((x) => x.id));
}

export function tickersOf(grouped) {
  const set = new Set();
  for (const periods of Object.values(grouped)) for (const { rows } of Object.values(periods)) for (const x of rows) if (isValidStockTicker(x.ticker)) set.add(x.ticker);
  return [...set].sort();
}

/** Yahoo v8 chart(1d) → { dates: ['2025-12-24', …], close: [분할 반영], adj: [배당·분할 반영] } */
export function parseDaily(payload) {
  const res = payload?.chart?.result?.[0];
  const ts = res?.timestamp;
  if (!Array.isArray(ts) || !ts.length) return null;
  const close = res.indicators?.quote?.[0]?.close || [];
  const adj = res.indicators?.adjclose?.[0]?.adjclose || close;
  const off = Number(res.meta?.gmtoffset) || 0;
  const out = { dates: [], close: [], adj: [] };
  for (let i = 0; i < ts.length; i += 1) {
    const c = Number(close[i]);
    const a = Number(adj[i]);
    if (!(c > 0) || !(a > 0)) continue;
    const d = new Date((ts[i] + off) * 1000).toISOString().slice(0, 10);
    if (out.dates[out.dates.length - 1] === d) {
      out.close[out.close.length - 1] = c;
      out.adj[out.adj.length - 1] = a;
    } else {
      out.dates.push(d);
      out.close.push(c);
      out.adj.push(a);
    }
  }
  return out.dates.length > 1 ? out : null;
}

/** 날짜 → 그날(또는 그 전 마지막 거래일)의 위치. 상장 전이면 -1 */
export function indexOnOrBefore(dates, day) {
  let lo = 0;
  let hi = dates.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (dates[mid] <= day) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans;
}

/**
 * 13F 에 적힌 단가와 받아 온 종가가 맞는지. 분할은 배수로 어긋나므로 정수배(또는 그 역수)는 허용한다.
 * 티커가 다른 회사로 바뀌었거나 잘못 이어진 종목을 걸러낸다.
 */
const SPLITS = [1, 1.5, 2, 3, 4, 5, 6, 7, 8, 10, 15, 20, 25, 30, 40, 50];
export function priceMatches(reported, close) {
  if (!(reported > 0) || !(close > 0)) return true; // 비교할 값이 없으면 통과
  const ratio = reported / close;
  return SPLITS.some((k) => {
    const tol = k === 1 ? 0.08 : 0.04;
    return Math.abs(ratio / k - 1) <= tol || Math.abs(1 / ratio / k - 1) <= tol;
  });
}

/**
 * 한 거장의 갈아타기 일정 + 비중으로 매일 가치를 굴린다.
 * @param steps [{ at: calendar 위치, weights: [[ticker, w]] }] — 첫 항목은 at <= 0
 * @returns number[] calendar 길이와 같은 가치 (시작 100)
 */
export function simulate(steps, calendar, quotes) {
  const value = new Array(calendar.length);
  const at = (t, i) => {
    const q = quotes.get(t);
    const k = indexOnOrBefore(q.dates, calendar[i]);
    return k < 0 ? null : q.adj[k];
  };
  let v = 100;
  let pos = []; // [ticker, 주식 수]
  let s = 0;
  const rebalance = (i) => {
    let step = null;
    while (s < steps.length && steps[s].at <= i) step = steps[s++];
    if (!step) return;
    const usable = step.weights.filter(([t]) => at(t, i) > 0);
    const sum = usable.reduce((x, [, w]) => x + w, 0);
    if (!(sum > 0)) return;
    pos = usable.map(([t, w]) => [t, (v * (w / sum)) / at(t, i)]);
  };
  for (let i = 0; i < calendar.length; i += 1) {
    if (pos.length) v = pos.reduce((x, [t, n]) => x + n * at(t, i), 0);
    rebalance(i);
    value[i] = v;
  }
  return value;
}

/**
 * 추가 공시로 늦게 드러난 종목. DB 는 원본과 추가분을 한 분기로 합쳐 두므로 금액으로 되짚는다.
 * @param extra { filed, value, count } 추가 공시의 제출일·합계 금액·줄 수
 * @returns Set(ticker) | null — 한 줄짜리이고 금액이 같은 종목이 하나일 때만 알 수 있다
 */
export function lateTickers(rows, extra) {
  if (extra.count !== 1) return null;
  const hit = rows.filter((x) => x.value > 0 && x.value === extra.value);
  return hit.length === 1 ? new Set([hit[0].ticker]) : null;
}

/** 시행 순서대로 놓고, 더 새 분기로 갈아탄 뒤에 온 옛 분기 공시와 같은 날 덮이는 공시는 버린다 */
export function orderSteps(list) {
  let newest = '';
  return list
    .filter((x) => x.at !== Infinity)
    .sort((a, b) => a.at - b.at || a.period.localeCompare(b.period))
    .filter((x) => {
      if (x.period < newest) return false;
      newest = x.period;
      return true;
    })
    .filter((x, i, all) => all[i + 1]?.at !== x.at);
}

/** 매주 마지막 거래일 + 첫날 + 마지막 날 */
export function weeklyIndexes(calendar) {
  const out = [0];
  for (let i = 1; i < calendar.length; i += 1) {
    const next = calendar[i + 1];
    const wk = (d) => Math.floor((Date.parse(`${d}T00:00:00Z`) / 86400000 + 3) / 7);
    if (!next || wk(next) !== wk(calendar[i])) out.push(i);
  }
  return [...new Set(out)];
}

/** Map(ticker → Map(period → 신고 단가 ÷ 종가 의 가운데 값)) */
export function priceRatios(holdings, quotes) {
  const all = new Map();
  for (const periods of Object.values(holdings)) {
    for (const [period, { rows }] of Object.entries(periods)) {
      for (const x of rows) {
        const q = quotes.get(x.ticker);
        const k = q ? indexOnOrBefore(q.dates, period) : -1;
        if (k < 0 || !(x.price > 0) || !(q.close[k] > 0)) continue;
        if (!all.has(x.ticker)) all.set(x.ticker, new Map());
        const m = all.get(x.ticker);
        if (!m.has(period)) m.set(period, []);
        m.get(period).push(x.price / q.close[k]);
      }
    }
  }
  for (const m of all.values()) {
    for (const [p, list] of m) {
      list.sort((a, b) => a - b);
      m.set(p, list[list.length >> 1]);
    }
  }
  return all;
}

/** 야후가 옛 종가를 고쳐 둔 종목(분사·합병)인가. 티커가 다른 회사로 이어진 것이면 배수가 분기마다 제멋대로다 */
export function adjustedHistory(byPeriod, period, ratio) {
  const mine = byPeriod?.get(period);
  if (!mine || Math.abs(ratio / mine - 1) > 0.05 || ratio > 10 || ratio < 0.1) return false; // 이 신고만 다른 곳과 다르면 신고 실수
  return [...byPeriod].some(([p, r]) => p !== period && (Math.abs(r - 1) < 0.05 || Math.abs(r / mine - 1) < 0.02));
}

/**
 * @param holdings  groupHoldings() 결과
 * @param filings   { guruId: { period: 'YYYY-MM-DD' } } 첫 공시일 (없으면 13F 마감일로 본다)
 * @param extras    { guruId: { period: { filed, value, count } } } 처음 공시보다 늦게 나온 추가 공시
 * @param quotes    Map(ticker → parseDaily 결과), SPY·QQQ 포함
 */
export function buildTimeMachine({ holdings, filings = {}, extras = {}, quotes, gurus, now = new Date() }) {
  const spy = quotes.get('SPY');
  const qqq = quotes.get('QQQ');
  if (!spy || !qqq) throw new Error('SPY·QQQ 가격이 없습니다');
  const last = spy.dates[spy.dates.length - 1];
  const yearAgo = `${Number(last.slice(0, 4)) - 1}${last.slice(4)}`;
  const start = Math.max(0, indexOnOrBefore(spy.dates, yearAgo));
  const calendar = spy.dates.slice(start);
  const weekly = weeklyIndexes(calendar);
  const rebase = (arr) => weekly.map((i) => r2((arr[i] / arr[0]) * 100));
  const bench = (q) => rebase(calendar.map((d) => q.adj[indexOnOrBefore(q.dates, d)]));

  // v31: 종목마다 '신고 단가 ÷ 야후 종가'의 분기별 가운데 값. 분사한 회사(페덱스·허니웰)는 야후가 옛 종가를 통째로 깎아 두므로
  //   단가가 어긋나도 티커는 맞다. 다른 분기에는 맞거나, 어긋난 배수가 분기마다 같으면 같은 회사로 본다
  const ratios = priceRatios(holdings, quotes);
  const out = {};
  const skipped = [];
  const missing = []; // v31: 비중이 큰데 가격이 없어 빠진 종목 (로그로 남긴다)
  const audit = {}; // 분기 말마다의 가치 (로그로 남겨 검산한다. 파일에는 넣지 않는다)
  for (const [guruId, periods] of Object.entries(holdings)) {
    if (gurus && !gurus.has(guruId)) continue;
    const steps = { filed: [], instant: [] };
    let coverage = 100;
    const log = [];
    for (const period of Object.keys(periods).sort()) {
      const { rows, total } = periods[period];
      const usable = rows.filter((x) => {
        const q = quotes.get(x.ticker);
        const k = q ? indexOnOrBefore(q.dates, period) : -1;
        const ok = k >= 0 && (priceMatches(x.price, q.close[k]) || adjustedHistory(ratios.get(x.ticker), period, x.price / q.close[k]));
        // 단가가 맞지 않으면 다른 회사의 티커일 수 있으므로 작은 종목도 적는다
        if (!ok && x.weight >= (k < 0 ? BIG_MISSING : 0.05)) missing.push({ guruId, period, ticker: x.ticker, weight: x.weight, why: k < 0 ? '가격 없음' : `단가 ${r2(x.price)} ≠ 종가 ${r2(q.close[k])}` });
        return ok;
      });
      const cov = total > 0 ? (usable.reduce((s, x) => s + x.weight, 0) / total) * 100 : 0;
      const weights = usable.map((x) => [x.ticker, x.weight]);
      const extra = extras[guruId]?.[period];
      const late = extra ? lateTickers(rows, extra) : null;
      // 무엇이 늦게 나왔는지 못 가리면 그 분기 전체를 추가 공시일에 안 것으로 본다
      const filedOn = extra && !late ? extra.filed : filings[guruId]?.[period] || filingDeadline(period);
      // 공시 다음 거래일 · 분기 마지막 거래일
      const tradeAt = (day) => {
        const k = calendar.findIndex((d) => d > day);
        return day < calendar[0] ? -1 : k < 0 ? Infinity : k;
      };
      const instAt = indexOnOrBefore(calendar, period);
      steps.filed.push({ at: tradeAt(filedOn), weights: late ? weights.filter(([t]) => !late.has(t)) : weights, cov, period, filedOn });
      if (late) steps.filed.push({ at: tradeAt(extra.filed), weights, cov, period, filedOn: extra.filed });
      steps.instant.push({ at: instAt, weights, cov, period });
    }
    // 시작일에 이미 알 수 있던 마지막 공시부터 쓴다
    const clean = (list) => {
      const inRange = orderSteps(list);
      const firsts = inRange.filter((x) => x.at <= 0);
      return firsts.length ? [firsts[firsts.length - 1], ...inRange.filter((x) => x.at > 0)] : [];
    };
    const filed = clean(steps.filed);
    const instant = clean(steps.instant);
    // 공시를 멈춘 곳(마지막 공시가 7개월 넘게 지난 곳)은 "따라 사기"가 성립하지 않는다
    const lastFiled = filed[filed.length - 1];
    const stale = !lastFiled || (Date.parse(last) - Date.parse(lastFiled.period)) / 86400000 > 230;
    if (!filed.length || !instant.length || stale) {
      skipped.push([guruId, stale ? 'stale' : 'no-history']);
      continue;
    }
    coverage = Math.min(...filed.map((x) => x.cov), ...instant.map((x) => x.cov));
    if (coverage < MIN_COVERAGE) {
      skipped.push([guruId, `coverage ${r1(coverage)}`]);
      continue;
    }
    for (const x of filed) log.push({ period: x.period, filed: x.filedOn, traded: calendar[Math.max(0, x.at)] });
    const daily = { filed: simulate(filed, calendar, quotes), instant: simulate(instant, calendar, quotes) };
    audit[guruId] = instant.filter((x) => x.at > 0).map((x) => [x.period, r2(daily.filed[x.at]), r2(daily.instant[x.at])]);
    out[guruId] = {
      filed: rebase(daily.filed),
      instant: rebase(daily.instant),
      coverage: Math.round(coverage),
      steps: log,
    };
  }
  return {
    payload: { version: TM_VERSION, updatedAt: now.toISOString(), source: 'sec-13f + yahoo-finance-v8', dates: weekly.map((i) => calendar[i]), spy: bench(spy), qqq: bench(qqq), gurus: out },
    skipped,
    audit,
    missing,
  };
}

export async function fetchDaily(ticker, { fetchImpl = globalThis.fetch, timeoutMs = 15000 } = {}) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(toYahooSymbol(ticker))}?range=2y&interval=1d&events=div%2Csplits`;
  const res = await fetchImpl(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(timeoutMs) });
  if (!res?.ok) {
    const err = new Error(`HTTP ${res?.status ?? 'ERR'}`);
    err.status = res?.status ?? 0;
    throw err;
  }
  return parseDaily(await res.json());
}

/** 여러 종목을 천천히(기본 초당 8건) 받는다. 못 받은 종목은 건너뛴다 */
export async function fetchQuotes(tickers, { fetchImpl = globalThis.fetch, spacingMs = 125, retries = 2, logger = console } = {}) {
  const quotes = new Map();
  const failed = [];
  const startedAt = Date.now();
  await Promise.all(
    tickers.map(async (t, i) => {
      await sleep(i * spacingMs);
      for (let k = 0; k <= retries; k += 1) {
        try {
          const q = await fetchDaily(t, { fetchImpl });
          if (q) quotes.set(t, q);
          else failed.push(t);
          return;
        } catch (err) {
          const again = err.status === 429 || err.status >= 500 || err.status === undefined || err.status === 0;
          if (k < retries && again) await sleep(1500 * (k + 1));
          else {
            failed.push(t);
            return;
          }
        }
      }
    }),
  );
  logger.log?.(`[timemachine] 가격 ${quotes.size}/${tickers.length}종목 (${Math.round((Date.now() - startedAt) / 1000)}초), 실패 ${failed.length}: ${failed.slice(0, 40).join(', ')}`);
  return quotes;
}
