// v9: 메일 발송 (Resend HTTP API). 키는 환경변수 RESEND_API_KEY 로만 받는다.
import { CONTACT_EMAIL } from '../../../src/lib/site.js';

export const RESEND_URL = 'https://api.resend.com/emails';

// 보내는 주소(alerts@13farcade.com)는 받는 메일함이 없다. 개인정보처리방침이 "수신 거부"라고 회신해도 된다고
// 안내하므로, 따로 정하지 않으면 회신은 사이트 문의 주소로 받는다 (웰컴 메일과 같은 주소).
export const replyToFromEnv = (env) => String(env?.ALERT_REPLY_TO || '').trim() || CONTACT_EMAIL;

export function createResendMailer({ apiKey, from, replyTo = null, fetchImpl = globalThis.fetch, sleep, minIntervalMs = 600, logger = console }) {
  if (!apiKey) throw new Error('RESEND_API_KEY 가 없습니다.');
  if (!from) throw new Error('보내는 주소(ALERT_FROM_EMAIL)가 없습니다.');
  const wait = sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  let sent = 0;

  async function post(body, idempotencyKey, attempt = 1) {
    const res = await fetchImpl(RESEND_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      body: JSON.stringify(body),
    });
    if (res.status === 429 && attempt <= 3) {
      const ra = Number(res.headers?.get?.('retry-after')) || 2;
      logger.warn(`[MAIL] 429 — ${ra}s 대기 후 재시도 (${attempt}/3)`);
      await wait(ra * 1000);
      return post(body, idempotencyKey, attempt + 1);
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Resend HTTP ${res.status}: ${String(data?.message || data?.name || '').slice(0, 200)}`);
    return data;
  }

  return {
    async send({ to, subject, html, text, headers = {}, idempotencyKey = null }) {
      if (sent > 0) await wait(minIntervalMs); // 무료 한도: 초당 2건
      sent += 1;
      const data = await post(
        { from, to: [to], subject, html, text, headers, ...(replyTo ? { reply_to: replyTo } : {}) },
        idempotencyKey,
      );
      return { id: data?.id || null };
    },
  };
}
