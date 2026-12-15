-- ─────────────────────────────────────────────────────────────
-- v9: 첫 화면용 데이터 스냅샷 (8,000여 행을 1,000행씩 9번 받던 것을 1번 요청으로)
--
--   * dataset_snapshots: 동기화가 끝날 때마다 화면에 필요한 구루·보유 종목을 JSON 한 덩어리로 저장한다.
--   * refresh_dataset_snapshot(): 스냅샷을 다시 만든다. service_role(동기화 스크립트)만 실행할 수 있다.
--   * 익명 사용자는 스냅샷 SELECT 만 가능. 원본 테이블과 같은 공개 데이터만 담는다.
--   * 다른 테이블은 건드리지 않는다. 재실행해도 안전하다.
-- ─────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.dataset_snapshots (
  id              TEXT        PRIMARY KEY,
  payload         JSONB       NOT NULL,
  holdings_count  INTEGER     NOT NULL,
  built_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.dataset_snapshots IS '13F ARCADE 첫 화면용 데이터 스냅샷 (동기화 때 refresh_dataset_snapshot 으로 갱신)';

REVOKE ALL ON TABLE public.dataset_snapshots FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.dataset_snapshots TO anon, authenticated;
ALTER TABLE public.dataset_snapshots ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'dataset_snapshots' AND policyname = 'dataset_snapshots_public_read'
  ) THEN
    CREATE POLICY dataset_snapshots_public_read ON public.dataset_snapshots FOR SELECT TO anon, authenticated USING (true);
  END IF;
END $$;

-- 보유 종목은 열 이름을 한 번만 적고 값은 배열로 담아 크기를 줄인다 (holdingCols 순서 = 배열 순서)
CREATE OR REPLACE FUNCTION public.refresh_dataset_snapshot()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_payload JSONB;
  v_count   INTEGER;
BEGIN
  WITH latest AS (
    SELECT guru_id, max(synced_at) AS synced_at
    FROM public.guru_portfolios WHERE source = 'sec' GROUP BY guru_id
  ), h AS (
    SELECT p.* FROM public.guru_portfolios p
    JOIN latest l ON l.guru_id = p.guru_id AND l.synced_at = p.synced_at
    WHERE p.source = 'sec'
  )
  SELECT
    jsonb_build_object(
      'version', 1,
      'builtAt', now(),
      'gurus', COALESCE((SELECT jsonb_agg(to_jsonb(g) ORDER BY g.id) FROM public.gurus g), '[]'::jsonb),
      'holdingCols', jsonb_build_array(
        'guru_id', 'ticker', 'company_name', 'weight', 'shares_held', 'value_usd', 'reported_price',
        'change_type', 'change_code', 'change_percent', 'quarter', 'synced_at', 'position_type', 'cusip',
        'prev_shares', 'prev_value_usd', 'period_of_report', 'filing_url', 'source',
        'buying_streak', 'selling_streak', 'holding_quarters', 'first_held_quarter', 'first_held_before_window',
        'peak_weight', 'peak_weight_quarter', 'history_quarters'
      ),
      'holdings', COALESCE((
        SELECT jsonb_agg(jsonb_build_array(
          h.guru_id, h.ticker, h.company_name, h.weight, h.shares_held, h.value_usd, h.reported_price,
          h.change_type, h.change_code, h.change_percent, h.quarter, h.synced_at, h.position_type, h.cusip,
          h.prev_shares, h.prev_value_usd, h.period_of_report, h.filing_url, h.source,
          h.buying_streak, h.selling_streak, h.holding_quarters, h.first_held_quarter, h.first_held_before_window,
          h.peak_weight, h.peak_weight_quarter, h.history_quarters
        ) ORDER BY h.id) FROM h
      ), '[]'::jsonb),
      'lastRun', (
        SELECT to_jsonb(r) FROM (
          SELECT finished_at, quarter FROM public.sync_runs
          WHERE status = 'success' ORDER BY finished_at DESC NULLS LAST LIMIT 1
        ) r
      )
    ),
    (SELECT count(*)::int FROM h)
  INTO v_payload, v_count;

  INSERT INTO public.dataset_snapshots (id, payload, holdings_count, built_at)
  VALUES ('latest', v_payload, v_count, now())
  ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, holdings_count = EXCLUDED.holdings_count, built_at = EXCLUDED.built_at;

  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.refresh_dataset_snapshot() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_dataset_snapshot() TO service_role;
