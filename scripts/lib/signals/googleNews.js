// ─────────────────────────────────────────────────────────────
// Google News 기사 주소(news.google.com/rss/articles/...) → 언론사 원문 주소
//
// Bing RSS 가 비었을 때 쓰는 Google News RSS 는 기사 링크를 구글 중계 주소로 준다.
// 독자가 구글을 거치지 않고 원문으로 바로 가도록, 동기화 때 원문 주소로 바꿔 저장한다.
//
//   1) 예전 형식: 기사 id(base64) 안에 원문 주소가 그대로 들어 있다 → 네트워크 없이 꺼낸다
//   2) 지금 형식(AU_yqL…): 기사 페이지의 서명(data-n-a-sg)·시각(data-n-a-ts)을 읽어
//      Google 의 batchexecute(Fbv4je · garturlreq) 로 원문 주소를 받는다
//   3) 못 풀면 구글 주소를 그대로 둔다 (링크는 계속 열린다)
//
// 한 번 푼 주소는 signals.json 에 저장되므로 다음 동기화에서 다시 풀지 않는다.
// ─────────────────────────────────────────────────────────────

const GOOGLE_NEWS_HOST = /^news\.google\.com$/i;
const BATCH_URL = 'https://news.google.com/_/DotsSplashUi/data/batchexecute';

export function isGoogleNewsUrl(url) {
  try {
    return GOOGLE_NEWS_HOST.test(new URL(String(url || '')).hostname);
  } catch {
    return false;
  }
}

/** https://news.google.com/rss/articles/<id>?oc=5 → <id> (기사 주소가 아니면 '') */
export function googleNewsArticleId(url) {
  try {
    const u = new URL(String(url || ''));
    if (!GOOGLE_NEWS_HOST.test(u.hostname)) return '';
    const m = u.pathname.match(/^\/(?:rss\/)?(?:articles|read)\/([A-Za-z0-9_-]+)\/?$/);
    return m ? m[1] : '';
  } catch {
    return '';
  }
}

function base64UrlToBytes(id) {
  const b64 = id.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  return Uint8Array.from(Buffer.from(padded, 'base64'));
}

function readVarint(bytes, pos) {
  let value = 0;
  let shift = 0;
  while (pos < bytes.length && shift < 35) {
    const b = bytes[pos];
    value += (b & 0x7f) * 2 ** shift;
    pos += 1;
    if ((b & 0x80) === 0) return { value, pos };
    shift += 7;
  }
  return null;
}

/** 원문 주소로 쓸 수 있는지: http(s) 이고 구글 주소가 아닐 것 */
export function isUsableArticleUrl(url) {
  try {
    const u = new URL(String(url || ''));
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    return !/(^|\.)google\.[a-z.]+$/i.test(u.hostname);
  } catch {
    return false;
  }
}

/**
 * 기사 id 의 첫 문자열 필드를 꺼낸다 (protobuf: 0x08 0x13 0x22 <길이> <문자열>).
 * 예전 형식이면 그 문자열이 원문 주소이고, 지금 형식이면 'AU_yqL…' 토큰이라 null 을 돌려준다.
 */
export function decodeLegacyGoogleNewsId(id) {
  if (!id) return null;
  let bytes;
  try {
    bytes = base64UrlToBytes(id);
  } catch {
    return null;
  }
  const start = bytes.indexOf(0x22);
  if (start < 0 || start > 4) return null;
  const len = readVarint(bytes, start + 1);
  if (!len || len.value <= 0 || len.pos + len.value > bytes.length) return null;
  const text = Buffer.from(bytes.slice(len.pos, len.pos + len.value)).toString('utf8');
  if (text.startsWith('AU_yqL')) return null;
  return isUsableArticleUrl(text) ? text : null;
}

const attr = (html, name) => {
  const m = new RegExp(`${name}="([^"]+)"`).exec(html);
  return m ? m[1] : '';
};

/** 기사 페이지 HTML → { signature, timestamp } (못 찾으면 null) */
export function parseDecodingParams(html) {
  const src = String(html || '');
  const signature = attr(src, 'data-n-a-sg');
  const timestamp = Number(attr(src, 'data-n-a-ts'));
  if (!signature || !Number.isFinite(timestamp) || timestamp <= 0) return null;
  return { signature, timestamp };
}

/** batchexecute 요청 본문 (f.req) */
export function buildBatchExecuteBody(id, { signature, timestamp }) {
  const inner = JSON.stringify([
    'garturlreq',
    [['X', 'X', ['X', 'X'], null, null, 1, 1, 'US:en', null, 1, null, null, null, null, null, 0, 1], 'X', 'X', 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0],
    id,
    timestamp,
    signature,
  ]);
  return `f.req=${encodeURIComponent(JSON.stringify([[['Fbv4je', inner, null, 'generic']]]))}`;
}

/** batchexecute 응답 → 원문 주소 (못 찾으면 null) */
export function parseBatchExecuteResponse(text) {
  const src = String(text || '');
  for (const line of src.split('\n')) {
    const t = line.trim();
    if (!t.startsWith('[')) continue;
    let rows;
    try {
      rows = JSON.parse(t);
    } catch {
      continue;
    }
    for (const row of Array.isArray(rows) ? rows : []) {
      if (!Array.isArray(row) || row[0] !== 'wrb.fr' || row[1] !== 'Fbv4je' || typeof row[2] !== 'string') continue;
      try {
        const inner = JSON.parse(row[2]);
        if (Array.isArray(inner) && inner[0] === 'garturlres' && isUsableArticleUrl(inner[1])) return inner[1];
      } catch {
        /* 다음 줄 */
      }
    }
  }
  return null;
}

const HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; 13FArcadeBot/1.0; +https://13farcade.com)' };
const timeout = (ms) => (AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined);

/**
 * Google News 기사 주소 하나를 원문 주소로 푼다.
 * @returns {{ url: string|null, method: 'legacy'|'batch'|null, reason?: string }}
 */
export async function resolveGoogleNewsUrl(url, { fetchImpl = globalThis.fetch, timeoutMs = 10000 } = {}) {
  const id = googleNewsArticleId(url);
  if (!id) return { url: null, method: null, reason: 'not-article' };

  const legacy = decodeLegacyGoogleNewsId(id);
  if (legacy) return { url: legacy, method: 'legacy' };

  try {
    let params = null;
    for (const pageUrl of [`https://news.google.com/articles/${id}`, `https://news.google.com/rss/articles/${id}`]) {
      const res = await fetchImpl(pageUrl, { headers: HEADERS, signal: timeout(timeoutMs) });
      if (res && res.ok) {
        params = parseDecodingParams(await res.text());
        if (params) break;
      }
    }
    if (!params) return { url: null, method: null, reason: 'no-params' };

    const res = await fetchImpl(BATCH_URL, {
      method: 'POST',
      headers: { ...HEADERS, 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: buildBatchExecuteBody(id, params),
      signal: timeout(timeoutMs),
    });
    if (!res || !res.ok) return { url: null, method: null, reason: `batch-http-${res?.status ?? 'err'}` };
    const resolved = parseBatchExecuteResponse(await res.text());
    return resolved ? { url: resolved, method: 'batch' } : { url: null, method: null, reason: 'batch-empty' };
  } catch (err) {
    return { url: null, method: null, reason: err?.name === 'TimeoutError' ? 'timeout' : 'error' };
  }
}

/**
 * 시그널 목록에서 Google News 주소를 원문 주소로 바꾼 새 목록을 돌려준다.
 * 한 번에 최대 limit 건만 풀고, 연속으로 maxFailures 번 실패하면 (차단·형식 변경) 그 회차는 멈춘다.
 */
export async function resolveGoogleNewsLinks(
  signals = [],
  { fetchImpl = globalThis.fetch, limit = 40, maxFailures = 5, delayMs = 300, logger = console } = {},
) {
  const out = [];
  const stats = { googleLinks: 0, resolved: 0, failed: 0, skipped: 0 };
  let attempts = 0;
  let streak = 0;

  for (const s of signals || []) {
    if (!s || !isGoogleNewsUrl(s.url)) {
      out.push(s);
      continue;
    }
    stats.googleLinks += 1;
    if (attempts >= limit || streak >= maxFailures) {
      stats.skipped += 1;
      out.push(s);
      continue;
    }
    if (attempts > 0 && delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
    attempts += 1;
    const r = await resolveGoogleNewsUrl(s.url, { fetchImpl });
    if (r.url) {
      streak = 0;
      stats.resolved += 1;
      out.push({ ...s, url: r.url });
    } else {
      streak += 1;
      stats.failed += 1;
      out.push(s);
      if (streak === maxFailures) logger.warn?.(`[signals:gnews] 연속 ${maxFailures}회 실패 (${r.reason}) — 이번 회차는 원문 주소 찾기를 멈춤`);
    }
  }
  stats.left = stats.googleLinks - stats.resolved;
  return { signals: out, stats };
}
