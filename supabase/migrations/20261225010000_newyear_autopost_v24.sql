-- ─────────────────────────────────────────────────────────────
-- v24: 새해 투자 카드 집계 · 스레드/X 자동 게시 기록 (비파괴 · 재실행 안전)
--
--   1) arcade_count()  : 셀 수 있는 이벤트에 새해 카드 3개를 더한다 (나머지는 v23 과 같음)
--   2) social_posts    : 자동 게시 기록. 같은 창구에 같은 글이 두 번 올라가지 않게 한다. service_role 전용
--   3) social_tokens   : 스레드 토큰(60일)을 새로 받아 둔 것. 암호화한 값만 저장한다. service_role 전용
--   4) 저장소 social   : 게시 이미지를 두는 공개 버킷 (스레드는 이미지 주소를 받아 간다). 올리기는 service_role 만
--   기존 테이블은 건드리지 않는다.
-- ─────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.arcade_count(p_event TEXT, p_channel TEXT DEFAULT '-', p_source TEXT DEFAULT '-', p_campaign TEXT DEFAULT '-')
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_day      DATE := (now() AT TIME ZONE 'Asia/Seoul')::date;
  v_channel  TEXT := CASE WHEN p_channel IN ('kakao', 'x', 'share_sheet', 'copy_link', 'story') THEN p_channel ELSE '-' END;
  v_source   TEXT := CASE WHEN p_source   ~ '^[a-z0-9._~+-]{1,64}$' THEN p_source   ELSE '-' END;
  v_campaign TEXT := CASE WHEN p_campaign ~ '^[a-z0-9._~+-]{1,64}$' THEN p_campaign ELSE '-' END;
BEGIN
  -- 정해 둔 이름만 센다
  IF p_event IS NULL OR p_event NOT IN (
    'mbti_start', 'mbti_complete', 'mbti_share',
    'duo_invite', 'duo_open', 'duo_result', 'duo_share',
    'predict_open', 'predict_submit', 'predict_share', 'predict_challenge',
    'tm_open', 'tm_share', 'roast_share',
    'newyear_open', 'newyear_draw', 'newyear_share'
  ) THEN
    RETURN;
  END IF;
  -- 아무 utm 이나 붙여 줄을 끝없이 늘리지 못하게, 하루 400줄이 넘으면 유입값은 뭉뚱그린다
  IF NOT EXISTS (
    SELECT 1 FROM public.arcade_event_daily d
     WHERE d.day = v_day AND d.event = p_event AND d.channel = v_channel AND d.source = v_source AND d.campaign = v_campaign
  ) AND (SELECT count(*) FROM public.arcade_event_daily d WHERE d.day = v_day) >= 400 THEN
    v_source := '(other)';
    v_campaign := '(other)';
  END IF;
  INSERT INTO public.arcade_event_daily AS t (day, event, channel, source, campaign, hits)
  VALUES (v_day, p_event, v_channel, v_source, v_campaign, 1)
  ON CONFLICT (day, event, channel, source, campaign) DO UPDATE SET hits = t.hits + 1;
END;
$$;
REVOKE ALL ON FUNCTION public.arcade_count(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.arcade_count(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;

CREATE TABLE IF NOT EXISTS public.social_posts (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  channel     TEXT        NOT NULL CONSTRAINT social_posts_channel_check CHECK (channel IN ('threads', 'x')),
  post_key    TEXT        NOT NULL,
  kind        TEXT        NOT NULL CONSTRAINT social_posts_kind_check CHECK (kind IN ('filing', 'roundup', 'weekly')),
  template    TEXT        NULL,
  guru_ids    TEXT[]      NOT NULL DEFAULT '{}',
  body        TEXT        NOT NULL,
  status      TEXT        NOT NULL DEFAULT 'sending' CONSTRAINT social_posts_status_check CHECK (status IN ('sending', 'posted', 'failed')),
  attempts    INTEGER     NOT NULL DEFAULT 1,
  external_id TEXT        NULL,
  error       TEXT        NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  posted_at   TIMESTAMPTZ NULL,
  CONSTRAINT social_posts_channel_key UNIQUE (channel, post_key)
);
COMMENT ON TABLE public.social_posts IS '스레드·X 자동 게시 기록 (중복 게시 방지). service_role 전용';
REVOKE ALL ON TABLE public.social_posts FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.social_posts TO service_role;
ALTER TABLE public.social_posts ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.social_tokens (
  channel      TEXT        PRIMARY KEY CONSTRAINT social_tokens_channel_check CHECK (channel IN ('threads')),
  sealed       TEXT        NOT NULL,
  expires_at   TIMESTAMPTZ NULL,
  refreshed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.social_tokens IS '새로 받은 스레드 토큰 (service_role 키로 암호화한 값). service_role 전용';
REVOKE ALL ON TABLE public.social_tokens FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.social_tokens TO service_role;
ALTER TABLE public.social_tokens ENABLE ROW LEVEL SECURITY;

-- 저장소 확장이 있는 곳(Supabase)에서만 버킷을 만든다
DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES ('social', 'social', true, 5242880, ARRAY['image/png'])
    ON CONFLICT (id) DO NOTHING;
  END IF;
END $$;
