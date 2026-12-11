# GURU DNA — 한국어 투자 구루 13F 데이터 사이트

월가 구루(슈퍼인베스터)들의 SEC 13F 포트폴리오를 한국어로 탐색하는 **한국판 Dataroma**입니다.
투자성향 MBTI 테스트는 바이럴 유입용 입구로 유지하고, 서비스 본체는 Supabase에 매주 자동 동기화되는 구루 데이터입니다.

| 화면 | 경로 | 내용 |
|---|---|---|
| 구루 컨센서스 (홈) | `#/` | 최근 분기 매수(New+Add) Top 20 · 매도(Reduce+Sell) Top 20 · 최다 보유 종목 |
| 종목 역검색 | `#/search?q=엔비디아`, `#/stock/NVDA` | 티커/한글명/별칭 검색 → 보유 구루·비중·분기 변동 |
| 구루 목록 / 상세 | `#/gurus`, `#/guru/warren-buffett` | 보유 종목 수, Top5 집중도, MBTI 4축 근거, 정렬(비중/매수/매도)·필터 |
| 13F 피드 | `#/feed` | 전체 구루 매수·매도 내역 필터 |
| MBTI 테스트 | `#/mbti` → `test` → `result` → `report` | 결과 하단에 "같은 성향 구루 Top 5" + 구루 상세 1클릭 이동 |

모든 화면은 해시 라우팅이라 딥링크 공유와 뒤로가기가 됩니다 (서버 rewrite 설정 불필요).

## 프로젝트 구조

```
scripts/
  sync_dataroma.js        # Dataroma → Supabase 동기화 CLI (운영)
  classify_gurus.js       # 구루 MBTI 재분류 CLI (운영)
  lib/dataroma_parser.js  # HTML 파서 + 무결성 가드 (순수 함수)
  lib/sync_core.js        # 수집 → 검증 → 쓰기 오케스트레이션 (DI, 테스트 대상)
  lib/runtime.js          # env 로드, 재시도 fetch, Supabase 어댑터
src/
  lib/consensus.js        # 컨센서스 집계·랭킹·역검색·구루 통계 (순수 함수)
  lib/activity.js         # 신규/추가/축소/청산/유지 표기 정규화 (스크립트와 공유)
  lib/mbtiClassifier.js   # 구루 MBTI 4축 분류 (스크립트와 공유 → 배지 근거 수치와 DB 값 일치)
  lib/dataSource.js       # Supabase 우선 로더 + fallback + useGuruDataset 훅
  lib/fallbackDataset.js  # Supabase 실패/미설정 시에만 쓰는 샘플 (lazy chunk)
  lib/router.js           # 해시 라우터
  data/koreanStockMeta.js # 티커 → 한글명·섹터·한 줄 설명·검색 별칭 (264종목)
  components/DataromaViews.jsx  # 컨센서스·역검색·구루 목록/상세·MBTI Top5
  components/AppShell.jsx       # 상단 네비게이션
  components/MbtiScreens.jsx    # MBTI 테스트/결과/리포트 등 (실데이터 연동)
supabase/migrations/      # 비파괴 마이그레이션 SQL
tests/                    # vitest (fixtures 포함)
.github/workflows/sync-dataroma.yml
```

## 로컬 개발

```bash
npm ci
cp .env.example .env    # VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY 입력
npm run dev
npm run verify          # lint + test + build 한 번에
```

Supabase 환경변수가 없거나 연결에 실패하면 화면 상단에 **"오프라인 샘플 데이터 표시 중"** 배너와 원인이 표시되고, 일부 구루의 정적 샘플만 보여줍니다. 이 샘플은 별도 chunk로 분리되어 정상 운영 시에는 다운로드되지 않습니다.

## 데이터 동기화

### 1) 최초 1회: 마이그레이션 적용

Supabase SQL Editor에서 순서대로 실행합니다.

1. `supabase_dataroma_schema.sql` (기존 스키마, 이미 적용돼 있으면 생략)
2. `supabase/migrations/20261211000000_dataroma_sync_v2.sql`

두 번째 파일은 `ADD COLUMN IF NOT EXISTS` / `CREATE ... IF NOT EXISTS` / `CREATE OR REPLACE VIEW`만 사용합니다. 기존 데이터를 지우지 않고, 여러 번 실행해도 안전합니다 (`tests/migration.test.js`가 실제 Postgres(PGlite)에서 검증).
추가되는 것: `gurus` 동기화 메타 컬럼, `guru_portfolios.sync_run_id/synced_at/quarter`, `sync_runs` 테이블, `v_stock_consensus` 뷰.

> ⚠️ `seed_actual_data.sql`은 `TRUNCATE`/`DELETE`로 기존 데이터를 지우는 초기 시드용입니다. 운영 DB에서는 실행하지 마세요.

### 2) 수동 실행

```bash
npm run sync:dry                       # 수집·검증만, scripts/out/*.json 저장 (DB 쓰기 없음)
npm run sync                           # 전체 동기화
node scripts/sync_dataroma.js li-lu    # 특정 구루만
npm run classify                       # MBTI 재분류 (--dry-run 지원)
```

### 3) 자동 실행 (GitHub Actions)

`.github/workflows/sync-dataroma.yml`
- **매주 월요일 09:00 KST** (`cron: '0 0 * * 1'`, UTC 00:00)
- **수동 실행**: Actions 탭 → *Sync Dataroma 13F* → *Run workflow* (`dry_run`, `guru` 입력 가능)
- 순서: `npm ci` → `npm test`(파서/가드 테스트 실패 시 동기화 안 함) → sync → classify

### GitHub Secrets 설정

Repository → Settings → Secrets and variables → Actions → **New repository secret**

| Secret | 값 | 어디서 |
|---|---|---|
| `SUPABASE_URL` | `https://<project>.supabase.co` | Supabase → Project Settings → API → Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | `service_role` 키 | Supabase → Project Settings → API → `service_role` (secret) |

`service_role` 키는 RLS를 우회하는 관리자 키입니다. GitHub Secrets와 로컬 `.env`에만 두고, 절대 `VITE_` 접두사를 붙이거나 프론트엔드에 넣지 마세요.

배포 환경(Vercel 등)에는 프론트엔드용 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`(, `VITE_MIND_DOT_URL`)만 설정합니다.

### 안전장치 (기존 데이터 보호)

동기화는 **수집 → 전체 검증 → 쓰기** 3단계로 분리되어 있습니다. 1~2단계에서 하나라도 실패하면 DB 쓰기 함수는 한 번도 호출되지 않습니다 (`tests/sync_core.test.js`).

| 가드 | 조건 | 동작 |
|---|---|---|
| 매니저 수 | 목록 파싱 결과 < 20명 | 즉시 중단 |
| 구루별 종목 | `table#grid` 없음 또는 종목 0건 | 즉시 중단 |
| 열 구조 | 비중 합계 < 50% 또는 > 105% | 즉시 중단 (열 순서 변경 감지) |
| 티커 형식 | 형식 오류 > 20% | 즉시 중단 |
| 표기 대비 | 페이지 "No. of stocks" 대비 파싱 < 50% | 즉시 중단 |
| 급감 | 수집 구루 수 < 기존 DB의 70% | 중단 (`--allow-shrink`로 해제) |
| 네트워크 | 요청당 3회 재시도 후 실패 | 즉시 중단 |
| 스키마 | 마이그레이션 미적용 | 쓰기 전 중단 |

쓰기 단계는 구루마다 **새 스냅샷 insert → 이전 스냅샷 delete** 순서입니다. insert가 실패하면 그 구루의 기존 데이터는 그대로 남고, 실행은 `sync_runs`에 `failed`로 기록됩니다. 교체 도중에 사용자가 조회해도 프론트엔드가 구루별 최신 `synced_at`만 사용하므로 중복이 보이지 않습니다.

## 투자성향(MBTI) 분류 규칙

`src/lib/mbtiClassifier.js` — 동기화 스크립트와 구루 상세 배지가 같은 코드를 씁니다.

- **S/A (집중/분산)**: 종목 < 22개 또는 상위 5종목 비중 ≥ 48% → S
- **G/V (성장/가치)**: 테크·성장주 비중 ≥ 35% → G
- **M/F (거시/기업)**: 매크로·금융·ETF 비중 ≥ 40% 또는 지수 ETF 2개 이상 → M
- **T/C (추세/역발상)**: G이면서 테크 ≥ 30%, 또는 M이면서 매크로 ≥ 30% → T
- 대표 거장 46명은 투자 철학을 반영한 수동 큐레이션(`SPECIAL_GURU_MAP`)이 우선합니다. 상세 화면에는 계산 근거 수치와 함께 "데이터상 X"가 표시됩니다.

## 테스트

```bash
npm test
```

| 파일 | 검증 내용 |
|---|---|
| `dataroma_parser.test.js` | 정상 fixture 파싱, 구조 깨짐/빈 테이블/열 밀림 시 throw, Activity 표기 파싱, 최근 분기 청산 추출 |
| `sync_core.test.js` | 가드 위반 시 DB 쓰기 0회, insert→delete 순서, insert 실패 시 delete 미호출, dry-run |
| `consensus.test.js` | 다수 구루 보유 집계, 매수/매도 랭킹 정렬, `NVDA`/`엔비디아`/`애플`/`마이크로소프트` 검색, 구루 정렬·필터 |
| `classifier_and_data.test.js` | MBTI 4축, Supabase 실패/미설정 fallback, 1000행 초과 페이지네이션, 라우터 |
| `migration.test.js` | 마이그레이션이 실제 Postgres에서 비파괴·재실행 안전, 컨센서스 뷰 결과 |

제약과 설계 결정은 [`IMPOSSIBLE.md`](./IMPOSSIBLE.md)와 [`learnings.md`](./learnings.md)를 참고하세요.
