// 구루 도감 카드용 순수 함수 (Top 3 매수·매도, 한 줄 요약, 포트폴리오 증감)
import { periodQuarter } from './consensus.js';
import { reportedCount } from './krFormat.js';
const isStock = (h) => (h.positionType || 'STOCK') === 'STOCK';
const isBuyKind = (k) => k === 'new' || k === 'add';

/**
 * 도감 카드 Top N
 *  - 매수: 현물 신규·추가 + 콜옵션(상승 베팅) 신규·추가
 *  - 매도: 현물 축소·전량매도 + 풋옵션(하락 베팅) 신규·추가
 * 정렬: 신규/전량매도 우선 → 비중(전량매도는 직전 평가액)
 */
/**
 * 카드 TOP 3 매수·매도 — 요약 문구(dexOneLiner)·액션 필터와 같은 **현물(STOCK) 기준**.
 * 옵션(콜·풋)은 매매 건수에 섞지 않고 optionMoves 로 따로 센다.
 */
export function topMoves(holdings, n = 3) {
  const stock = holdings.filter(isStock);
  const buys = stock.filter((h) => isBuyKind(h.kind)).sort((a, b) => (b.kind === 'new') - (a.kind === 'new') || b.weight - a.weight);
  const sells = stock
    .filter((h) => h.kind === 'reduce' || h.kind === 'sell')
    .sort((a, b) => (b.kind === 'sell') - (a.kind === 'sell') || (b.weight || (b.prevValueUsd || 0) / 1e12) - (a.weight || (a.prevValueUsd || 0) / 1e12));
  const optionMoves = holdings.filter((h) => !isStock(h) && h.kind && h.kind !== 'hold' && h.kind !== 'merged').length;
  return { buys: buys.slice(0, n), sells: sells.slice(0, n), buyCount: buys.length, sellCount: sells.length, optionMoves };
}

/** 직전 분기 대비 현물 포트폴리오 규모 증감률(%) */
export function portfolioChangePct(guru) {
  const cur = Number(guru?.portfolioValueUsd);
  const prev = Number(guru?.prevPortfolioValueUsd);
  if (!cur || !prev) return null;
  return Math.round(((cur - prev) / prev) * 1000) / 10;
}

/** 4개 요약 카드 수치 */
export function holdingCounts(holdings) {
  const stock = holdings.filter(isStock);
  const c = (k) => stock.filter((h) => h.kind === k).length;
  return {
    held: stock.filter((h) => h.weight > 0).length,
    buy: c('new') + c('add'),
    newCount: c('new'),
    addCount: c('add'),
    sell: c('reduce') + c('sell'),
    reduceCount: c('reduce'),
    exitCount: c('sell'),
    hold: c('hold'),
    mergedCount: c('merged'), // v33: 인수·합병으로 사라진 종목 (매도에 넣지 않는다)
    spunoffCount: c('spunoff'), // v33: 분사로 받은 종목 (매수에 넣지 않는다)
  };
}

/** 도감 카드 한 줄 요약: "이번 분기 7종목 사고 4종목 팔았어요 · 상위5 71.2%" */
/** 카드 한 줄 요약 (현물 기준 — TOP 3 매수/매도 버튼 숫자와 같다). 집중도는 바로 위 게이지가 보여주므로 넣지 않는다.
 *  v34: 평가액 상위 종목만 저장하는 초대형 기관(시타델 6,416종목 중 13종목)은 무엇을 센 것인지 앞에 밝힌다. */
export function dexOneLiner(guru, holdings) {
  const { buy, sell, held } = holdingCounts(holdings);
  const scope = reportedCount(guru, held).partial ? `상위 ${held}종목 기준 ` : '';
  if (!buy && !sell) return `${scope}${held}종목 그대로 보유했어요`;
  const parts = [buy ? `${buy}종목 사고` : null, sell ? `${sell}종목 팔았어요` : null].filter(Boolean);
  if (buy && !sell) parts[0] = `${buy}종목 샀어요`;
  return scope + parts.join(' ');
}

/** 히어로 통합 검색: 구루(이름·영문·운용사) + 종목 */
export function searchGurus(query, gurus, limit = 5) {
  const q = String(query || '').trim().toLowerCase().replace(/\s+/g, '');
  if (!q) return [];
  const score = (g) => {
    const kr = String(g.nameKr || '').replace(/\s+/g, '').toLowerCase();
    const en = String(g.nameEn || '').replace(/\s+/g, '').toLowerCase();
    const firm = String(g.firmName || '').replace(/\s+/g, '').toLowerCase();
    if (kr === q || en === q) return 100;
    if (kr.startsWith(q) || en.startsWith(q)) return 80;
    if (kr.includes(q) || en.includes(q)) return 60;
    if (firm.includes(q)) return 40;
    return 0;
  };
  return gurus
    .map((g) => [g, score(g)])
    .filter(([, s]) => s > 0)
    .sort((a, b) => b[1] - a[1] || (b[0].portfolioValueUsd || 0) - (a[0].portfolioValueUsd || 0))
    .slice(0, limit)
    .map(([g]) => g);
}

/** "Q3 2026 LIVE" 라벨 */
export function liveLabel(period) {
  const q = periodQuarter(period);
  const m = String(q || '').match(/^(\d{4})-Q(\d)$/);
  return m ? `Q${m[2]} ${m[1]} LIVE` : 'SEC LIVE';
}

