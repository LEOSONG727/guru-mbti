// v20: 13F 알림 신청 웰컴 메일. DB 트리거(alert_subscribers INSERT)가 pg_net 으로 부른다.
// 필요한 비밀값: RESEND_API_KEY (Supabase → Edge Functions → Secrets). SUPABASE_* 는 자동으로 들어온다.
// 배포할 때 JWT 확인은 끈다(verify_jwt=false). 대신 x-alert-secret 을 DB 의 Vault 값과 맞춰 본다.
import { createHandler } from './handler.js';

Deno.serve(createHandler({ env: (name: string) => Deno.env.get(name) }));
