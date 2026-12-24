// ─────────────────────────────────────────────────────────────
// v24 게시 창구 (fetch 주입 — 테스트 가능). 오류 문구에는 토큰이나 요청 주소를 넣지 않는다.
//   스레드: 이미지 주소를 넘겨 컨테이너를 만들고 → 준비되면 게시. 토큰은 60일짜리라 주마다 새로 받는다.
//   X: 이미지를 올리고 → 글을 올린다. OAuth 1.0a (앱 키 2개 + 계정 토큰 2개)
// ─────────────────────────────────────────────────────────────
import { createHmac, randomBytes } from 'node:crypto';

const THREADS = 'https://graph.threads.net';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function readJson(res) {
  try {
    return await res.json();
  } catch {
    return {};
  }
}

// ── 스레드 ───────────────────────────────────────────────────
export function createThreadsClient({ token, fetchImpl = globalThis.fetch, sleep = wait, pollMs = 5000, polls = 24 }) {
  const call = async (method, path, params = {}) => {
    const q = new URLSearchParams({ ...params, access_token: token });
    const res = await fetchImpl(method === 'GET' ? `${THREADS}${path}?${q}` : `${THREADS}${path}`, method === 'GET' ? {} : { method, body: q });
    const body = await readJson(res);
    if (!res.ok || body.error) throw new Error(`스레드 ${path.split('/').pop()} 실패 (HTTP ${res.status}): ${String(body.error?.message || '').slice(0, 200)}`);
    return body;
  };
  let me = null;
  return {
    name: 'threads',
    needsImageUrl: true,
    async account() {
      me ||= await call('GET', '/v1.0/me', { fields: 'id,username' });
      return me;
    },
    async post({ text, imageUrl, alt, topic }) {
      const { id: user } = await this.account();
      const params = { media_type: imageUrl ? 'IMAGE' : 'TEXT', text };
      if (imageUrl) params.image_url = imageUrl;
      if (imageUrl && alt) params.alt_text = alt;
      if (topic) params.topic_tag = topic;
      const { id: container } = await call('POST', `/v1.0/${user}/threads`, params);
      for (let i = 0; i < polls; i += 1) {
        await sleep(pollMs);
        const s = await call('GET', `/v1.0/${container}`, { fields: 'status,error_message' });
        if (s.status === 'FINISHED') break;
        if (s.status === 'ERROR' || s.status === 'EXPIRED') throw new Error(`스레드 이미지 준비 실패: ${String(s.error_message || s.status).slice(0, 200)}`);
        if (i === polls - 1) throw new Error('스레드 이미지 준비가 끝나지 않았습니다');
      }
      const { id } = await call('POST', `/v1.0/${user}/threads_publish`, { creation_id: container });
      return { id };
    },
    /** 60일짜리 토큰을 다시 60일로. @returns { token, expiresAt } */
    async refresh(now = Date.now()) {
      const r = await call('GET', '/refresh_access_token', { grant_type: 'th_refresh_token' });
      if (!r.access_token) throw new Error('스레드 토큰 갱신 응답에 토큰이 없습니다');
      token = r.access_token;
      return { token, expiresAt: new Date(now + (Number(r.expires_in) || 0) * 1000).toISOString() };
    },
  };
}

// ── X ────────────────────────────────────────────────────────
const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/** OAuth 1.0a 서명 머리글. JSON·multipart 본문은 서명에 넣지 않는다 */
export function oauthHeader({ method, url, keys, nonce = randomBytes(16).toString('hex'), timestamp = Math.floor(Date.now() / 1000), params = {} }) {
  const oauth = {
    oauth_consumer_key: keys.apiKey,
    oauth_nonce: nonce,
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: String(timestamp),
    oauth_token: keys.accessToken,
    oauth_version: '1.0',
  };
  const all = Object.entries({ ...params, ...oauth }).map(([k, v]) => [enc(k), enc(v)]).sort(([a, x], [b, y]) => (a < b ? -1 : a > b ? 1 : x < y ? -1 : 1));
  const base = [method.toUpperCase(), enc(url), enc(all.map(([k, v]) => `${k}=${v}`).join('&'))].join('&');
  const signature = createHmac('sha1', `${enc(keys.apiSecret)}&${enc(keys.accessSecret)}`).update(base).digest('base64');
  return `OAuth ${Object.entries({ ...oauth, oauth_signature: signature }).map(([k, v]) => `${enc(k)}="${enc(v)}"`).join(', ')}`;
}

export function createXClient({ keys, fetchImpl = globalThis.fetch }) {
  const send = async (path, init) => {
    const url = `https://api.x.com${path}`;
    const res = await fetchImpl(url, { ...init, method: 'POST', headers: { ...init.headers, Authorization: oauthHeader({ method: 'POST', url, keys }) } });
    const body = await readJson(res);
    if (!res.ok) throw new Error(`X ${path} 실패 (HTTP ${res.status}): ${String(body.detail || body.title || body.errors?.[0]?.message || '').slice(0, 200)}`);
    return body;
  };
  return {
    name: 'x',
    needsImageUrl: false,
    async post({ text, png }) {
      let media = null;
      if (png) {
        const form = new FormData();
        form.append('media', new Blob([png], { type: 'image/png' }), 'card.png');
        form.append('media_category', 'tweet_image');
        const up = await send('/2/media/upload', { body: form, headers: {} });
        media = up.data?.id || up.media_id_string;
        if (!media) throw new Error('X 이미지 업로드 응답에 id 가 없습니다');
      }
      const r = await send('/2/tweets', { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, ...(media ? { media: { media_ids: [String(media)] } } : {}) }) });
      if (!r.data?.id) throw new Error('X 게시 응답에 id 가 없습니다');
      return { id: r.data.id };
    },
  };
}

/** 환경변수로 켜진 창구만. 하나도 없으면 미리보기만 한다 */
export function xKeysFromEnv(env) {
  const keys = { apiKey: env.X_API_KEY, apiSecret: env.X_API_SECRET, accessToken: env.X_ACCESS_TOKEN, accessSecret: env.X_ACCESS_SECRET };
  return Object.values(keys).every(Boolean) ? keys : null;
}
