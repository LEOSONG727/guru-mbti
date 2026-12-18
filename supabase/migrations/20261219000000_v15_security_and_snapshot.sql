-- ─────────────────────────────────────────────────────────────
-- v15: 보안(RLS) · 인덱스 · 스냅샷 경량화 마이그레이션 (비파괴 · 재실행 안전)
--
--   1) alert_sends(subscriber_id) 외래키 인덱스 추가 (unindexed_foreign_keys 해소)
--   2) alert_subscribers.unsub_token 중복 미사용 컬럼 제거 (unsubscribe_token 유지)
--   3) refresh_dataset_snapshot(): 최신 SEC 13F 보유 종목이 있는 구루만 스냅샷에 포함
--      (version: 1 및 27개 holdingCols 100% 하위 호환 유지)
--   4) public.profiles RLS 강화 + 중복 username 제약 정리 (다른 앱 테이블 보존)
--      (role / is_muted 컬럼과 auth.uid() 가 있을 때만 실행해 최소 PGlite 스키마에서도 안전)
-- ─────────────────────────────────────────────────────────────

-- 1) alert_sends FK 인덱스 추가
CREATE INDEX IF NOT EXISTS idx_alert_sends_subscriber_id
  ON public.alert_sends (subscriber_id);

-- 2) alert_subscribers 중복 미사용 unsub_token 컬럼 제거 (unsubscribe_token + alert_unsubscribe 유지)
ALTER TABLE public.alert_subscribers
  DROP COLUMN IF EXISTS unsub_token;

-- 3) 첫 화면 스냅샷: SEC 13F 보유 행이 존재하는 구루만 포함 (114명 → ~46명)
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
      'gurus', COALESCE((
        SELECT jsonb_agg(to_jsonb(g) ORDER BY g.id)
        FROM public.gurus g
        WHERE g.id IN (SELECT DISTINCT guru_id FROM h WHERE guru_id IS NOT NULL)
      ), '[]'::jsonb),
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

DO $$
BEGIN
  REVOKE ALL ON FUNCTION public.refresh_dataset_snapshot() FROM PUBLIC;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.refresh_dataset_snapshot() FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.refresh_dataset_snapshot() FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.refresh_dataset_snapshot() TO service_role;
  END IF;
END $$;

-- 4) public.profiles RLS 강화 및 중복 username 제약 제거
DO $$
DECLARE
  v_has_role     BOOLEAN;
  v_has_is_muted BOOLEAN;
  v_has_auth_uid BOOLEAN;
  v_has_auth_rol BOOLEAN;
BEGIN
  IF to_regclass('public.profiles') IS NULL THEN
    RETURN;
  END IF;

  -- profiles_username_key 와 중복되는 unique_username 제약/인덱스 제거
  ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS unique_username;
  DROP INDEX IF EXISTS public.unique_username;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'role'
  ) INTO v_has_role;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'is_muted'
  ) INTO v_has_is_muted;

  SELECT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'auth' AND p.proname = 'uid'
  ) INTO v_has_auth_uid;

  SELECT EXISTS (
    SELECT 1 FROM pg_roles WHERE rolname = 'authenticated'
  ) INTO v_has_auth_rol;

  IF v_has_role AND v_has_is_muted AND v_has_auth_uid AND v_has_auth_rol THEN
    EXECUTE 'ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "profiles: update own" ON public.profiles';
    EXECUTE 'DROP POLICY IF EXISTS "profiles: owner can update own row" ON public.profiles';
    EXECUTE $pol$
      CREATE POLICY "profiles: owner can update own row"
        ON public.profiles
        FOR UPDATE
        TO authenticated
        USING ((select auth.uid()) = id)
        WITH CHECK (
          (select auth.uid()) = id
          AND role IS NOT DISTINCT FROM (SELECT p.role FROM public.profiles p WHERE p.id = (select auth.uid()))
          AND is_muted IS NOT DISTINCT FROM (SELECT p.is_muted FROM public.profiles p WHERE p.id = (select auth.uid()))
        )
    $pol$;

    EXECUTE 'DROP POLICY IF EXISTS "profiles: insert own" ON public.profiles';
    EXECUTE $pol$
      CREATE POLICY "profiles: insert own"
        ON public.profiles
        FOR INSERT
        TO authenticated
        WITH CHECK ((select auth.uid()) = id)
    $pol$;
  END IF;
END $$;
