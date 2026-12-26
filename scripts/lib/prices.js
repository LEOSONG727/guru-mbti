// ─────────────────────────────────────────────────────────────
// Yahoo Finance v8 chart price pipeline (순수 로직 + 동시성 제어)
// ─────────────────────────────────────────────────────────────
import { KOREAN_STOCK_META, normalizeTicker } from '../../src/data/koreanStockMeta.js';
import { expandCompactSnapshot } from '../../src/lib/datasetCore.js';
import { isUnmappedCusip } from '../../src/lib/krFormat.js';
import { readJsonIfExists } from './jsonFile.js';

export const BENCHMARKS = ['SPY', 'QQQ'];
/** v25: 이번에 새로 받은 비율이 이보다 낮으면 저장하지 않는다 */
export const MIN_FRESH_RATIO = 0.7;
// v27: 종목 페이지(약 500쪽)가 모두 주가를 보여 줄 수 있게 넓혔다 (전에는 300·350)
export const PRICE_RANKED = 520;
export const PRICE_CAP = 600;
export const SNAPSHOT_URL = 'https://13farcade.com/data/snapshot.json';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

const round = (n, d) => {
  const f = 10 ** d;
  return Math.round(n * f) / f;
};
const roundPrice = (n) => (n >= 1 ? round(n, 2) : round(n, 4));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** 캐노니컬 티커('BRK.B') → Yahoo Finance URL 심볼('BRK-B') */
export function toYahooSymbol(ticker) {
  return String(ticker || '')
    .trim()
    .toUpperCase()
    .replace(/[./]/g, '-');
}

/** 13F 스냅샷의 티커 중 Yahoo 조회가 가능한 미국 상장 주식·ETF 티커만 선별 */
export function isValidStockTicker(ticker) {
  const t = normalizeTicker(ticker);
  if (!t || isUnmappedCusip(t)) return false;
  if (/\.WS$/.test(t) || /^CREST\d+$/.test(t)) return false;
  return /^[A-Z]{1,5}(\.[A-Z]{1,2})?$/.test(t);
}

/**
 * Yahoo Finance v8 chart 응답 JSON → { p, p1y, r1y, d1, s? } (s = 지난 1년의 분할·병합 [[날짜, 비율]])
 * @returns {{ p: number, p1y: number|null, r1y: number|null, d1: number|null } | null}
 */
export function parseYahooChart(payload) {
  const result = payload?.chart?.result?.[0];
  if (!result || payload?.chart?.error) return null;

  const meta = result.meta || {};
  const closes = result?.indicators?.quote?.[0]?.close || [];
  const validCloses = closes.filter((v) => typeof v === 'number' && Number.isFinite(v) && v > 0);

  let rawP = Number(meta.regularMarketPrice);
  if (!Number.isFinite(rawP) || rawP <= 0) {
    rawP = validCloses.length ? validCloses[validCloses.length - 1] : NaN;
  }
  if (!Number.isFinite(rawP) || rawP <= 0) return null;

  let rawP1y = null;
  if (validCloses.length >= 2) {
    rawP1y = validCloses[0];
  } else if (Number.isFinite(Number(meta.chartPreviousClose)) && Number(meta.chartPreviousClose) > 0) {
    rawP1y = Number(meta.chartPreviousClose);
  } else if (validCloses.length === 1) {
    rawP1y = validCloses[0];
  }

  // v31: 상장한 지 1년이 안 된 종목에는 '1년 수익률'이 없다 (스페이스X 가 상장 뒤 수익률을 1Y 로 보여 주고 있었다)
  const first = Number(meta.firstTradeDate);
  const lastTime = Number(meta.regularMarketTime);
  if (first > 0 && lastTime > 0 && lastTime - first < 350 * 86400) rawP1y = null;

  const p = roundPrice(rawP);
  const p1y = rawP1y && rawP1y > 0 ? roundPrice(rawP1y) : null;
  const r1y = rawP1y && rawP1y > 0 ? round(((rawP - rawP1y) / rawP1y) * 100, 1) : null;

  const rawChg = meta.regularMarketChangePercent ?? meta.fulldayChangePercent;
  let d1 = null;
  if (rawChg !== null && rawChg !== undefined && rawChg !== '' && Number.isFinite(Number(rawChg))) {
    d1 = round(Number(rawChg), 2);
  } else if (Number.isFinite(Number(meta.previousClose)) && Number(meta.previousClose) > 0) {
    const prev = Number(meta.previousClose);
    d1 = round(((rawP - prev) / prev) * 100, 2);
  }

  const quote = { p, p1y, r1y, d1 };
  const splits = Object.values(result.events?.splits || {})
    .map((x) => [new Date(Number(x.date) * 1000).toISOString().slice(0, 10), Number(x.numerator) / Number(x.denominator)])
    .filter(([, r]) => Number.isFinite(r) && r > 0 && r !== 1)
    .sort((a, b) => a[0].localeCompare(b[0]));
  if (splits.length) quote.s = splits;
  // v31: 마지막으로 거래된 날. 파일에는 넣지 않으려고 열거되지 않는 속성으로 둔다 (JSON 에 안 나온다)
  const traded = Number(meta.regularMarketTime);
  if (traded > 0) Object.defineProperty(quote, 'traded', { value: traded * 1000 });
  return quote;
}

/** v31: 이 날수보다 오래 거래가 없거나 가격을 못 받은 종목은 '지금 주가'로 보여 주지 않는다 */
export const MAX_QUIET_DAYS = 7;
const DAY_MS = 86400000;

/**
 * 스냅샷(온라인 우선, 오프라인 시 로컬 파일/메타 사전 폴백) + koreanStockMeta.js 로 조회 티커 목록 생성
 */
export async function discoverTickers({
  fetchImpl = globalThis.fetch,
  snapshotUrl = SNAPSHOT_URL,
  localSnapshotPath = null,
  cap = PRICE_CAP,
  logger = console,
} = {}) {
  let snapPayload = null;
  if (typeof fetchImpl === 'function' && snapshotUrl) {
    try {
      const res = await fetchImpl(snapshotUrl, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(15000),
      });
      if (res && res.ok) {
        snapPayload = await res.json();
      } else {
        logger.warn?.(`[prices] snapshot HTTP ${res?.status} — 로컬/사전 폴백으로 진행`);
      }
    } catch (err) {
      logger.warn?.(`[prices] snapshot 조회 실패 (${err.message}) — 로컬/사전 폴백으로 진행`);
    }
  }

  if (!snapPayload && localSnapshotPath) {
    snapPayload = await readJsonIfExists(localSnapshotPath, { label: 'snapshot.json' });
  }

  const rankedSnapshot = [];
  if (snapPayload) {
    const expanded = expandCompactSnapshot(snapPayload);
    if (expanded?.holdings?.length) {
      const stats = new Map();
      for (const h of expanded.holdings) {
        if ((h.position_type || 'STOCK') !== 'STOCK') continue;
        const t = normalizeTicker(h.ticker);
        if (!isValidStockTicker(t)) continue;
        const w = Number(h.weight) || 0;
        const cur = stats.get(t) || { ticker: t, gurus: new Set(), weightSum: 0, maxWeight: 0 };
        if (w > 0) cur.gurus.add(h.guru_id);
        cur.weightSum += w;
        if (w > cur.maxWeight) cur.maxWeight = w;
        stats.set(t, cur);
      }
      rankedSnapshot.push(
        ...[...stats.values()]
          .sort(
            (a, b) =>
              b.gurus.size - a.gurus.size ||
              (b.maxWeight >= 3 ? 1 : 0) - (a.maxWeight >= 3 ? 1 : 0) ||
              b.weightSum - a.weightSum ||
              a.ticker.localeCompare(b.ticker),
          )
          .map((x) => x.ticker),
      );
    }
  }

  const metaTickers = Object.keys(KOREAN_STOCK_META).map(normalizeTicker).filter(isValidStockTicker);
  const seen = new Set();
  const list = [];
  const pushUnique = (t) => {
    const canon = normalizeTicker(t);
    if (!canon || seen.has(canon) || list.length >= cap) return;
    seen.add(canon);
    list.push(canon);
  };

  for (const b of BENCHMARKS) pushUnique(b);
  for (const t of rankedSnapshot.slice(0, PRICE_RANKED)) pushUnique(t);
  for (const t of metaTickers) pushUnique(t);

  return list;
}

export async function fetchYahooChart(ticker, { fetchImpl = globalThis.fetch, timeoutMs = 10000 } = {}) {
  const sym = toYahooSymbol(ticker);
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=1y&interval=1d&events=split`; // v31: 월봉은 첫 값이 11개월 전 월말이라 '1년 수익률'이 1년이 아니었다
  const res = await fetchImpl(url, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res || !res.ok) {
    const err = new Error(`Yahoo HTTP ${res?.status ?? 'ERR'} for ${sym}`);
    err.status = res?.status ?? 0;
    throw err;
  }
  const json = await res.json();
  const parsed = parseYahooChart(json);
  if (!parsed) {
    const err = new Error(`Yahoo chart empty/invalid for ${sym}`);
    err.status = 422;
    throw err;
  }
  return parsed;
}

/**
 * 전체 티커 목록에 대해 정중한 동시성(4~5개) + 요청 간격(150ms) + 429/5xx 1회 재시도로 가격 수집.
 * 개별 티커 실패 시 기존 캐시(existingData)의 해당 티커 값을 보존한다.
 */
export async function syncPrices({
  fetchImpl = globalThis.fetch,
  existingData = null,
  snapshotUrl = SNAPSHOT_URL,
  localSnapshotPath = null,
  tickers = null,
  cap = PRICE_CAP,
  concurrency = 5,
  spacingMs = 150,
  retries = 1,
  retryDelayMs = 600,
  logger = console,
  now = new Date(),
} = {}) {
  const universe = Array.isArray(tickers) && tickers.length
    ? [...new Set(tickers.map(normalizeTicker).filter(Boolean))]
    : await discoverTickers({ fetchImpl, snapshotUrl, localSnapshotPath, cap, logger });

  const prevPrices = existingData?.prices || {};
  const prevBenchmarks = existingData?.benchmarks || {};
  const results = new Map();
  const staleTickers = new Set(); // 이번에 못 받아 예전 값을 그대로 쓴 종목
  const endedTickers = new Set(); // v31: 거래가 끝난 것으로 보고 뺀 종목
  let nextSlotAt = 0;
  let slotChain = Promise.resolve();
  let idx = 0;
  let fetchedCount = 0;
  let cachedCount = 0;
  let failedCount = 0;

  const acquireSlot = async () => {
    if (spacingMs <= 0) return;
    let release;
    const prev = slotChain;
    slotChain = new Promise((r) => {
      release = r;
    });
    await prev;
    const wait = Math.max(0, nextSlotAt - Date.now());
    nextSlotAt = Math.max(Date.now(), nextSlotAt) + spacingMs;
    release();
    if (wait > 0) await sleep(wait);
  };

  const fetchWithRetry = async (ticker) => {
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      await acquireSlot();
      try {
        return await fetchYahooChart(ticker, { fetchImpl });
      } catch (err) {
        const retriable = err.status === 429 || err.status >= 500 || err.status === 0 || err.name === 'TimeoutError';
        if (attempt < retries && retriable) {
          await sleep(retryDelayMs * (attempt + 1));
          continue;
        }
        throw err;
      }
    }
    return null;
  };

  const workerCount = Math.max(1, Math.min(concurrency, universe.length));
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (idx < universe.length) {
        const myIdx = idx;
        idx += 1;
        const ticker = universe[myIdx];
        try {
          const quote = await fetchWithRetry(ticker);
          results.set(ticker, quote);
          fetchedCount += 1;
        } catch (err) {
          const fallback = prevPrices[ticker] || prevBenchmarks[ticker];
          // v31: 예전 값은 일주일까지만 쓴다. 상장폐지된 종목(EA 등)은 계속 실패하는데 옛 가격이 '어제 종가'로 남아 있었다
          const since = fallback?.since || now.toISOString().slice(0, 10);
          const expired = (now.getTime() - Date.parse(since)) / DAY_MS > MAX_QUIET_DAYS;
          if (expired) endedTickers.add(ticker);
          if (fallback && Number(fallback.p) > 0 && !expired) {
            results.set(ticker, { ...fallback, since });
            staleTickers.add(ticker);
            cachedCount += 1;
          } else {
            failedCount += 1;
          }
          logger.warn?.(`[prices] ${ticker} 실패 (${err.message})${fallback ? (expired ? ` — ${since}부터 못 받아 뺌` : ' — 캐시 유지') : ''}`);
        }
      }
    }),
  );

  // v31: 야후는 상장폐지된 종목도 마지막 가격을 돌려준다. 지수가 거래된 날보다 일주일 넘게 뒤처졌으면 뺀다
  const latest = Math.max(0, ...BENCHMARKS.map((b) => results.get(b)?.traded || 0));
  for (const [ticker, q] of [...results]) {
    if (!latest || !q?.traded || BENCHMARKS.includes(ticker) || (latest - q.traded) / DAY_MS <= MAX_QUIET_DAYS) continue;
    results.delete(ticker);
    endedTickers.add(ticker);
    logger.warn?.(`[prices] ${ticker} 마지막 거래 ${new Date(q.traded).toISOString().slice(0, 10)} — 거래가 끝난 종목으로 보고 뺌`);
  }

  const benchmarks = {};
  for (const b of BENCHMARKS) {
    const val = results.get(b) || prevBenchmarks[b] || prevPrices[b];
    if (val) benchmarks[b] = val;
  }

  const prices = {};
  for (const [ticker, val] of results.entries()) {
    prices[ticker] = val;
  }
  const freshBenchmarks = BENCHMARKS.filter((b) => results.get(b) && !staleTickers.has(b));

  return {
    payload: {
      version: 1,
      updatedAt: now.toISOString(),
      source: 'yahoo-finance-v8',
      benchmarks,
      prices,
    },
    stats: {
      requested: universe.length,
      fetched: fetchedCount,
      cached: cachedCount,
      failed: failedCount,
      total: Object.keys(prices).length,
      freshBenchmarks,
      ended: [...endedTickers].sort(),
    },
  };
}

/**
 * v25: 저장해도 되는 결과인지. 안 되면 이유(문자열), 되면 null.
 * 야후가 막히면 거의 모든 종목이 예전 값인데도 파일에는 "오늘 갱신"으로 찍혔다 → 새로 받은 비율을 본다.
 */
export function priceSyncProblem(stats) {
  if (!stats?.requested || stats.total < 10) return `받은 종목이 너무 적습니다 (${stats?.total ?? 0}개)`;
  const missing = BENCHMARKS.filter((b) => !stats.freshBenchmarks?.includes(b));
  if (missing.length) return `비교 지수를 새로 받지 못했습니다 (${missing.join(', ')})`;
  const ratio = stats.fetched / stats.requested;
  if (ratio < MIN_FRESH_RATIO) return `새로 받은 종목이 ${stats.fetched}/${stats.requested}개(${Math.round(ratio * 100)}%)뿐입니다`;
  return null;
}
