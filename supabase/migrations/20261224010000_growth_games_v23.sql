-- ─────────────────────────────────────────────────────────────
-- v23: 투자 궁합 · 13F 예측 게임 · 공유/유입 집계 (비파괴 · 재실행 안전)
--
--   1) arcade_event_daily : 기능 이용·공유 횟수를 날짜별로 더해 두는 표 (사람을 구분하는 값 없음)
--      Vercel Hobby 요금제에서는 utm·이벤트 집계를 볼 수 없어 직접 센다. 쓰기는 arcade_count() 로만.
--   2) predict_seasons    : 예측 게임 시즌 (문제·보기·마감·정답). 누구나 읽기만 가능.
--   3) predict_entries    : 참가 기록. 브라우저가 만든 무작위 토큰 · 골라 쓴 별명 번호 · 고른 답만 저장.
--      이름·이메일·IP 는 받지 않는다. 직접 읽기·쓰기는 막고 아래 함수로만 다룬다.
--
--   함수 (anon 실행 가능): arcade_count, predict_submit, predict_stats, predict_board
--   함수 (service_role 전용): predict_grade
--   기존 테이블은 건드리지 않는다.
-- ─────────────────────────────────────────────────────────────

-- 1) 공유·유입 집계 ------------------------------------------------
CREATE TABLE IF NOT EXISTS public.arcade_event_daily (
  day      DATE   NOT NULL,
  event    TEXT   NOT NULL,
  channel  TEXT   NOT NULL DEFAULT '-',
  source   TEXT   NOT NULL DEFAULT '-',
  campaign TEXT   NOT NULL DEFAULT '-',
  hits     BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (day, event, channel, source, campaign)
);
COMMENT ON TABLE public.arcade_event_daily IS '13F ARCADE 기능 이용·공유 횟수 (한국 날짜별 합계, 개인 식별값 없음). service_role 만 읽는다';
REVOKE ALL ON TABLE public.arcade_event_daily FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.arcade_event_daily TO service_role;
ALTER TABLE public.arcade_event_daily ENABLE ROW LEVEL SECURITY;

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
    'tm_open', 'tm_share', 'roast_share'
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

-- 최근 30일 한눈에 보기 (대시보드 SQL 에서: select * from arcade_funnel_30d)
CREATE OR REPLACE VIEW public.arcade_funnel_30d
WITH (security_invoker = true) AS
SELECT event, channel, source, campaign, sum(hits)::BIGINT AS hits, min(day) AS first_day, max(day) AS last_day
FROM public.arcade_event_daily
WHERE day > (now() AT TIME ZONE 'Asia/Seoul')::date - 30
GROUP BY 1, 2, 3, 4
ORDER BY hits DESC;
REVOKE ALL ON public.arcade_funnel_30d FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.arcade_funnel_30d TO service_role;

-- 2) 예측 게임 시즌 -------------------------------------------------
CREATE TABLE IF NOT EXISTS public.predict_seasons (
  id              TEXT        PRIMARY KEY CONSTRAINT predict_seasons_id_check CHECK (id ~ '^20[0-9]{2}Q[1-4]$'),
  period          DATE        NOT NULL,
  questions       JSONB       NOT NULL CONSTRAINT predict_seasons_questions_check CHECK (jsonb_typeof(questions) = 'array'),
  tiebreak        JSONB       NOT NULL,
  opens_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  closes_at       TIMESTAMPTZ NOT NULL,
  status          TEXT        NOT NULL DEFAULT 'open' CONSTRAINT predict_seasons_status_check CHECK (status IN ('open', 'graded')),
  answers         JSONB       NULL,
  tiebreak_answer NUMERIC     NULL,
  graded_at       TIMESTAMPTZ NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.predict_seasons IS '13F 예측 게임 시즌별 문제·마감·정답 (공개 읽기, 쓰기는 service_role)';
REVOKE ALL ON TABLE public.predict_seasons FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.predict_seasons TO anon, authenticated;
GRANT ALL ON TABLE public.predict_seasons TO service_role;
ALTER TABLE public.predict_seasons ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'predict_seasons' AND policyname = 'predict_seasons_public_read') THEN
    CREATE POLICY predict_seasons_public_read ON public.predict_seasons FOR SELECT TO anon, authenticated USING (true);
  END IF;
END $$;

-- 3) 참가 기록 ------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.predict_entries (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  season_id     TEXT        NOT NULL REFERENCES public.predict_seasons (id),
  token         UUID        NOT NULL,
  nick          TEXT        NOT NULL CONSTRAINT predict_entries_nick_check CHECK (nick ~ '^[0-9]{1,2}-[0-9]{1,2}-[0-9]{4}$'),
  picks         JSONB       NOT NULL,
  tiebreak      INTEGER     NOT NULL,
  score         INTEGER     NULL,
  tiebreak_diff NUMERIC     NULL,
  rank          INTEGER     NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT predict_entries_season_token_key UNIQUE (season_id, token)
);
COMMENT ON TABLE public.predict_entries IS '13F 예측 게임 참가 기록 (무작위 토큰·별명 번호·답). 함수로만 접근';
CREATE INDEX IF NOT EXISTS predict_entries_season_created_idx ON public.predict_entries (season_id, created_at DESC);
CREATE INDEX IF NOT EXISTS predict_entries_season_rank_idx ON public.predict_entries (season_id, rank);
REVOKE ALL ON TABLE public.predict_entries FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.predict_entries TO service_role;
ALTER TABLE public.predict_entries ENABLE ROW LEVEL SECURITY;

-- 답 내기 (마감 전에는 같은 토큰으로 고칠 수 있다)
CREATE OR REPLACE FUNCTION public.predict_submit(p_season TEXT, p_token UUID, p_nick TEXT, p_picks JSONB, p_tiebreak INTEGER)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  s       public.predict_seasons%ROWTYPE;
  q       JSONB;
  v_pick  TEXT;
  v_clean JSONB := '{}'::jsonb;
  v_total INTEGER;
BEGIN
  IF p_token IS NULL OR p_nick IS NULL OR p_nick !~ '^[0-9]{1,2}-[0-9]{1,2}-[0-9]{4}$' OR p_picks IS NULL OR jsonb_typeof(p_picks) <> 'object' THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;
  SELECT * INTO s FROM public.predict_seasons WHERE id = p_season;
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'no_season'); END IF;
  IF s.status <> 'open' OR now() >= s.closes_at OR now() < s.opens_at THEN RETURN jsonb_build_object('status', 'closed'); END IF;

  -- 문제마다 실제 보기 중 하나인지 확인하고, 그 값만 저장한다
  FOR q IN SELECT * FROM jsonb_array_elements(s.questions) LOOP
    v_pick := p_picks ->> (q ->> 'id');
    IF v_pick IS NULL OR NOT EXISTS (SELECT 1 FROM jsonb_array_elements(q -> 'choices') c WHERE c ->> 'key' = v_pick) THEN
      RETURN jsonb_build_object('status', 'invalid');
    END IF;
    v_clean := v_clean || jsonb_build_object(q ->> 'id', v_pick);
  END LOOP;
  IF p_tiebreak IS NULL OR p_tiebreak < (s.tiebreak ->> 'min')::INTEGER OR p_tiebreak > (s.tiebreak ->> 'max')::INTEGER THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  -- 자동 프로그램으로 표를 채우는 일을 막는 상한 (고치는 것은 세지 않는다)
  PERFORM pg_advisory_xact_lock(1361202300);
  IF NOT EXISTS (SELECT 1 FROM public.predict_entries e WHERE e.season_id = p_season AND e.token = p_token)
     AND ((SELECT count(*) FROM public.predict_entries e WHERE e.season_id = p_season AND e.created_at > now() - interval '1 hour') >= 1000
       OR (SELECT count(*) FROM public.predict_entries e WHERE e.season_id = p_season) >= 100000) THEN
    RETURN jsonb_build_object('status', 'busy');
  END IF;

  INSERT INTO public.predict_entries (season_id, token, nick, picks, tiebreak)
  VALUES (p_season, p_token, p_nick, v_clean, p_tiebreak)
  ON CONFLICT (season_id, token) DO UPDATE SET nick = EXCLUDED.nick, picks = EXCLUDED.picks, tiebreak = EXCLUDED.tiebreak, updated_at = now();

  SELECT count(*) INTO v_total FROM public.predict_entries WHERE season_id = p_season;
  RETURN jsonb_build_object('status', 'ok', 'participants', v_total);
END;
$$;

-- 참가자 수와 답 분포. 10명이 안 되면 분포는 주지 않는다 (누가 무엇을 골랐는지 짐작되지 않게)
CREATE OR REPLACE FUNCTION public.predict_stats(p_season TEXT)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH e AS (SELECT picks FROM public.predict_entries WHERE season_id = p_season),
       n AS (SELECT count(*)::INTEGER AS total FROM e),
       c AS (
         SELECT kv.key AS qid, kv.value AS pick, count(*)::INTEGER AS cnt
           FROM e, jsonb_each_text(e.picks) kv GROUP BY 1, 2
       ),
       g AS (SELECT qid, jsonb_object_agg(pick, cnt) AS dist FROM c GROUP BY qid)
  SELECT jsonb_build_object(
    'participants', (SELECT total FROM n),
    'picks', CASE WHEN (SELECT total FROM n) >= 10 THEN (SELECT jsonb_object_agg(qid, dist) FROM g) ELSE NULL END
  );
$$;

-- 순위표 (채점이 끝난 시즌만). 토큰은 돌려주지 않는다
CREATE OR REPLACE FUNCTION public.predict_board(p_season TEXT, p_token UUID DEFAULT NULL, p_limit INTEGER DEFAULT 20)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'participants', (SELECT count(*)::INTEGER FROM public.predict_entries WHERE season_id = p_season),
    'top', CASE WHEN s.status = 'graded' THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object('rank', t.rank, 'nick', t.nick, 'score', t.score, 'diff', t.tiebreak_diff) ORDER BY t.rank)
        FROM (SELECT rank, nick, score, tiebreak_diff FROM public.predict_entries
               WHERE season_id = p_season AND rank IS NOT NULL ORDER BY rank LIMIT least(greatest(coalesce(p_limit, 20), 1), 100)) t
    ), '[]'::jsonb) END,
    'me', CASE WHEN s.status = 'graded' AND p_token IS NOT NULL THEN (
      SELECT jsonb_build_object('rank', e.rank, 'nick', e.nick, 'score', e.score, 'diff', e.tiebreak_diff)
        FROM public.predict_entries e WHERE e.season_id = p_season AND e.token = p_token
    ) END
  )
  FROM public.predict_seasons s WHERE s.id = p_season;
$$;

-- 채점 (동기화 스크립트 scripts/run_predict.js 가 부른다)
--   p_answers: {"q1":["1"],"q2":null,…} — null 은 공시로 확인하지 못한 문제라 모두 정답으로 친다
CREATE OR REPLACE FUNCTION public.predict_grade(p_season TEXT, p_answers JSONB, p_tiebreak NUMERIC)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_total INTEGER;
  v_rows  INTEGER;
BEGIN
  SELECT jsonb_array_length(questions) INTO v_total FROM public.predict_seasons WHERE id = p_season;
  IF v_total IS NULL OR v_total = 0 THEN RAISE EXCEPTION 'unknown season %', p_season; END IF;

  WITH graded AS (
    SELECT e.id,
           round(100.0 * (
             SELECT count(*) FROM public.predict_seasons s, jsonb_array_elements(s.questions) q
              WHERE s.id = p_season
                AND (coalesce(jsonb_typeof(p_answers -> (q ->> 'id')), 'null') = 'null'
                     OR (p_answers -> (q ->> 'id')) ? (e.picks ->> (q ->> 'id')))
           ) / v_total)::INTEGER AS score,
           CASE WHEN p_tiebreak IS NULL THEN NULL ELSE abs(e.tiebreak - p_tiebreak) END AS diff
      FROM public.predict_entries e WHERE e.season_id = p_season
  ), ranked AS (
    SELECT g.id, g.score, g.diff, row_number() OVER (ORDER BY g.score DESC, g.diff ASC NULLS LAST, e.updated_at ASC, e.id ASC)::INTEGER AS rnk
      FROM graded g JOIN public.predict_entries e ON e.id = g.id
  )
  UPDATE public.predict_entries e SET score = r.score, tiebreak_diff = r.diff, rank = r.rnk FROM ranked r WHERE r.id = e.id;
  GET DIAGNOSTICS v_rows = ROW_COUNT;

  UPDATE public.predict_seasons SET status = 'graded', answers = p_answers, tiebreak_answer = p_tiebreak, graded_at = now() WHERE id = p_season;
  RETURN v_rows;
END;
$$;

REVOKE ALL ON FUNCTION public.arcade_count(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.predict_submit(TEXT, UUID, TEXT, JSONB, INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.predict_stats(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.predict_board(TEXT, UUID, INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.predict_grade(TEXT, JSONB, NUMERIC) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.arcade_count(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.predict_submit(TEXT, UUID, TEXT, JSONB, INTEGER) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.predict_stats(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.predict_board(TEXT, UUID, INTEGER) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.predict_grade(TEXT, JSONB, NUMERIC) TO service_role;

-- 4) 첫 시즌 (2026년 4분기) — src/data/predictSeasons.js 와 같은 내용
INSERT INTO public.predict_seasons (id, period, questions, tiebreak, opens_at, closes_at)
VALUES (
  '2026Q4', '2026-12-31',
  '[{"id":"q1","type":"new_count","guruId":"warren-buffett","short":"버핏의 새 종목","title":"워런 버핏은 4분기에 새 종목을 몇 개 샀을까?","hint":"3분기에는 새로 산 종목이 1개였어요 (벤딩 스푼스).","choices":[{"key":"0","label":"0개"},{"key":"1","label":"1개"},{"key":"2","label":"2개"},{"key":"3+","label":"3개 이상"}]},{"id":"q2","type":"top_holding","guruId":"nps","short":"국민연금 1위 종목","title":"4분기 말, 국민연금이 가장 크게 담은 미국주식은?","hint":"3분기 말에는 1위 엔비디아 7.3%, 2위 애플 6.6%, 3위 알파벳 5.1%였어요.","choices":[{"key":"NVDA","label":"엔비디아"},{"key":"AAPL","label":"애플"},{"key":"GOOGL","label":"알파벳"},{"key":"OTHER","label":"다른 종목"}]},{"id":"q3","type":"action","guruId":"stanley-druckenmiller","ticker":"NTRA","short":"드러켄밀러의 나테라","title":"스탠리 드러켄밀러는 4분기에 나테라를 어떻게 했을까?","hint":"3분기에는 거의 그대로 뒀어요. 3분기 말 비중은 31.5%예요. 주식 수가 1% 넘게 바뀌어야 늘림·줄임으로 봐요.","choices":[{"key":"up","label":"더 샀다"},{"key":"same","label":"거의 그대로"},{"key":"down","label":"일부 팔았다"},{"key":"exit","label":"전부 팔았다"}]},{"id":"q4","type":"action","guruId":"bill-ackman","ticker":"MSFT","short":"애크먼의 마이크로소프트","title":"빌 애크먼은 4분기에 마이크로소프트를 어떻게 했을까?","hint":"3분기에는 일부 팔았어요. 3분기 말 비중은 6.8%예요. 주식 수가 1% 넘게 바뀌어야 늘림·줄임으로 봐요.","choices":[{"key":"up","label":"더 샀다"},{"key":"same","label":"거의 그대로"},{"key":"down","label":"일부 팔았다"},{"key":"exit","label":"전부 팔았다"}]},{"id":"q5","type":"top_buy","short":"거장 최다 매수","title":"4분기에 가장 많은 거장이 산 종목은?","hint":"3분기에는 메타 플랫폼스 10곳, 엔비디아 10곳, TSMC 9곳 순이었어요. 초대형 퀀트와 연기금은 빼고 세요. 공동 1위는 모두 정답이에요.","choices":[{"key":"META","label":"메타 플랫폼스"},{"key":"NVDA","label":"엔비디아"},{"key":"TSM","label":"TSMC"},{"key":"OTHER","label":"다른 종목"}]}]'::jsonb,
  '{"guruId":"warren-buffett","title":"동점 문제: 4분기 말 버크셔 해서웨이 13F 총액은 몇 억 달러?","hint":"3분기 말에는 3,040억 달러였어요. 점수가 같으면 더 가깝게 맞힌 사람이 위예요.","min":2130,"max":3950,"step":10,"base":3040}'::jsonb,
  '2026-12-24T00:00:00.000Z', '2027-02-05T23:59:59+09:00'
)
ON CONFLICT (id) DO NOTHING;
