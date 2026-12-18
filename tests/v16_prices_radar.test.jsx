// @vitest-environment jsdom
// v16: Yahoo Finance v8 가격 파이프라인 · priceSource · ARCADE RADAR · 따라 샀다면? 1년 수익률 비교
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { toYahooSymbol, isValidStockTicker, parseYahooChart, syncPrices } from '../scripts/lib/prices.js';
import { loadMarketPrices, useMarketPrices, resetMarketPricesCache } from '../src/lib/priceSource.js';
import { buildDiscountPicks, buildStreakRadar, buildOptionRadar, buildSectorMoneyMove } from '../src/lib/radar.js';
import { estimateGuruReturn1y, buildRanking, RANKING_TABS } from '../src/lib/rankings.js';
import { finalizeDataset } from '../src/lib/dataSource.js';
import { RadarView } from '../src/components/RadarView.jsx';
import { RankingView } from '../src/components/RankingView.jsx';

afterEach(() => {
  cleanup();
  resetMarketPricesCache();
});

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readText = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const G = (id, o = {}) => ({
  id,
  nameKr: o.nameKr || id,
  nameEn: id,
  firmName: `${id} firm`,
  category: o.category || 'guru',
  filingDate: o.filingDate ?? '2026-11-14',
  periodOfReport: o.period || '2026-09-30',
  portfolioValueUsd: o.value ?? 1e9,
  prevPortfolioValueUsd: o.prev !== undefined ? o.prev : 1e9,
  top5Weight: o.top5 ?? 50,
  isStale: Boolean(o.stale),
  filingUrl: 'https://www.sec.gov/x',
});

const H = (guruId, ticker, kind, o = {}) => ({
  guruId,
  ticker,
  companyName: o.companyName || ticker,
  weight: o.weight ?? (kind === 'sell' ? 0 : 10),
  sharesHeld: o.sharesHeld ?? (kind === 'sell' ? 0 : 1000),
  valueUsd: o.valueUsd ?? (kind === 'sell' ? 0 : 1e8),
  prevValueUsd: o.prevValueUsd !== undefined ? o.prevValueUsd : (kind === 'new' ? 0 : 8e7),
  reportedPrice: o.reportedPrice !== undefined ? o.reportedPrice : 100,
  kind,
  pct: o.pct ?? null,
  positionType: o.type || 'STOCK',
  buyingStreak: o.buyingStreak ?? 0,
  sellingStreak: o.sellingStreak ?? 0,
  holdingQuarters: o.holdingQuarters ?? 1,
  firstHeldQuarter: o.firstHeldQuarter ?? '2026-Q1',
  source: 'sec',
  syncedAt: 's1',
});

function radarFixture() {
  const gurus = [
    G('warren-buffett', { nameKr: '워런 버핏', value: 3e11, prev: 2.8e11 }),
    G('stanley-druckenmiller', { nameKr: '드러켄밀러', value: 5e9, prev: 4e9 }),
    G('citadel', { nameKr: '시타델', value: 5e11, prev: 4.5e11 }),
    G('michael-burry', { nameKr: '마이클 버리', value: 1e9, prev: 9e8, stale: true }),
    G('nps', { nameKr: '국민연금', category: 'institution', value: 1e11, prev: 9e10 }),
  ];
  const holdings = [
    // Discount + Streak + Sector test rows
    H('warren-buffett', 'AAPL', 'reduce', {
      weight: 25,
      valueUsd: 7.5e10,
      prevValueUsd: 9e10,
      reportedPrice: 200,
      holdingQuarters: 6,
      pct: 15,
    }),
    H('warren-buffett', 'OXY', 'add', {
      weight: 10,
      valueUsd: 3e10,
      prevValueUsd: 2e10,
      reportedPrice: 60,
      buyingStreak: 3,
      holdingQuarters: 5,
    }),
    H('warren-buffett', 'OUTLIER', 'hold', {
      weight: 5,
      valueUsd: 1e9,
      prevValueUsd: 1e9,
      reportedPrice: 1000, // 현재가 100 이면 -90% -> 이상치 제외 대상
    }),
    H('stanley-druckenmiller', 'NVDA', 'new', {
      weight: 30,
      valueUsd: 1.5e9,
      prevValueUsd: 0,
      reportedPrice: 150,
      buyingStreak: 2,
      holdingQuarters: 2,
    }),
    H('stanley-druckenmiller', 'OXY', 'new', {
      weight: 15,
      valueUsd: 7.5e8,
      prevValueUsd: 0,
      reportedPrice: 55,
      buyingStreak: 2,
      holdingQuarters: 2,
    }),
    H('stanley-druckenmiller', 'MSFT', 'sell', {
      weight: 0,
      valueUsd: 0,
      prevValueUsd: 5e8,
      reportedPrice: null,
      holdingQuarters: 5,
      pct: 100,
    }),
    H('citadel', 'INTC', 'new', {
      weight: 20,
      valueUsd: 1e10,
      prevValueUsd: 0,
      reportedPrice: 40,
      buyingStreak: 4,
    }),
    H('nps', 'AAPL', 'hold', { weight: 8, reportedPrice: 200 }),
    // Options across all SEC gurus
    H('michael-burry', 'NVDA', 'new', { type: 'PUT', weight: 40, valueUsd: 4e8, reportedPrice: null }),
    H('stanley-druckenmiller', 'NVDA', 'add', { type: 'CALL', weight: 10, valueUsd: 5e8, reportedPrice: null }),
    H('citadel', 'SPY', 'new', { type: 'PUT', weight: 5, valueUsd: 1e9, reportedPrice: null }),
  ];
  return finalizeDataset({ gurus, holdings }, 'live');
}

const SAMPLE_PRICES = {
  status: 'ready',
  updatedAt: '2026-12-18T15:56:00.000Z',
  benchmarks: {
    SPY: { p: 700, p1y: 625, r1y: 12.0, d1: 0.5 },
    QQQ: { p: 650, p1y: 550, r1y: 18.2, d1: 0.8 },
  },
  prices: {
    AAPL: { p: 170, p1y: 150, r1y: 13.3, d1: 1.1 }, // 보고가 200 대비 -15.0% 할인
    OXY: { p: 50, p1y: 55, r1y: -9.1, d1: -0.4 }, // 평균 보고가 57.5 대비 -13.0% 할인
    NVDA: { p: 120, p1y: 90, r1y: 33.3, d1: 2.0 }, // 보고가 150 대비 -20.0% 할인
    INTC: { p: 24, p1y: 30, r1y: -20.0, d1: -1.0 }, // 시타델 보고가 40 대비 -40.0% 할인
    OUTLIER: { p: 100, p1y: 120, r1y: -16.7, d1: 0.0 }, // -90% -> 제외
  },
};

// ── 1. Yahoo Finance v8 가격 파이프라인 ──────────────────────
describe('Yahoo Finance v8 가격 파이프라인 (scripts/lib/prices.js)', () => {
  it('BRK.B -> BRK-B 심볼 변환과 유효 티커 필터', () => {
    expect(toYahooSymbol('BRK.B')).toBe('BRK-B');
    expect(toYahooSymbol('brk/b')).toBe('BRK-B');
    expect(toYahooSymbol('AAPL')).toBe('AAPL');
    expect(isValidStockTicker('BRK.B')).toBe(true);
    expect(isValidStockTicker('NVDA')).toBe(true);
    expect(isValidStockTicker('OXY.WS')).toBe(false);
    expect(isValidStockTicker('037833100')).toBe(false);
    expect(isValidStockTicker('71535D106')).toBe(false);
  });

  it('Yahoo chart JSON 에서 p, p1y, r1y, d1 를 정확히 추출한다', () => {
    const parsed = parseYahooChart({
      chart: {
        result: [
          {
            meta: { regularMarketPrice: 335.42, regularMarketChangePercent: 2.035 },
            indicators: { quote: [{ close: [null, 250.0, 290.5, 335.42] }] },
          },
        ],
        error: null,
      },
    });
    expect(parsed).toEqual({ p: 335.42, p1y: 250, r1y: 34.2, d1: 2.04 });
    expect(parseYahooChart({ chart: { result: null, error: { code: 'Not Found' } } })).toBeNull();
  });

  it('429/5xx 1회 재시도 및 단일 티커 실패 시 기존 캐시 보존', async () => {
    let aaplAttempts = 0;
    const fetchMock = vi.fn(async (url) => {
      if (url.includes('/BRK-B?')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            chart: {
              result: [{ meta: { regularMarketPrice: 575, regularMarketChangePercent: 1.5 }, indicators: { quote: [{ close: [480, 575] }] } }],
            },
          }),
        };
      }
      if (url.includes('/AAPL?')) {
        aaplAttempts += 1;
        if (aaplAttempts === 1) return { ok: false, status: 429 };
        return {
          ok: true,
          status: 200,
          json: async () => ({
            chart: {
              result: [{ meta: { regularMarketPrice: 300, regularMarketChangePercent: 0.5 }, indicators: { quote: [{ close: [250, 300] }] } }],
            },
          }),
        };
      }
      return { ok: false, status: 404 };
    });

    const { payload, stats } = await syncPrices({
      fetchImpl: fetchMock,
      tickers: ['SPY', 'QQQ', 'AAPL', 'BRK.B', 'OLDX'],
      existingData: {
        benchmarks: { SPY: { p: 700, p1y: 650, r1y: 7.7, d1: 0.2 } },
        prices: { OLDX: { p: 42, p1y: 40, r1y: 5.0, d1: 0.1 } },
      },
      concurrency: 4,
      spacingMs: 0,
      retries: 1,
      retryDelayMs: 1,
      logger: { warn: () => {} },
    });

    expect(aaplAttempts).toBe(2);
    expect(payload.prices['BRK.B'].p).toBe(575);
    expect(payload.prices.AAPL.r1y).toBe(20);
    expect(payload.prices.OLDX.p).toBe(42); // 캐시 보존
    expect(payload.benchmarks.SPY.p).toBe(700); // 벤치마크 캐시 보존
    expect(stats.fetched).toBe(2);
    expect(stats.cached).toBe(2);
  });
});

// ── 2. 클라이언트 가격 로더 (priceSource.js) ─────────────────
describe('클라이언트 가격 로더 (src/lib/priceSource.js)', () => {
  it('/data/prices.json 로드 성공 시 싱글톤 캐싱, 실패 시 unavailable 폴백', async () => {
    const okFetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        updatedAt: '2026-12-18T15:00:00Z',
        benchmarks: { SPY: { p: 720, p1y: 690, r1y: 4.3, d1: 0.9 } },
        prices: { AAPL: { p: 335, p1y: 260, r1y: 28.8, d1: 2.0 } },
      }),
    }));

    const first = await loadMarketPrices(okFetch);
    const second = await loadMarketPrices(okFetch);
    expect(okFetch).toHaveBeenCalledTimes(1);
    expect(first.status).toBe('ready');
    expect(second.prices.AAPL.p).toBe(335);

    const failFetch = vi.fn(async () => ({ ok: false, status: 500 }));
    const failed = await loadMarketPrices(failFetch);
    expect(failed).toEqual({ status: 'unavailable', updatedAt: null, benchmarks: {}, prices: {} });

    const throwFetch = vi.fn(async () => {
      throw new Error('network error');
    });
    expect((await loadMarketPrices(throwFetch)).status).toBe('unavailable');
    expect(typeof useMarketPrices).toBe('function');
  });
});

// ── 3. 레이더 엔진 (src/lib/radar.js) ────────────────────────
describe('ARCADE RADAR 엔진 (src/lib/radar.js)', () => {
  const data = radarFixture();

  it('buildDiscountPicks: 할인 종목 정렬, 이상치(-75% 초과) 제외, broad 토글', () => {
    const picks = buildDiscountPicks(data, SAMPLE_PRICES);
    expect(picks.map((p) => p.ticker)).toEqual(['NVDA', 'AAPL', 'OXY']);
    expect(picks[0]).toMatchObject({
      ticker: 'NVDA',
      currentPrice: 120,
      reportedPrice: 150,
      discountPct: -20,
      buyCount: 1,
      holderCount: 1,
    });
    expect(picks.some((p) => p.ticker === 'OUTLIER')).toBe(false);
    expect(picks.some((p) => p.ticker === 'INTC')).toBe(false);

    const withBroad = buildDiscountPicks(data, SAMPLE_PRICES, { includeBroad: true });
    expect(withBroad[0].ticker).toBe('INTC');
    expect(withBroad[0].discountPct).toBe(-40);
  });

  it('buildStreakRadar: 2분기+ 연속 매집 & 4분기+ 장기 보유 후 변심', () => {
    const streak = buildStreakRadar(data);
    expect(streak.accumulating.map((s) => [s.ticker, s.maxStreak, s.guruCount])).toEqual([
      ['OXY', 3, 2],
      ['NVDA', 2, 1],
    ]);
    expect(streak.turnaroundSells.map((s) => [s.guruId, s.ticker, s.kind, s.holdingQuarters])).toEqual([
      ['warren-buffett', 'AAPL', 'reduce', 6],
      ['stanley-druckenmiller', 'MSFT', 'sell', 5],
    ]);
    const broadStreak = buildStreakRadar(data, { includeBroad: true });
    expect(broadStreak.accumulating[0].ticker).toBe('INTC');
  });

  it('buildOptionRadar: 전 SEC 구루 PUT/CALL 집계', () => {
    const opt = buildOptionRadar(data);
    expect(opt.totalPuts).toBe(2);
    expect(opt.totalCalls).toBe(1);
    expect(opt.puts.map((p) => p.ticker)).toEqual(['SPY', 'NVDA']);
    expect(opt.calls.map((c) => c.ticker)).toEqual(['NVDA']);
    expect(opt.puts.find((p) => p.ticker === 'NVDA').gurus[0].isStale).toBe(true);
  });

  it('buildSectorMoneyMove: 섹터별 평가액 변화율 및 매수/매도 종목', () => {
    const sectors = buildSectorMoneyMove(data);
    const tech = sectors.find((s) => s.sector === '정보기술');
    const energy = sectors.find((s) => s.sector === '에너지');
    expect(energy).toMatchObject({ buyCount: 2, sellCount: 0, netBuyers: 2, netDeltaPct: 53.8 });
    expect(energy.topBought[0].ticker).toBe('OXY');
    expect(tech.topSold[0].ticker).toBe('AAPL');
    expect(tech.topBought[0].ticker).toBe('NVDA');
  });
});

// ── 4. 수익률 비교 + UI 컴포넌트 ─────────────────────────────
describe('따라 샀다면? 1년 수익률 & RadarView / RankingView UI', () => {
  it('estimateGuruReturn1y & buildRanking return1y (커버리지 45% 기준)', () => {
    const est = estimateGuruReturn1y(
      [
        H('g', 'NVDA', 'hold', { weight: 60 }),
        H('g', 'AAPL', 'hold', { weight: 40 }),
      ],
      SAMPLE_PRICES,
    );
    // (60 * 33.3 + 40 * 13.3) / 100 = 25.3
    expect(est.return1y).toBe(25.3);
    expect(est.coveragePct).toBe(100);
    expect(est.vsSpy).toBe(13.3);
    expect(est.vsQqq).toBe(7.1);

    // 커버리지 45% 미만이면 null
    const lowCov = estimateGuruReturn1y(
      [
        H('g', 'NVDA', 'hold', { weight: 30 }),
        H('g', 'UNKNOWN', 'hold', { weight: 70 }),
      ],
      SAMPLE_PRICES,
    );
    expect(lowCov).toBeNull();

    const data = radarFixture();
    const ranking = buildRanking(data, 'return1y', { prices: SAMPLE_PRICES });
    expect(ranking[0].guru.id).toBe('stanley-druckenmiller');
    expect(ranking[0].value).toBe(19.2);
    expect(RANKING_TABS.some((t) => t.key === 'return1y')).toBe(true);
  });

  it('RadarView: 4개 탭 전환 및 콘텐츠 렌더링', () => {
    const data = radarFixture();
    render(<RadarView data={data} prices={SAMPLE_PRICES} />);
    const discountPanel = screen.getByTestId('radar-discount-list');
    expect(discountPanel).toBeTruthy();
    expect(discountPanel.textContent).toContain('NVDA');
    expect(discountPanel.textContent).toContain('-20.0% 할인');

    fireEvent.click(screen.getByRole('button', { name: '초대형 퀀트 포함하기' }));
    expect(discountPanel.textContent).toContain('INTC');

    fireEvent.click(screen.getByRole('tab', { name: /연속 매집/ }));
    const streakPanel = screen.getByTestId('radar-streak-panel');
    expect(streakPanel).toBeTruthy();
    expect(streakPanel.textContent).toContain('최대 4분기 연속');

    fireEvent.click(screen.getByRole('tab', { name: /풋\/콜 옵션/ }));
    const optPanel = screen.getByTestId('radar-options-panel');
    expect(optPanel).toBeTruthy();
    expect(optPanel.textContent).toContain('PUT 2건');

    fireEvent.click(screen.getByRole('tab', { name: /섹터 머니 무브/ }));
    const secPanel = screen.getByTestId('radar-sector-panel');
    expect(secPanel).toBeTruthy();
    expect(secPanel.textContent).toContain('정보기술');
  });

  it('RankingView: return1y 탭 전환 및 투자금 시뮬레이터', () => {
    const data = radarFixture();
    render(<RankingView data={data} prices={SAMPLE_PRICES} />);
    fireEvent.click(screen.getByRole('tab', { name: /따라 샀다면/ }));
    expect(screen.getByTestId('return1y-simulator')).toBeTruthy();
    expect(screen.getByText('1,120만 원')).toBeTruthy(); // SPY +12% on 1,000만 원
    fireEvent.click(screen.getByRole('button', { name: '1억 원' }));
    expect(screen.getByText('1억 1,200만 원')).toBeTruthy();
    expect(screen.getAllByTestId('ranking-row')[0].textContent).toContain('드러켄밀러');
  });

  it('public/data/prices.json 존재, SPY/QQQ 벤치마크 및 >= 200개 실주가 확인', () => {
    const raw = readText('public/data/prices.json');
    const json = JSON.parse(raw);
    expect(json.benchmarks?.SPY?.p).toBeGreaterThan(0);
    expect(json.benchmarks?.QQQ?.p).toBeGreaterThan(0);
    const entries = Object.entries(json.prices || {});
    expect(entries.length).toBeGreaterThanOrEqual(200);
    for (const [tk, q] of entries.slice(0, 20)) {
      expect(typeof tk).toBe('string');
      expect(q.p).toBeGreaterThan(0);
    }
  });

  it('13F ARCADE 디자인 시스템 준수 (slate- / legacy rounded / shadow 금지)', () => {
    for (const file of ['src/components/RadarView.jsx', 'src/components/RankingView.jsx']) {
      const code = readText(file);
      expect(code, file).not.toMatch(/\bslate-|\brounded-\[(?:24|32)px\]|\bshadow-(?:sm|2xl)\b/);
      expect(code, file).toContain('arcade-card');
      expect(code, file).toContain('arcade-btn');
    }
  });
});
