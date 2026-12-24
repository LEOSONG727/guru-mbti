// v12: 알림 신청 유입 경로 기록 (순수 모듈 — window·localStorage 는 주입받는다)
//
// 왜: Vercel Web Analytics 의 utm 별 집계는 유료라서, 메일 신청 행에 "어디서 왔는지"를 같이 남겨
//     어떤 X 글·캠페인이 실제 신청까지 이어졌는지 무료로 센다.
// 무엇을: 처음 들어온 주소의 utm_source/medium/campaign/content, 이전 사이트의 도메인(호스트만),
//     처음 연 경로(쿼리 없이). 개인을 알아볼 수 있는 값(전체 URL·IP·기기 정보)은 남기지 않는다.
// 어떻게: utm 이나 외부 유입이 있는 첫 방문만 이 브라우저 localStorage 에 30일 보관(first touch),
//     신청할 때 그 값을 신청 행에 함께 넣는다. v23 부터 utm_source·utm_campaign 은 기능 이용 횟수 합계(events.js)에도 쓴다.

export const ATTRIBUTION_KEY = 'arcade.attribution.v1';
export const ATTRIBUTION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'];
export const ATTRIBUTION_FIELDS = [...UTM_KEYS, 'referrer_host', 'landing_path'];

const UTM_RE = /^[a-z0-9._~+-]{1,64}$/;
const HOST_RE = /^(?=.{1,253}$)[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/;
const PATH_RE = /^\/[A-Za-z0-9._~%/-]{0,199}$/;

/** utm 값 정리: 앞뒤 공백 제거 · 소문자 · 공백은 _ · 허용 문자만. 아니면 null */
export function cleanUtm(raw) {
  if (raw == null) return null;
  const v = String(raw).trim().toLowerCase().replace(/\s+/g, '_');
  return UTM_RE.test(v) ? v : null;
}

/** 이전 사이트 주소 → 도메인만. 우리 사이트이거나 해석이 안 되면 null */
export function referrerHost(referrer, ownHost = '') {
  if (!referrer) return null;
  let host;
  try {
    const u = new URL(String(referrer));
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    host = u.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
  const own = String(ownHost || '').toLowerCase().replace(/^www\./, '');
  if (!host || (own && host === own)) return null;
  return HOST_RE.test(host) ? host : null;
}

/** 처음 연 경로 (쿼리·해시 없이) */
export function cleanLandingPath(pathname) {
  if (!pathname) return null;
  const p = String(pathname);
  return PATH_RE.test(p) ? p : null;
}

/** 저장해도 되는 값만 남긴다. 아무것도 없으면 null */
export function sanitizeAttribution(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  for (const k of UTM_KEYS) {
    const v = cleanUtm(raw[k]);
    if (v) out[k] = v;
  }
  const ref = typeof raw.referrer_host === 'string' && HOST_RE.test(raw.referrer_host) ? raw.referrer_host : null;
  if (ref) out.referrer_host = ref;
  const hasSignal = Object.keys(out).length > 0;
  if (!hasSignal) return null;
  const lp = cleanLandingPath(raw.landing_path);
  if (lp) out.landing_path = lp;
  return out;
}

/** 지금 주소에서 유입 정보를 뽑는다 (utm 도, 외부 유입도 없으면 null) */
export function attributionFromLocation({ search = '', pathname = '/', referrer = '', ownHost = '' } = {}) {
  const q = new URLSearchParams(String(search || '').replace(/^\?/, ''));
  const raw = { referrer_host: referrerHost(referrer, ownHost), landing_path: pathname };
  for (const k of UTM_KEYS) raw[k] = q.get(k);
  return sanitizeAttribution(raw);
}

function readStored(storage, now) {
  try {
    const parsed = JSON.parse(storage.getItem(ATTRIBUTION_KEY) || 'null');
    if (!parsed || typeof parsed.at !== 'number' || now - parsed.at > ATTRIBUTION_TTL_MS || parsed.at > now + 60000) return null;
    return sanitizeAttribution(parsed.data);
  } catch {
    return null;
  }
}

/**
 * 첫 방문 기록. 이미 30일 안의 기록이 있으면 그대로 둔다(first touch).
 * 저장소를 못 쓰는 브라우저(사생활 모드 등)에서는 조용히 넘어간다.
 * @returns 저장된(또는 이미 있던) 유입 정보, 없으면 null
 */
export function captureAttribution({ location, referrer = '', ownHost = '', storage, now = Date.now() } = {}) {
  if (!storage || !location) return null;
  const existing = readStored(storage, now);
  if (existing) return existing;
  const data = attributionFromLocation({ search: location.search, pathname: location.pathname, referrer, ownHost });
  if (!data) return null;
  try {
    storage.setItem(ATTRIBUTION_KEY, JSON.stringify({ at: now, data }));
  } catch {
    /* 저장소 꽉 참·차단 → 기록 없이 진행 */
  }
  return data;
}

/** 신청할 때 행에 붙일 값 (없으면 빈 객체) */
export function readAttribution(storage, now = Date.now()) {
  if (!storage) return {};
  return readStored(storage, now) || {};
}

/** 브라우저에서 한 번 호출 (main.jsx) */
export function captureAttributionInBrowser() {
  if (typeof window === 'undefined') return null;
  let storage = null;
  try {
    storage = window.localStorage;
  } catch {
    return null;
  }
  return captureAttribution({ location: window.location, referrer: document.referrer, ownHost: window.location.hostname, storage });
}

/** 신청 폼에서 쓰는 브라우저 저장소 읽기 */
export function readAttributionInBrowser() {
  if (typeof window === 'undefined') return {};
  try {
    return readAttribution(window.localStorage);
  } catch {
    return {};
  }
}
