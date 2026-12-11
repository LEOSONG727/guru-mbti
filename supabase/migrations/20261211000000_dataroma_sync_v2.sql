-- ====================================================================
-- GURU-MBTI · 한국판 Dataroma v2 마이그레이션 (비파괴 · 재실행 안전)
--  - 기존 테이블/데이터를 DROP/TRUNCATE 하지 않는다.
--  - 컬럼·테이블·뷰·정책은 모두 IF NOT EXISTS / OR REPLACE 로 추가만 한다.
--  적용: Supabase SQL Editor 에 붙여넣어 실행 (supabase_dataroma_schema.sql 이후)
-- ====================================================================

-- 1) gurus: 동기화 메타데이터
ALTER TABLE public.gurus ADD COLUMN IF NOT EXISTS dataroma_code       VARCHAR(20);
ALTER TABLE public.gurus ADD COLUMN IF NOT EXISTS quarter             VARCHAR(10);   -- '2025-Q3'
ALTER TABLE public.gurus ADD COLUMN IF NOT EXISTS portfolio_date      DATE;
ALTER TABLE public.gurus ADD COLUMN IF NOT EXISTS holdings_count      INTEGER;
ALTER TABLE public.gurus ADD COLUMN IF NOT EXISTS portfolio_value_usd BIGINT;
ALTER TABLE public.gurus ADD COLUMN IF NOT EXISTS last_synced_at      TIMESTAMPTZ;

-- 2) guru_portfolios: 스냅샷 식별자 (insert → delete 순 원자적 교체용)
ALTER TABLE public.guru_portfolios ADD COLUMN IF NOT EXISTS quarter     VARCHAR(10);
ALTER TABLE public.guru_portfolios ADD COLUMN IF NOT EXISTS sync_run_id UUID;
ALTER TABLE public.guru_portfolios ADD COLUMN IF NOT EXISTS synced_at   TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_portfolios_guru_run ON public.guru_portfolios(guru_id, sync_run_id);

-- 3) 동기화 실행 기록
CREATE TABLE IF NOT EXISTS public.sync_runs (
    id             UUID PRIMARY KEY,
    status         VARCHAR(20) NOT NULL,          -- 'success' | 'failed'
    quarter        VARCHAR(10),
    gurus_count    INTEGER,
    holdings_count INTEGER,
    exits_count    INTEGER,
    error          TEXT,
    started_at     TIMESTAMPTZ DEFAULT NOW(),
    finished_at    TIMESTAMPTZ
);
ALTER TABLE public.sync_runs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'sync_runs' AND policyname = 'Allow public read on sync_runs') THEN
    CREATE POLICY "Allow public read on sync_runs" ON public.sync_runs FOR SELECT USING (true);
  END IF;
END $$;

-- 4) 종목별 컨센서스 뷰 (최신 스냅샷 기준 · SQL 소비자/대시보드용)
--    프론트엔드는 동일 로직을 src/lib/consensus.js 로 계산한다 (단위 테스트 대상).
CREATE OR REPLACE VIEW public.v_stock_consensus
WITH (security_invoker = true) AS
SELECT
  p.ticker,
  MAX(p.company_name)                                                   AS company_name,
  COUNT(DISTINCT p.guru_id) FILTER (WHERE p.weight > 0)                 AS holder_count,
  COUNT(DISTINCT p.guru_id) FILTER (WHERE p.change_type IN ('신규','추가')) AS buy_count,
  COUNT(DISTINCT p.guru_id) FILTER (WHERE p.change_type = '신규')         AS new_count,
  COUNT(DISTINCT p.guru_id) FILTER (WHERE p.change_type IN ('축소','청산')) AS sell_count,
  COUNT(DISTINCT p.guru_id) FILTER (WHERE p.change_type = '청산')         AS exit_count,
  ROUND(AVG(p.weight) FILTER (WHERE p.weight > 0), 2)                   AS avg_weight
FROM public.guru_portfolios p
GROUP BY p.ticker;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    GRANT SELECT ON public.v_stock_consensus TO anon;
    GRANT SELECT ON public.sync_runs TO anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT SELECT ON public.v_stock_consensus TO authenticated;
    GRANT SELECT ON public.sync_runs TO authenticated;
  END IF;
END $$;
