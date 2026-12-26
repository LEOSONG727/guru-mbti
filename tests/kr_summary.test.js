import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { formatUsdKr, eunNeun, eulReul, euroRo, finalConsonant, buildGuruSummary, isUnmappedCusip } from '../src/lib/krFormat.js';
import { mapHoldingRow, mapGuruRow, buildStockIndex, rankDisputed, npsComparison, consensusHoldings, guruPortfolioStats, sortGuruHoldings, optionPositions } from '../src/lib/consensus.js';
import { finalizeDataset } from '../src/lib/dataSource.js';
import { getStockMeta, KOREAN_STOCK_META } from '../src/data/koreanStockMeta.js';
import { searchStocks } from '../src/lib/consensus.js';

describe('formatUsdKr — 억/만 달러 표기', () => {
  it.each([
    [1240000000, '12.4억 달러'],
    [1000000000, '10억 달러'],
    [85000000, '8,500만 달러'],
    [267334501000, '2,673억 달러'],
    [12345678901, '123억 달러'],
    [2700000000000, '2.7조 달러'],
    [99999999, '1억 달러'], // 9,999.99만 → 반올림 경계
    [10050, '1만 달러'],
    [9500, '9,500달러'],
    [0, '-'],
    [null, '-'],
  ])('%s → %s', (v, out) => expect(formatUsdKr(v)).toBe(out));
});

describe('조사 처리', () => {
  it('받침 유무에 따라 은/는, 을/를, 으로/로', () => {
    expect(eunNeun('워런 버핏')).toBe('워런 버핏은');
    expect(eunNeun('캐시 우드')).toBe('캐시 우드는');
    expect(eunNeun('국민연금')).toBe('국민연금은');
    expect(eulReul('71.2%')).toBe('71.2%를');
    expect(eulReul('41개 종목(현물 2,673억 달러)')).toBe('41개 종목(현물 2,673억 달러)을');
    expect(euroRo('65.0%')).toBe('65.0%로');
    expect(euroRo('서울')).toBe('서울로'); // ㄹ 받침
    expect(euroRo('부산')).toBe('부산으로');
    expect(eunNeun('ARK')).toBe('ARK는'); // v31: 대문자는 글자 이름으로 읽는다 (케이)
    expect(eulReul('스페이스X')).toBe('스페이스X를');
    expect(eulReul('GM')).toBe('GM을');
    expect(euroRo('BHC')).toBe('BHC로');
    expect(eunNeun('Fundsmith')).toBe('Fundsmith은(는)'); // 소문자 낱말은 판단 불가 → 병기
    expect(finalConsonant('3').has).toBe(true);
  });
});

const H = (ticker, weight, kind, pct = null, extra = {}) => ({ guruId: 'g', ticker, companyName: `${ticker} Inc`, weight, kind, pct, valueUsd: weight * 1e9, positionType: 'STOCK', ...extra });

describe('buildGuruSummary — 한국어 3줄 요약', () => {
  const holdings = [
    H('AAPL', 30, 'reduce', 15),
    H('AXP', 20, 'hold'),
    H('OXY', 15, 'add', 12.4),
    H('KO', 10, 'add', 3),
    H('CVX', 8, 'reduce', 2),
    H('UNH', 5, 'new'),
    H('DPZ', 2, 'new'),
    H('VZ', 0, 'sell', 100, { prevValueUsd: 5e8 }),
    H('NVDA', 4, 'new', null, { positionType: 'PUT' }),
  ];

  it('집중도 유지 + 최대 증감 + 신규/청산/옵션', () => {
    const [l1, l2, l3] = buildGuruSummary({ nameKr: '워런 버핏', top5Weight: 83, prevTop5Weight: 82.6 }, holdings);
    expect(l1).toBe('워런 버핏은 이번 분기 7개 종목(현물 900억 달러)을 보고했으며, 상위 5종목 집중도 83.0%를 유지했습니다.');
    expect(l2).toBe('가장 크게 늘린 종목은 옥시덴탈 페트롤리엄(OXY, +12.4%), 가장 크게 줄인 종목은 애플(AAPL, -15.0%)입니다.');
    expect(l3).toBe('신규 편입은 2종목(유나이티드헬스, 도미노피자)이고, 전량 매도는 1종목(버라이즌)입니다. 옵션은 풋옵션(하락 베팅) 1건을 보고했습니다.');
  });

  it('집중도 상승/하락, 직전 분기 없음', () => {
    expect(buildGuruSummary({ nameKr: '캐시 우드', top5Weight: 40, prevTop5Weight: 30 }, holdings)[0]).toMatch(/캐시 우드는 .*상위 5종목 집중도를 30.0%에서 40.0%로 높였습니다\.$/);
    expect(buildGuruSummary({ nameKr: '리 루', top5Weight: 70, prevTop5Weight: 90 }, holdings)[0]).toMatch(/90.0%에서 70.0%로 낮췄습니다\.$/);
    expect(buildGuruSummary({ nameKr: '리 루', top5Weight: 70 }, holdings)[0]).toMatch(/상위 5종목 집중도는 70.0%입니다\.$/);
  });

  it('변동이 없을 때와 사전에 없는 종목·CUSIP 미변환', () => {
    const quiet = [H('AAPL', 60, 'hold'), H('KO', 40, 'hold')];
    const [, l2, l3] = buildGuruSummary({ nameKr: '테리 스미스' }, quiet);
    expect(l2).toBe('기존 보유 종목의 주식 수 변화는 없었습니다.');
    expect(l3).toBe('신규 편입은 없었고, 전량 매도한 종목은 없습니다.');
    const odd = [H('ZZZZ', 50, 'add', 7), H('12345678A', 50, 'reduce', 9, { companyName: 'Mystery Corp' })];
    expect(buildGuruSummary({ nameKr: '테스트' }, odd)[1]).toBe('가장 크게 늘린 종목은 ZZZZ(+7.0%), 가장 크게 줄인 종목은 Mystery Corp(-9.0%)입니다.');
    expect(isUnmappedCusip('12345678A')).toBe(true);
    expect(isUnmappedCusip('BRK.B')).toBe(false);
  });

  it('stale 구루는 "이번 분기" 대신 마지막 공시 분기로 표현', () => {
    expect(buildGuruSummary({ nameKr: '마이클 버리', isStale: true, quarterLabel: '2025년 3분기' }, holdings)[0]).toMatch(/^마이클 버리는 2025년 3분기 기준 /);
  });
});

describe('v3 컨센서스 — 옵션 분리 · 의견 대립 · 국민연금 비교', () => {
  const row = (guru_id, ticker, weight, change_code, position_type = 'STOCK', change_percent = 10) =>
    mapHoldingRow({ guru_id, ticker, company_name: ticker, weight, change_code, change_type: 'x', change_percent, position_type, source: 'sec' });
  const holdings = [
    row('buffett', 'AAPL', 20, 'REDUCE'),
    row('wood', 'AAPL', 5, 'ADD'),
    row('druck', 'AAPL', 3, 'NEW'),
    row('burry', 'AAPL', 9, 'NEW', 'PUT'), // 옵션: 현물 집계 제외
    row('burry', 'NVDA', 9, 'NEW', 'PUT'),
    row('wood', 'NVDA', 0, 'SOLD', 'STOCK', 100),
    row('nps', 'AAPL', 4.5, 'ADD'),
    row('nps', 'NVDA', 5, 'REDUCE'),
    row('nps', 'KO', 1, 'HOLD'),
    row('stale', 'KO', 10, 'NEW'),
  ];
  const gurus = {
    buffett: { category: 'guru' }, wood: { category: 'guru' }, druck: { category: 'guru' }, burry: { category: 'guru' },
    nps: { category: 'institution' }, stale: { category: 'guru', isStale: true },
  };

  it('change_code 우선 매핑 (SOLD → sell)', () => {
    expect(holdings[5]).toMatchObject({ kind: 'sell', pct: 100, positionType: 'STOCK' });
    expect(holdings[0]).toMatchObject({ kind: 'reduce', pct: 10 });
  });

  it('옵션은 현물 종목 집계에 섞이지 않는다', () => {
    const by = Object.fromEntries(buildStockIndex(holdings).map((s) => [s.ticker, s]));
    expect(by.AAPL.holders.map((h) => h.guruId)).not.toContain('burry');
    expect(by.NVDA.holders.map((h) => h.guruId)).toEqual(['nps', 'wood']);
    expect(optionPositions(holdings).map((h) => `${h.guruId}:${h.ticker}`)).toEqual(['burry:AAPL', 'burry:NVDA']);
  });

  it('컨센서스는 기관·stale 제외, 의견 대립 = 매수·매도 동시', () => {
    const stocks = buildStockIndex(consensusHoldings(holdings, gurus));
    const by = Object.fromEntries(stocks.map((s) => [s.ticker, s]));
    expect(by.AAPL).toMatchObject({ buyCount: 2, sellCount: 1, holderCount: 3 }); // nps 제외
    expect(by.KO).toBeUndefined(); // stale·기관만 보유
    expect(rankDisputed(stocks).map((s) => s.ticker)).toEqual(['AAPL']);
  });

  it('국민연금 vs 구루: 겹치는 종목과 방향 일치 여부', () => {
    const stocks = buildStockIndex(consensusHoldings(holdings, gurus));
    const rows = npsComparison(holdings, stocks, 'nps', 'overlap');
    expect(rows.map((r) => r.ticker)).toEqual(['AAPL']); // NVDA 는 구루 보유 0 (wood 전량매도)
    expect(rows[0]).toMatchObject({ nameKr: '애플', guruHolderCount: 3, guruBuyCount: 2, guruSellCount: 1, alignment: 'same', nps: { kind: 'add' } });
    const all = npsComparison(holdings, stocks, 'nps', 'nps');
    expect(all.map((r) => r.ticker).sort()).toEqual(['AAPL', 'KO', 'NVDA']);
    expect(all.find((r) => r.ticker === 'NVDA').alignment).toBe('same'); // 국민연금 축소 · 구루 순매도(우드 전량매도) → 같은 방향
    expect(all.find((r) => r.ticker === 'KO').alignment).toBe('neutral');
  });

  it('구루 통계·정렬은 현물만', () => {
    const burry = holdings.filter((h) => h.guruId === 'burry');
    expect(guruPortfolioStats(burry)).toMatchObject({ count: 0, options: 2 });
    expect(sortGuruHoldings(burry)).toEqual([]);
  });

  it('데이터셋: consensusStocks · isSec · npsId · latestPeriod', () => {
    const g = (id, extra) => mapGuruRow({ id, name_en: id, name_kr: id, ...extra });
    const d = finalizeDataset(
      { gurus: [g('nps', { category: 'institution', period_of_report: '2026-09-30' }), g('wood', { period_of_report: '2026-06-30' })], holdings: holdings.filter((h) => ['nps', 'wood'].includes(h.guruId)) },
      'live',
    );
    expect(d).toMatchObject({ isSec: true, npsId: 'nps', latestPeriod: '2026-09-30' });
    expect(d.consensusStocks.flatMap((s) => s.holders.map((h) => h.guruId))).not.toContain('nps');
    expect(d.stocks.flatMap((s) => s.holders.map((h) => h.guruId))).toContain('nps');
  });
});

describe('한글 종목 사전 v3 확장', () => {
  it('중복 티커 없음 · 신규 기관 주요 종목 한글 검색', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'src/data/koreanStockMeta.js'), 'utf8');
    const tickers = [...src.matchAll(/^\s*\['([A-Z0-9.]+)', '/gm)].map((m) => m[1]);
    expect(new Set(tickers).size).toBe(tickers.length);
    expect(Object.keys(KOREAN_STOCK_META).length).toBeGreaterThan(400);
    expect(searchStocks('로블록스', [])[0].ticker).toBe('RBLX');
    expect(searchStocks('코어위브', [])[0].ticker).toBe('CRWV');
    expect(searchStocks('마이크로스트래티지', [])[0].ticker).toBe('MSTR');
    expect(getStockMeta('TEM').sector).toBe('헬스케어');
  });
});
