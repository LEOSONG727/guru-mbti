// 구루 도감 카드용 순수 함수 (Top 3 매수·매도, 한 줄 요약, 포트폴리오 증감)
import { periodQuarter } from './consensus.js';
const isStock = (h) => (h.positionType || 'STOCK') === 'STOCK';
const isBuyKind = (k) => k === 'new' || k === 'add';

/**
 * 도감 카드 Top N
 *  - 매수: 현물 신규·추가 + 콜옵션(상승 베팅) 신규·추가
 *  - 매도: 현물 축소·전량매도 + 풋옵션(하락 베팅) 신규·추가
 * 정렬: 신규/전량매도 우선 → 비중(전량매도는 직전 평가액)
 */
export function topMoves(holdings, n = 3) {
  const buys = holdings
    .filter((h) => (isStock(h) && isBuyKind(h.kind)) || (h.positionType === 'CALL' && isBuyKind(h.kind)))
    .sort((a, b) => (b.kind === 'new') - (a.kind === 'new') || (isStock(b) - isStock(a)) || b.weight - a.weight);
  const sells = holdings
    .filter((h) => (isStock(h) && (h.kind === 'reduce' || h.kind === 'sell')) || (h.positionType === 'PUT' && isBuyKind(h.kind)))
    .sort(
      (a, b) =>
        (b.kind === 'sell') - (a.kind === 'sell') ||
        (isStock(b) - isStock(a)) ||
        (b.weight || (b.prevValueUsd || 0) / 1e12) - (a.weight || (a.prevValueUsd || 0) / 1e12),
    );
  return { buys: buys.slice(0, n), sells: sells.slice(0, n), buyCount: buys.length, sellCount: sells.length };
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
  };
}

/** 도감 카드 한 줄 요약: "이번 분기 7종목 사고 4종목 팔았어요 · 상위5 71.2%" */
export function dexOneLiner(guru, holdings) {
  const { buy, sell, held } = holdingCounts(holdings);
  const top5 = guru?.top5Weight;
  const conc = top5 !== null && top5 !== undefined ? ` · 상위5 ${Number(top5).toFixed(1)}%` : '';
  if (!buy && !sell) return `${held}종목 그대로 보유했어요${conc}`;
  const parts = [buy ? `${buy}종목 사고` : null, sell ? `${sell}종목 팔았어요` : null].filter(Boolean);
  if (buy && !sell) parts[0] = `${buy}종목 샀어요`;
  return `${parts.join(' ')}${conc}`;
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

