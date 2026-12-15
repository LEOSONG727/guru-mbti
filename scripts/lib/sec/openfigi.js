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

// v9: 매핑 규칙 버전. 'openfigi'(v1) 로 저장된 행 중 미확인·해외 거래소 티커는 다시 요청한다.
export const RESOLVER_SOURCE = 'openfigi_v2';
const LEGACY_SOURCES = new Set(['openfigi']);

/** 미국 거래소 코드: 통합(US) 또는 개별 거래소(UN NYSE, UW 나스닥, UA, UP, UQ 등 U?) */
export const isUsExchCode = (c) => c === 'US' || /^U[A-Z]$/.test(String(c || ''));

// 미국 티커를 그대로 쓰고 접미사만 붙이는 해외 시장. 미국 상장이 폐지돼 OpenFIGI 가 이 시장 레코드만
// 돌려줄 때(합병·상장폐지 종목) 접미사를 떼면 원래 미국 티커가 된다.
//   MM/MF 멕시코: WBD* · 유럽 MTF(ER, EO, EU, E1, X2, X9, XS, XT, XG, B1, B3): MASIEUR, APLSUSD
const US_MIRROR_EXCH = new Set(['MM', 'MF', 'ER', 'EO', 'EU', 'E1', 'X2', 'X9', 'XS', 'XT', 'XG', 'B1', 'B3']);
const CURRENCY_SUFFIX = /(EUR|GBP|GBX|USD|HUF|CHF|PLN|SEK|NOK|DKK)$/;
const US_TICKER_RE = /^[A-Z]{1,5}(\.[A-Z])?$/;

/**
 * 해외 미러 시장 티커 → 미국 티커 추정. 확신할 수 없으면 null.
 *   'WBD*' → WBD, 'MASIEUR' → MASI, 'LEG1' → LEG, '25718EUR' → null
 */
export function mirrorToUsTicker(ticker) {
  let t = String(ticker || '').trim().toUpperCase().replace(/\*+$/, '');
  t = t.replace(CURRENCY_SUFFIX, '');
  if (/^[A-Z]{2,}\d$/.test(t)) t = t.slice(0, -1); // 같은 시장 내 중복 구분 숫자 (LEG1, TWO1)
  return US_TICKER_RE.test(t) ? t : null;
}

/** OpenFIGI 응답 항목(data 배열) 중 미국 상장 주식 우선 선택 */
export function pickFigiRecord(data) {
  if (!Array.isArray(data) || !data.length) return null;
  const score = (d) =>
    (d.exchCode === 'US' ? 8 : isUsExchCode(d.exchCode) ? 6 : US_MIRROR_EXCH.has(d.exchCode) ? 2 : 0) +
    (d.marketSector === 'Equity' ? 1 : 0) +
    (d.ticker ? 1 : 0);
  return [...data].sort((a, b) => score(b) - score(a))[0];
}

/** OpenFIGI 티커 표기 → 앱 표기 (BRK/B → BRK.B) */
export function normalizeFigiTicker(t) {
  const s = String(t || '').trim().toUpperCase().replace(/[/ ]/g, '.');
  return s && s.length <= 10 ? s : null;
}

/**
 * 선택한 레코드에서 앱에 저장할 미국 티커를 뽑는다.
 *  - 미국 거래소 레코드면 그대로
 *  - 미국 티커를 따라 쓰는 해외 시장이면 접미사를 떼서 추정
 *  - 독일(GR)·스위스(SW) 등 자체 코드(7XP, K7X)를 쓰는 시장이면 null → 화면은 회사명으로 표시
 */
export function usTickerFromRecord(rec) {
  if (!rec?.ticker) return null;
  if (isUsExchCode(rec.exchCode) || !rec.exchCode) return normalizeFigiTicker(rec.ticker);
  if (US_MIRROR_EXCH.has(rec.exchCode)) return mirrorToUsTicker(rec.ticker);
  return null;
}

/** 첫 글자가 영문인 9자리 코드는 해외 발행사용 CINS (예: ASML N07059210, 처브 H1467J104) */
export const isCins = (code) => /^[A-Z][0-9A-Z]{8}$/.test(String(code || ''));

function isFresh(entry, now) {
  if (!entry) return false;
  // v1 규칙으로 저장된 미확인·해외 거래소 행은 v2 규칙(CINS 재조회·미국 티커 추정)으로 다시 받는다
  if (LEGACY_SOURCES.has(entry.source) && (!entry.resolved || !isUsExchCode(entry.exch_code))) return false;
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
    const rowFor = (cusip, rec) => {
      const ticker = usTickerFromRecord(rec);
      return {
        cusip,
        ticker,
        name: rec?.name || null,
        exch_code: clip(rec?.exchCode, COLUMN_LIMITS.exch_code),
        security_type: clip(rec?.securityType2 || rec?.securityType, COLUMN_LIMITS.security_type),
        figi: /^[A-Z0-9]{12}$/.test(rec?.figi || '') ? rec.figi : null,
        resolved: Boolean(ticker),
        source: RESOLVER_SOURCE,
        mapped_at: new Date(t).toISOString(),
      };
    };
    let requests = 0;
    async function lookup(codes, idType) {
      const out = new Map();
      for (let i = 0; i < codes.length; i += batchSize) {
        const batch = codes.slice(i, i + batchSize);
        if (requests > 0) await wait(minIntervalMs);
        requests += 1;
        const body = await post(batch.map((c) => ({ idType, idValue: c })));
        batch.forEach((cusip, j) => out.set(cusip, pickFigiRecord(body[j]?.data)));
        if (requests % 20 === 0) logger.log(`[OpenFIGI] ${idType} ${Math.min(i + batchSize, codes.length)}/${codes.length} 변환`);
      }
      return out;
    }

    // 1차: ID_CUSIP. 2차: 아직 미국 티커가 없고 첫 글자가 영문(CINS)인 코드는 ID_CINS 로 다시 조회
    const first = await lookup(todo, 'ID_CUSIP');
    const retry = todo.filter((c) => isCins(c) && !usTickerFromRecord(first.get(c)));
    const second = retry.length ? await lookup(retry, 'ID_CINS') : new Map();
    const newRows = [];
    for (const cusip of todo) {
      const a = first.get(cusip);
      const b = second.get(cusip);
      const rec = b && usTickerFromRecord(b) ? b : a || b || null;
      const row = rowFor(cusip, rec);
      map.set(cusip, row);
      newRows.push(row);
    }
    if (retry.length) {
      logger.log(`[OpenFIGI] CINS 재조회 ${retry.length}건 중 ${retry.filter((c) => map.get(c)?.ticker).length}건 티커 확인`);
    }
    return { map, newRows, requested: todo.length, cacheHits: unique.length - todo.length };
  };
}
