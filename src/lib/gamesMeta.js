// v23 게임 화면 메타 (제목·설명·카드 이미지) — seo.js 가 불러오는 가벼운 상수 모듈.
// predict.js 는 season.js → seo.js 를 거쳐 순환하므로, 메타는 여기 따로 둔다.
import { SITE_URL } from './site.js';

export const PREDICT_PATH = '/predict';
export const PREDICT_PAGE_META = {
  path: PREDICT_PATH,
  title: '13F 예측 게임 · 버핏·국민연금의 다음 매매 맞히기 | 13F ARCADE',
  description: '워런 버핏은 새 종목을 몇 개 샀을까? 국민연금 1위 종목은? SEC 13F 공시가 나오기 전에 거장들의 매매를 예측하고, 공시가 뜨면 자동 채점으로 순위를 확인하세요. 무료 · 가입 없음.',
  index: true,
  image: `${SITE_URL}/og/predict.png?v=1`,
  imageAlt: '13F 예측 게임 · 13F ARCADE',
};

export const TIMEMACHINE_PATH = '/timemachine';
export const TIMEMACHINE_PAGE_META = {
  path: TIMEMACHINE_PATH,
  title: '13F 따라사기 타임머신 · 버핏을 1년 전부터 따라 샀다면? | 13F ARCADE',
  description: '워런 버핏·국민연금·캐시 우드의 13F를 공시일에 그대로 따라 샀다면 1년 뒤 얼마가 됐을까? 45일 늦은 공시의 대가와 S&P500·나스닥100 대비 수익률, 거장 3인 드림팀 조합까지 실제 공시로 계산합니다.',
  index: true,
  image: `${SITE_URL}/og/timemachine.png?v=1`,
  imageAlt: '13F 따라사기 타임머신 · 13F ARCADE',
};
