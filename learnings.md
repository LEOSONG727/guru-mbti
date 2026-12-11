# learnings.md — 설계 결정 · 반복 실수 기록

## 설계 결정

- **수집 → 검증 → 쓰기 분리.** 기존 스크래퍼는 구루마다 `delete → insert`를 해서, 중간에 파싱이 깨지면 그 구루 데이터가 사라졌다. 이제 전 구루를 메모리에 모아 검증한 뒤에만 쓰고, 쓰기도 `insert(new run) → delete(old run)` 순서라 실패해도 기존 데이터가 남는다.
- **DB 어댑터 주입(DI).** `runSync({ fetchHtml, db })`로 네트워크와 DB를 주입받는다. 그래서 "가드 위반 시 쓰기 0회"를 mock 호출 횟수로 직접 검증할 수 있다.
- **분류기·활동 정규화를 `src/lib`에 두고 스크립트가 import.** DB에 저장된 MBTI와 구루 상세 배지의 근거 수치가 항상 같은 코드에서 나온다. `src/lib/*`는 `import.meta.env`나 DOM을 쓰지 않는 순수 모듈로 유지할 것.
- **컨센서스는 클라이언트에서 계산.** 구루 약 80명 × 약 40종목 = 약 3~4천 행이라 전부 내려받아(1000행 페이지네이션) 브라우저에서 집계한다. 순수 함수로 단위 테스트할 수 있다는 점이 결정적이었다. SQL 뷰 `v_stock_consensus`는 대시보드·외부 소비자용으로만 제공한다.
- **해시 라우터.** Vercel rewrite 설정 없이 딥링크(`#/stock/NVDA`)와 뒤로가기를 지원한다. OAuth redirect가 `origin`으로 돌아와도 안전하다.
- **fallback은 "실제 종목이 명시된" 정적 리포트만 사용.** 기존 `getGuruReport()`는 데이터가 없는 구루에게 성향에 따라 NVDA/GLD/BRK.B 같은 **가짜 포트폴리오를 지어내고**, `AUM_MAP`·`TICKER_PRICE_MAP`으로 수량·금액까지 계산해 실데이터처럼 보여줬다. 이 경로를 삭제하고, fallback일 때는 배너로 명확히 알린다.
- **정적 데이터 lazy import.** `gurusList`·`guruReports`는 fallback일 때만 동적 import → 메인 번들 461KB → 394KB.
- **섹터 분류는 GICS 기준.** GOOGL·META·NFLX는 '커뮤니케이션', AMZN·TSLA는 '경기소비재', V·MA는 '금융'. 기존 코드의 임의 분류(SPY=금융 등)는 버렸다.
- **MBTI 수동 큐레이션 vs 계산값.** 대표 거장은 수동 분류가 우선하지만, 상세 화면에 "데이터상 M" 같은 계산값 차이를 함께 표시해 근거를 투명하게 보여준다.

## 반복 실수 / 주의

- Dataroma 신규 포지션은 `Buy`다(`New` 아님). 활동 텍스트 파싱은 `startsWith`로 하고, `Reduce 100%`는 청산으로 처리한다.
- Dataroma 테이블 헤더는 `<thead><tr><td>`(th 아님)다. "첫 행 skip" 대신 "비중이 숫자로 파싱되는 행만" 받는다.
- PostgREST 기본 `max-rows`는 1000이다. `select('*')` 한 번으로는 잘린다 → `.order('id').range()` 페이지네이션 필수.
- 마이그레이션 안전성 테스트에서 주석 속 "DROP/TRUNCATE" 단어에 정규식이 걸렸다 → SQL 주석을 제거한 뒤 검사한다.
- PGlite는 `COUNT()`를 bigint가 아니라 number로 돌려준다(Supabase JS도 마찬가지). 테스트 기대값에 `1n`을 쓰지 말 것.
- 같은 레포에 `eslint-plugin-react-hooks` v5가 설치돼 있는데 설정은 v6 API(`configs.flat`)를 써서 lint가 시작도 못 했다. 플러그인을 올릴 때는 설정 API도 함께 확인할 것.
- 해시 쿼리만 바뀌는 검색 입력에서 매번 스크롤이 맨 위로 튀었다 → 경로(path)가 바뀔 때만 스크롤을 초기화한다.
- 모바일 행 레이아웃에서 `truncate` 이름 옆에 배지를 두면 이름이 0px로 사라진다 → 배지를 두 번째 줄로 내리거나 `sm:` 이상에서만 표시한다.
