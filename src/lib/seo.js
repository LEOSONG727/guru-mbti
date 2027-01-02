// ─────────────────────────────────────────────────────────────
// v10 검색 노출: 페이지마다 다른 제목·설명·대표 주소(canonical)
// 순수 함수 — 브라우저(useDocumentMeta)와 빌드 스크립트(scripts/prerender_seo.js)가 같은 문구를 쓴다.
// ─────────────────────────────────────────────────────────────
import { quarterLabelKr, periodQuarter, isStock } from './consensus.js';
import { isUnmappedCusip, josa, reportedCount } from './krFormat.js';
import { buildPath } from './router.js';
import { normalizeTypeCode, typeShareMeta } from './mbtiShare.js';
import { KOREA_FUNDS_ROUTE, koreaFundsMeta } from './koreaFunds.js';
import { SEOHAK_ROUTE, seohakMeta } from './seohak.js';
import { buildSeason, seasonMeta } from './season.js';
import { MATCH_PAGE_META, matchGuruMeta } from './matchShare.js';
import { POPULAR_MATCHUPS, parseVsPair, buildVsSlug } from './guruVs.js';
import { THEMES, getThemeDef } from './themes.js';
import { DUO_PAGE_META, duoMeta } from './duo.js';
import { NEWYEAR_PAGE_META, newYearMeta } from './newYear.js';
import { PREDICT_PAGE_META, TIMEMACHINE_PAGE_META } from './gamesMeta.js';
import { READ_PATH, articlePath, articlesForStock, findArticle } from '../data/articles/index.js';
import { STOCK_INDEX_HOLDERS } from './indexing.js';
import { GURU_NAMES_KR } from './guruNames.js';
import { feedDescription } from './feed.js';

export const SITE_NAME = '13F ARCADE';
export const DEFAULT_TITLE = '13F ARCADE · 버핏·국민연금 등 월가 거장 13F 포트폴리오 한눈에';
export const DEFAULT_DESCRIPTION =
  '워런 버핏·국민연금·캐시 우드 등 SEC 13F를 공시한 월가 거장·기관이 이번 분기에 어떤 미국주식을 사고팔았는지 한눈에. 구루별 보유 종목·비중, 종목별 보유 구루, 컨센서스와 순위까지.';

// ─────────────────────────────────────────────────────────────
// v14 네이버·구글 검색 노출: 사람들이 실제로 치는 말로 제목을 만든다.
//
// 제목 형식 (새 페이지도 이 도우미를 쓰면 형식이 맞는다):
//   seoTitle('워런 버핏 포트폴리오 · 애플 보유 비중 25%', '2026년 3분기')
//     → '워런 버핏 포트폴리오 · 애플 보유 비중 25% (2026년 3분기 13F) | 13F ARCADE'
//   * 앞쪽에 검색어(이름·종목·"포트폴리오"·"미국주식")를 두고, 뒤에 공시 분기와 사이트 이름.
//   * 13F 는 분기 말 기준 45일 뒤 공시라 실시간 매매처럼 보이지 않게 항상 분기를 붙인다.
//   * 구루 이름은 searchName() 으로 (한국 언론·검색 표기). 다른 표기는 aliases 로 설명문에 넣는다.
// ─────────────────────────────────────────────────────────────
/** 검색에 내놓는 쪽은 큰 이미지 미리보기도 허용한다 */
export const robotsContent = (index) => (index ? 'index,follow,max-image-preview:large' : 'noindex,follow');

export const quarterTag = (quarterLabel) => (quarterLabel ? ` (${quarterLabel} 13F)` : '');
export function seoTitle(main, quarterLabel = null) {
  return `${main}${quarterTag(quarterLabel)} | ${SITE_NAME}`;
}

/**
 * 검색에 쓰는 이름(name: DB 표기와 다를 때만), 함께 찾는 다른 이름(aliases),
 * 제목에서 이름 뒤에 붙는 말(topic: 기본 '포트폴리오' — 국민연금은 '국민연금 미국주식'으로 많이 찾는다)
 */
export const SEARCH_NAMES = {
  'warren-buffett': { name: GURU_NAMES_KR['warren-buffett'], aliases: ['워렌 버핏', '버크셔 해서웨이'] },
  nps: { aliases: ['국민연금공단', 'NPS'], topic: '미국주식 포트폴리오' },
  kic: { aliases: ['한국투자공사', 'KIC'], topic: '미국주식 포트폴리오' },
  'cathie-wood': { aliases: ['돈나무 언니', '아크 인베스트'] },
  'michael-burry': { aliases: ['빅쇼트', '사이온'] },
  'carl-icahn': { name: GURU_NAMES_KR['carl-icahn'], aliases: ['카를 아이칸'] },
  'seth-klarman': { name: GURU_NAMES_KR['seth-klarman'], aliases: ['세스 클라르만', '바우포스트'] },
  'ray-dalio': { aliases: ['브리지워터'] },
  'george-soros': { aliases: ['소로스 펀드'] },
  'bill-gates': { aliases: ['게이츠 재단'] },
  'bill-ackman': { aliases: ['퍼싱스퀘어'] },
  'stanley-druckenmiller': { aliases: ['듀케인'] },
  'howard-marks': { aliases: ['오크트리'] },
  citadel: { aliases: ['켄 그리핀'] },
  point72: { aliases: ['스티브 코헨'] },
  renaissance: { aliases: ['짐 사이먼스', '르네상스'] },
  'harvard-management': { aliases: ['하버드 기금'] },
};

export function searchName(g) {
  if (!g) return '';
  return SEARCH_NAMES[g.id]?.name || g.nameKr || g.nameEn || g.id;
}

/** 설명문 괄호에 넣는 다른 이름들 (최대 3개): DB 한글 표기 · 별칭 · 영문명 · (별칭이 없으면) 운용사 */
export function searchAliases(g) {
  if (!g) return [];
  const main = searchName(g);
  const extra = SEARCH_NAMES[g.id]?.aliases;
  const list = [g.nameKr, ...(extra || []), g.nameEn, ...(extra ? [] : [g.firmName])];
  const seen = new Set([main]);
  // 이름에 이미 든 말(포인트72 (스티브 코헨) ← 스티브 코헨)은 빼고
  return list.filter((x) => x && !main.includes(x) && !seen.has(x) && seen.add(x)).slice(0, 3);
}

/** '워런 버핏(워렌 버핏·Warren Buffett)' — 이름이 괄호로 끝나면 그 괄호 안에 이어 쓴다: '사우디 국부펀드 (PIF·Public Investment Fund)' */
export function nameWithAliases(g) {
  const name = searchName(g);
  const aliases = searchAliases(g);
  if (!aliases.length) return name;
  return name.endsWith(')') ? `${name.slice(0, -1)}·${aliases.join('·')})` : `${name}(${aliases.join('·')})`;
}

export const searchTopic = (g) => SEARCH_NAMES[g?.id]?.topic || '포트폴리오';

/** 종목 제목에 먼저 내세울 거장 (한국에서 많이 찾는 순서) */
export const FEATURED_GURU_ORDER = [
  'warren-buffett', 'nps', 'kic', 'cathie-wood', 'michael-burry', 'bill-ackman', 'stanley-druckenmiller', 'ray-dalio',
  'george-soros', 'bill-gates', 'howard-marks', 'li-lu', 'seth-klarman', 'david-tepper', 'carl-icahn', 'terry-smith',
  'mohnish-pabrai', 'citadel', 'renaissance', 'point72', 'saudi-pif', 'temasek',
];
const featuredRank = (id) => {
  const i = FEATURED_GURU_ORDER.indexOf(id);
  return i === -1 ? FEATURED_GURU_ORDER.length : i;
};

/** 비중 표기: 10% 이상은 정수, 그 아래는 소수 한 자리 (25%, 8.2%) */
export function fmtWeight(w) {
  const n = Number(w);
  if (!Number.isFinite(n)) return '';
  return `${n >= 10 ? Math.round(n) : Math.round(n * 10) / 10}%`;
}

// 데이터 없이도 쓰는 고정 페이지 (index: 검색 결과에 내보낼지)
export const STATIC_PAGES = {
  home: { path: '/', title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION, index: true },
  gurus: {
    path: '/gurus',
    title: '구루 도감 · 버핏·국민연금 등 월가 거장·헤지펀드 포트폴리오 목록 | 13F ARCADE',
    description: '워런 버핏, 빌 애크먼, 캐시 우드, 국민연금 등 SEC 13F를 공시한 거장·기관의 최신 분기 보유 종목과 투자 스타일을 한곳에서 비교해 보세요.',
    index: true,
  },
  consensus: {
    path: '/consensus',
    title: '구루 컨센서스 · 월가 거장들이 많이 산 미국주식·판 종목 | 13F ARCADE',
    description: '여러 거장이 이번 분기 동시에 매수·매도한 종목, 가장 많이 보유한 종목, 의견이 갈린 종목과 국민연금 비교를 SEC 13F 공시로 정리했습니다.',
    index: true,
  },
  ranking: {
    path: '/ranking',
    title: '13F 순위 · 거장·헤지펀드 포트폴리오 규모·집중도·매매 순위 | 13F ARCADE',
    description: '거장·기관의 13F 포트폴리오를 규모, 상위 5종목 집중도, 이번 분기 신규 매수·매도 수로 줄 세워 비교합니다.',
    index: true,
  },
  feed: {
    path: '/feed',
    title: '13F 피드 · 월가 거장들의 최신 미국주식 매수·매도 공시 | 13F ARCADE',
    description: '월가 거장·기관이 SEC 13F 공시에서 새로 담고, 늘리고, 줄이고, 모두 판 미국주식을 거장별로 모아 봅니다.', // v32: 데이터가 있으면 feed.js feedDescription
    index: true,
  },
  search: {
    path: '/search',
    title: '종목 검색 · 이 종목을 가진 구루 찾기 | 13F ARCADE',
    description: '티커나 한글 종목명으로 검색하면 그 종목을 보유한 거장·기관과 이번 분기 매매를 보여 줍니다.',
    index: false, // 검색 결과 화면은 색인하지 않는다 (종목 페이지가 대신 색인됨)
  },
  guide: {
    path: '/guide',
    title: '13F 공시 가이드 · 13F란? 공시 시기·보는 법·한계 | 13F ARCADE',
    description: 'SEC 13F-HR 공시가 무엇인지, 언제 나오는지, 어떻게 읽고 어디까지 믿어야 하는지 쉽게 정리한 가이드입니다.',
    index: true,
  },
  about: {
    path: '/about',
    title: '서비스 소개 · 13F ARCADE는 어떻게 만들어지나 | 13F ARCADE',
    description: '13F ARCADE의 기획 의도, 추적하는 기관 선정 기준, SEC 공시를 매주 반영하는 방법을 소개합니다.',
    index: true,
  },
  privacy: {
    path: '/privacy',
    title: '개인정보처리방침 · 면책 조항 | 13F ARCADE',
    description: '13F ARCADE의 개인정보 처리 방침과 투자 정보 이용에 관한 면책 조항입니다.',
    index: true,
  },
  styles: {
    path: '/styles',
    title: '16가지 투자 성향 · 나와 닮은 거장 찾기 | 13F ARCADE',
    description: '집중·분산, 가치·성장, 장기·단기 등 4가지 축으로 나눈 16가지 투자 성향과 각 성향의 대표 거장을 소개합니다.',
    index: true,
  },
  mbti: {
    path: '/mbti',
    title: '투자 MBTI 테스트 · 나와 닮은 월가 거장은? | 13F ARCADE',
    description: '12개 질문으로 내 투자 성향을 알아보고, 버핏·드러켄밀러·캐시 우드 등 나와 가장 닮은 거장을 찾아보세요.',
    index: true,
  },
  // v14 공시 시즌 (/season): 분기가 정해지면 season.js seasonMeta 가 제목에 분기를 붙인다
  season: {
    path: '/season',
    title: '13F 공시 시즌 · 월가 거장들이 가장 많이 산 미국주식 TOP10 | 13F ARCADE',
    description: '버핏·드러켄밀러 등 월가 거장들의 SEC 13F 공시가 나오는 대로, 가장 많이 산 종목과 판 종목 TOP10을 갱신합니다. 기관별 공시일과 제출 현황도 함께. 투자 권유 아님.',
    index: true,
  },
  match: MATCH_PAGE_META, // v14 내 종목으로 닮은 구루 찾기
  radar: {
    path: '/radar',
    title: '13F 레이더 · 거장보다 싼 미국주식·연속 매집·옵션·섹터 자금 | 13F ARCADE',
    description: '일일 종가 기준 거장 보고가 대비 할인 미국주식, 2분기 이상 연속 매집 종목, 월가 풋·콜 옵션 베팅과 섹터별 자금 이동을 한눈에 확인하세요.',
    index: true,
  },
  vs: {
    path: '/vs',
    title: '구루 VS 대결 · 워런 버핏 vs 캐시 우드 13F 포트폴리오 맞대결 | 13F ARCADE',
    description: '워런 버핏·캐시 우드·국민연금·마이클 버리 등 월가 거장 2명의 13F 포트폴리오를 1:1로 비교해 공통 보유 종목과 매매 충돌 종목을 한눈에 봅니다.',
    index: true,
  },
  themes: {
    path: '/themes',
    title: '테마별 월가 픽 · M7·AI 반도체·배당·클라우드·금융·바이오 13F | 13F ARCADE',
    description: '매그니피센트 7, AI 반도체, 배당 가치주, 클라우드 SaaS, 금융 핀테크, 헬스케어 바이오 등 6대 테마별 월가 거장 보유·매수 흐름을 정리했습니다.',
    index: true,
  },
  quiz: {
    path: '/quiz',
    title: '30초 13F 구루 퀴즈 · 거장들의 보유 종목 맞히기 아케이드 | 13F ARCADE',
    description: '워런 버핏의 1위 종목부터 거장들이 함께 산 주식까지! SEC 13F 공시 데이터로 만든 30초 5문항 아케이드 퀴즈에 도전해 보세요.',
    index: true,
  },
  // v23 궁합 · 예측 게임 · 따라사기 타임머신
  duo: DUO_PAGE_META,
  predict: PREDICT_PAGE_META,
  timemachine: TIMEMACHINE_PAGE_META,
  newyear: NEWYEAR_PAGE_META,
  // v27: 지난 분기 기록 모음 (/quarters · /quarters/2026q2 · /guru/<id>/2026q2). 글 만들기는 src/lib/quarters.js
  quarters: {
    path: '/quarters',
    title: '분기 기록실 · 워런 버핏·국민연금 지난 분기 포트폴리오 모음 | 13F ARCADE',
    description: '워런 버핏, 국민연금, 캐시 우드 등 거장 10곳의 지난 분기 SEC 13F 포트폴리오와, 분기마다 월가 거장들이 가장 많이 사고판 미국주식을 모았습니다.',
    index: true,
  },
  // v28: 읽을거리 (/read · /read/<slug>). 글 목록은 src/data/articles/index.js
  read: {
    path: READ_PATH,
    title: '읽을거리 · 13F 공시로 직접 확인한 투자 이야기 | 13F ARCADE',
    description: '거장을 따라 사면 정말 벌었을까, 국민연금이 샀다는 뉴스는 무슨 뜻일까. SEC 13F 원문의 숫자를 직접 세어 확인한 글 모음입니다.',
    index: true,
  },
  unsubscribe: { path: '/unsubscribe', title: '알림 수신 거부 | 13F ARCADE', description: DEFAULT_DESCRIPTION, index: false },
};

// 이번 분기 데이터로 바뀌는 안내 페이지: 제목에 공시 분기를 붙인다
export const QUARTER_STATIC_PAGES = ['consensus', 'ranking', 'feed', 'match'];

/** v28: 읽을거리 글 하나의 메타 */
export function articleMeta(article) {
  return { title: `${article.title} | ${SITE_NAME}`, description: article.desc, path: articlePath(article.slug), index: true };
}

/** 안내 페이지 메타 (빌드·화면 공용). data.quarter 가 있으면 분기 표기 */
export function staticPageMeta(key, data = null) {
  const p = STATIC_PAGES[key];
  if (!p) return null;
  if (!QUARTER_STATIC_PAGES.includes(key) || !data?.quarter) return { ...p };
  const main = p.title.replace(new RegExp(` \\| ${SITE_NAME}$`), '');
  const description = (key === 'feed' && feedDescription(data)) || p.description; // v32: 피드 설명문에 이번 분기 매매
  return { ...p, title: seoTitle(main, quarterLabelKr(data.quarter)), description };
}

export const clip = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t;
};

/** 검색용 페이지를 만들 만한 티커인지 (CUSIP 그대로 남은 행·이상한 문자 제외) */
export function isIndexableTicker(t) {
  const s = String(t || '');
  return /^[A-Z][A-Z0-9.]{0,9}$/.test(s) && !isUnmappedCusip(s);
}

/** /guru/<id>/2026q2 · /quarters/2026q2 의 끝부분 */
export const QUARTER_SLUG_RE = /^\d{4}q[1-4]$/i;

export const guruPath = (id) => buildPath('guru', [id]);
export const stockPath = (ticker) => buildPath('stock', [ticker]);

/** '워런 버핏 (Warren Buffett)' — 한글명과 영문명이 같으면 하나만 */
export function guruLabel(g) {
  if (!g) return '';
  const kr = g.nameKr || g.nameEn || g.id;
  return g.nameEn && g.nameEn !== kr ? `${kr} (${g.nameEn})` : kr;
}

export function stockLabel(s) {
  if (!s) return '';
  return s.nameKr ? `${s.nameKr} (${s.ticker})` : `${s.companyName || s.ticker} (${s.ticker})`;
}

export function guruQuarterLabel(g) {
  return quarterLabelKr(periodQuarter(g?.periodOfReport) || g?.quarter);
}

/** v14 닮은 구루 공유 페이지 (/match/<id>) 메타 — 화면·빌드 공용. 제목은 seoTitle 형식 (검색 표기 이름 + 공시 분기) */
export function matchMeta(g, { siteUrl } = {}) {
  const name = searchName(g);
  const base = matchGuruMeta(g, { name, ...(siteUrl ? { siteUrl } : {}) });
  return { ...base, title: seoTitle(`${josa(name, '과', '와')} 닮은 내 포트폴리오 · 닮은 구루 찾기`, guruQuarterLabel(g)) };
}

const liveStocks = (holdings) => (holdings || []).filter((h) => isStock(h) && h.weight > 0).sort((a, b) => b.weight - a.weight);
const shortName = (h, stockMetaByTicker) =>
  stockMetaByTicker?.[h.ticker]?.nameKr || (isUnmappedCusip(h.ticker) ? h.companyName || h.ticker : h.ticker);

/** 구루 상세 페이지 — 예) 워런 버핏 포트폴리오 · 애플 보유 비중 25% (2026년 3분기 13F) | 13F ARCADE */
export function guruMeta(guru, holdings = [], { stockNames = null } = {}) {
  const name = searchName(guru);
  const live = liveStocks(holdings);
  const q = guruQuarterLabel(guru);
  const hasData = live.length > 0;
  const who = nameWithAliases(guru);
  let title;
  let description;
  if (hasData) {
    const top = live[0];
    title = seoTitle(`${name} ${searchTopic(guru)} · ${shortName(top, stockNames)} 보유 비중 ${fmtWeight(top.weight)}`, q);
    const tops = live
      .slice(0, 5)
      .map((h) => `${shortName(h, stockNames)} ${fmtWeight(h.weight)}`)
      .join(', ');
    const buys = (holdings || []).filter((h) => isStock(h) && h.kind === 'new').length;
    const sells = (holdings || []).filter((h) => isStock(h) && h.kind === 'sell').length;
    const count = reportedCount(guru, live.length);
    description = `${who}의 ${q} SEC 13F 공시 미국주식 보유 종목 ${count.total.toLocaleString('en-US')}개: ${tops}. ${count.partial ? '상위 포지션 중 ' : ''}신규 매수 ${buys}·전량 매도 ${sells}종목.`;
  } else {
    title = seoTitle(`${name} ${searchTopic(guru)} · 13F 보유 종목`);
    description = `${who}의 투자 스타일과 SEC 13F 포트폴리오. ${guru.description || ''}`;
  }
  return { title, description: clip(description, 160), path: guruPath(guru.id), index: true };
}

/** 보유 거장을 한국에서 많이 찾는 순서 → 비중 순으로 */
export function featuredHolders(stock) {
  return (stock.holders || [])
    .filter((x) => x.weight > 0)
    .slice()
    .sort((a, b) => featuredRank(a.guruId) - featuredRank(b.guruId) || b.weight - a.weight);
}

/** 종목 상세 페이지 — 예) 애플(AAPL) 주식 보유 거장 31곳 · 워런 버핏·국민연금 (2026년 3분기 13F) | 13F ARCADE */
/**
 * 종목 페이지를 검색에 내놓는 기준 (v29, 숫자는 indexing.js). 페이지는 5곳부터 만들지만 (render.js STOCK_MIN_HOLDERS)
 *   - 보유 거장이 STOCK_INDEX_HOLDERS 곳 이상이거나, 읽을거리에서 다룬 종목만 검색에 내놓는다
 *   - 한글 이름·설명이 없으면 내놓지 않는다 (v27)
 * 새 분기에 기준을 넘으면 다음 배포에서 저절로 들어간다.
 */
export const isStockIndexed = (stock) => Boolean(stock?.nameKr) && ((stock.holderCount || 0) >= STOCK_INDEX_HOLDERS || articlesForStock(stock.ticker).length > 0);

export function stockMeta(stock, gurusById = {}, { quarter = null } = {}) {
  const label = stock.nameKr || stock.companyName || stock.ticker;
  const named = label === stock.ticker ? stock.ticker : `${label}(${stock.ticker})`;
  const holders = featuredHolders(stock);
  const nameOf = (x) => (gurusById[x.guruId] ? searchName(gurusById[x.guruId]) : x.guruId);
  const q = quarter ? quarterLabelKr(quarter) : null;
  const lead = holders.slice(0, 2).map(nameOf).join('·');
  const title = seoTitle(`${named} 주식 보유 거장 ${holders.length}곳${lead ? ` · ${lead}` : ''}`, q);
  const names = holders.slice(0, 4).map(nameOf).join('·');
  const moveParts = [
    stock.newCount ? `신규 ${stock.newCount}` : '',
    stock.addCount ? `확대 ${stock.addCount}` : '',
    stock.reduceCount ? `축소 ${stock.reduceCount}` : '',
    stock.exitCount ? `청산 ${stock.exitCount}` : '',
  ].filter(Boolean);
  const moves = moveParts.length ? ` 이번 분기 변동(${moveParts.join('·')}).` : '';
  const description = `${named} 현재 보유 ${holders.length}곳: ${names}${holders.length > 4 ? ' 등' : ''} (${q || '최근 분기'} SEC 13F).${moves}${stock.desc ? ` ${stock.desc}.` : ''}`;
  return { title, description: clip(description, 160), path: stockPath(stock.ticker), index: isStockIndexed(stock) };
}

/** v16 구루 VS 대결 (/vs/<pair>) 메타 */
export function vsMeta(pairSlug, data = null) {
  const parsed = parseVsPair(pairSlug);
  if (!parsed) return { ...STATIC_PAGES.vs, path: null, index: false };
  const slug = buildVsSlug(parsed.a, parsed.b);
  const preset = POPULAR_MATCHUPS.find((m) => m.slug === slug) || null;
  const ready = data?.status === 'ready';
  const gA = ready ? data.gurusById?.[parsed.a] : null;
  const gB = ready ? data.gurusById?.[parsed.b] : null;

  if (!ready && !preset) {
    return { title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION, path: null, index: false, pending: true };
  }
  if (ready && (!gA || !gB) && !preset) {
    return { title: `구루 대결을 찾을 수 없어요 | ${SITE_NAME}`, description: STATIC_PAGES.vs.description, path: null, index: false };
  }

  const nameA = gA ? searchName(gA) : parsed.a;
  const nameB = gB ? searchName(gB) : parsed.b;
  const q = ready && data?.quarter ? quarterLabelKr(data.quarter) : null;
  const titleMain = gA && gB
    ? `${nameA} vs ${nameB} · ${preset ? preset.title : '13F 포트폴리오 맞대결'}`
    : preset?.title || '구루 VS 대결';
  const descRaw = preset
    ? `${preset.tagline}.${gA && gB ? ` ${nameA}·${nameB}의 공통 보유와 매매 충돌 종목을 비교합니다.` : ''}`
    : `${josa(nameA, '과', '와')} ${nameB}의 SEC 13F 최신 보유 종목·비중·매매 충돌을 1:1로 비교해 보세요.`;

  return {
    title: seoTitle(titleMain, q),
    description: clip(descRaw, 160),
    path: preset ? `/vs/${preset.slug}` : null,
    index: Boolean(preset),
  };
}

/** v16 테마별 월가 픽 (/themes/<slug>) 메타 */
export function themeMeta(slug, data = null) {
  const theme = getThemeDef(slug);
  if (!theme) {
    return { title: `테마를 찾을 수 없어요 | ${SITE_NAME}`, description: STATIC_PAGES.themes.description, path: null, index: false };
  }
  const q = data?.status === 'ready' && data?.quarter ? quarterLabelKr(data.quarter) : null;
  return {
    title: seoTitle(`${theme.title} · 월가 구루 13F 테마 픽`, q),
    description: clip(theme.description, 160),
    path: `/themes/${theme.slug}`,
    index: true,
  };
}

/**
 * 현재 화면의 메타 정보. data 가 아직 없으면 화면 종류별 기본값.
 * @returns {{ title, description, path: string|null, index: boolean }}
 */
export function routeMeta(route, data) {
  const name = route?.name || 'home';
  const params = route?.params || [];
  const ready = data?.status === 'ready';

  if (name === 'guru' && params[0]) {
    if (params[1] === 'stock' && params[2]) {
      const g = ready ? data.gurusById[params[0]] : null;
      const t = params[2];
      return {
        title: `${g ? g.nameKr : params[0]} × ${t} 분기별 보유 기록 | ${SITE_NAME}`,
        description: `${g ? g.nameKr : params[0]}의 ${t} 보유 주식 수·비중 변화를 최근 분기 SEC 13F 공시로 보여 줍니다.`,
        path: null,
        index: false, // 조합이 너무 많아 색인하지 않는다 (구루·종목 페이지가 대표)
      };
    }
    // v27: 지난 분기 기록(/guru/<id>/2026q2)은 기록 파일을 받은 화면이 직접 제목을 단다
    if (QUARTER_SLUG_RE.test(params[1] || '')) return { title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION, path: null, index: true, pending: true };
    // 데이터를 받기 전: 미리 만든 HTML 의 제목을 그대로 둔다 (pending → useDocumentMeta 가 건너뜀)
    if (!ready) return { title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION, path: guruPath(params[0]), index: true, pending: true };
    const g = data.gurusById[params[0]];
    if (!g) return { title: `찾을 수 없는 구루 | ${SITE_NAME}`, description: DEFAULT_DESCRIPTION, path: null, index: false };
    const names = Object.fromEntries((data.stocks || []).map((s) => [s.ticker, s]));
    return guruMeta(g, data.holdingsByGuru[g.id], { stockNames: names });
  }

  if (name === 'stock' && params[0]) {
    if (!ready) return { title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION, path: stockPath(params[0]), index: true, pending: true };
    const t = String(params[0]).toUpperCase();
    const s = (data.stocks || []).find((x) => x.ticker === t);
    if (!s || !s.holderCount) return { title: `${t} 보유 구루 | ${SITE_NAME}`, description: DEFAULT_DESCRIPTION, path: null, index: false };
    const meta = stockMeta(s, data.gurusById, { quarter: data.quarter });
    return { ...meta, index: meta.index && isIndexableTicker(s.ticker) };
  }

  if (name === 'mbti') {
    const base = STATIC_PAGES.mbti;
    // v13: 공유된 유형 페이지 (/mbti/FCVS) — 유형별 제목·카드 이미지
    const code = params[0] && !params[1] ? normalizeTypeCode(params[0]) : null;
    if (code) return typeShareMeta(code);
    return params[0] ? { ...base, path: null, index: false } : { ...base };
  }

  // v14: 국민연금·한국투자공사 미국주식 (/korea-funds)
  if (name === KOREA_FUNDS_ROUTE) return params.length ? { ...koreaFundsMeta(null), path: null, index: false } : koreaFundsMeta(ready ? data : null);

  // v19: 서학개미 vs 월가 구루 (/seohak)
  if (name === SEOHAK_ROUTE) return params.length ? { ...seohakMeta(null), path: null, index: false } : seohakMeta(ready ? data : null);

  if (name === 'season') return seasonMeta(ready ? buildSeason(data) : null);
  if (name === 'match' && params[0]) {
    // v14: 공유된 닮은 구루 결과 (/match/warren-buffett) — 거장별 제목·카드 이미지, 색인하지 않음
    const g = ready ? data.gurusById[params[0]] : null;
    if (g && !params[1]) return matchMeta(g);
    return { ...staticPageMeta('match', ready ? data : null), path: null, index: false };
  }

  if (name === 'newyear') return newYearMeta(params[1] ? 'x' : params[0] || null);
  if (name === 'duo') return duoMeta(params[1] ? 'x' : params[0] || null);

  if (name === 'vs' && params[0]) {
    return params[1] ? { ...STATIC_PAGES.vs, path: null, index: false } : vsMeta(params[0], data);
  }
  if (name === 'themes' && params[0]) {
    return params[1] ? { ...STATIC_PAGES.themes, path: null, index: false } : themeMeta(params[0], data);
  }
  if (name === 'quarters' && params[0]) return { title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION, path: null, index: true, pending: true };
  if (name === 'read' && params[0]) {
    const a = params[1] ? null : findArticle(params[0]);
    return a ? articleMeta(a) : { title: `글을 찾을 수 없어요 | ${SITE_NAME}`, description: DEFAULT_DESCRIPTION, path: null, index: false };
  }
  if (['radar', 'quiz', 'predict', 'timemachine'].includes(name) && params.length) {
    return { ...STATIC_PAGES[name], path: null, index: false };
  }

  const page = staticPageMeta(name, ready ? data : null);
  if (page) return { ...page, path: page.index ? page.path : null };
  return { title: `페이지를 찾을 수 없어요 | ${SITE_NAME}`, description: DEFAULT_DESCRIPTION, path: null, index: false };
}
