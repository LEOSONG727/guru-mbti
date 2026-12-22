-- ─────────────────────────────────────────────────────────────
-- v20: 알림 신청 웰컴 메일 (신청 1건에 1통)
--
--   신청(INSERT) → 트리거 → pg_net 으로 Edge Function(alert-welcome) 호출 → Resend 발송 → 결과 기록
--
--   * 신청 저장이 먼저다. 메일 쪽에서 무슨 오류가 나도 신청은 그대로 저장된다.
--   * 한 신청에 한 번만: 함수가 보내기 직전에 alert_welcome_claim 으로 행을 잡고(sending), 잡힌 행은 다시 못 잡는다.
--   * 남의 주소를 대량으로 넣는 장난 대비: 최근 1시간 30건·24시간 60건을 넘으면 웰컴 메일만 건너뛴다(skipped).
--     신청 자체는 받는다. (Resend 무료 한도 하루 100통 중 일부는 월요일 요약 몫으로 남긴다)
--   * Edge Function 호출용 비밀값은 여기서 무작위로 만들어 Vault 에만 둔다 (저장소·로그에 남지 않음).
--   * 새 열·함수는 anon/authenticated 에게 열지 않는다. 기존 행에는 메일을 보내지 않는다. 재실행해도 안전하다.
-- ─────────────────────────────────────────────────────────────

ALTER TABLE public.alert_subscribers
  ADD COLUMN IF NOT EXISTS welcome_status TEXT NULL
    CONSTRAINT alert_subscribers_welcome_status_check CHECK (welcome_status IN ('sending', 'sent', 'failed', 'skipped')),
  ADD COLUMN IF NOT EXISTS welcome_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS welcome_provider_id TEXT NULL,
  ADD COLUMN IF NOT EXISTS welcome_error TEXT NULL;

COMMENT ON COLUMN public.alert_subscribers.welcome_status IS '웰컴 메일: NULL(아직) · sending · sent · failed · skipped(한도 초과)';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'alert_welcome_secret') THEN
    PERFORM vault.create_secret(
      replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
      'alert_welcome_secret',
      '13F ARCADE 웰컴 메일 Edge Function 호출용'
    );
  END IF;
END $$;

-- 웰컴 메일 요청. 트리거가 부르고, 실패한 1건을 다시 보낼 때 SQL 편집기에서 직접 부를 수도 있다:
--   SELECT public.alert_welcome_request(신청 id);
CREATE OR REPLACE FUNCTION public.alert_welcome_request(p_id BIGINT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_secret TEXT;
BEGIN
  SELECT decrypted_secret INTO v_secret FROM vault.decrypted_secrets WHERE name = 'alert_welcome_secret';
  IF v_secret IS NULL THEN
    RETURN 'no-secret';
  END IF;
  PERFORM net.http_post(
    url := 'https://csvgjpckinbiexyrirsi.supabase.co/functions/v1/alert-welcome',
    body := jsonb_build_object('id', p_id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-alert-secret', v_secret),
    timeout_milliseconds := 30000
  );
  RETURN 'requested';
END;
$$;

CREATE OR REPLACE FUNCTION public.alert_welcome_on_signup()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_hour INTEGER;
  v_day  INTEGER;
BEGIN
  SELECT count(*) FILTER (WHERE created_at > now() - interval '1 hour'), count(*)
    INTO v_hour, v_day
    FROM public.alert_subscribers
   WHERE created_at > now() - interval '24 hours';
  IF v_hour > 30 OR v_day > 60 THEN
    UPDATE public.alert_subscribers SET welcome_status = 'skipped', welcome_at = now() WHERE id = NEW.id;
  ELSE
    PERFORM public.alert_welcome_request(NEW.id);
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  -- 메일 요청이 실패해도 신청은 저장한다
  RAISE WARNING 'alert_welcome_on_signup: %', SQLERRM;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS alert_subscribers_welcome ON public.alert_subscribers;
CREATE TRIGGER alert_subscribers_welcome
  AFTER INSERT ON public.alert_subscribers
  FOR EACH ROW EXECUTE FUNCTION public.alert_welcome_on_signup();

-- Edge Function 전용: 비밀값이 맞고 아직 안 보낸 신청이면 '보내는 중'으로 바꾸고 메일에 필요한 것만 돌려준다.
CREATE OR REPLACE FUNCTION public.alert_welcome_claim(p_secret TEXT, p_id BIGINT)
RETURNS TABLE (email TEXT, unsubscribe_token UUID, tickers TEXT[], guru_id TEXT, guru_name TEXT)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  UPDATE public.alert_subscribers s
     SET welcome_status = 'sending', welcome_at = now(), welcome_error = NULL
   WHERE s.id = p_id
     AND (s.welcome_status IS NULL OR s.welcome_status IN ('failed', 'skipped'))
     AND EXISTS (
       SELECT 1 FROM vault.decrypted_secrets v
        WHERE v.name = 'alert_welcome_secret' AND v.decrypted_secret = p_secret
     )
  RETURNING s.email, s.unsubscribe_token, s.tickers, s.guru_id,
            (SELECT g.name_kr::text FROM public.gurus g WHERE g.id::text = s.guru_id);
$$;

CREATE OR REPLACE FUNCTION public.alert_welcome_finish(p_id BIGINT, p_provider_id TEXT, p_error TEXT)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  UPDATE public.alert_subscribers
     SET welcome_status = CASE WHEN p_error IS NULL THEN 'sent' ELSE 'failed' END,
         welcome_at = now(), welcome_provider_id = p_provider_id, welcome_error = left(p_error, 300)
   WHERE id = p_id AND welcome_status = 'sending';
$$;

REVOKE ALL ON FUNCTION public.alert_welcome_request(BIGINT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.alert_welcome_on_signup() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.alert_welcome_claim(TEXT, BIGINT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.alert_welcome_finish(BIGINT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.alert_welcome_claim(TEXT, BIGINT) TO service_role;
GRANT EXECUTE ON FUNCTION public.alert_welcome_finish(BIGINT, TEXT, TEXT) TO service_role;
