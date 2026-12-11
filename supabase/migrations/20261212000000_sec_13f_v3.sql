-- ====================================================================
-- GURU-MBTI v3 · SEC EDGAR 공식 13F 수집용 마이그레이션 (비파괴 · 재실행 안전)
--  - 컬럼·테이블·인덱스·정책은 IF NOT EXISTS 로 추가만 하고, 뷰는 CREATE OR REPLACE.
--  - 다른 서비스 테이블(katalk 등)은 참조하지 않는다.
--  적용 순서: supabase_dataroma_schema.sql → 20261211000000_dataroma_sync_v2.sql → 이 파일
-- ====================================================================

-- 1) CUSIP → 티커 영구 캐시 (OpenFIGI)
CREATE TABLE IF NOT EXISTS public.cusip_ticker_map (
    cusip          VARCHAR(9) PRIMARY KEY,
    ticker         VARCHAR(20),
    name           TEXT,
    exch_code      VARCHAR(10),
    security_type  VARCHAR(60),
    figi           VARCHAR(12),
    resolved       BOOLEAN NOT NULL DEFAULT TRUE,
    source         VARCHAR(20) NOT NULL DEFAULT 'openfigi',
    mapped_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.cusip_ticker_map ENABLE ROW LEVEL SECURITY;

-- 2) SEC 13F 공시 원장
CREATE TABLE IF NOT EXISTS public.sec_filings (
    accession_number  VARCHAR(25) PRIMARY KEY,
    guru_id           VARCHAR(50) REFERENCES public.gurus(id) ON DELETE CASCADE,
    cik               VARCHAR(10) NOT NULL,
    form_type         VARCHAR(12) NOT NULL,          -- 13F-HR | 13F-HR/A
    amendment_type    VARCHAR(20),                   -- RESTATEMENT | NEW HOLDINGS
    period_of_report  DATE NOT NULL,
    filing_date       DATE NOT NULL,
    filing_url        TEXT NOT NULL,
    info_table_url    TEXT,
    entry_count       INTEGER,
    total_value_usd   BIGINT,
    sync_run_id       UUID,
    created_at        TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sec_filings_guru_period ON public.sec_filings(guru_id, period_of_report DESC);
ALTER TABLE public.sec_filings ENABLE ROW LEVEL SECURITY;

-- 3) gurus: SEC 메타
ALTER TABLE public.gurus ADD COLUMN IF NOT EXISTS category          VARCHAR(20) DEFAULT 'guru';  -- guru | institution
ALTER TABLE public.gurus ADD COLUMN IF NOT EXISTS sec_name          TEXT;
ALTER TABLE public.gurus ADD COLUMN IF NOT EXISTS period_of_report  DATE;
ALTER TABLE public.gurus ADD COLUMN IF NOT EXISTS filing_date       DATE;
ALTER TABLE public.gurus ADD COLUMN IF NOT EXISTS filing_url        TEXT;
ALTER TABLE public.gurus ADD COLUMN IF NOT EXISTS top5_weight       NUMERIC(6,2);
ALTER TABLE public.gurus ADD COLUMN IF NOT EXISTS prev_top5_weight  NUMERIC(6,2);
ALTER TABLE public.gurus ADD COLUMN IF NOT EXISTS is_stale          BOOLEAN DEFAULT FALSE;

-- 4) guru_portfolios: 옵션 구분 · 분기 diff · 공시 출처
ALTER TABLE public.guru_portfolios ADD COLUMN IF NOT EXISTS position_type    VARCHAR(5) NOT NULL DEFAULT 'STOCK';
ALTER TABLE public.guru_portfolios ADD COLUMN IF NOT EXISTS cusip            VARCHAR(9);
ALTER TABLE public.guru_portfolios ADD COLUMN IF NOT EXISTS change_code      VARCHAR(8);   -- NEW | ADD | REDUCE | SOLD | HOLD
ALTER TABLE public.guru_portfolios ADD COLUMN IF NOT EXISTS prev_shares      BIGINT;
ALTER TABLE public.guru_portfolios ADD COLUMN IF NOT EXISTS prev_value_usd   BIGINT;
ALTER TABLE public.guru_portfolios ADD COLUMN IF NOT EXISTS period_of_report DATE;
ALTER TABLE public.guru_portfolios ADD COLUMN IF NOT EXISTS filing_date      DATE;
ALTER TABLE public.guru_portfolios ADD COLUMN IF NOT EXISTS filing_url       TEXT;
ALTER TABLE public.guru_portfolios ADD COLUMN IF NOT EXISTS source           VARCHAR(10) DEFAULT 'dataroma';  -- dataroma | sec

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'guru_portfolios_position_type_check') THEN
    ALTER TABLE public.guru_portfolios
      ADD CONSTRAINT guru_portfolios_position_type_check CHECK (position_type IN ('STOCK', 'CALL', 'PUT'));
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_portfolios_source ON public.guru_portfolios(source);

-- 5) 공개 읽기 정책 (쓰기는 service_role 만)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'cusip_ticker_map' AND policyname = 'Allow public read on cusip_ticker_map') THEN
    CREATE POLICY "Allow public read on cusip_ticker_map" ON public.cusip_ticker_map FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'sec_filings' AND policyname = 'Allow public read on sec_filings') THEN
    CREATE POLICY "Allow public read on sec_filings" ON public.sec_filings FOR SELECT USING (true);
  END IF;
END $$;

-- 6) 컨센서스 뷰: 옵션(CALL/PUT)은 현물 컨센서스에서 제외 (컬럼 구성은 v2 와 동일)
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
WHERE p.position_type = 'STOCK'
GROUP BY p.ticker;
