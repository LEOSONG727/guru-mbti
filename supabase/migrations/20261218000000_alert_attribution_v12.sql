-- ─────────────────────────────────────────────────────────────
-- v12: 알림 신청 유입 경로 기록 (무료 utm 집계)
--
-- 무엇: alert_subscribers 에 첫 방문의 utm_source/medium/campaign/content, 이전 사이트 도메인,
--       처음 연 경로를 담는 빈 열(NULL 허용)을 붙이고, 캠페인별 신청 수를 세는 뷰를 만든다.
-- 보안
--   * 익명(anon)·로그인(authenticated)은 새 열도 INSERT 만 가능 (SELECT 는 여전히 막힘).
--   * 집계 뷰는 service_role(서버 스크립트·대시보드)만 읽는다. security_invoker 로 RLS 를 그대로 따른다.
--   * 기존 행·다른 테이블은 건드리지 않는다. 재실행해도 안전하다(IF NOT EXISTS / OR REPLACE).
-- 참고: 수신 거부하면 행이 지워지므로, 뷰의 숫자는 "지금 남아 있는 신청자" 기준이다.
-- ─────────────────────────────────────────────────────────────

ALTER TABLE public.alert_subscribers
  ADD COLUMN IF NOT EXISTS utm_source   TEXT NULL CONSTRAINT alert_subscribers_utm_source_check   CHECK (utm_source   ~ '^[a-z0-9._~+-]{1,64}$'),
  ADD COLUMN IF NOT EXISTS utm_medium   TEXT NULL CONSTRAINT alert_subscribers_utm_medium_check   CHECK (utm_medium   ~ '^[a-z0-9._~+-]{1,64}$'),
  ADD COLUMN IF NOT EXISTS utm_campaign TEXT NULL CONSTRAINT alert_subscribers_utm_campaign_check CHECK (utm_campaign ~ '^[a-z0-9._~+-]{1,64}$'),
  ADD COLUMN IF NOT EXISTS utm_content  TEXT NULL CONSTRAINT alert_subscribers_utm_content_check  CHECK (utm_content  ~ '^[a-z0-9._~+-]{1,64}$'),
  ADD COLUMN IF NOT EXISTS referrer_host TEXT NULL CONSTRAINT alert_subscribers_referrer_host_check CHECK (char_length(referrer_host) <= 253 AND referrer_host ~ '^[a-z0-9.-]+$'),
  ADD COLUMN IF NOT EXISTS landing_path TEXT NULL CONSTRAINT alert_subscribers_landing_path_check CHECK (landing_path ~ '^/[A-Za-z0-9._~%/-]{0,199}$');

COMMENT ON COLUMN public.alert_subscribers.utm_source IS '첫 방문 링크의 utm_source (예: x)';
COMMENT ON COLUMN public.alert_subscribers.referrer_host IS '첫 방문 때 이전 사이트 도메인만 (예: t.co). 전체 URL 은 저장하지 않음';
COMMENT ON COLUMN public.alert_subscribers.landing_path IS '첫 방문 때 연 경로 (쿼리 없이)';

GRANT INSERT (utm_source, utm_medium, utm_campaign, utm_content, referrer_host, landing_path)
  ON TABLE public.alert_subscribers TO anon, authenticated;

-- 캠페인별 신청 수. utm 이 없으면 유입 도메인(ref:t.co), 그것도 없으면 (direct)
CREATE OR REPLACE VIEW public.alert_signup_attribution
WITH (security_invoker = true) AS
SELECT
  COALESCE(utm_source, 'ref:' || referrer_host, '(direct)') AS source,
  COALESCE(utm_medium, '-')   AS medium,
  COALESCE(utm_campaign, '-') AS campaign,
  COALESCE(utm_content, '-')  AS content,
  count(*)::INT               AS signups,
  min(created_at)             AS first_signup_at,
  max(created_at)             AS last_signup_at
FROM public.alert_subscribers
GROUP BY 1, 2, 3, 4;

COMMENT ON VIEW public.alert_signup_attribution IS '알림 신청자 수를 유입 경로(utm)별로 센다. service_role 전용';

REVOKE ALL ON public.alert_signup_attribution FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.alert_signup_attribution TO service_role;
