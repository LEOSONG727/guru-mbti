import { describe, it, expect } from 'vitest';
import {
  mapHoldingRow,
  latestSnapshotOnly,
  buildStockIndex,
  rankTopBuys,
  rankTopSells,
  rankMostHeld,
  searchStocks,
  topPicksForGurus,
  guruPortfolioStats,
  sortGuruHoldings,
  quarterLabelKr,
} from '../src/lib/consensus.js';
import { normalizeChange } from '../src/lib/activity.js';
import { getStockMeta, KOREAN_STOCK_META } from '../src/data/koreanStockMeta.js';

// DB 행 형태 그대로 작성 → mapHoldingRow 경유
const row = (guru_id, ticker, weight, change_type = '유지', change_percent = null, extra = {}) =>
  mapHoldingRow({ guru_id, ticker, company_name: `${ticker} Inc.`, weight, change_type, change_percent, ...extra });

const HOLDINGS = [
  row('buffett', 'AAPL', 22.7, '축소', 14.9),
  row('buffett', 'AXP', 18.8),
  row('buffett', 'UNH', 1.2, '신규', 100),
  row('buffett', 'VZ', 0, '청산', 100),
  row('lilu', 'GOOGL', 30, '추가', 5),
  row('lilu', 'AAPL', 5, '축소', 10),
  row('lilu', 'NVDA', 4, '신규', 100),
  row('wood', 'NVDA', 10, '추가', 22),
  row('wood', 'TSLA', 12, '축소', 3),
  row('wood', 'AAPL', 1, '청산', 100), // weight>0 이지만 청산 표기도 sell 로 집계
  row('ackman', 'NVDA', 6, '신규', 100),
  row('ackman', 'GOOGL', 9, '유지'),
  row('ackman', 'UNH', 2, '추가', 40),
];

describe('normalizeChange — 다양한 표기 정규화', () => {
  it.each([
    ['신규', null, 'new', null],
    ['추가', 12.5, 'add', 12.5],
    ['추가 (+204%)', null, 'add', 204],
    ['축소 (-35%)', null, 'reduce', 35],
    ['축소', 100, 'sell', 100],
    ['청산', null, 'sell', 100],
    ['유지', 0, 'hold', null],
    ['Add 3.5%', null, 'add', 3.5],
    ['Reduce 2%', null, 'reduce', 2],
    ['New', null, 'new', null],
    ['', null, 'hold', null],
  ])('%s (%s) → %s', (ct, cp, kind, pct) => {
    expect(normalizeChange(ct, cp)).toEqual({ kind, pct });
  });
});

describe('buildStockIndex — 동일 종목 다수 구루 보유 집계', () => {
  const stocks = buildStockIndex(HOLDINGS);
  const by = Object.fromEntries(stocks.map((s) => [s.ticker, s]));

  it('보유/매수/매도 구루 수를 정확히 센다', () => {
    expect(by.NVDA).toMatchObject({ holderCount: 3, buyCount: 3, newCount: 2, addCount: 1, sellCount: 0 });
    expect(by.AAPL).toMatchObject({ holderCount: 3, buyCount: 0, sellCount: 3, reduceCount: 2, exitCount: 1 });
    expect(by.VZ).toMatchObject({ holderCount: 0, sellCount: 1, exitCount: 1 }); // 전량 매도는 보유 수에서 제외
    expect(by.GOOGL).toMatchObject({ holderCount: 2, buyCount: 1, avgWeight: 19.5, maxWeight: 30 });
  });

  it('보유 구루 목록은 비중 내림차순 + 한글 메타 부착', () => {
    expect(by.NVDA.holders.map((h) => h.guruId)).toEqual(['wood', 'ackman', 'lilu']);
    expect(by.NVDA).toMatchObject({ nameKr: '엔비디아', sector: '정보기술' });
    expect(by.AAPL.nameKr).toBe('애플');
  });

  it('같은 구루가 같은 티커를 중복 보고하면 1명으로 세고 비중 합산', () => {
    const s = buildStockIndex([row('x', 'BRK-B', 1), row('x', 'BRK.B', 2)]);
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ ticker: 'BRK.B', holderCount: 1, avgWeight: 3 });
  });
});

describe('랭킹 — 신규 매수/매도 정렬', () => {
  const stocks = buildStockIndex(HOLDINGS);

  it('Top 매수: 매수 구루 수 → 신규 수 → 보유 수 순', () => {
    const top = rankTopBuys(stocks);
    expect(top.map((s) => s.ticker)).toEqual(['NVDA', 'UNH', 'GOOGL']);
    // UNH(매수2, 신규1) 가 GOOGL(매수1) 보다 앞
    expect(top[1].buyCount).toBe(2);
  });

  it('Top 매도: 매도 구루 수 → 청산 수 순, 매도 없는 종목 제외', () => {
    const top = rankTopSells(stocks);
    expect(top.map((s) => s.ticker)).toEqual(['AAPL', 'VZ', 'TSLA']);
    expect(top.every((s) => s.sellCount > 0)).toBe(true);
  });

  it('limit 적용', () => {
    expect(rankTopBuys(stocks, 1)).toHaveLength(1);
    expect(rankMostHeld(stocks, 2).map((s) => s.ticker)).toEqual(['AAPL', 'NVDA']);
  });

  it('같은 성향 구루 그룹 Top Picks (매수 우선, 부족분은 보유로 보충)', () => {
    const picks = topPicksForGurus(HOLDINGS, ['buffett', 'lilu'], 5);
    // 매수 구루 수 동률(1) → 신규 우선(NVDA·UNH) → 평균 비중(NVDA 4 > UNH 1.2) → GOOGL(추가)
    expect(picks.items.map((s) => s.ticker).slice(0, 3)).toEqual(['NVDA', 'UNH', 'GOOGL']);
    expect(picks.mode).toBe('mixed');
    expect(picks.items.map((s) => s.ticker).slice(3)).toEqual(['AAPL', 'AXP']); // 보유 순 보충 (VZ 는 보유 0 이라 제외)
  });
});

describe('searchStocks — 티커 & 한글명 역검색', () => {
  const stocks = buildStockIndex(HOLDINGS);

  it('티커 NVDA (대소문자 무관)', () => {
    expect(searchStocks('NVDA', stocks)[0].ticker).toBe('NVDA');
    expect(searchStocks('nvda', stocks)[0]).toMatchObject({ ticker: 'NVDA', holderCount: 3 });
  });

  it('한글명 엔비디아 / 애플 / 마이크로소프트', () => {
    expect(searchStocks('엔비디아', stocks)[0].ticker).toBe('NVDA');
    expect(searchStocks('애플', stocks)[0].ticker).toBe('AAPL');
    const ms = searchStocks('마이크로소프트', stocks)[0];
    expect(ms.ticker).toBe('MSFT');
    expect(ms.holderCount).toBe(0); // 보유 구루가 없어도 사전에 있으면 결과로 노출
  });

  it('별칭·부분일치·공백 무시', () => {
    expect(searchStocks('구글', stocks).map((s) => s.ticker).slice(0, 2)).toEqual(['GOOGL', 'GOOG']);
    expect(searchStocks('페이스북', stocks)[0].ticker).toBe('META');
    expect(searchStocks('버크셔 해서웨이', stocks)[0].ticker).toMatch(/^BRK\./);
    expect(searchStocks('엔비', stocks)[0].ticker).toBe('NVDA');
    expect(searchStocks('brkb', stocks)[0].ticker).toBe('BRK.B');
  });

  it('정확 일치가 부분 일치보다 우선, 빈 검색어는 빈 결과', () => {
    expect(searchStocks('V', stocks)[0].ticker).toBe('V');
    expect(searchStocks('   ', stocks)).toEqual([]);
  });

  it('사전에 없는 종목은 영문 회사명으로 검색', () => {
    const s = buildStockIndex([mapHoldingRow({ guru_id: 'x', ticker: 'ZZZZ', company_name: 'Zebra Widgets Corp', weight: 5, change_type: '신규' })]);
    expect(searchStocks('zebra', s)[0].ticker).toBe('ZZZZ');
  });
});

describe('구루 상세 통계·정렬', () => {
  const buffett = HOLDINGS.filter((h) => h.guruId === 'buffett');

  it('보유 종목 수(청산 제외)와 Top5 집중도', () => {
    expect(guruPortfolioStats(buffett)).toMatchObject({ count: 3, top5Weight: 42.7, buys: 1, sells: 2 });
  });

  it('비중순 / 최근 매수순 / 매도순 + 필터', () => {
    expect(sortGuruHoldings(buffett, 'weight').map((h) => h.ticker)).toEqual(['AAPL', 'AXP', 'UNH', 'VZ']);
    expect(sortGuruHoldings(buffett, 'buy').map((h) => h.ticker)[0]).toBe('UNH');
    expect(sortGuruHoldings(buffett, 'sell').map((h) => h.ticker).slice(0, 2)).toEqual(['VZ', 'AAPL']);
    expect(sortGuruHoldings(buffett, 'weight', 'buy').map((h) => h.ticker)).toEqual(['UNH']);
    expect(sortGuruHoldings(buffett, 'weight', 'sell').map((h) => h.ticker)).toEqual(['AAPL', 'VZ']);
  });
});

describe('latestSnapshotOnly — insert→delete 교체 중 중복 제거', () => {
  it('구루별 최신 synced_at 스냅샷만 남김', () => {
    const rows = [
      row('a', 'AAPL', 10, '유지', null, { synced_at: '2025-11-10T00:00:00Z' }),
      row('a', 'MSFT', 10, '유지', null, { synced_at: '2025-11-17T00:00:00Z' }),
      row('b', 'KO', 5), // 레거시(synced_at 없음) 유지
    ];
    expect(latestSnapshotOnly(rows).map((r) => r.ticker)).toEqual(['MSFT', 'KO']);
  });
});

describe('koreanStockMeta 사전 무결성', () => {
  it('모든 항목에 한글명·섹터·설명이 있다', () => {
    const entries = Object.values(KOREAN_STOCK_META);
    expect(entries.length).toBeGreaterThan(150);
    for (const m of entries) {
      expect(m.nameKr, m.ticker).toBeTruthy();
      expect(m.sector, m.ticker).toBeTruthy();
      expect(m.desc.length, m.ticker).toBeGreaterThan(5);
    }
    expect(getStockMeta('brk-b').nameKr).toContain('버크셔');
  });
  it('분기 라벨', () => {
    expect(quarterLabelKr('2025-Q3')).toBe('2025년 3분기');
  });
});
