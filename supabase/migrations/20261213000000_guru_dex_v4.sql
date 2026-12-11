-- ====================================================================
-- GURU-MBTI v4 · 4~6개 분기 히스토리 + 연속 매매 지표 (비파괴 · 재실행 안전)
--  - 추가만 한다 (CREATE ... IF NOT EXISTS / ADD COLUMN IF NOT EXISTS).
--  적용 순서: ... → 20261212000000_sec_13f_v3.sql → 이 파일
-- ====================================================================

-- 1) 구루 × 분기 × 포지션 히스토리
CREATE TABLE IF NOT EXISTS public.guru_quarterly_holdings (
    id                BIGSERIAL PRIMARY KEY,
    guru_id           VARCHAR(50) NOT NULL REFERENCES public.gurus(id) ON DELETE CASCADE,
    period_of_report  DATE NOT NULL,
    quarter           VARCHAR(10),
    cusip             VARCHAR(9),
    ticker            VARCHAR(20) NOT NULL,
    company_name      VARCHAR(200),
    position_type     VARCHAR(5) NOT NULL DEFAULT 'STOCK',
    shares            BIGINT,
    value_usd         BIGINT,
    weight            NUMERIC(6,2),
    change_code       VARCHAR(8),          -- NEW | ADD | REDUCE | SOLD | HOLD | NULL(가장 오래된 분기)
    change_percent    NUMERIC(8,2),
    filing_url        TEXT,
    sync_run_id       UUID,
    synced_at         TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_gqh_guru_ticker_period ON public.guru_quarterly_holdings(guru_id, ticker, period_of_report);
CREATE INDEX IF NOT EXISTS idx_gqh_guru_run ON public.guru_quarterly_holdings(guru_id, sync_run_id);
ALTER TABLE public.guru_quarterly_holdings ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'guru_quarterly_holdings_position_type_check') THEN
    ALTER TABLE public.guru_quarterly_holdings
      ADD CONSTRAINT guru_quarterly_holdings_position_type_check CHECK (position_type IN ('STOCK', 'CALL', 'PUT'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'guru_quarterly_holdings' AND policyname = 'Allow public read on guru_quarterly_holdings') THEN
    CREATE POLICY "Allow public read on guru_quarterly_holdings" ON public.guru_quarterly_holdings FOR SELECT USING (true);
  END IF;
END $$;

-- 2) 현재 보유 행: 연속 매매·장기 보유 지표
ALTER TABLE public.guru_portfolios ADD COLUMN IF NOT EXISTS buying_streak            SMALLINT;
ALTER TABLE public.guru_portfolios ADD COLUMN IF NOT EXISTS selling_streak           SMALLINT;
ALTER TABLE public.guru_portfolios ADD COLUMN IF NOT EXISTS holding_quarters         SMALLINT;
ALTER TABLE public.guru_portfolios ADD COLUMN IF NOT EXISTS first_held_quarter       VARCHAR(10);
ALTER TABLE public.guru_portfolios ADD COLUMN IF NOT EXISTS first_held_before_window BOOLEAN;
ALTER TABLE public.guru_portfolios ADD COLUMN IF NOT EXISTS peak_weight              NUMERIC(6,2);
ALTER TABLE public.guru_portfolios ADD COLUMN IF NOT EXISTS peak_weight_quarter      VARCHAR(10);
ALTER TABLE public.guru_portfolios ADD COLUMN IF NOT EXISTS history_quarters         SMALLINT;

-- 3) 구루: 직전 분기 포트폴리오 규모(증감률) · 수집된 분기 수
ALTER TABLE public.gurus ADD COLUMN IF NOT EXISTS prev_portfolio_value_usd BIGINT;
ALTER TABLE public.gurus ADD COLUMN IF NOT EXISTS history_quarters         SMALLINT;
