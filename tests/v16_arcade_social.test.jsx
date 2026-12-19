// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { SEC_GURUS } from '../scripts/sec_gurus_cik.js';
import { buildStockIndex, consensusHoldings } from '../src/lib/consensus.js';
import { POPULAR_MATCHUPS, parseVsPair, buildVsSlug, compareGurus } from '../src/lib/guruVs.js';
import { GuruVsView } from '../src/components/GuruVsView.jsx';
import { THEMES, getThemeDef, buildThemeReport } from '../src/lib/themes.js';
import { ThemesView } from '../src/components/ThemesView.jsx';
import { buildQuizRound, quizGrade } from '../src/lib/arcadeQuiz.js';
import { ArcadeQuizView } from '../src/components/ArcadeQuizView.jsx';

afterEach(cleanup);

const h = (guruId, ticker, weight, extra = {}) => ({
  guruId,
  ticker,
  companyName: ticker,
  weight,
  valueUsd: weight * 1e7,
  prevValueUsd: weight * 0.9e7,
  positionType: 'STOCK',
  kind: 'hold',
  pct: null,
  source: 'sec',
  ...extra,
});

const g = (id, nameKr, firmName, extra = {}) => ({
  id,
  nameKr,
  nameEn: id,
  firmName,
  category: 'guru',
  mbtiType: 'FCVS',
  periodOfReport: '2026-09-30',
  quarter: '2026-Q3',
  portfolioValueUsd: 50e9,
  top5Weight: 60,
  isStale: false,
  isLegacy: false,
  isBroad: false,
  ...extra,
});

function buildFixtureData() {
  const gurus = [
    g('warren-buffett', '워런 버핏', 'Berkshire Hathaway', { portfolioValueUsd: 300e9, top5Weight: 72.5, mbtiType: 'FCVS' }),
    g('cathie-wood', '캐시 우드', 'ARK Investment', { portfolioValueUsd: 12e9, top5Weight: 42.0, mbtiType: 'FTGS' }),
    g('nps', '국민연금', '국민연금공단', { category: 'institution', portfolioValueUsd: 110e9, top5Weight: 24.5, mbtiType: 'MTGA' }),
    g('kic', '한국투자공사 (KIC)', '한국투자공사', { category: 'institution', portfolioValueUsd: 40e9, top5Weight: 22.0, mbtiType: 'MTGA' }),
    g('bill-ackman', '빌 애크먼', 'Pershing Square', { portfolioValueUsd: 18e9, top5Weight: 85.0, mbtiType: 'FCGS' }),
    g('michael-burry', '마이클 버리', 'Scion Asset', { portfolioValueUsd: 2e9, top5Weight: 78.0, mbtiType: 'FCVS' }),
  ];

  const holdingsByGuru = {
    'warren-buffett': [
      h('warren-buffett', 'AAPL', 26, { kind: 'reduce', pct: 10 }),
      h('warren-buffett', 'AXP', 16, { kind: 'hold' }),
      h('warren-buffett', 'KO', 11, { kind: 'hold' }),
      h('warren-buffett', 'BAC', 10, { kind: 'reduce', pct: 5 }),
      h('warren-buffett', 'OXY', 9.5, { kind: 'add', pct: 12 }),
      h('warren-buffett', 'CVX', 6, { kind: 'hold' }),
      h('warren-buffett', 'MCO', 4, { kind: 'hold' }),
      h('warren-buffett', 'CB', 3, { kind: 'new' }),
      h('warren-buffett', 'DVA', 2, { kind: 'hold' }),
      h('warren-buffett', 'V', 1.5, { kind: 'hold' }),
      h('warren-buffett', 'JNJ', 1.2, { kind: 'hold' }),
      h('warren-buffett', 'NVDA', 0, { kind: 'sell', pct: 100 }),
    ],
    'cathie-wood': [
      h('cathie-wood', 'TSLA', 14, { kind: 'add', pct: 15 }),
      h('cathie-wood', 'NVDA', 11, { kind: 'new' }),
      h('cathie-wood', 'COIN', 9, { kind: 'add', pct: 8 }),
      h('cathie-wood', 'PLTR', 8, { kind: 'hold' }),
      h('cathie-wood', 'AAPL', 4, { kind: 'add', pct: 20 }),
      h('cathie-wood', 'MSFT', 3.5, { kind: 'new' }),
      h('cathie-wood', 'AMZN', 3, { kind: 'add', pct: 10 }),
      h('cathie-wood', 'CRWD', 2.5, { kind: 'new' }),
      h('cathie-wood', 'LLY', 2.2, { kind: 'add', pct: 6 }),
      h('cathie-wood', 'AMD', 2.0, { kind: 'hold' }),
      h('cathie-wood', 'HOOD', 1.8, { kind: 'add', pct: 9 }),
      h('cathie-wood', 'SNOW', 1.5, { kind: 'reduce', pct: 12 }),
      h('cathie-wood', 'TSLA', 5, { positionType: 'CALL', kind: 'new' }),
    ],
    nps: [
      h('nps', 'AAPL', 7.5, { kind: 'add', pct: 3 }),
      h('nps', 'MSFT', 6.8, { kind: 'add', pct: 4 }),
      h('nps', 'NVDA', 6.4, { kind: 'add', pct: 8 }),
      h('nps', 'GOOGL', 3.5, { kind: 'hold' }),
      h('nps', 'META', 2.8, { kind: 'add', pct: 5 }),
      h('nps', 'LLY', 2.0, { kind: 'add', pct: 7 }),
      h('nps', 'JPM', 1.5, { kind: 'hold' }),
    ],
    kic: [
      h('kic', 'AAPL', 6.5, { kind: 'hold' }),
      h('kic', 'MSFT', 6.2, { kind: 'add', pct: 2 }),
      h('kic', 'NVDA', 5.8, { kind: 'add', pct: 6 }),
      h('kic', 'UNH', 1.4, { kind: 'reduce', pct: 4 }),
    ],
    'bill-ackman': [
      h('bill-ackman', 'GOOGL', 22, { kind: 'add', pct: 10 }),
      h('bill-ackman', 'CMG', 20, { kind: 'reduce', pct: 5 }),
      h('bill-ackman', 'QSR', 16, { kind: 'hold' }),
      h('bill-ackman', 'HLT', 15, { kind: 'hold' }),
      h('bill-ackman', 'ORCL', 12, { kind: 'new' }),
    ],
    'michael-burry': [
      h('michael-burry', 'BABA', 24, { kind: 'add', pct: 18 }),
      h('michael-burry', 'JD', 20, { kind: 'hold' }),
      h('michael-burry', 'PFE', 14, { kind: 'new' }),
      h('michael-burry', 'OXY', 12, { kind: 'reduce', pct: 20 }),
      h('michael-burry', 'TSLA', 8, { positionType: 'PUT', kind: 'new' }),
    ],
  };

  const holdings = Object.values(holdingsByGuru).flat();
  const gurusById = Object.fromEntries(gurus.map((x) => [x.id, x]));
  return {
    status: 'ready',
    source: 'live',
    gurus,
    allGurus: gurus,
    gurusById,
    holdings,
    holdingsByGuru,
    stocks: buildStockIndex(holdings),
    consensusStocks: buildStockIndex(consensusHoldings(holdings, gurusById)),
    quarter: '2026-Q3',
    latestPeriod: '2026-09-30',
  };
}

describe('Feature ⑥ 구루 VS 구루 아케이드 대결', () => {
  it('POPULAR_MATCHUPS 20개 페어가 모두 유효하고 parseVsPair / buildVsSlug 가 하이픈 ID를 정확히 분리한다', () => {
    expect(POPULAR_MATCHUPS).toHaveLength(20);
    const secIds = new Set(SEC_GURUS.map((x) => x.id));

    for (const m of POPULAR_MATCHUPS) {
      expect(secIds.has(m.a), m.a).toBe(true);
      expect(secIds.has(m.b), m.b).toBe(true);
      expect(buildVsSlug(m.a, m.b)).toBe(m.slug);
      expect(parseVsPair(m.slug)).toEqual({ a: m.a, b: m.b });
    }

    expect(parseVsPair('warren-buffett-vs-cathie-wood')).toEqual({ a: 'warren-buffett', b: 'cathie-wood' });
    expect(parseVsPair('nps-vs-kic')).toEqual({ a: 'nps', b: 'kic' });
    expect(parseVsPair('')).toBeNull();
    expect(parseVsPair('warren-buffett')).toBeNull();
    expect(parseVsPair('a-vs-b-vs-c')).toBeNull();
    expect(parseVsPair('-vs-cathie-wood')).toBeNull();
  });

  it('compareGurus 가 겹침, 공통 종목, 매매 충돌, 독점 보유 상위 8개, 1줄 평을 정확히 계산한다', () => {
    const data = buildFixtureData();
    const cmp = compareGurus(data, 'warren-buffett', 'cathie-wood');
    expect(cmp).toBeTruthy();
    expect(cmp.guruA.id).toBe('warren-buffett');
    expect(cmp.guruB.id).toBe('cathie-wood');

    // AAPL: buffett 26% (reduce), wood 4% (add) -> min(26, 4) = 4% overlap
    expect(cmp.overlapPct).toBe(4);
    expect(cmp.shared).toHaveLength(1);
    expect(cmp.shared[0]).toMatchObject({ ticker: 'AAPL', weightA: 26, weightB: 4, combinedWeight: 30 });

    // AAPL (reduce vs add) + NVDA (buffett sell vs wood new) -> 2 conflicts!
    expect(cmp.conflicts.map((c) => c.ticker).sort()).toEqual(['AAPL', 'NVDA']);
    expect(cmp.conflicts.find((c) => c.ticker === 'NVDA')).toMatchObject({
      direction: 'B_BUY_A_SELL',
      kindA: 'sell',
      kindB: 'new',
    });

    // onlyA / onlyB capped at 8 and sorted by weight desc, excluding CALL/PUT options
    expect(cmp.onlyA).toHaveLength(8);
    expect(cmp.onlyA[0].ticker).toBe('AXP');
    expect(cmp.onlyB).toHaveLength(8);
    expect(cmp.onlyB[0]).toMatchObject({ ticker: 'TSLA', weight: 14 });

    expect(cmp.statsA.holdingsCount).toBe(11);
    expect(cmp.statsB.holdingsCount).toBe(12);
    expect(cmp.verdict).toContain('충돌 2종목');
  });

  it('GuruVsView 가 VS 아레나, 매치업 칩, 드롭다운 전환을 렌더링한다', () => {
    const data = buildFixtureData();
    render(<GuruVsView data={data} pair="warren-buffett-vs-cathie-wood" />);

    expect(screen.getByTestId('guru-vs-view')).toBeTruthy();
    expect(screen.getByTestId('vs-overlap').textContent).toBe('4.0%');
    expect(screen.getByTestId('vs-conflicts').textContent).toContain('NVDA');
    expect(screen.getByTestId('vs-shared').textContent).toContain('AAPL');

    const p2Select = screen.getByLabelText('플레이어 2 구루 선택');
    fireEvent.change(p2Select, { target: { value: 'nps' } });
    expect(screen.getByTestId('vs-overlap').textContent).toBe('7.5%');
  });
});

describe('Feature ⑦ 테마별 월가 픽 SEO 허브', () => {
  it('6대 테마가 정의되어 있고 buildThemeReport 가 모든 테마를 정확히 집계한다', () => {
    expect(THEMES).toHaveLength(6);
    expect(THEMES.map((t) => t.slug)).toEqual([
      'm7',
      'ai-semiconductor',
      'dividend',
      'bigtech-cloud',
      'finance-fintech',
      'healthcare-bio',
    ]);

    const data = buildFixtureData();
    for (const t of THEMES) {
      expect(getThemeDef(t.slug)).toEqual(t);
      expect(t.faqs.length).toBeGreaterThanOrEqual(2);
      const report = buildThemeReport(data, t.slug);
      expect(report.theme.slug).toBe(t.slug);
      expect(report.stocks.length).toBeGreaterThan(0);
      expect(report.summary.tickerCount).toBe(report.stocks.length);
    }

    const m7 = buildThemeReport(data, 'm7');
    const aapl = m7.stocks.find((s) => s.ticker === 'AAPL');
    expect(aapl).toMatchObject({ holderCount: 4, buyCount: 2, sellCount: 1, netFlow: 1 });
    // 캐시 우드 M7 합계 비중: TSLA 14 + NVDA 11 + AAPL 4 + MSFT 3.5 + AMZN 3 = 35.5%
    expect(m7.topGurus[0].guru.id).toBe('cathie-wood');
    expect(m7.topGurus[0].themeWeight).toBe(35.5);
  });

  it('ThemesView 가 인덱스 허브와 테마 상세 화면을 전환 렌더링한다', () => {
    const data = buildFixtureData();
    const { rerender } = render(<ThemesView data={data} />);

    expect(screen.getByTestId('themes-hub')).toBeTruthy();
    for (const t of THEMES) {
      expect(screen.getByTestId(`theme-card-${t.slug}`)).toBeTruthy();
    }

    rerender(<ThemesView data={data} slug="ai-semiconductor" />);
    expect(screen.getByTestId('theme-detail')).toBeTruthy();
    expect(screen.getByTestId('theme-champions')).toBeTruthy();
    expect(screen.getByTestId('theme-stocks').textContent).toContain('NVDA');
    expect(screen.getByTestId('theme-faqs').textContent).toContain('Q.');
  });
});

describe('Feature ⑧ 30초 아케이드 퀴즈', () => {
  it('buildQuizRound 가 검증 가능한 5문항을 생성하고 quizGrade 가 등급을 반환한다', () => {
    const data = buildFixtureData();
    const round = buildQuizRound(data, { seed: 42, count: 5 });

    expect(round).toHaveLength(5);
    for (const q of round) {
      expect(q.id).toBeTruthy();
      expect(q.stageLabel).toBeTruthy();
      expect(q.prompt).toBeTruthy();
      expect(q.clue).toBeTruthy();
      expect(q.explanation).toBeTruthy();
      expect(q.choices).toHaveLength(4);
      expect(new Set(q.choices).size).toBe(4);
      expect(q.answerIndex).toBeGreaterThanOrEqual(0);
      expect(q.answerIndex).toBeLessThan(4);
    }

    expect(quizGrade(5, 5).rank).toBe('S');
    expect(quizGrade(4, 5).rank).toBe('A');
    expect(quizGrade(2, 5).rank).toBe('B');
    expect(quizGrade(1, 5).rank).toBe('C');
  });

  it('ArcadeQuizView 에서 1번부터 5번 문항까지 진행 후 최종 성적표와 다시 도전이 동작한다', () => {
    const data = buildFixtureData();
    const expectedRound = buildQuizRound(data, { seed: 1, count: 5 });

    render(<ArcadeQuizView data={data} initialSeed={1} />);
    expect(screen.getByTestId('quiz-stage').textContent).toContain('1/5');
    expect(screen.getByTestId('quiz-score').textContent).toContain('000');

    for (let i = 0; i < expectedRound.length; i += 1) {
      const q = expectedRound[i];
      const choiceBtn = screen.getByTestId(`quiz-choice-${q.answerIndex}`);
      fireEvent.click(choiceBtn);
      expect(screen.getByTestId('quiz-feedback').textContent).toContain('정답');
      fireEvent.click(screen.getByTestId('quiz-next'));
    }

    const gradeCard = screen.getByTestId('quiz-grade-card');
    expect(gradeCard).toBeTruthy();
    expect(screen.getByTestId('quiz-rank').textContent).toContain('S');
    expect(gradeCard.textContent).toContain('5 / 5 정답');

    fireEvent.click(screen.getByTestId('quiz-replay'));
    expect(screen.getByTestId('quiz-stage').textContent).toContain('1/5');
    expect(screen.getByTestId('quiz-score').textContent).toContain('000');
  });
});
