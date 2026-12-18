-- ─────────────────────────────────────────────────────────────
-- v16: 종목 · 워치리스트 맞춤 13F 알림 구독 지원 (비파괴 · 재실행 안전)
--
--   1) alert_subscribers.tickers (TEXT[] NOT NULL DEFAULT '{}') 컬럼 추가
--   2) alert_subscribers_tickers_limit: 최대 20개 티커 제한 (DO $$ 확인)
--   3) alert_subscribers_source_page_check: 'home', 'guru', 'stock', 'watchlist' 허용
--   4) anon / authenticated 에게 tickers 컬럼 INSERT 권한 부여 (SELECT 차단 유지)
-- ─────────────────────────────────────────────────────────────

ALTER TABLE public.alert_subscribers
  ADD COLUMN IF NOT EXISTS tickers TEXT[] NOT NULL DEFAULT '{}';

COMMENT ON COLUMN public.alert_subscribers.tickers IS '구독자가 관심 등록한 미국 주식 티커 목록 (최대 20개)';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.alert_subscribers'::regclass
      AND conname = 'alert_subscribers_tickers_limit'
  ) THEN
    ALTER TABLE public.alert_subscribers
      ADD CONSTRAINT alert_subscribers_tickers_limit
      CHECK (cardinality(tickers) <= 20);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.alert_subscribers'::regclass
      AND conname = 'alert_subscribers_source_page_check'
      AND pg_get_constraintdef(oid) LIKE '%watchlist%'
  ) THEN
    ALTER TABLE public.alert_subscribers
      DROP CONSTRAINT IF EXISTS alert_subscribers_source_page_check;
    ALTER TABLE public.alert_subscribers
      ADD CONSTRAINT alert_subscribers_source_page_check
      CHECK (source_page IN ('home', 'guru', 'stock', 'watchlist'));
  END IF;
END $$;

GRANT INSERT (tickers) ON TABLE public.alert_subscribers TO anon, authenticated;
