// v8: 13F 새 공시 알림 이메일 신청 (순수 모듈 — Supabase 클라이언트는 주입받는다)
// 발송 시점: 매주 월요일 09:00 KST 동기화 뒤, 새 공시가 있던 주에만 (sync-sec-13f.yml · run_alerts.js)
// v12: 신청 행에 유입 경로(utm·이전 사이트 도메인·처음 연 경로)를 같이 남긴다 (attribution.js)
import { ATTRIBUTION_FIELDS, sanitizeAttribution } from './attribution.js';
//
// 보안: alert_subscribers 테이블은 anon/authenticated 에게 INSERT(email, source_page, guru_id)만 허용한다.
// 그래서 insert 뒤에 .select() 를 붙이면 안 된다 (SELECT 권한이 없어 실패) — return=minimal 로 보낸다.

export const EMAIL_MAX = 254;

// v12: 신청 칸 바로가기 — https://13farcade.com/?utm_source=x#subscribe (구루 상세에서도 같은 #subscribe)
export const SUBSCRIBE_ANCHOR = 'subscribe';

/** 주소 해시가 신청 칸을 가리키는지 (#subscribe) */
export function isSubscribeHash(hash) {
  return String(hash || '').replace(/^#/, '').toLowerCase() === SUBSCRIBE_ANCHOR;
}
const EMAIL_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

export const ALERT_MESSAGES = {
  empty: '이메일 주소를 입력해 주세요.',
  invalid: '이메일 형식을 확인해 주세요. (예: name@example.com)',
  consent: '개인정보 수집·이용에 동의해 주셔야 신청할 수 있어요.',
  duplicate: '이미 신청된 이메일이에요. 새 13F 공시가 올라온 주에는 월요일 아침에 이 주소로 요약을 보내 드릴게요.',
  // v21.1: 이미 신청된 주소로 구루·종목을 골라 다시 신청하면 그 선택은 저장되지 않는다 (한 주소에 신청 1건). 조용히 버리지 않고 알려 준다
  duplicateKept:
    '이미 신청된 이메일이에요. 처음 신청한 내용대로 보내 드리고, 지금 고른 구루·종목은 추가되지 않았어요. 바꾸려면 받은 메일 맨 아래에서 수신 거부한 뒤 이 화면에서 다시 신청해 주세요.',
  success: '신청 완료! 곧 환영 메일을 보내 드려요. 안 보이면 스팸함을 확인해 주세요. 새 13F 공시가 올라온 주에는 월요일 아침에 핵심 요약을 메일로 보내 드릴게요.',
  unavailable: '지금은 신청을 받을 수 없어요. 잠시 후 다시 시도해 주세요.',
};

/** 앞뒤 공백 제거 + 소문자. 같은 주소의 대소문자 중복 신청을 막는다 */
export function normalizeEmail(raw) {
  return String(raw ?? '').trim().toLowerCase();
}

/** @returns {{ ok: true, email: string } | { ok: false, reason: 'empty'|'invalid', message: string }} */
export function validateEmail(raw) {
  const email = normalizeEmail(raw);
  if (!email) return { ok: false, reason: 'empty', message: ALERT_MESSAGES.empty };
  const [local = '', domain = ''] = email.split('@');
  const bad =
    email.length > EMAIL_MAX ||
    local.length > 64 ||
    !EMAIL_RE.test(email) ||
    local.startsWith('.') ||
    local.endsWith('.') ||
    local.includes('..') ||
    !/\.[a-z]{2,}$/.test(domain);
  if (bad) return { ok: false, reason: 'invalid', message: ALERT_MESSAGES.invalid };
  return { ok: true, email };
}

const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,79}$/;
const ALLOWED_SOURCE_PAGES = new Set(['home', 'guru', 'stock', 'watchlist']);
const ALERT_TICKER_RE = /^[A-Z][A-Z0-9.-]{0,11}$/;
export const ALERT_TICKERS_MAX = 20;

/** 관심 종목 알림 티커 배열 정리 (대문자화·형식 검증·중복 제거·최대 20개) */
export function sanitizeAlertTickers(raw) {
  if (!raw) return [];
  const list = Array.isArray(raw) ? raw : [raw];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const t = item.trim().toUpperCase();
    if (!t || !ALERT_TICKER_RE.test(t) || seen.has(t)) continue;
    seen.add(t);
    out.push(t);
    if (out.length >= ALERT_TICKERS_MAX) break;
  }
  return out;
}

/** DB 에 들어갈 행. source_page 는 허용 값만, guru_id 는 id 형식일 때만, tickers 는 유효 티커가 있을 때만, 유입 정보는 정리된 값만 */
export function buildSubscriberRow({ email, sourcePage, guruId, tickers = null, attribution = null }) {
  const source = ALLOWED_SOURCE_PAGES.has(sourcePage) ? sourcePage : 'home';
  const gid = (source === 'guru' || source === 'watchlist') && typeof guruId === 'string' && SAFE_ID.test(guruId) ? guruId : null;
  const cleanTickers = sanitizeAlertTickers(tickers);
  const attr = sanitizeAttribution(attribution) || {};
  const extra = Object.fromEntries(ATTRIBUTION_FIELDS.filter((k) => attr[k]).map((k) => [k, attr[k]]));
  return {
    email: normalizeEmail(email),
    source_page: source,
    guru_id: gid,
    ...(cleanTickers.length > 0 ? { tickers: cleanTickers } : {}),
    ...extra,
  };
}

/** 유입 경로·관심 티커 열이 아직 DB 에 없을 때(마이그레이션 전) 나는 오류 */
export function isMissingColumnError(error) {
  if (!error) return false;
  return error.code === 'PGRST204' || error.code === '42703' || /column .* (does not exist|of 'alert_subscribers')/i.test(error.message || '');
}

/** v16 마이그레이션 미적용 DB에서 tickers 권한(42501)·누락 컬럼·source_page 체크(23514) 오류 판별 */
function isV16CompatError(error) {
  if (!error) return false;
  return (
    isMissingColumnError(error) ||
    error.code === '42501' ||
    error.code === '23514' ||
    /permission denied|violates check constraint|row-level security/i.test(error.message || '')
  );
}

/** Postgres unique_violation(23505) 또는 PostgREST 409 → 중복 신청 */
export function isDuplicateError(error) {
  if (!error) return false;
  return error.code === '23505' || error.status === 409 || /duplicate key|already exists/i.test(error.message || '');
}

/**
 * 신청 처리. client 는 supabase-js 클라이언트(또는 같은 모양의 mock).
 * @returns {Promise<{ status: 'success'|'duplicate'|'invalid'|'consent'|'unavailable', message: string }>}
 */
export async function subscribeAlert({
  client,
  email,
  consent = true,
  sourcePage = 'home',
  guruId = null,
  ticker = null,
  tickers = null,
  attribution = null,
}) {
  const v = validateEmail(email);
  if (!v.ok) return { status: 'invalid', reason: v.reason, message: v.message };
  if (!consent) return { status: 'consent', message: ALERT_MESSAGES.consent };
  if (!client) return { status: 'unavailable', message: ALERT_MESSAGES.unavailable };
  try {
    const mergedTickers = ticker ? [ticker, ...(Array.isArray(tickers) ? tickers : tickers ? [tickers] : [])] : tickers;
    const row = buildSubscriberRow({ email: v.email, sourcePage, guruId, tickers: mergedTickers, attribution });
    let { error } = await client.from('alert_subscribers').insert(row);
    const hasExtra = ATTRIBUTION_FIELDS.some((k) => k in row);
    const hasTickers = 'tickers' in row;
    const isV16Source = row.source_page === 'stock' || row.source_page === 'watchlist';

    if (error && (hasTickers || isV16Source) && isV16CompatError(error)) {
      const compatSource = isV16Source ? 'home' : sourcePage;
      ({ error } = await client
        .from('alert_subscribers')
        .insert(buildSubscriberRow({ email: v.email, sourcePage: compatSource, guruId, attribution })));
      if (error && hasExtra && isMissingColumnError(error)) {
        ({ error } = await client
          .from('alert_subscribers')
          .insert(buildSubscriberRow({ email: v.email, sourcePage: compatSource, guruId })));
      }
    } else if (error && hasExtra && isMissingColumnError(error)) {
      ({ error } = await client
        .from('alert_subscribers')
        .insert(buildSubscriberRow({ email: v.email, sourcePage, guruId, tickers: mergedTickers })));
    }
    if (!error) return { status: 'success', message: ALERT_MESSAGES.success };
    if (isDuplicateError(error)) {
      return { status: 'duplicate', message: row.guru_id || hasTickers ? ALERT_MESSAGES.duplicateKept : ALERT_MESSAGES.duplicate };
    }
    return { status: 'unavailable', message: ALERT_MESSAGES.unavailable };
  } catch {
    return { status: 'unavailable', message: ALERT_MESSAGES.unavailable };
  }
}

// ── v9: 수신 거부 (메일 하단 링크 → /unsubscribe?t=토큰) ─────────
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUnsubscribeToken = (t) => UUID_RE.test(String(t || ''));

export const UNSUBSCRIBE_MESSAGES = {
  done: '수신 거부가 완료됐어요. 이메일 주소도 바로 삭제했어요.',
  notFound: '이미 수신 거부됐거나 찾을 수 없는 링크예요. 더 이상 메일이 가지 않아요.',
  invalid: '링크가 올바르지 않아요. 받은 메일의 수신 거부 링크를 다시 눌러 주세요.',
  unavailable: '지금은 처리할 수 없어요. 잠시 후 다시 시도해 주세요.',
};

/** 토큰이 맞으면 서버(alert_unsubscribe)가 신청 행을 삭제한다 */
export async function unsubscribeAlert({ client, token }) {
  if (!isUnsubscribeToken(token)) return { status: 'invalid', message: UNSUBSCRIBE_MESSAGES.invalid };
  if (!client) return { status: 'unavailable', message: UNSUBSCRIBE_MESSAGES.unavailable };
  try {
    const { data, error } = await client.rpc('alert_unsubscribe', { p_token: token });
    if (error) return { status: 'unavailable', message: UNSUBSCRIBE_MESSAGES.unavailable };
    return data === true ? { status: 'done', message: UNSUBSCRIBE_MESSAGES.done } : { status: 'notFound', message: UNSUBSCRIBE_MESSAGES.notFound };
  } catch {
    return { status: 'unavailable', message: UNSUBSCRIBE_MESSAGES.unavailable };
  }
}
