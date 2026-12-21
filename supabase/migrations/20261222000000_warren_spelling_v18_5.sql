-- ─────────────────────────────────────────────────────────────
-- v18.5: 버핏 한글 표기 통일 '워렌' → '워런' (데이터만 · 재실행 안전)
--
--   사이트 코드와 검색용 이름(src/lib/seo.js)은 이미 '워런 버핏'을 쓰고,
--   '워렌 버핏'은 검색 별칭으로만 남긴다. DB 에 남은 표기를 맞춘다.
--   1) gurus.name_kr · description 의 '워렌' → '워런' (현재 8행)
--   2) 첫 화면 스냅샷을 다시 만들어 바로 반영
-- ─────────────────────────────────────────────────────────────

UPDATE public.gurus
SET name_kr = replace(name_kr, '워렌', '워런'),
    description = replace(description, '워렌', '워런')
WHERE name_kr LIKE '%워렌%' OR description LIKE '%워렌%';

DO $$
BEGIN
  IF to_regprocedure('public.refresh_dataset_snapshot()') IS NOT NULL THEN
    PERFORM public.refresh_dataset_snapshot();
  END IF;
END $$;
