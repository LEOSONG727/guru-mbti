-- ─────────────────────────────────────────────────────────────
-- v6 hotfix: 실동기화 실패 (Sync SEC 13F #2 run 48897936548, #3 run 48906894573)
--   [FATAL] [DB] cusip_ticker_map upsert 실패: value too long for type character varying(10)
--
-- 원인: OpenFIGI 응답의 exchCode 가 10자를 넘는 레코드가 있는데 cusip_ticker_map.exch_code 가 VARCHAR(10).
--   (같은 테이블의 나머지 길이 제한 컬럼은 cusip 9 · ticker 20 · figi 12 · security_type 60 · source 20 으로
--    값 출처상 넘칠 수 없거나 앱 코드에서 맞춘다.)
--
-- 안전성: 길이를 늘리기만 한다(데이터 손실 없음). 이 컬럼을 참조하는 뷰 없음.
--   테이블·컬럼 삭제 없음, 다른 서비스(katalk-love-meter 등) 테이블은 건드리지 않음. 재실행 안전.
-- ─────────────────────────────────────────────────────────────

ALTER TABLE public.cusip_ticker_map ALTER COLUMN exch_code TYPE VARCHAR(40);
