// v20: 웰컴 메일 요청 처리 (Deno·Node 공용, 의존성 주입으로 테스트)
//   1) DB 에서 이 신청을 '보내는 중'으로 잡는다 — 비밀값이 틀리거나 이미 보냈으면 아무것도 안 한다
//   2) Resend 로 보낸다 (429·5xx·네트워크 오류는 최대 3번까지, 같은 Idempotency-Key 라 두 통이 되지 않음)
//   3) 결과(sent/failed)를 기록한다. 기록이 끝내 안 되면 행이 sending 으로 남고, DB 의 재시도 작업이
//      10분 뒤 다시 부른다 (같은 Idempotency-Key 라 메일은 한 통). 이메일 주소는 로그에 남기지 않는다.
import { buildWelcomeEmail } from './email.js';

export const RESEND_URL = 'https://api.resend.com/emails';
export const DEFAULT_FROM = '13F ARCADE <alerts@13farcade.com>';
// alerts@ 은 받는 메일함이 없어, 회신(수신 거부 요청 등)은 사이트 공개 문의 주소로 받는다
export const DEFAULT_REPLY_TO = '13farcade@gmail.com';
const RETRY_WAITS_MS = [1500, 4000];
const TIMEOUT_MS = 8000; // 상대가 답이 없을 때 함수가 붙잡혀 있지 않게

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export function createHandler({
  env,
  fetchImpl = (...args) => fetch(...args),
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  now = () => new Date(),
  logger = console,
}) {
  async function rpc(name, args) {
    const key = env('SUPABASE_SERVICE_ROLE_KEY');
    const res = await fetchImpl(`${env('SUPABASE_URL')}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`${name} HTTP ${res.status}`);
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }

  async function send(message, idempotencyKey) {
    for (let attempt = 0; ; attempt += 1) {
      let error;
      let retryable = true;
      try {
        const res = await fetchImpl(RESEND_URL, {
          method: 'POST',
          headers: { Authorization: `Bearer ${env('RESEND_API_KEY')}`, 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
          body: JSON.stringify(message),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) return data?.id || null;
        retryable = res.status === 429 || res.status >= 500;
        error = new Error(`Resend HTTP ${res.status} ${String(data?.name || '').slice(0, 60)}`.trim());
      } catch (err) {
        error = new Error(`Resend 연결 실패: ${err?.name || 'Error'}`);
      }
      if (!retryable || attempt >= RETRY_WAITS_MS.length) throw error;
      await sleep(RETRY_WAITS_MS[attempt]);
    }
  }

  /** 보낸 결과를 기록한다. 잠깐의 오류로 'sending' 에 멈추지 않게 몇 번 더 해 본다 */
  async function record(args) {
    for (let attempt = 0; ; attempt += 1) {
      try {
        await rpc('alert_welcome_finish', args);
        return true;
      } catch (err) {
        if (attempt >= RETRY_WAITS_MS.length) {
          logger.error(`[WELCOME] 신청 #${args.p_id} 결과 기록 실패: ${err.message}`);
          return false;
        }
        await sleep(RETRY_WAITS_MS[attempt]);
      }
    }
  }

  return async function handle(req) {
    if (req.method !== 'POST') return json(405, { status: 'method-not-allowed' });
    const secret = req.headers.get('x-alert-secret');
    const body = await req.json().catch(() => null);
    const id = body?.id;
    if (!secret || !Number.isSafeInteger(id) || id <= 0) return json(400, { status: 'bad-request' });
    // 키가 없으면 행을 잡지 않는다 → 키를 넣은 뒤 다시 요청하면 보낼 수 있다
    if (!env('RESEND_API_KEY')) {
      logger.error('[WELCOME] RESEND_API_KEY 가 없어 보내지 못함');
      return json(503, { status: 'not-configured' });
    }

    let sub;
    try {
      const rows = await rpc('alert_welcome_claim', { p_secret: secret, p_id: id });
      sub = Array.isArray(rows) ? rows[0] : null;
    } catch (err) {
      logger.error(`[WELCOME] 신청 #${id} 조회 실패: ${err.message}`);
      return json(500, { status: 'claim-failed' });
    }
    if (!sub) return json(200, { status: 'noop' });

    let providerId = null;
    let error = null;
    try {
      const mail = buildWelcomeEmail({
        unsubscribeToken: sub.unsubscribe_token,
        tickers: sub.tickers,
        guruId: sub.guru_id,
        guruName: sub.guru_name,
        now: now(),
      });
      providerId = await send(
        { from: env('ALERT_FROM_EMAIL') || DEFAULT_FROM, to: [sub.email], reply_to: String(env('ALERT_REPLY_TO') || '').trim() || DEFAULT_REPLY_TO, ...mail },
        `13f-welcome-${id}-${sub.unsubscribe_token}`,
      );
    } catch (err) {
      error = err.message;
      logger.error(`[WELCOME] 신청 #${id} 발송 실패: ${error}`);
    }
    const recorded = await record({ p_id: id, p_provider_id: providerId, p_error: error });
    if (!recorded) return json(500, { status: 'record-failed' });
    return json(error ? 502 : 200, { status: error ? 'failed' : 'sent' });
  };
}
