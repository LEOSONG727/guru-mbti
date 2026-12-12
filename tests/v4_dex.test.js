import { describe, it, expect } from 'vitest';
import { guruFamily, FAMILIES, TRADE } from '../src/lib/guruFamily.js';
import { niceMax, shortQ } from '../src/lib/chartUtils.js';
import { topMoves, dexOneLiner, portfolioChangePct, holdingCounts, searchGurus } from '../src/lib/dex.js';
import { mapHoldingRow, mapQuarterRow, buildTickerSeries, positionStreaks, rankTopNew, rankTopAdd, buildStockIndex } from '../src/lib/consensus.js';

const H = (ticker, weight, kind, extra = {}) => ({ guruId: 'g', ticker, companyName: ticker, weight, kind, pct: 10, positionType: 'STOCK', ...extra });

describe('구루 도감 성향 계열', () => {
  it('기관 → 연기금·매크로, 행동주의 명단 → 코랄, M → 매크로, G → 성장, 그 외 → 가치', () => {
    expect(guruFamily({ id: 'nps', category: 'institution', mbtiType: 'FCVA' })).toBe(FAMILIES.macro);
    expect(guruFamily({ id: 'bill-ackman', mbtiType: 'FCGS' })).toBe(FAMILIES.activist);
    expect(guruFamily({ id: 'ray-dalio', mbtiType: 'MCVA' })).toBe(FAMILIES.macro);
    expect(guruFamily({ id: 'cathie-wood', mbtiType: 'FTGS' })).toBe(FAMILIES.growth);
    expect(guruFamily({ id: 'warren-buffett', mbtiType: 'FCVS' })).toBe(FAMILIES.value);
    expect(guruFamily(null)).toBe(FAMILIES.value);
  });
  it('지정된 도감 컬러 · 한국식 매매 컬러', () => {
    expect([FAMILIES.value.color, FAMILIES.growth.color, FAMILIES.macro.color, FAMILIES.activist.color]).toEqual(['#15803D', '#2563EB', '#D97706', '#E11D48']);
    expect(TRADE).toMatchObject({ up: '#E11D48', down: '#0284C7' });
  });
});

describe('도감 카드: Top 3 매수/매도 (v7: 현물 기준, 옵션은 따로 센다)', () => {
  const hs = [
    H('AAPL', 20, 'reduce'),
    H('NVDA', 8, 'add'),
    H('MSFT', 3, 'new'),
    H('KO', 5, 'hold'),
    H('VZ', 0, 'sell', { prevValueUsd: 5e9 }),
    H('TSLA', 2, 'new', { positionType: 'CALL' }),
    H('PLTR', 6, 'new', { positionType: 'PUT' }),
    H('AMD', 1, 'add'),
    H('INTC', 4, 'reduce'),
  ];
  it('매수: 신규 우선 → 비중 / 매도: 전량매도 우선 — 콜·풋 옵션은 매수·매도 수에 넣지 않는다', () => {
    const m = topMoves(hs, 3);
    expect(m.buys.map((h) => h.ticker)).toEqual(['MSFT', 'NVDA', 'AMD']);
    expect(m.sells.map((h) => h.ticker)).toEqual(['VZ', 'AAPL', 'INTC']);
    expect(m.buyCount).toBe(3);
    expect(m.sellCount).toBe(3);
    expect(m.optionMoves).toBe(2); // TSLA 콜 · PLTR 풋
    expect(topMoves(hs, 9).sells.map((h) => h.ticker)).not.toContain('PLTR');
  });

  it('카드 요약 문구와 TOP 3 버튼 숫자가 항상 같다 (실데이터에서 버리: 4종목 사고 5종목 팔았어요 vs 매수 6/매도 7 이던 버그)', () => {
    const burry = [
      ...['A', 'B', 'C', 'D'].map((t) => H(t, 5, 'new')),
      ...['E', 'F', 'G', 'H', 'I'].map((t) => H(t, 0, 'sell', { prevValueUsd: 1e8 })),
      H('PLTR', 20, 'new', { positionType: 'PUT' }),
      H('NVDA', 10, 'new', { positionType: 'PUT' }),
      H('LULU', 5, 'new', { positionType: 'CALL' }),
      H('PFE', 5, 'add', { positionType: 'CALL' }),
    ];
    const m = topMoves(burry, 3);
    const c = holdingCounts(burry);
    expect([m.buyCount, m.sellCount]).toEqual([c.buy, c.sell]);
    expect([m.buyCount, m.sellCount]).toEqual([4, 5]);
    expect(dexOneLiner({}, burry)).toBe('4종목 사고 5종목 팔았어요');
    expect(m.optionMoves).toBe(4);
  });
  it('4개 요약 카드 수치 · 한 줄 요약', () => {
    expect(holdingCounts(hs)).toMatchObject({ held: 6, buy: 3, newCount: 1, addCount: 2, sell: 3, exitCount: 1, reduceCount: 2, hold: 1 });
    expect(dexOneLiner({ top5Weight: 71.24 }, hs)).toBe('3종목 사고 3종목 팔았어요'); // v7: 집중도는 카드 게이지가 보여주므로 문구에서 뺌
    expect(dexOneLiner({}, [H('A', 5, 'new')])).toBe('1종목 샀어요');
    expect(dexOneLiner({ top5Weight: 90 }, [H('A', 50, 'hold')])).toBe('1종목 그대로 보유했어요');
  });
  it('직전 분기 대비 포트폴리오 증감률', () => {
    expect(portfolioChangePct({ portfolioValueUsd: 1032, prevPortfolioValueUsd: 1000 })).toBe(3.2);
    expect(portfolioChangePct({ portfolioValueUsd: 900, prevPortfolioValueUsd: 1000 })).toBe(-10);
    expect(portfolioChangePct({ portfolioValueUsd: 900 })).toBeNull();
  });
  it('히어로 통합 검색: 한글·영문·운용사', () => {
    const gs = [
      { id: 'nps', nameKr: '국민연금', nameEn: 'National Pension Service', firmName: '국민연금공단 (NPS)', portfolioValueUsd: 9 },
      { id: 'warren-buffett', nameKr: '워런 버핏', nameEn: 'Warren Buffett', firmName: 'Berkshire Hathaway', portfolioValueUsd: 10 },
    ];
    expect(searchGurus('국민연금', gs)[0].id).toBe('nps');
    expect(searchGurus('버핏', gs)[0].id).toBe('warren-buffett');
    expect(searchGurus('berkshire', gs)[0].id).toBe('warren-buffett');
    expect(searchGurus('', gs)).toEqual([]);
  });
});

describe('Position Streaks · 히스토리 시계열 · 인기 종목 탭', () => {
  it('DB 행의 streak 컬럼 매핑 + 2분기 이상만 리스트', () => {
    const rows = [
      mapHoldingRow({ guru_id: 'g', ticker: 'NVDA', weight: 9, change_code: 'ADD', buying_streak: 4, holding_quarters: 4, first_held_quarter: '2025-Q4', peak_weight: 9.5, peak_weight_quarter: '2026-Q2', history_quarters: 6 }),
      mapHoldingRow({ guru_id: 'g', ticker: 'AAPL', weight: 20, change_code: 'REDUCE', selling_streak: 3, holding_quarters: 6, first_held_before_window: true }),
      mapHoldingRow({ guru_id: 'g', ticker: 'KO', weight: 5, change_code: 'HOLD', holding_quarters: 6, first_held_before_window: true }),
      mapHoldingRow({ guru_id: 'g', ticker: 'MSFT', weight: 3, change_code: 'NEW', buying_streak: 1, holding_quarters: 1 }),
      mapHoldingRow({ guru_id: 'g', ticker: 'PLTR', weight: 9, change_code: 'NEW', buying_streak: 5, position_type: 'PUT' }),
    ];
    expect(rows[0]).toMatchObject({ buyingStreak: 4, firstHeldQuarter: '2025-Q4', peakWeight: 9.5, historyQuarters: 6 });
    const s = positionStreaks(rows);
    expect(s.buying.map((h) => h.ticker)).toEqual(['NVDA']); // MSFT(1분기)·PLTR(옵션) 제외
    expect(s.selling.map((h) => h.ticker)).toEqual(['AAPL']);
    expect(s.holding.map((h) => h.ticker)).toEqual(['AAPL', 'KO', 'NVDA']); // 6분기 동률은 비중순, 그다음 4분기
  });

  it('buildTickerSeries: 과거→최신 정렬, 현물만, 최고 비중·최초 보유', () => {
    const q = (period, quarter, shares, weight, code, type = 'STOCK') =>
      mapQuarterRow({ guru_id: 'g', period_of_report: period, quarter, ticker: 'NVDA', shares, value_usd: shares, weight, change_code: code, change_percent: 10, position_type: type });
    const r = buildTickerSeries([q('2026-09-30', '2026-Q3', 300, 30, 'ADD'), q('2025-12-31', '2025-Q4', 50, 3.5, 'NEW'), q('2026-06-30', '2026-Q2', 200, 31, 'ADD'), q('2026-09-30', '2026-Q3', 9, 99, 'NEW', 'PUT')]);
    expect(r.series.map((x) => x.quarter)).toEqual(['2025-Q4', '2026-Q2', '2026-Q3']);
    expect(r).toMatchObject({ peakWeight: 31, peakQuarter: '2026-Q2', firstHeld: '2025-Q4' });
    expect(r.latest.kind).toBe('add');
  });

  it('신규매수 TOP / 추가매수 TOP', () => {
    const row = (g, t, code) => mapHoldingRow({ guru_id: g, ticker: t, weight: 5, change_code: code });
    const stocks = buildStockIndex([row('a', 'NVDA', 'NEW'), row('b', 'NVDA', 'NEW'), row('c', 'AAPL', 'NEW'), row('a', 'MSFT', 'ADD'), row('b', 'MSFT', 'ADD'), row('c', 'MSFT', 'ADD'), row('a', 'KO', 'HOLD')]);
    expect(rankTopNew(stocks).map((s) => s.ticker)).toEqual(['NVDA', 'AAPL']);
    expect(rankTopAdd(stocks).map((s) => s.ticker)).toEqual(['MSFT']);
  });
});

describe('차트 보조 함수', () => {
  it('niceMax · shortQ', () => {
    expect([niceMax(46.1), niceMax(4.84), niceMax(0.3), niceMax(110), niceMax(2.3)]).toEqual([50, 5, 1, 200, 2.5]);
    expect(shortQ('2026-Q3')).toBe("'26 Q3");
  });
});
