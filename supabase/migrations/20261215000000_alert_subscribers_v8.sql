-- ─────────────────────────────────────────────────────────────
-- v8: 다음 분기 13F 속보 알림 이메일 신청 (수요 검증용)
--
-- 보안 원칙
--   * 익명(anon)·로그인(authenticated) 사용자는 INSERT 만 가능하다. SELECT / UPDATE / DELETE 는
--     테이블 권한(GRANT)과 RLS 두 겹으로 막아, 남의 이메일을 읽거나 지울 수 없다.
--   * 목록 조회·발송·삭제는 service_role(서버 스크립트) 또는 대시보드에서만 한다.
--   * 다른 테이블은 건드리지 않는다. 재실행해도 안전하다(IF NOT EXISTS / 정책 존재 확인).
-- ─────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.alert_subscribers (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email       TEXT        NOT NULL,
  source_page TEXT        NOT NULL DEFAULT 'home',
  guru_id     TEXT        NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT alert_subscribers_email_key UNIQUE (email),
  -- 앱이 소문자·공백 제거로 정규화해서 보낸다. 대소문자만 다른 중복 신청을 DB 에서도 막는다.
  CONSTRAINT alert_subscribers_email_normalized CHECK (email = lower(btrim(email))),
  CONSTRAINT alert_subscribers_email_format CHECK (
    char_length(email) BETWEEN 6 AND 254 AND email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[a-z]{2,}$'
  ),
  CONSTRAINT alert_subscribers_source_page_check CHECK (source_page IN ('home', 'guru')),
  CONSTRAINT alert_subscribers_guru_id_check CHECK (guru_id IS NULL OR guru_id ~ '^[a-z0-9][a-z0-9-]{0,79}$')
);

COMMENT ON TABLE public.alert_subscribers IS '13F ARCADE 다음 분기 13F 공시 알림 이메일 신청 (anon INSERT 전용)';

CREATE INDEX IF NOT EXISTS alert_subscribers_created_at_idx ON public.alert_subscribers (created_at DESC);

-- 1겹: 테이블 권한. Supabase 기본 권한(anon/authenticated 전체 허용)을 걷어내고 INSERT 컬럼만 연다.
REVOKE ALL ON TABLE public.alert_subscribers FROM PUBLIC, anon, authenticated;
GRANT INSERT (email, source_page, guru_id) ON TABLE public.alert_subscribers TO anon, authenticated;

-- 2겹: RLS. INSERT 정책만 두고 SELECT/UPDATE/DELETE 정책은 만들지 않는다 (= 전면 거부).
ALTER TABLE public.alert_subscribers ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'alert_subscribers' AND policyname = 'alert_subscribers_insert_only'
  ) THEN
    CREATE POLICY alert_subscribers_insert_only ON public.alert_subscribers
      FOR INSERT TO anon, authenticated
      WITH CHECK (true);
  END IF;
END $$;
