// ─────────────────────────────────────────────────────────────
// CUSIP → 티커 변환 (OpenFIGI v3) + 영구 캐시
//  - 캐시(cusip_ticker_map)에 있는 CUSIP 은 재요청하지 않는다
//  - 매핑 실패(unresolved)도 캐시해 매주 재요청하지 않되, 30일이 지나면 재시도
//  - 무료 한도: 키 없음 → 분당 25요청 × 요청당 10건 / 키 있음 → 6초당 25요청 × 100건
// ─────────────────────────────────────────────────────────────

export const OPENFIGI_URL = 'https://api.openfigi.com/v3/mapping';
const RETRY_UNRESOLVED_DAYS = 30;

export function openFigiLimits(apiKey) {
  return apiKey ? { batchSize: 100, minIntervalMs: 260 } : { batchSize: 10, minIntervalMs: 2600 };
}

/** OpenFIGI 응답 항목(data 배열) 중 미국 상장 주식 우선 선택 */
export function pickFigiRecord(data) {
  if (!Array.isArray(data) || !data.length) return null;
  const score = (d) =>
    (d.exchCode === 'US' ? 4 : 0) + (d.marketSector === 'Equity' ? 2 : 0) + (d.ticker ? 1 : 0);
  return [...data].sort((a, b) => score(b) - score(a))[0];
}

/** OpenFIGI 티커 표기 → 앱 표기 (BRK/B → BRK.B) */
export function normalizeFigiTicker(t) {
  const s = String(t || '').trim().toUpperCase().replace(/[/ ]/g, '.');
  return s && s.length <= 10 ? s : null;
}

function isFresh(entry, now) {
  if (!entry) return false;
  if (entry.resolved) return true;
  const at = entry.mapped_at ? new Date(entry.mapped_at).getTime() : 0;
  return now - at < RETRY_UNRESOLVED_DAYS * 86400000;
}

/**
 * @param deps.fetchImpl  fetch 호환 함수
 * @param deps.cache      { getMany(cusips) => Promise<Map<cusip,row>> } (null 이면 캐시 없음)
 * @param deps.sleep
 * @returns resolve(cusips) => { map: Map<cusip, row>, newRows: Array, requested: number, cacheHits: number }
 */
// cusip_ticker_map 문자열 컬럼 길이 (supabase/migrations, v6 hotfix 기준).
// 한 행이라도 넘치면 upsert 전체가 실패해 동기화가 멈추므로 쓰기 전에 맞춘다.
// (ticker 는 normalizeFigiTicker 가 10자 이하만 통과시키고, figi 는 12자 형식만 받는다)
export const COLUMN_LIMITS = { exch_code: 40, security_type: 60 };
const clip = (v, n) => (v ? String(v).slice(0, n) : null);

export function createCusipResolver({ fetchImpl = globalThis.fetch, apiKey = null, cache = null, sleep, logger = console, now = Date.now }) {
  const { batchSize, minIntervalMs } = openFigiLimits(apiKey);
  const wait = sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));

  async function post(jobs, attempt = 1) {
    const res = await fetchImpl(OPENFIGI_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(apiKey ? { 'X-OPENFIGI-APIKEY': apiKey } : {}) },
      body: JSON.stringify(jobs),
    });
    if (res.status === 429 && attempt <= 5) {
      const ra = Number(res.headers?.get?.('retry-after')) || 60;
      logger.warn(`[OpenFIGI] 429 rate limit — ${ra}s 대기 후 재시도 (${attempt}/5)`);
      await wait(ra * 1000);
      return post(jobs, attempt + 1);
    }
    if (!res.ok) throw new Error(`OpenFIGI HTTP ${res.status}`);
    const body = await res.json();
    if (!Array.isArray(body) || body.length !== jobs.length) throw new Error('OpenFIGI 응답 형식이 요청과 맞지 않습니다.');
    return body;
  }

  return async function resolve(cusips) {
    const unique = [...new Set(cusips.filter((c) => /^[0-9A-Z]{9}$/.test(c)))];
    const cached = cache ? await cache.getMany(unique) : new Map();
    const t = now();
    const map = new Map();
    const todo = [];
    for (const c of unique) {
      const e = cached.get(c);
      if (isFresh(e, t)) map.set(c, e);
      else todo.push(c);
    }
    const newRows = [];
    let requests = 0;
    for (let i = 0; i < todo.length; i += batchSize) {
      const batch = todo.slice(i, i + batchSize);
      if (requests > 0) await wait(minIntervalMs);
      requests += 1;
      const body = await post(batch.map((c) => ({ idType: 'ID_CUSIP', idValue: c })));
      batch.forEach((cusip, j) => {
        const rec = pickFigiRecord(body[j]?.data);
        const ticker = rec ? normalizeFigiTicker(rec.ticker) : null;
        const row = {
          cusip,
          ticker,
          name: rec?.name || null,
          exch_code: clip(rec?.exchCode, COLUMN_LIMITS.exch_code),
          security_type: clip(rec?.securityType2 || rec?.securityType, COLUMN_LIMITS.security_type),
          figi: /^[A-Z0-9]{12}$/.test(rec?.figi || '') ? rec.figi : null,
          resolved: Boolean(ticker),
          source: 'openfigi',
          mapped_at: new Date(t).toISOString(),
        };
        map.set(cusip, row);
        newRows.push(row);
      });
      if (requests % 20 === 0) logger.log(`[OpenFIGI] ${Math.min(i + batchSize, todo.length)}/${todo.length} CUSIP 변환`);
    }
    return { map, newRows, requested: todo.length, cacheHits: unique.length - todo.length };
  };
}
