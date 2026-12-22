-- ─────────────────────────────────────────────────────────────
-- v21: 웰컴 메일 보강 (한도 우회 막기 · 멈춘 발송 다시 보내기)
--
--   * 발송 요청 기록(alert_welcome_log): 수신 거부로 신청 행이 지워져도 한도 계산에는 남는다.
--     신청 → 수신 거부 → 다시 신청을 반복해 하루 한도를 넘기는 일을 막는다.
--     신청 번호와 시각만 적고 이메일은 적지 않으며, 이틀이 지나면 지운다.
--   * 한 번에 하나씩 세기(advisory lock): 동시에 들어온 신청이 서로를 못 보고 한도를 넘는 일을 막는다.
--   * 같은 메일함의 별칭(name+1@, 지메일 점)으로 24시간 안에 또 신청하면 웰컴 메일은 건너뛴다.
--   * 신청 자체도 1시간 100건 · 24시간 300건을 넘으면 받지 않는다 (가짜 주소로 월요일 메일 명단이 불어나는 것 방지).
--   * 발송 중 멈춘 행(sending)과 실패한 행은 15분마다 다시 시도한다. 한 신청에 최대 3번, 신청 뒤 20시간까지.
--     Resend 는 같은 Idempotency-Key 를 24시간 기억하므로 이 안에서는 두 통이 가지 않는다.
--   * 저장소에 없던 관심 종목 형식 제약(운영 DB 에는 이미 있음)을 적어 둔다.
--   * 기존 행은 지우거나 고치지 않는다. 재실행해도 안전하다.
-- ─────────────────────────────────────────────────────────────

-- 1) 관심 종목 형식 제약: 운영 DB 에 이미 있으면 그대로 둔다
DO $$
BEGIN
  IF to_regprocedure('public.guru_valid_tickers(text[])') IS NULL THEN
    CREATE FUNCTION public.guru_valid_tickers(p TEXT[]) RETURNS BOOLEAN
    LANGUAGE sql IMMUTABLE SET search_path = ''
    AS $f$ SELECT cardinality(p) <= 50 AND coalesce(bool_and(t ~ '^[A-Z][A-Z0-9.\-]{0,11}$'), true) FROM unnest(p) AS t $f$;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.alert_subscribers'::regclass AND conname = 'alert_subscribers_tickers_check'
  ) THEN
    ALTER TABLE public.alert_subscribers
      ADD CONSTRAINT alert_subscribers_tickers_check CHECK (public.guru_valid_tickers(tickers));
  END IF;
END $$;

-- 2) 발송 요청 기록
CREATE TABLE IF NOT EXISTS public.alert_welcome_log (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  subscriber_id BIGINT      NOT NULL,
  requested_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.alert_welcome_log IS '웰컴 메일 발송 요청 기록 (한도 계산용, 이메일 없음, 이틀 보관). service_role 전용';
CREATE INDEX IF NOT EXISTS alert_welcome_log_requested_at_idx ON public.alert_welcome_log (requested_at);
REVOKE ALL ON TABLE public.alert_welcome_log FROM PUBLIC, anon, authenticated;
ALTER TABLE public.alert_welcome_log ENABLE ROW LEVEL SECURITY;

-- 같은 메일함인지 비교하는 값: '+' 뒤를 떼고, 지메일은 점도 뗀다
CREATE OR REPLACE FUNCTION public.alert_mailbox_key(p_email TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE WHEN split_part(p_email, '@', 2) IN ('gmail.com', 'googlemail.com')
              THEN replace(split_part(split_part(p_email, '@', 1), '+', 1), '.', '') || '@gmail.com'
              ELSE split_part(split_part(p_email, '@', 1), '+', 1) || '@' || split_part(p_email, '@', 2) END;
$$;

-- 지금 웰컴 메일을 더 보내도 되는지. 부르는 쪽이 먼저 잠금을 잡는다.
CREATE OR REPLACE FUNCTION public.alert_welcome_has_room()
RETURNS BOOLEAN
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT count(*) FILTER (WHERE requested_at > now() - interval '1 hour') < 30 AND count(*) < 60
    FROM public.alert_welcome_log
   WHERE requested_at > now() - interval '24 hours';
$$;

-- 3) 신청이 비정상으로 몰리면 받지 않는다. 화면에는 "잠시 후 다시 시도해 주세요"가 나온다.
CREATE OR REPLACE FUNCTION public.alert_signup_throttle()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_hour INTEGER;
  v_day  INTEGER;
BEGIN
  PERFORM pg_advisory_xact_lock(1361202100);
  SELECT count(*) FILTER (WHERE created_at > now() - interval '1 hour'), count(*)
    INTO v_hour, v_day
    FROM public.alert_subscribers
   WHERE created_at > now() - interval '24 hours';
  IF v_hour >= 100 OR v_day >= 300 THEN
    RAISE EXCEPTION 'alert signup is busy' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS alert_subscribers_throttle ON public.alert_subscribers;
CREATE TRIGGER alert_subscribers_throttle
  BEFORE INSERT ON public.alert_subscribers
  FOR EACH ROW EXECUTE FUNCTION public.alert_signup_throttle();

-- 4) 신청 뒤 웰컴 메일 요청
CREATE OR REPLACE FUNCTION public.alert_welcome_on_signup()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(1361202100);
  DELETE FROM public.alert_welcome_log WHERE requested_at < now() - interval '2 days';
  IF NOT public.alert_welcome_has_room() OR EXISTS (
    SELECT 1 FROM public.alert_subscribers s
     WHERE s.id <> NEW.id AND s.created_at > now() - interval '24 hours'
       AND public.alert_mailbox_key(s.email) = public.alert_mailbox_key(NEW.email)
  ) THEN
    UPDATE public.alert_subscribers SET welcome_status = 'skipped', welcome_at = now() WHERE id = NEW.id;
  ELSE
    INSERT INTO public.alert_welcome_log (subscriber_id) VALUES (NEW.id);
    PERFORM public.alert_welcome_request(NEW.id);
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  -- 메일 요청이 실패해도 신청은 저장한다
  RAISE WARNING 'alert_welcome_on_signup: %', SQLERRM;
  RETURN NULL;
END;
$$;

-- 5) 보내는 중에 멈춘 행도 10분 뒤 다시 잡을 수 있다 (23시간까지: Resend 가 같은 키를 기억하는 동안만)
CREATE OR REPLACE FUNCTION public.alert_welcome_claim(p_secret TEXT, p_id BIGINT)
RETURNS TABLE (email TEXT, unsubscribe_token UUID, tickers TEXT[], guru_id TEXT, guru_name TEXT)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  UPDATE public.alert_subscribers s
     SET welcome_status = 'sending', welcome_at = now(), welcome_error = NULL
   WHERE s.id = p_id
     AND (s.welcome_status IS NULL OR s.welcome_status IN ('failed', 'skipped')
          OR (s.welcome_status = 'sending'
              AND s.welcome_at < now() - interval '10 minutes'
              AND s.created_at > now() - interval '23 hours'))
     AND EXISTS (
       SELECT 1 FROM vault.decrypted_secrets v
        WHERE v.name = 'alert_welcome_secret' AND v.decrypted_secret = p_secret
     )
  RETURNING s.email, s.unsubscribe_token, s.tickers, s.guru_id,
            (SELECT g.name_kr::text FROM public.gurus g WHERE g.id::text = s.guru_id);
$$;

-- 6) 실패·멈춤·요청 유실을 다시 시도한다. 돌려주는 값은 이번에 다시 요청한 건수
CREATE OR REPLACE FUNCTION public.alert_welcome_retry()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id BIGINT;
  v_n  INTEGER := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(1361202100);
  FOR v_id IN
    SELECT s.id FROM public.alert_subscribers s
     WHERE s.created_at BETWEEN now() - interval '20 hours' AND now() - interval '10 minutes'
       AND (s.welcome_status IS NULL OR s.welcome_status = 'failed' OR s.welcome_status = 'sending')
       AND coalesce(s.welcome_at, s.created_at) < now() - interval '10 minutes'
       AND (SELECT count(*) FROM public.alert_welcome_log l WHERE l.subscriber_id = s.id) < 3
     ORDER BY s.id
     LIMIT 10
  LOOP
    EXIT WHEN NOT public.alert_welcome_has_room();
    INSERT INTO public.alert_welcome_log (subscriber_id) VALUES (v_id);
    PERFORM public.alert_welcome_request(v_id);
    v_n := v_n + 1;
  END LOOP;
  RETURN v_n;
END;
$$;

REVOKE ALL ON FUNCTION public.alert_mailbox_key(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.alert_welcome_has_room() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.alert_signup_throttle() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.alert_welcome_on_signup() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.alert_welcome_claim(TEXT, BIGINT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.alert_welcome_retry() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.alert_welcome_claim(TEXT, BIGINT) TO service_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('alert-welcome-retry', '*/15 * * * *', 'SELECT public.alert_welcome_retry()');
  END IF;
END $$;
