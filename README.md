# GURU DNA — 한국어 투자 구루 13F 데이터 사이트

월가 구루와 국민연금의 **SEC EDGAR 공식 13F-HR** 포트폴리오를 **구루 도감(트레이딩 카드)** 형태로 한국어로 넘겨보는 서비스입니다 (v3부터 SEC 직접 수집, v4부터 최근 4~6분기 히스토리).
투자성향 MBTI 테스트는 바이럴 유입용 입구로 유지하고, 서비스 본체는 Supabase에 매주 자동 동기화되는 13F 데이터입니다.

| 화면 | 경로 | 내용 |
|---|---|---|
| 홈 | `#/` | 히어로 통합 검색(기관·종목·티커) · 이번 분기 인기 종목(신규매수/추가매수/의견 대립 TOP 5) · 구루 도감 그리드(성향 필터, 카드별 Top 3 매수/매도) |
| 구루 × 종목 히스토리 | `#/guru/:id/stock/:ticker` | 현재 비중·평가액·최초 보유 분기·역대 최고 비중 + 분기별 비중 라인 · 매수/매도 증감 막대 |
| 컨센서스 전체 | `#/consensus` | ① 동시 매수 Top 20 ② 동시 매도 Top 20 ③ 의견 대립 종목 + 🇰🇷 국민연금 퀵 필터 (보유 종목만 / 국민연금 vs 월가 구루) |
| 종목 역검색 | `#/search?q=엔비디아`, `#/stock/NVDA` | 티커/한글명/별칭 검색 → 보유 구루·비중·분기 변동 |
| 구루 목록 / 상세 | `#/gurus`, `#/guru/warren-buffett` | SEC 신뢰 배지(기준일·원문 링크), 한국어 3줄 분기 요약, 억/만 달러 표기, 옵션(풋/콜) 별도 표시, MBTI 4축 근거 |
| 13F 피드 | `#/feed` | 전체 구루 매수·매도 내역 필터 |
| MBTI 테스트 | `#/mbti` → `test` → `result` → `report` | 결과 하단에 "같은 성향 구루 Top 5" + 구루 상세 1클릭 이동 |

모든 화면은 해시 라우팅이라 딥링크 공유와 뒤로가기가 됩니다 (서버 rewrite 설정 불필요).

## 프로젝트 구조

```
scripts/
  sync_sec_13f.js         # ★ SEC EDGAR 13F → Supabase 동기화 CLI (v3 운영 수집원)
  sec_gurus_cik.js        # 수집 대상 33개 구루·기관 CIK + SEC 기관명 검증 키워드
  lib/sec/                # client(UA·150ms 제한) · filings(분기·정정 선택) · infotable(XML 파서)
                          # diff(NEW/ADD/REDUCE/SOLD/HOLD) · openfigi(CUSIP→티커+캐시) · sync_sec_core
  sync_dataroma.js        # (레거시) Dataroma 스크래퍼 — 수동 실행만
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
  lib/krFormat.js         # 억/만 달러 표기 · 조사 처리 · 한국어 3줄 요약 (결정론적 템플릿)
  data/koreanStockMeta.js # 티커 → 한글명·섹터·한 줄 설명·검색 별칭 (440종목)
  components/GuruDex.jsx        # v4 홈(히어로 검색·인기 종목)·구루 도감 카드/그리드
  components/GuruDetailV4.jsx   # v4 구루 상세 · 구루×종목 히스토리
  components/charts.jsx         # 경량 SVG 차트 (비중 라인·증감 막대·Holding mix)
  components/DataromaViews.jsx  # 컨센서스 전체·종목 역검색·MBTI Top5
  components/AppShell.jsx       # 상단 네비게이션
  components/MbtiScreens.jsx    # MBTI 테스트/결과/리포트 등 (실데이터 연동)
supabase/migrations/      # 비파괴 마이그레이션 SQL
tests/                    # vitest (fixtures 포함)
.github/workflows/sync-sec-13f.yml   # 매주 월 09:00 KST + 수동 실행
.github/workflows/sync-dataroma.yml  # 레거시, 수동 실행만
.github/workflows/ops-watch.yml      # v25 매일 점검 · 실패 알림 (이슈)
```

## 로컬 개발

```bash
npm ci
cp .env.example .env    # VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY 입력
npm run dev
npm run verify          # lint + test + build 한 번에
```

Supabase 환경변수가 없거나 연결에 실패하면 화면 상단에 **"오프라인 샘플 데이터 표시 중"** 배너와 원인이 표시되고, 일부 구루의 정적 샘플만 보여줍니다. 이 샘플은 별도 chunk로 분리되어 정상 운영 시에는 다운로드되지 않습니다.


## 도메인

- 대표 주소: **https://13farcade.com** (Vercel 구매·연결, Vercel DNS, SSL 자동 갱신). `guru-mbti.vercel.app` 도 같은 배포를 보여주지만 canonical·OG·공유 링크·공유 이미지 워터마크는 모두 대표 주소(`src/lib/site.js`)로 나간다.
- 공유 카드: `index.html` 의 Open Graph / Twitter 메타태그 + `public/og-image.png`(1200×630). `public/robots.txt`, `public/sitemap.xml`.
- Supabase Auth 의 Site URL / Redirect URLs 에 `https://13farcade.com` 을 등록해야 소셜 로그인이 새 주소로 돌아온다.

## v8: 유입 추적 · 수익화 기반 · 13F 알림 신청

- **도메인**: Vercel `guru-mbti` 프로젝트에 `www.13farcade.com` → `13farcade.com` 308 리다이렉트.
- **Vercel Web Analytics** (`@vercel/analytics/react`, `src/App.jsx` 루트): 쿠키 없이 방문·유입 경로(X 등)·인기 페이지 집계. 해시 라우트(`#/guru/a`)는 `src/lib/analytics.js`가 `/guru/a`(묶음 `/guru/[id]`)로 바꿔 보내고, 실제 URL의 `?utm_source=` 는 유지한다. Vercel 대시보드 Analytics 탭에서 Web Analytics 가 켜져 있어야 수집된다.
- **안내 페이지 3종** (`src/components/InfoPages.jsx`, 푸터 링크): `#/guide` 13F 공시 완벽 가이드, `#/privacy` 개인정보처리방침 & 면책 조항, `#/about` 서비스 소개. 문의 메일은 `src/lib/site.js` 의 `CONTACT_EMAIL` 을 채우면 자동 표시된다.
- **광고 준비**: `public/ads.txt`(주석 한 줄만 게시자 ID 로 바꾸면 됨), `index.html` 의 `SITE-VERIFICATION` 자리에 서치콘솔·네이버·애드센스 메타태그 1줄씩.
- **필독서 제휴 슬롯** (`src/data/guruBooks.js`): `affiliateUrl` 에 https 쿠팡 파트너스 링크를 넣은 책만 구루 상세 하단 "이 거장의 필독서"에 보이고, 공정위 문구가 자동으로 붙는다. 쿠팡 이외 호스트·http 링크는 무시된다.
- **알림 이메일 수집** (`alert_subscribers`, `supabase/migrations/20261215000000_alert_subscribers_v8.sql`): anon/authenticated 는 `email, source_page, guru_id` INSERT 만 가능(GRANT + RLS 이중 차단, SELECT/UPDATE/DELETE·RETURNING 불가). 목록은 Supabase 대시보드나 service_role 로만 본다. 홈·구루 상세 하단 폼(형식 검증, 필수 동의, 중복 신청 안내).

## v34: 지난 공시를 새 소식처럼 보여 주지 않기

2027-01-02 점검에서 나온 것을 고쳤습니다.

- **LIVE SIGNAL** (`scripts/lib/signals/ai.js`): 11월에 낸 13F 의 매매를 다시 쓴 기사가 1월 1일 속보로 나왔습니다. AI 에게 세 가지를 더 묻습니다.
  - `basis`: 그 매매가 어떻게 알려졌는지(분기 13F·본인 발언·Form 4·ARK 일일 공개). 분기 13F 이거나, 13F 로만 매매를 밝히는 구루의 매매 기사면 `from13F` 로 표시합니다. '3분기 13F 기사'라고 적고, 홈·구루 상세·RSS·검색용 본문에서는 뺍니다 (`freshSignals`). 레이더와 종목 화면에는 이름표를 달고 남깁니다.
  - `dupOf`: 같은 구루의 같은 이야기. 먼저 나온 것만 남깁니다.
  - 종목 이름이 끝내 나오지 않는 기사("이 두 종목")는 싣지 않습니다.
  - `REVIEW_VERSION` 을 올리면 저장된 소식도 다음 동기화 때 새 규칙으로 한 번 다시 묻습니다. 실패하면 예전 요약을 그대로 둡니다.
  - 자주 틀리는 이름은 `fixNames`(`src/lib/signalTickers.js`)가 고칩니다. 버핏 소식의 BRK.B '미보유' 표시는 뺐습니다.
- **도감 카드**: 평가액 상위 종목만 저장하는 초대형 기관은 '상위 13종목 기준 8종목 사고 5종목 팔았어요'처럼 무엇을 센 것인지 밝힙니다.
- **바닥글**의 연도는 올해로 저절로 바뀝니다.

## v33: 인수·합병·분사는 매매로 세지 않기

13F 는 분기 말 보유 목록이라, 회사가 인수돼 사라지면 '전량 매도'로, 합병으로 주식이 바뀌면 상대 종목의 '신규'나 '+1,814%'로 보였습니다 (국민연금의 아발론베이 → 빌마크).

- **표** `src/data/corporateEvents.js`: 회사 공시나 완료 발표로 날짜와 교환 비율을 확인한 일만 적습니다. 확인하지 못한 것은 머리말에 적어 두고 고치지 않습니다.
- **계산** `src/lib/corporateEvents.js`: DB 값은 그대로 두고 화면·검색용 페이지·메일·소셜 문구·분기 기록에 쓰기 직전에 다시 분류합니다. 그래서 표를 고치면 **13F 동기화 없이 배포만으로** 반영됩니다 (분기 기록 파일은 다음 `sync-prices` 때).
  - `merged` 인수·합병: 매도로 세지 않습니다. 받은 쪽은 합병으로 받은 주식을 뺀 증감률을 보여 줍니다.
  - `spunoff` 분사로 받음: 받을 수 있는 몫 이하일 때만. 넘으면 신규 그대로입니다.
  - 주식을 받는 합병인데 분기 말에 상대 종목이 없으면 정말로 판 것이라 '청산' 그대로입니다.
- **새 분기가 들어오면** Actions 'SEC 원문 대조'의 `deals` 작업(`scripts/verify/find_deals.js`)이 상장 폐지 신고와 맞는 '전량 매도'를 찾아 8-K 의 교환 조건을 보여 줍니다. 확인해서 표에 한 줄씩 더합니다.
- 읽을거리의 숫자는 공시를 비교한 값 그대로 다시 나와야 하므로 `groupRows(rows, { events: false })` 로 계산합니다.

## v32: 13F 피드에 거장별 실제 매매 싣기

`/feed` 는 검색으로 사람이 들어오는 페이지인데, 검색용 HTML 에는 기관 이름과 제출일만 있고 매매가 하나도 없었습니다. 설명문은 "시간순"이라고 했지만 화면은 매매 종류·비중 순이었습니다.

- **거장별로 늘린 종목·줄인 종목** (`src/lib/feed.js` 의 `buildGuruMoves`): 화면 맨 위(`GuruMoves.jsx`)와 검색용 HTML(`render.js` 의 `feedStaticHtml`)이 같은 계산을 씁니다. 고르는 기준은 도감 카드 TOP 3(`topMoves`)와 같고, 많이 찾는 거장(`FEATURED_GURU_ORDER`)부터 나옵니다. 앞 6곳만 펴 두고 나머지는 접습니다(접힌 줄도 문서에는 들어 있습니다).
- **별표(\*)**: 들고 있던 곳(2곳 이상)이 모두 신고에서 뺀 종목입니다. 확인한 인수·합병은 v33 표가 먼저 빼므로, 아직 표에 없는 인수·합병이 '모두 팔았다'로 읽히지 않게 붙입니다. 까닭은 단정하지 않습니다.
- **검색 설명문**은 이번 분기 숫자로 저절로 바뀝니다(`feedDescription`). 제목은 그대로 두었습니다.
- **'불러오는 중'에서 멈추던 문제**: `/feed` 처럼 화면 코드를 나중에 받는 페이지에서, 데이터가 첫 렌더와 effect 사이에 도착하면 화면이 영영 바뀌지 않았습니다. `useGuruDataset` 과 주가 훅을 고쳤습니다.

## v31: 두 번째 점검 (SEC 원문 대조와 전체 점검)

사이트에 저장된 숫자를 **SEC 원문과 한 줄씩** 대조하고, 글 20편의 숫자를 다른 코드로 다시 셌습니다.

- **원문 대조 도구** `sec-source.yml`: `scripts/verify/sec_source.js` 가 48개 신고자의 공시를 사이트 코드와 따로 내려받고, `compare_db.js` 가 저장된 행과 비교합니다(읽기만 함). 저장 결과는 작업 로그의 표로 봅니다.
- **수집 규칙** (`scripts/lib/sec/`): 증권 코드가 바뀐 종목은 바뀌기 전에 판 거장에게도 같은 규칙을 적용합니다(`shareRenames`). 인수·상장폐지로 티커를 못 찾는 종목은 `LAST_TICKERS`, 신고한 쪽이 잘못 적은 줄은 `filingFixes.js` 의 `KNOWN_FILING_FIXES` 에 **확인한 것만** 적습니다. 의심스러운 줄은 로그에 `[PRICE?]` 로 나옵니다.
- **1년 따라 산 결과는 한 가지 계산만** 씁니다. 순위의 '따라 샀다면?' 탭도 타임머신 파일을 읽습니다. 비중은 전체를 기준으로 세고, 담은 비중을 화면에 적습니다. 비중 3% 넘는 종목의 가격이 없으면 로그에 `빠진 큰 종목` 으로 나옵니다.
- **13F 를 새로 받으면 타임머신도 바로 다시 계산**합니다(`sync-prices.yml` 의 `workflow_run`).
- **주가**: 일주일 넘게 거래가 없거나 받지 못한 종목은 지금 주가로 보여 주지 않습니다. 상장한 지 1년이 안 된 종목에는 1년 수익률이 없습니다.
- **분기 말 뒤의 주식 분할**: `prices.json` 의 `s`(분할일·비율)로 보고가를 지금 주식 단위로 바꿔 견줍니다(`src/lib/splitAdjust.js`).
- **해외 거래소 티커**: OpenFIGI 가 다른 나라 티커를 준 종목은 `US_TICKERS` 에 미국 티커를 적습니다. 타임머신 로그의 `단가 … ≠ 종가 …` 줄이 단서입니다.
- **거장 한글 이름은 `src/lib/guruNames.js` 한 곳**에서 정합니다. DB 표기보다 우선합니다.
- 이번 분기 공시가 안 보이는 까닭을 원문으로 확인했으면 `src/data/filingNotes.js` 에 적습니다. 새 공시가 들어오면 저절로 사라집니다.

## v30: 애드센스 재검토 준비

- **광고 코드는 본문 페이지에만** 넣습니다. `index.html` 틀에서 빼고, 검색에 내놓는 페이지를 만들 때만 넣습니다(`render.js` 의 `applyHead`). 화면 안에서 옮겨 다닐 때는 `ensureAdsenseScript()` 가 한 번만 불러옵니다. 404·검색 화면·게임·개인정보 페이지에는 들어가지 않습니다.
- **없는 주소는 진짜 404** (`404.html`) 를 돌려줍니다. 전에는 아무 주소나 200 으로 홈 화면이 나왔습니다. 앱이 직접 그리는 주소(`/search`, 티커가 작은 `/stock/…` 등)는 `vercel.json` 맨 아래에 하나씩 적었습니다. **새 화면 주소를 만들면 여기에도 적어야 합니다.**
- **검색 공개 범위는 `src/lib/indexing.js` 한 곳**에서 정합니다. 심사 동안 `REVIEW_MODE = true` 로 게임(`/mbti` `/match` `/quiz` `/duo` `/newyear` `/predict`), 비교표(`/vs`), 지난 분기 기록(`/quarters`, `/guru/<id>/2026q2`)을 검색에서 내리고, 종목은 보유 거장 15곳 이상(또는 글에서 다룬 종목)만 남깁니다. 사이트맵이 약 360개에서 약 120개로 줄었습니다. **페이지는 모두 그대로 열립니다.**
- **승인 뒤**: 한꺼번에 풀지 말고 `PAUSED` 에서 한 갈래씩 지우며 검색 반응을 봅니다. 모두 되돌리려면 `REVIEW_MODE = false`.
- **읽을거리 10편 추가** (모두 20편). 숫자는 `docs/articles/2026q3.json` 의 `more` 에 있고 `tests/v30_adsense_ready.test.jsx` 가 본문과 대조합니다. 다시 계산: `node scripts/article_stats.js <자료 폴더>` (따라 산 수익 부분까지 새로 내려면 `--copy`).
- **홈 첫 화면은 글이 먼저**입니다(`HOME_PICKS` 6편). 새해 카드와 게임은 아래로 내렸습니다.
- **휴장일 종가 날짜**: 성탄절처럼 뉴욕 증시가 쉬는 날에 받은 주가는 그 전 거래일 종가로 적습니다. 휴장일은 `priceDate.js` 의 `NYSE_HOLIDAYS` 에 2027년까지 있습니다. **2028년 분은 2027년 말에 더해 주세요.**

## v29: 내용이 얇은 종목 페이지를 검색에서 빼기

보유 거장이 5~7곳인 종목 페이지는 숫자 몇 줄 말고는 서로 비슷해서 검색에서 뺐습니다. **페이지는 그대로 열리고** 사이트 안 링크도 그대로입니다. 검색용 표시(noindex)와 사이트맵만 바뀝니다.

- 기준은 `src/lib/seo.js` 의 `isStockIndexed` 하나입니다: 한글 이름이 있고, **보유 거장이 `STOCK_INDEX_HOLDERS` 곳 이상(v29 에서 8곳, v30 심사 동안 15곳. `src/lib/indexing.js`)이거나 읽을거리에서 다룬 종목**. 화면, 검색용 HTML, 사이트맵이 모두 이 함수를 씁니다.
- 새 분기에 그 수가 되거나 그 종목을 다룬 글을 쓰면(`articles/index.js` 의 `stocks`) 다음 배포에서 저절로 들어갑니다. 5~7곳 종목의 한글 이름을 더 채워도 검색에는 들어가지 않습니다.
- 빠진 주소는 `indexnow.yml` 이 다음 실행 때 네이버·빙에 알립니다. 구글은 다시 방문했을 때 알아챕니다.
- 되돌리려면 `src/lib/indexing.js` 의 `STOCK_INDEX_HOLDERS` 를 5로 바꾸면 됩니다.

## v28: 읽을거리와 운영자 소개

애드센스에서 "가치가 별로 없는 콘텐츠"로 거절된 뒤 만든 판입니다. 숫자 표뿐이던 사이트에 **이 사이트 자료로만 쓸 수 있는 글**을 붙였습니다.

- **읽을거리** (`/read`, `/read/<slug>`): 13F 원문을 세어 쓴 글 10편. 목록은 `src/data/articles/index.js`, 본문은 `src/data/articles/bodies.js` (글을 열 때만 받습니다). 화면(`ReadViews.jsx`)과 검색용 HTML(`render.js`)이 같은 블록을 그립니다. 홈, 거장 화면, 종목 화면, 메뉴, RSS, 사이트맵에 저절로 걸립니다.
- **글의 숫자는 다시 계산할 수 있습니다**: `node scripts/article_stats.js` 가 `docs/articles/2026q3.json` 을 만들고, `tests/v28_articles.test.jsx` 가 본문의 표와 막대를 이 파일과 대조합니다. 글만 고치거나 숫자만 고치면 테스트가 실패합니다.
- **새 글 쓰기**: `index.js` 에 한 줄(주소·제목·설명·날짜·관련 거장과 종목), `bodies.js` 에 본문, `cards.js` 의 `ARTICLE_CARDS` 에 공유 카드 숫자. 공시에 없는 사실은 출처 링크를 답니다.
- **글 고치기**: `updated: '날짜'` 와 `fixes: ['무엇을 고쳤나']` 를 더하면 글 아래에 그대로 보입니다.
- **서비스 소개**에 누가 만드는지, 글과 숫자를 어떻게 확인하는지 적었습니다 (`src/lib/site.js` 의 `ABOUT_OPERATOR`). AI 도구를 쓴다는 점도 밝힙니다.

## v27: 저절로 자라는 페이지와 검색 노출

기능보다 **사람들이 들어오는 길**을 넓힌 판입니다. 아래는 모두 사람이 손대지 않아도 돌아갑니다.

- **분기 기록실** (`/quarters`, `/quarters/2026q2`, `/guru/<id>/2026q2`): 거장 10곳의 지난 분기 포트폴리오와 분기별 결산. 새 분기 공시가 끝나면 한 분기씩 늘어납니다. DB 는 최근 6개 분기만 남기므로 기록은 `public/data/quarters/*.json` 에 쌓습니다 (`scripts/sync_history.js`, 매일 `sync-prices.yml`). 이미 쌓인 기록은 지우지 않습니다. 최신 분기는 `/guru/<id>` 와 `/consensus` 가 맡아 같은 내용이 두 주소에 생기지 않습니다. 거장을 늘리려면 `src/lib/quarters.js` 의 `ARCHIVE_GURUS` 에 추가합니다.
- **종목 페이지 보강**: 분기별 보유 거장 추이, 새로 담은·모두 판 거장, 주가와 보고가 비교(`public/data/stock-history.json`). 한글 이름이 없던 126종목에 이름·설명을 넣었습니다. `koreanStockMeta.js` 에 이름이 없는 종목은 페이지는 만들되 검색에는 내놓지 않습니다(noindex). 검색에 내놓는 기준은 v29 에서 바뀌었습니다.
- **공유 카드**: 거장·종목·대결·테마·분기 기록마다 그 페이지 숫자가 든 1200×630 그림을 배포할 때 그립니다 (`scripts/lib/ogcards.js` → `dist/og/c/`). 내용이 같으면 지난 배포의 그림을 다시 씁니다. 못 그려도 배포는 멈추지 않고 기본 이미지를 씁니다. `SKIP_OG=1` 이면 건너뜁니다.
- **검색엔진 알림**: `indexnow.yml` 이 매일 `sitemap.xml` 에서 새로 생기거나 바뀐 주소만 골라 네이버·빙에 알립니다(IndexNow). 구글은 이 방식을 받지 않아 sitemap 으로 읽습니다. 알림은 접수일 뿐 노출을 약속하지 않습니다.
- **사이트맵 날짜**: 실제로 바뀐 날만 적습니다. 페이지 틀을 크게 고치면 `render.js` 의 `REVISED` 날짜를 올려 주세요. 언제 바뀌었는지 모르는 안내 페이지는 비워 둡니다.
- **공유 버튼**: 거장·종목·지난 분기 화면에 추가했습니다. 주소에 `utm_campaign=guru_share|stock_share|quarter_share` 가 붙습니다.

## v26: 외부 리뷰 반영

- **예측 게임 지난 성적표**: 채점과 동시에 새 시즌이 열려, 참가자가 돌아왔을 때 점수·정답·자랑하기가 사라졌습니다. 이제 참가한 지난 시즌이 있으면 `내 성적표 / 이번 문제` 전환 버튼이 나오고, 처음 돌아왔을 때는 성적표부터 보여 줍니다.
- **거장 소식 제목**: 요약하지 못한 소식에 원래 제목(`rawTitle`)을 함께 저장합니다. 전에는 줄인 제목을 다시 원문처럼 써서 실패할 때마다 머리말이 겹치고 뒤가 잘렸습니다.
- **새해 카드 링크**: `/newyear/FCVS` 처럼 `?m=` 이 잘린 주소는 그 유형의 카드 뽑기로 이어지고, 그 유형에서 나올 수 없는 미션은 받지 않습니다.
- **'가장 많이 산 종목'은 티커 기준**: 예측 게임·주간 글·공시 시즌 화면이 모두 같은 기준(알파벳 A·C 따로)이고, 게임 규칙에 적어 뒀습니다.
- **AI 모델 고르기**: `node scripts/sync_signals.js --check-models` 가 모델마다 실제 기사를 세 번씩 요약시켜 응답·시간·결과를 보여 줍니다. 이 파일들을 고치는 PR 에서 자동으로 돕니다.

## v25: 운영 감시와 안정성

**문제가 생기면 GitHub 이슈로 알립니다.** `ops-watch.yml` 이 매일 한 번 사이트를 점검하고, 자동 작업이 실패로 끝날 때마다 `[자동 점검] …` 이슈를 열어 저장소 주인에게 배정합니다. 같은 문제는 이슈 하나로 묶고, 정상으로 돌아오면 스스로 닫습니다.

| 매일 보는 것 | 문제로 치는 때 |
|---|---|
| 주요 화면 10곳·실행 파일·사이트맵 | 열리지 않거나, 있어야 할 내용이 빠짐 |
| 주가·타임머신·거장 소식 | 100시간 넘게 갱신 없음 (주말 72시간 + 예약 지연을 뺀 값) |
| 13F 공시 데이터 | 9일 넘게 갱신 없음 |
| 배포 | 저장소에는 새 데이터가 있는데 사이트는 옛것 |
| 예측 게임 | 13F 마감 15일 뒤에도 채점 안 됨, 다음 시즌이 안 열림 |
| 알림 메일·자동 게시·AI 요약 | 최근 8일 발송 실패, 토큰 만료 10일 전, 요약 없는 소식 8건 이상 |

직접 보기: `node scripts/check_health.js` (비밀값이 없으면 화면과 데이터만 봅니다). 점검 기준은 `scripts/lib/ops/health.js`.

**데이터를 지키는 장치**

- 넘어가는 단계(`continue-on-error`: 타임머신·예측 채점·메일·자동 게시·재배포)가 실패하면 데이터는 그대로 올리고 실행은 빨간색으로 끝냅니다.
- 주가를 새로 받은 비율이 70% 미만이거나 SPY·QQQ 를 못 받으면 저장하지 않습니다. SEC·뉴스가 모두 0건일 때도 같습니다. 사이트에는 지난 파일이 남습니다.
- 데이터 커밋은 `scripts/ci/push_data.sh` 가 다른 동기화와 겹쳐도 다섯 번까지 다시 올리고, 깨진 JSON 은 올리지 않습니다.
- Gemini 가 혼잡하면 다음 모델로 넘어갑니다 (`GEMINI_MODELS`, `scripts/lib/signals/ai.js`). 확인: `node scripts/sync_signals.js --check-models`
- 운영 배포 중에 Supabase 가 응답하지 않으면 빌드를 멈춰, 지금 열려 있는 사이트를 유지합니다.

**개인정보처리방침을 바꿀 때**: `src/lib/site.js` 의 `PRIVACY_NOTICES` 에 `postedOn`·`effectiveOn`(7일 이후)과 내용을 더하면 됩니다. 시행일이 지나면 예고가 스스로 '적용된 변경'으로 바뀝니다.

**날짜가 지나면 깨지는 테스트가 있는지 보기**: `npm test` 는 SEC 동기화의 첫 단계라, 날짜 때문에 깨지면 동기화가 멈춥니다. 2027-01 ~ 2028-02 의 여섯 날짜로 돌려 확인했습니다 (libfaketime).

## v24: 새해 투자 카드 · 스레드/X 자동 게시

**새해 카드** (`/newyear`): 투자 MBTI 유형에 맞는 카드 세 장 중 하나를 골라 올해의 미션·조심할 습관·도와줄 거장을 받습니다. 홈 띠와 하단 링크는 2027-02-14 까지만 보입니다 (`src/lib/newYear.js` 의 `NEWYEAR`). 카드 이미지: `node scripts/og/newyear_cards.mjs > /tmp/v24_cards.json && python3 scripts/og/make_v24_og.py /tmp/v24_cards.json <글꼴_폴더> public/og`

**자동 게시**: 글과 이미지는 공시 숫자와 정해 둔 문장 틀로만 만듭니다 (AI 사용 안 함).

| 언제 | 무엇 | 실행 |
|---|---|---|
| SEC 동기화 뒤 | 새 13F. 많이 찾는 거장은 하루 3편까지 따로, 나머지는 한 편으로 묶음 | `sync-sec-13f.yml` → `run_social.js filings` |
| 화·금 낮 | 타임머신·새해 카드·예측·최다 매수·궁합·순위·의견 대립을 차례로 한 편. 공시 글을 올린 지 이틀 안이면 쉼 | `social-weekly.yml` → `run_social.js weekly` |

켜는 법 (둘 중 하나만 해도 됩니다):

1. `supabase/migrations/20261225010000_newyear_autopost_v24.sql` 을 한 번 적용합니다.
2. **스레드**: [Meta for Developers](https://developers.facebook.com/) 에서 앱을 만들고 "Access the Threads API" 를 고른 뒤, `threads_basic`·`threads_content_publish` 권한을 추가합니다. 앱 역할에서 내 스레드 계정을 Threads Tester 로 초대하고, 스레드 설정 > 웹사이트 권한에서 수락합니다. 발급한 **장기 토큰(60일)** 을 GitHub 비밀값 `THREADS_ACCESS_TOKEN` 에 넣습니다. 이후에는 자동으로 갱신합니다.
3. **X**: 앱 키와 계정 토큰 4개를 `X_API_KEY`·`X_API_SECRET`·`X_ACCESS_TOKEN`·`X_ACCESS_SECRET` 에 넣습니다. X API 는 글 한 편마다 요금이 붙고 링크가 있으면 훨씬 비싸서, X 글에는 주소를 넣지 않고 이미지에만 넣습니다.

- 미리 보기: Actions > Social weekly post > Run workflow (dry_run 켠 채로) → `social-preview` 첨부. 로컬은 `bash scripts/ci/social_tools.sh` 뒤 `SOCIAL_TOOLS_DIR=/tmp/social-tools/node_modules node scripts/run_social.js weekly --dry-run`.
- 멈추기: 저장소 변수 `SOCIAL_PAUSED=true`. 기록: `select channel, post_key, status, error, posted_at from social_posts order by id desc;`

## v23: 투자 궁합 · 13F 예측 게임 · 따라사기 타임머신 · 팩폭 심사

방문자가 다른 방문자를 데려오는 기능 네 가지와, 그 효과를 세는 집계입니다.

| 화면 | 무엇 | 코드 |
|---|---|---|
| `/duo` · `/duo/FCVS`(초대장) · `/duo/FCVS-FTGS`(결과) | 투자 MBTI 궁합. 초대 링크로 들어온 친구가 12문항을 마치면 결과로 바로 이동 | `src/lib/duo.js` · `DuoView.jsx` |
| `/predict` | 다음 13F 매매 5문제 예측. 공시가 나오면 자동 채점·순위 | `src/lib/predict.js` · `predictApi.js` · `PredictView.jsx` · `scripts/run_predict.js` |
| `/timemachine` | 1년치 실제 13F를 공시일에 따라 샀을 때 수익률. 거장 3인 조합 | `scripts/lib/timemachine.js` · `src/lib/timeMachine.js` · `TimeMachineView.jsx` |
| `/match` 안 | 내 종목 13F 팩폭 심사 (공시 숫자로만 만든 문장) | `src/lib/roast.js` · `RoastPanel.jsx` |

- **공유**: `ShareBar.jsx` (카카오톡 · X · 링크 복사 · 1080×1920 스토리 이미지). `VITE_KAKAO_JS_KEY` 가 없으면 카카오 버튼 대신 휴대폰 공유창을 엽니다.
- **DB**: `supabase/migrations/20261224010000_growth_games_v23.sql` 을 한 번 적용해야 순위표와 집계가 켜집니다. 적용 전에도 화면은 동작하고, 예측은 브라우저에만 저장됩니다.
- **운영**: 예측 게임은 `sync-sec-13f.yml` 이 동기화 뒤 채점하고 다음 시즌을 엽니다. 타임머신 데이터(`public/data/timemachine.json`)는 `sync-prices.yml` 이 만듭니다.
- **효과 보기**: Supabase SQL 편집기에서 `select * from arcade_funnel_30d;` (예: `duo_invite` 대비 `duo_open`, `duo_result`).
- **카드 이미지 다시 만들기**: `node scripts/og/duo_cards.mjs > /tmp/v23_cards.json && python3 scripts/og/make_v23_og.py /tmp/v23_cards.json <글꼴_폴더> public/og`

## v20: 알림 신청 웰컴 메일

- 신청(INSERT) → 트리거 `alert_subscribers_welcome` → pg_net → Edge Function `alert-welcome` → Resend. 신청 1건에 1통, 결과는 `alert_subscribers.welcome_status`(sending·sent·failed·skipped).
- 코드: `supabase/functions/alert-welcome/`(`email.js` 내용, `handler.js` 발송), DB: `supabase/migrations/20261222010000_alert_welcome_v20.sql`.
- **배포 순서**: ① Supabase Edge Functions Secrets 에 `RESEND_API_KEY`(선택: `ALERT_FROM_EMAIL`, `ALERT_REPLY_TO`) ② Edge Function 배포(`verify_jwt=false`, 대신 Vault 의 비밀값을 맞춰 봄) ③ 사이트 머지(메일 그림이 `13farcade.com/mail/` 에 올라가야 함) ④ 마이그레이션 적용(이때부터 발송 시작).
- 메일 그림: `public/mail/`(캐릭터 선택 화면, 구루 초상 JPG). 구루를 추가하면 `python3 scripts/mail/make_welcome_images.py <글꼴_폴더>` 로 다시 만든다.
- 한도: 최근 1시간 30건·24시간 60건을 넘은 신청은 웰컴 메일만 건너뛴다(신청은 저장). 실패·건너뛴 1건을 다시 보내려면 SQL 편집기에서 `SELECT public.alert_welcome_request(<신청 id>);`

## v7: 최종 폴리싱

- **SEC 13F 전용**: 프런트는 `guru_portfolios` 를 `source=eq.sec` 로만 받고, SEC 행이 없는 옛 Dataroma 구루는 데이터셋에서 통째로 뺀다(도감 "구 데이터" 토글·배지·검색 노출 모두 제거). DB 의 옛 행은 지우지 않았다.
- **상위 5종목 집중도**: 카드 게이지 라벨 `상위 5종목 집중도`(모바일 `상위5 집중도`) + ⓘ 툴팁(hover·focus·탭). 카드 요약 문구와 `TOP 3 매수/매도` 숫자는 모두 **현물 기준**으로 통일하고, 콜·풋 옵션 거래 수는 카드 안에 따로 안내한다.
- **투자 DNA 결과 리포트** (`src/lib/mbtiReport.js`, `src/components/MbtiReport.jsx`): 크림·잉크 테두리 아케이드 디자인, 16유형 롤모델을 SEC 46곳 중 1:1 매핑해 초상 PNG 를 크게 표시(이미지 저장에 그대로 포함), 4축 HP 스탯 바(`거시(M) vs 종목(F)` · `추세(T) vs 역발상(C)` · `성장(G) vs 가치(V)` · `집중(S) vs 분산(A)`, 답변 점수 저장), 가장 뚜렷한 두 축 기준 강점 2줄 · 함정 2줄, 같은 유형(부족하면 1축 차이) 거장 초상 카드 + 그 거장들의 이번 분기 신규·추가 매수 TOP 5, 4축이 모두 반대인 유형의 거장 미니 카드. 시작·문항 화면도 같은 디자인으로 바꿨다.
- **아바타 스택**: 게임기 마스코트를 지우고 홈 MBTI 배너·컨센서스 MBTI 버튼에 버핏·캐시 우드·버리·국민연금 초상 4장을 겹쳐 놓았다.
- **천 달러 단위 공시 보정**: 2023년 이후에도 value 를 천 달러로 낸 공시(드러켄밀러·클라만)를 주당 환산가 중앙값 < $1 로 찾아 ×1000 한다. 다음 동기화부터 반영.

## v6.1: 일러스트 초상 46장

- `public/portraits/<guru_id>.png` (256×256) 46장을 1순위로 그린다 — 원본 컬러 그대로(필터·틴트 없음), 굵은 잉크 테두리 + 은은한 스캔라인만 유지. 로드에 실패할 때만 같은 슬롯에서 그 구루 전용 SVG 픽셀 캐릭터로 바뀐다. 로컬 초상이 없는 레거시 구루는 픽셀 캐릭터.
- 보너스: `bonus-ranking-trophy.png` 는 RANKING 상단, `bonus-mbti-mascot.png` 는 홈의 MBTI 시작 배너와 컨센서스의 MBTI 버튼.
- Commons 실사 9명 항목(`GURU_PORTRAITS`)은 검증 데이터로 남아 있고, 로컬 초상이 없는 구루에만 듀오톤으로 쓰인다.

## v6: 아케이드 완성판 (픽셀 캐릭터 · 기관 확장 · 중첩 필터 · RANKING)

- **픽셀 캐릭터** (`src/data/pixelCharacters.js`, `src/components/GuruPixelCharacters.jsx`): 46곳 전원 1:1 전용 24×24 멀티컬러 RPG 초상(눈·표정·모자/헤어·소품, 성향 컬러 포인트, `#18181B` 자동 아웃라인, `shape-rendering="crispEdges"`). 예: 국민연금=황금 왕관 수호기사, 마이클 버리=붉은 바이저 후드 탐정, 드러켄밀러=번개 지팡이 마법사. 실사 9명은 듀오톤 사진을 그대로 쓰고, 사진 로드 실패 시 그 구루 전용 캐릭터로 바뀐다. 카드·버튼 hover 시 2px 아이들 바운스(`prefers-reduced-motion` 존중).
- **기관 확장** (`scripts/sec_gurus_cik.js`, 33 → 46곳): SEC submissions API에서 기관명과 2026년 13F-HR 제출을 확인한 13곳 — 사우디 PIF, 테마섹, 하버드 대학기금, 스위스 중앙은행, 르네상스, 시타델, 포인트72, 투시그마, 밀레니엄, 베일리 기포드, 시추에이셔널 어웨어니스, 드래고니어, 마이클 델 재단.
  - `isBroadQuantOrIndex: true`(시타델·르네상스·포인트72·투시그마·밀레니엄·SNB)는 도감·랭킹·필터·검색에는 나오지만 기본 **거장 확신 매수 컨센서스**에서는 빠진다. 컨센서스 화면의 `초대형 퀀트 포함하기` 토글로 넣을 수 있다.
  - 같은 6곳은 `holdingsCap: 150`: 평가액 상위 150 포지션 + 그 범위의 전량 매도만 저장한다(보유 종목 수·총액·Top5는 전체 기준). 홈이 모든 보유 행을 한 번에 받기 때문에 수만 행이 늘지 않도록 한 장치다.
- **성향 × 액션 중첩 필터** (`src/data/guruStyles.js`, `src/lib/filters.js`): 1차 성향·유형 11칩(선택 시 한 줄 설명) AND 2차 이번 분기 액션 6칩(현물 기준, HOLD 제외). `도감 카드` 뷰는 해당 액션이 있는 곳만 남기고 카드 안 종목도 그 액션으로 좁힌다. `액션 모아보기` 뷰는 모든 매수·매도를 한 리스트로(최신 제출 순 / 비중 변화 큰 순). 조합 배지 + 필터 초기화. 최신 공시가 2분기 이상 지난 곳은 "이번 분기 액션"에서 뺀다. URL: `#/gurus?style=sovereign&action=new&view=feed`.
- **최신 정보 우선**: 홈 상단 `최신 13F 업데이트` 타임라인(제출일 최신 5곳), 도감 기본 정렬 = 최신 제출 순.
- **RANKING** (`#/ranking`, `src/lib/rankings.js`): 최신 공시 순 · 운용 규모 TOP(1~3위 메달 + QoQ) · 분기 성장률 TOP · 초집중 몰빵 TOP(HP 바) · 신규 매수 활발 TOP(대표 신규 티커 2개). 성향 칩과 중첩, 행 클릭 시 구루 상세. `#/ranking?tab=aum&style=hedge`.

## v5: 13F ARCADE (레트로 트레이딩 카드 디자인)

- **디자인 시스템** (`src/index.css`): 크림 `#F6F2E9` + 1px 도트 그리드 배경, `.arcade-card`(흰 카드 · `2px solid #18181B` · `4px 4px 0` 하드 섀도), `.arcade-btn`(누르면 `translate(2px,2px)` + 섀도 제거, `aria-pressed/aria-selected` 상태도 눌린 모양), `.font-arcade`(Silkscreen → 모노스페이스 fallback, 영문 라벨 전용), `.font-stat`(모노스페이스 + `tabular-nums`, 숫자·비중·금액·티커 전용). 한글은 Pretendard / Noto Sans KR.
- **성향 컬러·칭호** (`src/lib/guruFamily.js`): 가치 거장 `#15803D` · 성장 개척자 `#2563EB` · 매크로 보스 `#D97706`(띠 글자는 검정, 흰 글자 대비 3.2:1 미달) · 초집중 스나이퍼 `#E11D48`, 기관은 `연기금 보스`. Top5 집중도는 10칸 HP 바(`SegmentGauge`).
- **초상** (`src/data/guruPortraits.js`, `src/components/Portrait.jsx`): 실사 9명(버핏·캐시 우드·달리오·애크먼·소로스·아이칸·클라만·테퍼·파브라이, Wikimedia Commons PD/CC0/CC BY/BY-SA)과 나머지 구루·기관의 픽셀 엠블럼이 같은 슬롯 구조로 그려진다: 성향 배경 + 2px 잉크 테두리 → 사진(흑백 고대비 + 성향 컬러 `mix-blend-mode: color` 틴트) 또는 엠블럼 → CRT 스캔라인 + 안쪽 하이라이트 → 이니셜 배지. `validatePortraitEntry`는 Commons 경로·작가·CC/PD 라이선스·Commons 출처 페이지를, `photoMatchesSource`는 사진 경로와 출처 페이지가 같은 파일인지 검사한다. 사진은 `loading="lazy"`, `referrerPolicy="no-referrer"`, `object-cover object-top`이고, 로드 실패 시 같은 슬롯에서 엠블럼으로 바뀐다. 출처 표기는 카드에서는 툴팁, 구루 상세에서는 초상 아래 링크(`PortraitCredit`)로 보인다.
- **화면**: 홈 `SELECT YOUR GURU`(깜빡이는 `Q3 2026 LIVE`, 두꺼운 검색창, 3D 퀵 버튼) → 도감 카드(데스크톱 3열 / 태블릿 2열 / 모바일 1열) → 구루 상세 "캐릭터 스탯 시트"(큰 초상, 보유·매수·매도·유지 4칸, `SEC 원문 ↗` 칩) → 구루×종목 히스토리. 네비 우측은 `START 내 구루 찾기 (MBTI)`.
- 데이터 파이프라인·6분기 분석·마이그레이션은 v4와 동일하다(스키마 변경 없음).

## v4: 구루 도감 디자인 · 4~6분기 히스토리

- **도감 컬러 띠**: 가치 `#15803D` · 기술/성장 `#2563EB` · 연기금/매크로 `#D97706` · 행동주의/초집중 `#E11D48` (`src/lib/guruFamily.js`)
- **한국식 매매 색**: 신규·추가·콜옵션 = 코랄 레드 / 축소·전량매도·풋옵션 = 스카이 블루
- **컨센서스는 SEC 공식 공시만 집계.** 예전 Dataroma 데이터만 있는 구루는 `구 데이터` 배지로 구분하고 집계에서 제외
- **히스토리 지표**(`scripts/lib/sec/history.js`): `buying_streak`, `selling_streak`, `holding_quarters`, `first_held_quarter`(+창 이전부터 여부), `peak_weight`(+분기)
- 저장: `guru_quarterly_holdings`(분기별 전체 포지션), `guru_portfolios`(현재 행에 streak 요약), `gurus.prev_portfolio_value_usd`(직전 분기 대비 증감률)
- 마이그레이션: `supabase/migrations/20261213000000_guru_dex_v4.sql` (v3 다음, 비파괴). **v4 마이그레이션 전에는 실동기화가 쓰기 전에 중단**됩니다.
- 수집 분기 수: 기본 6, `SEC_HISTORY_QUARTERS` 환경변수로 조정 (현재·직전 분기는 필수, 그 이전은 최선 노력)

## SEC EDGAR 13F 동기화 (v3, 기본 수집원)

### 수집 흐름
1. `data.sec.gov/submissions/CIK{10자리}.json` → 기관명 검증(`secNameIncludes`) → 최신 2개 분기의 `13F-HR`/`13F-HR/A` 선택 (`13F-NT` 통지는 제외)
2. 분기별 `primary_doc.xml`(표지)에서 정정 유형 확인 → **RESTATEMENT 는 원본 대체, NEW HOLDINGS 는 합산**
3. 공시 폴더 `index.json` 에서 정보표 XML(파일명이 제각각, 예: `60471.xml`)을 찾아 파싱
   - 네임스페이스 유무 무관, 같은 CUSIP 다중 행 합산, `putCall` → `position_type`(STOCK/CALL/PUT) 분리, PRN(채권) 제외
   - 표지 `tableEntryTotal`·`tableValueTotal` 과 대조 (불일치 시 중단)
4. 직전 분기 대비 `sshPrnamt` 로 `NEW/ADD/REDUCE/SOLD/HOLD`, 증감률, 비중(현물 합계 대비) 계산
5. CUSIP → 티커: `cusip_ticker_map` 캐시 우선, 없는 것만 OpenFIGI 배치 요청
6. 전부 통과하면 `guru_portfolios`(insert→delete), `sec_filings`, `gurus`(기준일·제출일·원문 링크·집중도·stale) 반영

### 마이그레이션 (v3)
`supabase/migrations/20261212000000_sec_13f_v3.sql` — v2 다음에 실행. 추가만 함(`cusip_ticker_map`, `sec_filings`, 컬럼, 공개 읽기 정책, 옵션 제외 컨센서스 뷰).

### 실행
```bash
npm run sync:sec:dry                      # 수집·검증만 (scripts/out/sec13f_snapshot_*.json)
npm run sync:sec                          # 실동기화
node scripts/sync_sec_13f.js nps          # 특정 기관만
node scripts/sync_sec_13f.js --dry-run --no-figi   # 티커 변환 생략(빠른 구조 점검)
```

### GitHub Secrets (v3 추가분)
| Secret | 필수 | 값 |
|---|---|---|
| `SEC_USER_AGENT` | 권장 | `GuruMBTI 본인이메일@도메인` — SEC 정책상 연락 가능한 UA 필요. 없으면 기본값(`GuruMBTI contact@example.com`)으로 요청 |
| `OPENFIGI_API_KEY` | 선택 | [openfigi.com](https://www.openfigi.com/api) 무료 키. 없으면 첫 실행에 10~20분 |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | 실동기화 필수 | 아래 표 참고 |

### v3 안전장치
| 가드 | 동작 |
|---|---|
| SEC 기관명 ≠ 기대 키워드 | 불일치 전부 모아 보고 후 중단 (dry-run 포함) |
| 정보표 XML 깨짐/잘림, 표지 합계 불일치 | 중단 |
| 현물 보유액 중 티커 미확인 > 25% | 중단 (OpenFIGI 장애 감지) |
| CIK 가 DB 에서 다른 구루에 연결 | 중단 |
| 기존 SEC 구루 대비 수집 수 < 70% | 중단 (`--allow-shrink`) |
| 2분기 이상 공시 없는 구루 | 중단하지 않고 `is_stale` 표시, 컨센서스 제외 |

## (레거시) Dataroma 동기화 · 공통 설정

### 1) 최초 1회: 마이그레이션 적용

Supabase SQL Editor에서 순서대로 실행합니다.

1. `supabase_dataroma_schema.sql` (기존 스키마, 이미 적용돼 있으면 생략)
2. `supabase/migrations/20261211000000_dataroma_sync_v2.sql`

두 번째 파일은 `ADD COLUMN IF NOT EXISTS` / `CREATE ... IF NOT EXISTS` / `CREATE OR REPLACE VIEW`만 사용합니다. 기존 데이터를 지우지 않고, 여러 번 실행해도 안전합니다 (`tests/migration.test.js`가 실제 Postgres(PGlite)에서 검증).
추가되는 것: `gurus` 동기화 메타 컬럼, `guru_portfolios.sync_run_id/synced_at/quarter`, `sync_runs` 테이블, `v_stock_consensus` 뷰.

> ⚠️ `seed_actual_data.sql`은 `TRUNCATE`/`DELETE`로 기존 데이터를 지우는 초기 시드용입니다. 운영 DB에서는 실행하지 마세요.

### 2) 수동 실행

```bash
npm run sync:dataroma:dry              # 수집·검증만, scripts/out/*.json 저장 (DB 쓰기 없음)
npm run sync:dataroma                  # 전체 동기화
node scripts/sync_dataroma.js li-lu    # 특정 구루만
npm run classify                       # MBTI 재분류 (--dry-run 지원)
```

### 3) 자동 실행 (GitHub Actions)

`.github/workflows/sync-dataroma.yml`
- 예약 실행은 없습니다 (SEC 데이터를 덮어쓰지 않게 v3 에서 뺐습니다).
- **수동 실행**: Actions 탭 → *Sync Dataroma 13F* → *Run workflow* (`dry_run` 기본 켜짐, `guru` 입력 가능)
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
