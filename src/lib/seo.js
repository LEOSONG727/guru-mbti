// ─────────────────────────────────────────────────────────────
// v10 검색 노출: 페이지마다 다른 제목·설명·대표 주소(canonical)
// 순수 함수 — 브라우저(useDocumentMeta)와 빌드 스크립트(scripts/prerender_seo.js)가 같은 문구를 쓴다.
// ─────────────────────────────────────────────────────────────
import { quarterLabelKr, periodQuarter, isStock } from './consensus.js';
import { isUnmappedCusip } from './krFormat.js';
import { buildPath } from './router.js';
import { normalizeTypeCode, typeShareMeta } from './mbtiShare.js';

export const SITE_NAME = '13F ARCADE';
export const DEFAULT_TITLE = '13F ARCADE · 월가 거장들의 13F 포트폴리오 한눈에';
export const DEFAULT_DESCRIPTION =
  '워런 버핏·국민연금·캐시 우드 등 SEC 13F를 공시한 기관이 이번 분기에 무엇을 사고팔았는지 한눈에. 구루별 보유 종목, 종목별 보유 구루, 컨센서스와 순위까지.';

// 데이터 없이도 쓰는 고정 페이지 (index: 검색 결과에 내보낼지)
export const STATIC_PAGES = {
  home: { path: '/', title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION, index: true },
  gurus: {
    path: '/gurus',
    title: '구루 도감 · 월가 거장·기관 13F 포트폴리오 목록 | 13F ARCADE',
    description: '워런 버핏, 빌 애크먼, 캐시 우드, 국민연금 등 SEC 13F를 공시한 거장·기관의 최신 분기 보유 종목과 투자 스타일을 한곳에서 비교해 보세요.',
    index: true,
  },
  consensus: {
    path: '/consensus',
    title: '구루 컨센서스 · 거장들이 이번 분기 함께 산 종목·판 종목 | 13F ARCADE',
    description: '여러 거장이 이번 분기 동시에 매수·매도한 종목, 가장 많이 보유한 종목, 의견이 갈린 종목과 국민연금 비교를 SEC 13F 공시로 정리했습니다.',
    index: true,
  },
  ranking: {
    path: '/ranking',
    title: '13F 순위 · 구루별 포트폴리오 규모·집중도·매매 순위 | 13F ARCADE',
    description: '거장·기관의 13F 포트폴리오를 규모, 상위 5종목 집중도, 이번 분기 신규 매수·매도 수로 줄 세워 비교합니다.',
    index: true,
  },
  feed: {
    path: '/feed',
    title: '13F 피드 · 거장들의 최신 매수·매도 공시 모아보기 | 13F ARCADE',
    description: '거장·기관이 최근 제출한 SEC 13F 공시의 신규 매수, 비중 확대, 축소, 전량 매도 내역을 시간순으로 모아 봅니다.',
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
    title: '13F 공시 가이드 · 13F란? 보는 법과 한계 | 13F ARCADE',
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
  unsubscribe: { path: '/unsubscribe', title: '알림 수신 거부 | 13F ARCADE', description: DEFAULT_DESCRIPTION, index: false },
};

const clip = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t;
};

/** 검색용 페이지를 만들 만한 티커인지 (CUSIP 그대로 남은 행·이상한 문자 제외) */
export function isIndexableTicker(t) {
  const s = String(t || '');
  return /^[A-Z][A-Z0-9.]{0,9}$/.test(s) && !isUnmappedCusip(s);
}

export const guruPath = (id) => buildPath('guru', [id]);
export const stockPath = (ticker) => buildPath('stock', [ticker]);

/** '워렌 버핏 (Warren Buffett)' — 한글명과 영문명이 같으면 하나만 */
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

const liveStocks = (holdings) => (holdings || []).filter((h) => isStock(h) && h.weight > 0).sort((a, b) => b.weight - a.weight);
const shortName = (h, stockMetaByTicker) =>
  stockMetaByTicker?.[h.ticker]?.nameKr || (isUnmappedCusip(h.ticker) ? h.companyName || h.ticker : h.ticker);

/** 구루 상세 페이지 */
export function guruMeta(guru, holdings = [], { stockNames = null } = {}) {
  const name = guru.nameKr || guru.nameEn || guru.id;
  const live = liveStocks(holdings);
  const q = guruQuarterLabel(guru);
  const hasData = live.length > 0;
  const enPart = guru.nameEn && guru.nameEn !== name ? ` · ${guru.nameEn}` : '';
  const title = hasData ? `${name} 포트폴리오${enPart} 13F 보유 종목 (${q}) | ${SITE_NAME}` : `${name} 포트폴리오${enPart} 13F | ${SITE_NAME}`;
  let description;
  if (hasData) {
    const top = live
      .slice(0, 5)
      .map((h) => shortName(h, stockNames))
      .join('·');
    const buys = (holdings || []).filter((h) => isStock(h) && h.kind === 'new').length;
    const sells = (holdings || []).filter((h) => isStock(h) && h.kind === 'sell').length;
    description = `${name}${guru.firmName && guru.firmName !== name ? `(${guru.firmName})` : ''}의 ${q} SEC 13F 공시: ${live.length}개 종목 보유, 상위 종목 ${top}. 신규 매수 ${buys}종목·전량 매도 ${sells}종목과 비중 변화를 한눈에.`;
  } else {
    description = `${name}${guru.firmName ? `(${guru.firmName})` : ''}의 투자 스타일과 SEC 13F 포트폴리오. ${guru.description || ''}`;
  }
  return { title, description: clip(description, 160), path: guruPath(guru.id), index: true };
}

/** 종목 상세 페이지 */
export function stockMeta(stock, gurusById = {}, { quarter = null } = {}) {
  const label = stock.nameKr || stock.companyName || stock.ticker;
  const holders = (stock.holders || []).filter((x) => x.weight > 0);
  const names = holders
    .slice(0, 4)
    .map((x) => gurusById[x.guruId]?.nameKr || x.guruId)
    .join('·');
  const q = quarter ? quarterLabelKr(quarter) : '최근 분기';
  const title = `${label} (${stock.ticker}) 보유 구루 ${holders.length}곳 · 13F 기관 매매 | ${SITE_NAME}`;
  const moves = [stock.newCount ? `신규 매수 ${stock.newCount}곳` : '', stock.addCount ? `비중 확대 ${stock.addCount}곳` : '', stock.reduceCount ? `축소 ${stock.reduceCount}곳` : '', stock.exitCount ? `전량 매도 ${stock.exitCount}곳` : '']
    .filter(Boolean)
    .join(', ');
  const description = `${label}(${stock.ticker}) 보유 거장·기관 ${holders.length}곳: ${names}${holders.length > 4 ? ' 등' : ''} (${q} SEC 13F 기준).${moves ? ` 이번 분기 ${moves}.` : ''}${stock.desc ? ` ${stock.desc}.` : ''}`;
  return { title, description: clip(description, 160), path: stockPath(stock.ticker), index: true };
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
    if (!ready) return { title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION, path: guruPath(params[0]), index: true };
    const g = data.gurusById[params[0]];
    if (!g) return { title: `찾을 수 없는 구루 | ${SITE_NAME}`, description: DEFAULT_DESCRIPTION, path: null, index: false };
    const names = Object.fromEntries((data.stocks || []).map((s) => [s.ticker, s]));
    return guruMeta(g, data.holdingsByGuru[g.id], { stockNames: names });
  }

  if (name === 'stock' && params[0]) {
    if (!ready) return { title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION, path: stockPath(params[0]), index: true };
    const t = String(params[0]).toUpperCase();
    const s = (data.stocks || []).find((x) => x.ticker === t);
    if (!s || !s.holderCount) return { title: `${t} 보유 구루 | ${SITE_NAME}`, description: DEFAULT_DESCRIPTION, path: null, index: false };
    return { ...stockMeta(s, data.gurusById, { quarter: data.quarter }), index: isIndexableTicker(s.ticker) };
  }

  if (name === 'mbti') {
    const base = STATIC_PAGES.mbti;
    // v13: 공유된 유형 페이지 (/mbti/FCVS) — 유형별 제목·카드 이미지
    const code = params[0] && !params[1] ? normalizeTypeCode(params[0]) : null;
    if (code) return typeShareMeta(code);
    return params[0] ? { ...base, path: null, index: false } : { ...base };
  }

  const page = STATIC_PAGES[name];
  if (page) return { ...page, path: page.index ? page.path : null };
  return { title: `페이지를 찾을 수 없어요 | ${SITE_NAME}`, description: DEFAULT_DESCRIPTION, path: null, index: false };
}
