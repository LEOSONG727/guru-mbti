-- ─────────────────────────────────────────────────────────────
-- v9: 13F 알림 메일 발송 장부 + 수신 거부
--
--   * alert_subscribers 에 수신 거부용 토큰을 붙인다 (메일 하단 링크에 들어감, 신청자가 직접 넣을 수 없음).
--   * alert_digests: 새 13F 공시를 묶은 요약 1건 (어떤 기관을 이미 보냈는지 기억해 같은 내용을 다시 보내지 않음).
--   * alert_sends: 요약 × 신청자 발송 기록 (같은 사람에게 두 번 보내지 않고, 실패분만 다시 보냄).
--   * alert_unsubscribe(token): 익명으로 호출 가능. 토큰이 맞으면 신청 행을 바로 삭제한다
--     (개인정보처리방침: "수신 거부 시까지 보관, 철회 요청을 받으면 지체 없이 삭제").
--   * 장부 두 테이블은 anon/authenticated 에게 아무 권한도 주지 않는다 (service_role 전용).
--   * 기존 행·다른 테이블은 지우지 않는다. 재실행해도 안전하다.
-- ─────────────────────────────────────────────────────────────

ALTER TABLE public.alert_subscribers ADD COLUMN IF NOT EXISTS unsubscribe_token UUID NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX IF NOT EXISTS alert_subscribers_unsubscribe_token_key ON public.alert_subscribers (unsubscribe_token);

CREATE TABLE IF NOT EXISTS public.alert_digests (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  quarter           TEXT        NOT NULL,
  period_of_report  DATE        NOT NULL,
  guru_ids          TEXT[]      NOT NULL,
  subject           TEXT        NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS alert_digests_period_idx ON public.alert_digests (period_of_report, created_at DESC);

CREATE TABLE IF NOT EXISTS public.alert_sends (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  digest_id      BIGINT      NOT NULL REFERENCES public.alert_digests(id) ON DELETE CASCADE,
  subscriber_id  BIGINT      NOT NULL REFERENCES public.alert_subscribers(id) ON DELETE CASCADE,
  status         TEXT        NOT NULL CHECK (status IN ('sent', 'failed')),
  attempts       INTEGER     NOT NULL DEFAULT 1,
  provider_id    TEXT        NULL,
  error          TEXT        NULL,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT alert_sends_digest_subscriber_key UNIQUE (digest_id, subscriber_id)
);

REVOKE ALL ON TABLE public.alert_digests FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.alert_sends FROM PUBLIC, anon, authenticated;
ALTER TABLE public.alert_digests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alert_sends ENABLE ROW LEVEL SECURITY;

-- 수신 거부: 토큰을 아는 사람(메일 수신자)만 자기 신청을 지울 수 있다. 성공하면 true.
CREATE OR REPLACE FUNCTION public.alert_unsubscribe(p_token UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_token IS NULL THEN
    RETURN FALSE;
  END IF;
  DELETE FROM public.alert_subscribers WHERE unsubscribe_token = p_token;
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.alert_unsubscribe(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.alert_unsubscribe(UUID) TO anon, authenticated, service_role;
