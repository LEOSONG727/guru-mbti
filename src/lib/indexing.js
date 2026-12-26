// ─────────────────────────────────────────────────────────────
// v30 검색에 내놓을 페이지와 광고 코드를 넣을 페이지를 한곳에서 정한다
//   애드센스 심사 동안에는 글과 설명이 충분한 페이지만 검색에 내놓는다.
//   승인된 뒤 REVIEW_MODE 를 false 로 바꾸면 전으로 돌아간다. 한꺼번에 열지 말고 내용을 보강한 갈래부터 연다
//   (PAUSED 에서 한 줄씩 지우면 그 갈래만 열린다).
//   페이지·공유 카드·사이트 안 링크는 그대로이고, robots 표시와 사이트맵만 달라진다.
// ─────────────────────────────────────────────────────────────
export const REVIEW_MODE = true;

const PAUSED = [
  /^\/mbti(\/|$)/, // 테스트 소개와 16유형 공유 페이지
  /^\/(quiz|duo|newyear|predict|match)(\/|$)/, // 게임·참여형 화면
  /^\/vs(\/|$)/, // 두 거장 비교표
  /^\/quarters(\/|$)/, // 분기 집계표
  /^\/guru\/[^/]+\/\d{4}q[1-4]$/, // 거장별 지난 분기표
];
export const isPausedPath = (path) => REVIEW_MODE && PAUSED.some((re) => re.test(path || ''));

/** 종목 페이지를 검색에 내놓는 최소 보유 거장 수 */
export const STOCK_INDEX_HOLDERS = REVIEW_MODE ? 15 : 8;

/** @param meta { path, index } */
export const isSearchable = (meta) => Boolean(meta?.index) && !isPausedPath(meta.path);

/** 광고 코드를 넣어도 되는 페이지: 검색에 내놓는, 대표 주소가 있는 본문 페이지. 약관은 뺀다 */
const NO_ADS = new Set(['/privacy']);
export const adsAllowed = (meta) => isSearchable(meta) && Boolean(meta.path) && !NO_ADS.has(meta.path);
