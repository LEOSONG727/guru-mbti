// @vitest-environment jsdom
// v22: 지난 분기 자료를 이번 분기 집계에서 분리 · 주가 기준일 표시
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, within, cleanup } from '@testing-library/react';
import { finalizeDataset } from '../src/lib/datasetCore.js';
import { datasetMainPeriod } from '../src/lib/consensus.js';
import { buildOptionRadar } from '../src/lib/radar.js';
import { buildThemeReport, THEMES } from '../src/lib/themes.js';
import { compareGurus } from '../src/lib/guruVs.js';
import { stockMeta } from '../src/lib/seo.js';
import { priceAsOf } from '../src/lib/priceDate.js';
import { StockSearchView } from '../src/components/StockSearchView.jsx';
import { stockBody } from '../scripts/lib/seo/render.js';

afterEach(cleanup);

const G = (id, nameKr, period, o = {}) => ({ id, nameKr, nameEn: nameKr, firmName: `${id} fund`, category: 'guru', mbtiType: 'FCVS', periodOfReport: period, filingDate: '2026-11-14', portfolioValueUsd: 1e9, isStale: false, ...o });
const H = (guruId, ticker, weight, kind, period, o = {}) => ({ guruId, ticker, companyName: ticker, weight, kind, pct: null, positionType: 'STOCK', periodOfReport: period, reportedPrice: 100, valueUsd: 1e7, sharesHeld: 1e5, source: 'sec', ...o });
const Q3 = '2026-09-30';
const Q2 = '2026-06-30';
const OLD = '2025-09-30';

const data = finalizeDataset(
  {
    gurus: [G('a', '에이', Q3), G('b', '비', Q3), G('c', '씨', Q3), G('michael-burry', '마이클 버리', OLD, { isStale: true }), G('howard-marks', '하워드 막스', Q2)],
    holdings: [
      H('a', 'NVDA', 10, 'add', Q3),
      H('b', 'NVDA', 5, 'reduce', Q3),
      H('c', 'NVDA', 0, 'sell', Q3),
      H('michael-burry', 'NVDA', 26.11, 'add', OLD, { pct: 100, reportedPrice: 500 }),
      H('howard-marks', 'NVDA', 3, 'new', Q2),
      H('michael-burry', 'NVDA', 40, 'new', OLD, { positionType: 'PUT' }),
      H('a', 'NVDA', 1, 'new', Q3, { positionType: 'CALL' }),
    ],
  },
  'live',
);
const nvda = data.stocks.find((s) => s.ticker === 'NVDA');

describe('지난 분기 자료 분리', () => {
  it('기준 분기는 가장 많은 구루가 낸 분기, 동률이면 최신', () => {
    expect(datasetMainPeriod(data.gurus)).toBe(Q3);
    expect(datasetMainPeriod([{ periodOfReport: Q2 }, { periodOfReport: Q3 }])).toBe(Q3);
    // 새 분기 공시가 막 시작돼 한 곳만 냈을 때는 나머지를 지난 자료로 보지 않는다
    const early = finalizeDataset({ gurus: [G('a', '에이', '2026-12-31'), G('b', '비', Q3), G('c', '씨', Q3)], holdings: [H('a', 'KO', 1, 'new', '2026-12-31'), H('b', 'KO', 1, 'add', Q3), H('c', 'KO', 1, 'add', Q3)] }, 'live');
    expect(early.gurus.some((g) => g.isStale)).toBe(false);
  });

  it('한 분기만 늦은 구루도 이번 분기 집계에서 빠진다', () => {
    expect(data.gurusById['howard-marks'].isStale).toBe(true);
    expect(data.consensusStocks.find((s) => s.ticker === 'NVDA').holders.map((h) => h.guruId).sort()).toEqual(['a', 'b', 'c']);
  });

  it('종목 집계에는 이번 분기만, 지난 자료는 pastHolders 로 분기와 함께', () => {
    expect(nvda).toMatchObject({ holderCount: 2, buyCount: 1, sellCount: 2, newCount: 0, addCount: 1 });
    expect(nvda.pastHolders.map((x) => [x.guruId, x.period])).toEqual([['michael-burry', OLD], ['howard-marks', Q2]]);
    expect(stockMeta(nvda, data.gurusById, { quarter: '2026-Q3' }).title).not.toContain('버리');
  });

  it('종목 화면: 버리는 이번 분기 목록이 아니라 분기를 적은 별도 칸에 나온다', () => {
    render(<StockSearchView data={data} ticker="NVDA" prices={{ updatedAt: '2026-12-18T15:56:21Z', prices: { NVDA: { p: 110 } } }} />);
    const past = screen.getByTestId('stock-past-holders');
    expect(within(past).getByText('마이클 버리')).toBeTruthy();
    expect(within(past).getByText('2025년 3분기 기준')).toBeTruthy();
    expect(screen.getAllByText('마이클 버리')).toHaveLength(1); // 옵션 칸에도 섞이지 않는다
    expect(screen.getByTestId('stock-price-badge').textContent).toContain('$100.00'); // 보고가 평균에 지난 분기 말 가격($500) 제외
    expect(screen.getByTestId('stock-price-date').textContent).toBe('12월 18일 장중');
  });

  it('검색용 종목 페이지도 같은 기준', () => {
    const html = stockBody(nvda, { gurusById: data.gurusById, quarter: '2026-Q3', related: [] });
    expect(html).toContain('보유 거장 2곳');
    expect(html.indexOf('마이클 버리')).toBeGreaterThan(html.indexOf('지난 분기 자료 기준 보유'));
    expect(html).toContain('2025년 3분기 기준 26.11%');
  });

  it('옵션 레이더·테마·대결의 매매 충돌에서도 뺀다', () => {
    const opt = buildOptionRadar(data);
    expect(opt.puts).toEqual([]);
    expect(opt.calls).toHaveLength(1);
    const theme = THEMES.find((t) => t.tickers.includes('NVDA'));
    expect(buildThemeReport(data, theme.slug).stocks.find((s) => s.ticker === 'NVDA').holderCount).toBe(2);
    expect(compareGurus(data, 'a', 'b')).toMatchObject({ samePeriod: true, conflicts: [expect.objectContaining({ ticker: 'NVDA' })] });
    expect(compareGurus(data, 'b', 'michael-burry')).toMatchObject({ samePeriod: false, conflicts: [] });
  });
});

describe('주가 기준일 (뉴욕 시간)', () => {
  const at = (updatedAt) => priceAsOf({ updatedAt })?.label;
  it('장중 · 마감 뒤 · 다음 날 새벽 · 주말 · 서머타임', () => {
    expect(at('2026-12-18T15:56:21Z')).toBe('12월 18일 장중');
    expect(at('2026-12-18T21:00:00Z')).toBe('12월 18일 종가');
    expect(at('2026-12-22T09:00:00Z')).toBe('12월 21일 종가'); // 예약이 늦어 다음 날 개장 전에 돈 경우
    expect(at('2026-12-20T12:00:00Z')).toBe('12월 18일 종가');
    expect(at('2026-07-01T20:05:00Z')).toBe('7월 1일 종가');
    expect(at(null)).toBeUndefined();
    expect(at('x')).toBeUndefined();
  });
});
