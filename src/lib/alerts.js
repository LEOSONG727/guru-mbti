// v8: 다음 분기 13F 속보 알림 이메일 신청 (순수 모듈 — Supabase 클라이언트는 주입받는다)
//
// 보안: alert_subscribers 테이블은 anon/authenticated 에게 INSERT(email, source_page, guru_id)만 허용한다.
// 그래서 insert 뒤에 .select() 를 붙이면 안 된다 (SELECT 권한이 없어 실패) — return=minimal 로 보낸다.

export const EMAIL_MAX = 254;
const EMAIL_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

export const ALERT_MESSAGES = {
  empty: '이메일 주소를 입력해 주세요.',
  invalid: '이메일 형식을 확인해 주세요. (예: name@example.com)',
  consent: '개인정보 수집·이용에 동의해 주셔야 신청할 수 있어요.',
  duplicate: '이미 신청된 이메일이에요. 다음 분기 공시가 뜨면 이 주소로 요약을 보내 드릴게요.',
  success: '신청 완료! 다음 분기 13F 공시가 뜨면 핵심 요약을 메일로 보내 드릴게요.',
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

/** DB 에 들어갈 행. source_page 는 허용 값만, guru_id 는 id 형식일 때만 */
export function buildSubscriberRow({ email, sourcePage, guruId }) {
  const source = sourcePage === 'guru' ? 'guru' : 'home';
  const gid = source === 'guru' && typeof guruId === 'string' && SAFE_ID.test(guruId) ? guruId : null;
  return { email: normalizeEmail(email), source_page: source, guru_id: gid };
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
export async function subscribeAlert({ client, email, consent = true, sourcePage = 'home', guruId = null }) {
  const v = validateEmail(email);
  if (!v.ok) return { status: 'invalid', reason: v.reason, message: v.message };
  if (!consent) return { status: 'consent', message: ALERT_MESSAGES.consent };
  if (!client) return { status: 'unavailable', message: ALERT_MESSAGES.unavailable };
  try {
    const { error } = await client.from('alert_subscribers').insert(buildSubscriberRow({ email: v.email, sourcePage, guruId }));
    if (!error) return { status: 'success', message: ALERT_MESSAGES.success };
    if (isDuplicateError(error)) return { status: 'duplicate', message: ALERT_MESSAGES.duplicate };
    return { status: 'unavailable', message: ALERT_MESSAGES.unavailable };
  } catch {
    return { status: 'unavailable', message: ALERT_MESSAGES.unavailable };
  }
}

// ── v9: 수신 거부 (메일 하단 링크 → #/unsubscribe?t=토큰) ─────────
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
