// SEC EDGAR HTTP 클라이언트: User-Agent 필수 + 요청 간격 ≥150ms(초당 ~6회) + 재시도
export const DEFAULT_SEC_UA = 'GuruMBTI contact@example.com';

export function createSecClient({
  fetchImpl = globalThis.fetch,
  userAgent = DEFAULT_SEC_UA,
  minIntervalMs = 150,
  retries = 3,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  now = () => Date.now(),
  logger = console,
} = {}) {
  if (!userAgent || !/\S+@\S+/.test(userAgent)) {
    throw new Error('SEC_USER_AGENT 에는 "앱이름 연락처이메일" 형식의 값이 필요합니다 (SEC 정책).');
  }
  let last = -Infinity;
  let chain = Promise.resolve();

  // 요청을 직렬화해 동시 실행에서도 간격을 보장한다
  function throttled(fn) {
    const run = chain.then(async () => {
      const gap = now() - last;
      if (gap < minIntervalMs) await sleep(minIntervalMs - gap);
      last = now();
      return fn();
    });
    chain = run.catch(() => {});
    return run;
  }

  async function get(url, as) {
    let lastErr;
    for (let attempt = 1; attempt <= retries; attempt += 1) {
      try {
        const res = await throttled(() =>
          fetchImpl(url, { headers: { 'User-Agent': userAgent, 'Accept-Encoding': 'gzip, deflate', Accept: as === 'json' ? 'application/json' : '*/*' } }),
        );
        if (res.status === 404) {
          const e = new Error(`SEC 404: ${url}`);
          e.status = 404;
          throw e;
        }
        if (!res.ok) throw new Error(`SEC HTTP ${res.status}: ${url}`);
        return as === 'json' ? await res.json() : await res.text();
      } catch (err) {
        lastErr = err;
        if (err.status === 404) throw err;
        logger.warn(`[SEC] ${url} 실패 (${attempt}/${retries}): ${err.message}`);
        if (attempt < retries) await sleep(1000 * attempt);
      }
    }
    throw new Error(`[SEC] 재시도 ${retries}회 실패: ${lastErr?.message}`);
  }

  return {
    getJson: (url) => get(url, 'json'),
    getText: (url) => get(url, 'text'),
    userAgent,
  };
}
