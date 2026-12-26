// ─────────────────────────────────────────────────────────────
// v27 검색엔진 자동 알림 (IndexNow) — 순수 함수와 전송
//   바뀐 주소만 네이버와 빙(및 IndexNow 참여 검색엔진)에 알린다. 구글은 이 방식을 받지 않는다 (sitemap 으로 읽는다).
//   규칙: https://www.indexnow.org/documentation — 열쇠 파일 /<key>.txt, 한 번에 주소 1만 개까지, 200·202 가 접수
//   접수는 "받았다"는 뜻일 뿐 검색 노출을 약속하지 않는다.
// ─────────────────────────────────────────────────────────────
/** 사이트맵 주소가 이보다 적으면 반쯤 된 배포로 본다. 심사 동안 약 120개 (indexing.js). 상태 점검(check_health.js)도 같은 값을 쓴다 */
export const MIN_SITEMAP_URLS = 80;

/** 공개해도 되는 값이다 (같은 이름의 파일이 사이트에 있어야 주인으로 인정된다: public/<key>.txt) */
export const INDEXNOW_KEY = '6b0084cb90740734dbf97f5ac784269e';
export const ENDPOINTS = [
  { id: 'naver', name: '네이버', url: 'https://searchadvisor.naver.com/indexnow' },
  { id: 'indexnow', name: '빙·IndexNow', url: 'https://api.indexnow.org/indexnow' },
];
export const MAX_URLS = 10000;
const UA = '13farcade-indexnow';
const unescape = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

/** sitemap.xml → { 주소: 고친 날짜 또는 '' } */
export function parseSitemap(xml, siteUrl) {
  const out = {};
  for (const [, body] of String(xml || '').matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const loc = unescape(body.match(/<loc>([^<]+)<\/loc>/)?.[1] || '').trim();
    if (loc !== siteUrl && !loc.startsWith(`${siteUrl}/`)) continue; // 다른 호스트 주소가 섞이면 요청 전체가 거절된다
    out[loc] = body.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1]?.trim() || '';
  }
  return out;
}

/** 지난번에 알린 뒤 새로 생겼거나, 고친 날짜가 바뀌었거나, 사라진 주소 */
export function changedUrls(previous = {}, current = {}) {
  const changed = Object.keys(current).filter((u) => previous[u] !== current[u]);
  const removed = Object.keys(previous).filter((u) => !(u in current));
  return [...changed, ...removed];
}

/** @returns {Promise<{ ok: boolean, status: number, detail: string }>} */
export async function submitUrls(endpoint, urls, { siteUrl, key = INDEXNOW_KEY, fetchImpl = globalThis.fetch }) {
  let last = { ok: true, status: 0, detail: '' };
  for (let i = 0; i < urls.length; i += MAX_URLS) {
    try {
      const res = await fetchImpl(endpoint.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'User-Agent': UA },
        body: JSON.stringify({ host: new URL(siteUrl).host, key, keyLocation: `${siteUrl}/${key}.txt`, urlList: urls.slice(i, i + MAX_URLS) }),
        signal: AbortSignal.timeout(30000),
      });
      const ok = res.status === 200 || res.status === 202;
      last = { ok, status: res.status, detail: ok ? '' : String(await res.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 200) };
    } catch (err) {
      last = { ok: false, status: 0, detail: err.message };
    }
    if (!last.ok) return last;
  }
  return last;
}

/**
 * 검색엔진마다 따로 기억한다: 한쪽이 거절하면 그쪽만 다음 날 다시 보낸다.
 * @param state { <endpoint.id>: { 주소: 날짜 } }
 */
export async function notifyAll({ state = {}, current, siteUrl, endpoints = ENDPOINTS, fetchImpl, dryRun = false, key }) {
  const next = { ...state };
  const results = [];
  for (const e of endpoints) {
    const urls = changedUrls(state[e.id], current);
    if (!urls.length || dryRun) {
      results.push({ ...e, count: urls.length, ok: true, status: null, detail: '' });
      continue;
    }
    const r = await submitUrls(e, urls, { siteUrl, fetchImpl, ...(key ? { key } : {}) });
    results.push({ ...e, count: urls.length, ...r });
    if (r.ok) next[e.id] = current;
  }
  return { state: next, results };
}
