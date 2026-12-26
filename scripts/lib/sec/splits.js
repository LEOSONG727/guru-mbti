// ─────────────────────────────────────────────────────────────
// v21.2: 주식 분할·병합 보정
//
// 13F 의 주식 수는 '그 분기 말의 단위'다. 분기 사이에 4:1 분할이 있으면 한 주도 사지 않은 기관도
// 주식 수가 4배가 되어 '+300% 추가 매수'로 보인다 (예: 크라우드스트라이크 2026-07-02).
// CUSIP 이 바뀌는 병합도 마찬가지다 (예: 앰코 1:5, 2026-01-15).
//
// 비율은 주가로 짐작하지 않는다. 주가도 함께 움직이므로 1:8 병합이 1:13 으로 보이는 일이 실제로 있었다.
//   1) KNOWN_SPLITS: 회사 공시로 확인해 적어 둔 것 (Yahoo 에 없거나 틀리면 안 되는 것)
//   2) Yahoo 분할 기록: 주가가 크게 내렸거나 CUSIP 이 바뀐 종목만 조회
// 둘 다 없는데 분할처럼 보이면 고치지 않고 경고만 남긴다 (findSuspects).
// ─────────────────────────────────────────────────────────────
import { toYahooSymbol } from '../prices.js';

/** 회사 공시로 확인한 분할·병합. key: 새 CUSIP(대표), date: 새 단위로 거래를 시작한 날, ratio: [새 주식, 옛 주식] */
export const KNOWN_SPLITS = {
  G0593M107: [{ date: '2026-02-02', ratio: [1, 2] }], // 아스트라제네카: ADS(보통주 1/2) → 보통주 직상장
  '75120L209': [{ date: '2026-02-06', ratio: [1, 8] }], // 랠리바이오
  '904767803': [{ date: '2025-12-09', ratio: [8, 9] }], // 유니레버: 매그넘 아이스크림 분사에 맞춘 병합
  G0250X149: [{ date: '2026-01-15', ratio: [1, 5] }], // 앰코
  '438516205': [{ date: '2026-06-29', ratio: [1, 2] }], // 허니웰: 항공우주 분사와 함께
  '22788C105': [{ date: '2026-07-02', ratio: [4, 1] }], // 크라우드스트라이크
  '482480100': [{ date: '2026-06-12', ratio: [10, 1] }], // KLA
  '26614N201': [{ date: '2026-06-24', ratio: [1, 3] }], // 듀폰: 새 CUSIP 으로 바뀌며 병합 (회사 8-K)
  '11271J107': [{ date: '2025-10-10', ratio: [3, 2] }], // 브룩필드: OpenFIGI 티커(BAMAA)가 Yahoo 에 없다
};

const PRICE_DROP = 0.75; // 단가가 이보다 많이 내린 종목만 분할을 조회한다 (3:2 분할 = 0.67)
const SAME_EVENT_DAYS = 10;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

const unitPrice = (p) => (p?.shares > 0 && p?.value > 0 ? p.value / p.shares : null);
const median = (list) => {
  const s = [...list].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null;
};
const daysBetween = (a, b) => Math.abs(new Date(a) - new Date(b)) / 86400000;

/** 분자·분모를 약분한다. 분사 때의 가격 조정(1066:1000 같은 것)은 분할이 아니므로 null */
export function cleanRatio(numerator, denominator) {
  const n = Number(numerator);
  const d = Number(denominator);
  if (!Number.isInteger(n) || !Number.isInteger(d) || n <= 0 || d <= 0) return null;
  let [a, b] = [n, d];
  while (b) [a, b] = [b, a % b];
  const ratio = [n / a, d / a];
  if (ratio[0] === ratio[1] || Math.min(...ratio) > 10 || Math.max(...ratio) > 1000) return null;
  return ratio;
}

/** Yahoo chart 응답(events=split) → [{ date, ratio }] */
export function parseYahooSplits(json) {
  const events = json?.chart?.result?.[0]?.events?.splits || {};
  return Object.values(events)
    .map((e) => ({ date: Number.isFinite(e?.date) ? new Date(e.date * 1000).toISOString().slice(0, 10) : null, ratio: cleanRatio(e?.numerator, e?.denominator) }))
    .filter((e) => e.date && e.ratio)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** 이웃한 두 분기의 단가 비율: [{ guruId, key, cusip, from, to, priceRatio, shareRatio, renamed }] (현물만) */
export function priceSteps(snapshots) {
  const steps = [];
  for (const s of snapshots) {
    const kept = new Set(s.history.quarterRows.map((r) => r.key)); // 상위 N종목만 저장하는 기관은 저장하는 종목만 본다
    for (let i = 0; i + 1 < s.loaded.length; i += 1) {
      const older = new Map(s.loaded[i + 1].positions.map((p) => [p.key, p]));
      for (const p of s.loaded[i].positions) {
        const q = older.get(p.key);
        if (p.positionType !== 'STOCK' || !q || !kept.has(p.key)) continue;
        const [a, b] = [unitPrice(p), unitPrice(q)];
        if (!a || !b) continue;
        steps.push({ guruId: s.guru.id, key: p.key, cusip: p.cusip, from: s.loaded[i + 1].period, to: s.loaded[i].period, priceRatio: a / b, shareRatio: p.shares / q.shares, renamed: (p.renamedFrom || p.cusip) !== (q.renamedFrom || q.cusip) });
      }
    }
  }
  return steps;
}

/** 분할 기록을 조회할 티커. 분할은 단가가 내리고, 병합은 CUSIP 이 바뀐다 */
export function splitCandidates(steps, tickerOf) {
  const out = new Set();
  for (const s of steps) {
    const ticker = tickerOf(s.cusip);
    if (ticker && (s.renamed || s.priceRatio < PRICE_DROP)) out.add(ticker);
  }
  return [...out].sort();
}

/** Yahoo 에서 최근 2년 분할 기록을 읽는다. 실패한 티커는 failed 로 돌려준다 */
export async function fetchSplits(tickers, { fetchImpl, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), concurrency = 5, spacingMs = 150, timeoutMs = 10000 } = {}) {
  const splits = new Map();
  const failed = [];
  const queue = [...tickers];
  async function one(ticker) {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(toYahooSymbol(ticker))}?range=2y&interval=1mo&events=split`;
    const res = await fetchImpl(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(timeoutMs) });
    if (res?.status === 404) return []; // 상장폐지 등 Yahoo 에 없는 종목
    if (!res?.ok) throw new Error(`HTTP ${res?.status ?? 'ERR'}`);
    return parseYahooSplits(await res.json());
  }
  async function worker() {
    while (queue.length) {
      const ticker = queue.shift();
      try {
        splits.set(ticker, await one(ticker));
      } catch {
        await sleep(spacingMs * 5);
        try {
          splits.set(ticker, await one(ticker));
        } catch {
          failed.push(ticker);
        }
      }
      await sleep(spacingMs);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, worker));
  return { splits, failed };
}

/** CUSIP 하나에 적용할 분할 목록. 같은 사건이 양쪽에 있으면 확인해 둔 쪽을 쓴다 */
export function splitsForCusip(cusip, { tickerOf, yahoo, known = KNOWN_SPLITS }) {
  const mine = known[cusip] || [];
  const found = (yahoo.get(tickerOf(cusip)) || []).filter((y) => !mine.some((k) => daysBetween(k.date, y.date) <= SAME_EVENT_DAYS));
  return [...mine, ...found];
}

/**
 * 기록과 실제 단가가 크게 어긋나면(5배 이상) 적용하지 않는다. 티커가 다른 회사로 넘어간 경우 등.
 * 2배가 안 되는 비율(3:2 등)은 분사 때의 가격 조정일 수도 있어 더 좁게 본다: 아납티스바이오는 2026-04-20 분사가
 * Yahoo 에 3:2 로 적혀 있지만 주식 수는 그대로였다. 회사 공시로 확인한 것(KNOWN_SPLITS)은 이 검사를 넓게 한다.
 */
export function buildSplitTable(steps, opts) {
  const table = new Map();
  const rejected = [];
  const byCusip = new Map();
  for (const s of steps) {
    if (!byCusip.has(s.cusip)) byCusip.set(s.cusip, []);
    byCusip.get(s.cusip).push(s);
  }
  for (const [cusip, mine] of byCusip) {
    const ok = [];
    for (const sp of splitsForCusip(cusip, opts)) {
      const across = mine.filter((s) => s.from < sp.date && sp.date <= s.to);
      if (!across.length) continue;
      const factor = sp.ratio[0] / sp.ratio[1];
      const fit = median(across.map((s) => s.priceRatio)) * factor;
      const known = (opts.known || KNOWN_SPLITS)[cusip]?.includes(sp);
      const band = !known && factor > 0.5 && factor < 2 ? 1.6 : 5;
      if (fit > 1 / band && fit < band) ok.push({ ...sp, factor });
      else rejected.push({ cusip, ...sp, fit });
    }
    if (ok.length) table.set(cusip, ok);
  }
  return { table, rejected };
}

/** 예전 분기의 주식 수를 가장 최근 분기의 단위로 바꾼 새 배열. 평가액은 그대로 (loaded: 최신→과거) */
export function applySplits(loaded, table) {
  const latest = loaded[0]?.period;
  if (!latest || !table.size) return loaded;
  const newer = new Map(); // key → 바로 다음(더 최근) 분기의 환산된 주식 수
  return loaded.map((l) => {
    const positions = l.positions.map((p) => {
      const factor = (table.get(p.cusip) || []).filter((s) => l.period < s.date && s.date <= latest).reduce((f, s) => f * s.factor, 1);
      let shares = p.shares;
      if (factor !== 1) {
        shares = Math.max(1, Math.round(p.shares * factor));
        // 단수주(1주 미만)는 현금으로 받는다. 그 1주 차이를 매매로 보지 않는다
        const next = newer.get(p.key);
        if (next && Math.abs(next - shares) <= 1) shares = next;
      }
      return factor === 1 ? p : { ...p, shares, splitAdjusted: factor };
    });
    newer.clear();
    for (const p of positions) newer.set(p.key, p.shares);
    return { ...l, positions };
  });
}

/** 분할처럼 보이는데 기록이 없는 것 (보정 뒤의 steps 로 계산). 고치지 않고 사람이 보게 알린다 */
export function findSuspects(steps) {
  const groups = new Map();
  for (const s of steps) {
    const k = `${s.cusip}|${s.to}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(s);
  }
  const out = [];
  for (const list of groups.values()) {
    const { cusip, to } = list[0];
    const price = median(list.map((s) => s.priceRatio));
    const share = median(list.map((s) => s.shareRatio));
    const times = share >= 1 ? share : 1 / share;
    const n = Math.abs(times / 1.5 - 1) < 0.1 ? 1.5 : Math.round(times);
    const exact = list.filter((s) => Math.abs((share >= 1 ? s.shareRatio : 1 / s.shareRatio) / n - 1) < 0.03).length;
    const mirrored = price * share > 0.6 && price * share < 1.67; // 주식 수와 단가가 서로 반대로 같은 배수만큼 움직임
    if (n >= 1.5 && mirrored && (list.some((s) => s.renamed) || (list.length >= 3 && exact >= 3))) out.push({ cusip, period: to, holders: list.length, shareRatio: share, priceRatio: price });
  }
  return out;
}
