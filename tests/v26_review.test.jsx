// @vitest-environment jsdom
// v26 외부 리뷰 반영: 지난 시즌 성적표 · 잘린 새해 카드 링크 · 두 종류 주식 이름 · 소식 원래 제목 · 자잘한 화면 오류
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FIRST_SEASON } from '../src/data/predictSeasons.js';
import { readPlayer, savePlayer } from '../src/lib/predictApi.js';
import { finalizeDataset } from '../src/lib/datasetCore.js';
import { mapGuruRow, mapHoldingRow } from '../src/lib/consensus.js';
import { isMissionOf, loadDraw, newYearCard, saveDraw } from '../src/lib/newYear.js';
import { roastPortfolio } from '../src/lib/roast.js';
import { normalizeTimeMachine } from '../src/lib/timeMachine.js';
import { PredictView } from '../src/components/PredictView.jsx';
import { NewYearView } from '../src/components/NewYearView.jsx';
import { TimeMachineView } from '../src/components/TimeMachineView.jsx';
import { composeWeekly } from '../scripts/lib/social/compose.js';
import { buildFallbackSignal, originalTitle, urlWords } from '../scripts/lib/signals/ai.js';
import { syncSignals } from '../scripts/lib/signals.js';

const EMPTY = { status: 'ready', gurus: [], allGurus: [], gurusById: {}, holdingsByGuru: {}, stocks: [], quarter: null };
beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.scrollTo = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('예측 게임: 새 시즌이 열려도 지난 성적표를 본다', () => {
  const now = new Date('2027-02-25T00:00:00Z');
  const row = (over) => ({ id: '2026Q4', period: '2026-12-31', questions: FIRST_SEASON.questions, tiebreak: FIRST_SEASON.tiebreak, opens_at: FIRST_SEASON.opensAt, closes_at: FIRST_SEASON.closesAt, status: 'graded', answers: Object.fromEntries(FIRST_SEASON.questions.map((q) => [q.id, [q.choices[0].key]])), tiebreak_answer: 3100, ...over });
  const Q4 = row({});
  const Q1 = row({ id: '2027Q1', period: '2027-03-31', opens_at: '2027-02-24T00:00:00Z', closes_at: '2027-05-07T14:59:59Z', status: 'open', answers: null, tiebreak_answer: null });
  // 앞의 세 문제만 맞힌 답
  const picks = Object.fromEntries(FIRST_SEASON.questions.map((q, i) => [q.id, q.choices[i < 3 ? 0 : 1].key]));
  const client = () => {
    const boards = [];
    return {
      boards,
      from: () => ({ select: () => ({ order: () => ({ limit: async () => ({ data: [Q1, Q4], error: null }) }) }) }),
      rpc: async (fn, args) => {
        if (fn === 'predict_board') boards.push(args.p_season);
        if (fn === 'predict_board') return { data: { participants: 1, top: [], me: null }, error: null };
        return { data: null, error: { message: 'x' } };
      },
    };
  };
  const join = (entries) => savePlayer({ ...readPlayer(), entries });

  it('참가했던 사람이 돌아오면 점수·정답·자랑하기가 먼저 보이고, 새 문제로 넘어갈 수 있다', async () => {
    join({ '2026Q4': { picks, tiebreak: 3000, at: '2027-01-01T00:00:00Z', synced: true } });
    const c = client();
    render(<PredictView data={EMPTY} client={c} now={now} />);
    const score = await screen.findByTestId('predict-score');
    expect(score.textContent).toContain('FINAL SCORE');
    expect(score.textContent).toContain('3/5');
    expect(score.textContent).toContain('60점');
    expect(screen.getByTestId('predict-ticket').textContent).toContain('2026Q4');
    expect(screen.getByTestId('predict-share').textContent).toContain('결과 자랑하기');
    expect(screen.getByTestId('predict-clock').textContent).toBe('채점 완료');
    expect(screen.getByTestId('predict-ticket').textContent).toContain('답: 3,100억 달러');
    expect(screen.queryByTestId('predict-play')).toBeNull();
    expect(screen.queryByTestId('predict-reroll')).toBeNull();
    fireEvent.click(screen.getByTestId('predict-next-season'));
    expect(screen.getByTestId('predict-play')).toBeTruthy();
    expect(screen.queryByTestId('predict-score')).toBeNull();
    fireEvent.click(screen.getByTestId('predict-tab-past'));
    expect(screen.getByTestId('predict-score')).toBeTruthy();
    await waitFor(() => expect(c.boards).toContain('2026Q4'));
  });
  it('순위표에 없는(서버로 못 보낸) 참가자도 채점 결과를 본다', async () => {
    join({ '2026Q4': { picks, tiebreak: 3000, at: '2027-01-01T00:00:00Z', synced: false } });
    render(<PredictView data={EMPTY} client={client()} now={now} />);
    const score = await screen.findByTestId('predict-score');
    expect(score.textContent).toContain('3/5');
    expect(score.textContent).toContain('순위표에는 없어요');
  });
  it('지난 시즌 도전장으로 왔으면 친구와 점수를 견준다', async () => {
    join({ '2026Q4': { picks, tiebreak: 3000, at: '2027-01-01T00:00:00Z', synced: true } });
    render(<PredictView data={EMPTY} client={client()} now={now} vs="2026Q4.00000" />);
    expect((await screen.findByTestId('predict-friend')).textContent).toContain('친구는 5개, 나는 3개');
  });
  it('참가한 적이 없으면 전환 버튼 없이 새 문제만, 이번 시즌에 참가했거나 도전장으로 왔으면 이번 시즌부터', async () => {
    const first = render(<PredictView data={EMPTY} client={client()} now={now} />);
    await screen.findByTestId('predict-play');
    expect(screen.queryByTestId('predict-tabs')).toBeNull();
    first.unmount();
    join({ '2026Q4': { picks, tiebreak: 3000, synced: true } });
    render(<PredictView data={EMPTY} client={client()} now={now} vs="2027Q1.00000" />);
    await screen.findByTestId('predict-tabs');
    expect(screen.getByTestId('predict-play')).toBeTruthy();
    cleanup();
    join({ '2026Q4': { picks, tiebreak: 3000, synced: true }, '2027Q1': { picks, tiebreak: 3000, synced: true } });
    render(<PredictView data={EMPTY} client={client()} now={now} />);
    await screen.findByTestId('predict-tabs');
    expect(screen.getByTestId('predict-done')).toBeTruthy();
  });
  it('빨리 눌러 넘어가도 앞 문제로 튕기지 않는다', async () => {
    render(<PredictView data={EMPTY} client={null} now={new Date('2026-12-25T00:00:00Z')} />);
    await screen.findByTestId('predict-play');
    await waitFor(() => expect(screen.getByTestId('predict-stage').textContent).toContain('1/6'));
    vi.useFakeTimers();
    const stage = () => screen.getByTestId('predict-stage').textContent;
    const next = () => fireEvent.click(screen.getByText(/다음 문제/));
    fireEvent.click(screen.getByTestId('predict-choice-0'));
    act(() => vi.advanceTimersByTime(200));
    expect(stage()).toContain('2/6');
    fireEvent.click(screen.getByTestId('predict-choice-0'));
    next(); // 자동으로 넘어가기 전에 직접 넘긴다
    expect(stage()).toContain('3/6');
    fireEvent.click(screen.getByText(/이전 문제/));
    expect(stage()).toContain('2/6');
    act(() => vi.advanceTimersByTime(400));
    expect(stage()).toContain('2/6');
  });
});

describe('새해 카드 링크', () => {
  it('?m= 이 잘린 링크는 그 유형의 카드 뽑기로 이어진다. 내 유형을 알면 내 것부터', () => {
    render(<NewYearView slug="FCVS" />);
    expect(screen.getByTestId('newyear-draw')).toBeTruthy();
    expect(document.body.textContent).toContain('(FCVS)');
    cleanup();
    render(<NewYearView slug="FCVS" savedCode="MTGA" />);
    expect(document.body.textContent).toContain('(MTGA)');
    cleanup();
    render(<NewYearView slug="nope" />);
    expect(screen.queryByTestId('newyear-draw')).toBeNull();
  });
  it('그 유형에서 나올 수 없는 미션은 받지 않는다 (화면이 깨지지도 않는다)', () => {
    expect(isMissionOf('FCVS', 'c1')).toBe(true);
    expect(isMissionOf('FCVS', 't1')).toBe(false);
    expect(newYearCard('FCVS', 't1').mission).toBeNull();
    render(<NewYearView slug="FCVS" mission="t1" />);
    expect(screen.getByTestId('newyear-draw')).toBeTruthy();
    saveDraw({ code: 'FCVS', mission: 't1' }, window.localStorage);
    expect(loadDraw(window.localStorage)).toBeNull();
  });
});

describe('숫자와 이름', () => {
  const Q = '2026-12-31';
  const guru = (id) => ({ id, name_kr: null, name_en: id, category: 'guru', period_of_report: Q, filing_date: '2027-02-15', portfolio_value_usd: 1000, prev_portfolio_value_usd: 1000 });
  const hold = (guru_id, ticker, weight, position_type = 'STOCK') => ({ guru_id, ticker, company_name: ticker, change_code: 'ADD', weight, value_usd: weight * 10, prev_value_usd: weight * 5, shares_held: 150, prev_shares: 100, position_type });
  const ids = ['warren-buffett', 'cathie-wood', 'bill-ackman', 'david-tepper'];
  const data = (extra = []) => finalizeDataset({ gurus: ids.map(guru).map(mapGuruRow), holdings: [...ids.flatMap((g) => [hold(g, 'GOOGL', 10), hold(g, 'GOOG', 9), hold(g, 'NVDA', 8)]), ...extra].map(mapHoldingRow) }, 'live');

  it('주간 글: 알파벳 A·C 가 함께 들면 이름을 줄이지 않아 같은 이름이 두 번 나오지 않는다', () => {
    const post = composeWeekly({ data: data(), tm: null, now: new Date('2027-02-20T00:00:00Z'), rand: () => 0 });
    expect(post.template).toBe('topBuys');
    const labels = post.card.rows.map((r) => r.label);
    expect(labels).toHaveLength(3);
    expect(new Set(labels).size).toBe(3);
    expect(labels.filter((l) => l.startsWith('알파벳')).sort()).toEqual(['알파벳 A', '알파벳 C']);
  });
  it('팩폭 심사: 옵션만 신고한 곳은 심사석에 앉히지 않는다', () => {
    const d = data([hold('stanley-druckenmiller', 'SPY', 50, 'PUT')]);
    d.gurusById['stanley-druckenmiller'] = { ...d.gurusById['warren-buffett'], id: 'stanley-druckenmiller', nameKr: '스탠리 드러켄밀러' };
    d.holdingsByGuru['stanley-druckenmiller'] ||= [mapHoldingRow(hold('stanley-druckenmiller', 'SPY', 50, 'PUT'))];
    const r = roastPortfolio(d, [{ ticker: 'TSLA', level: 'mid' }]);
    expect(r.judges.map((j) => j.guru.id)).toEqual(ids);
  });
  it('타임머신: 갈아탄 날은 고른 기간 안의 것만 적는다', () => {
    const n = 53;
    const dates = Array.from({ length: n }, (_, i) => new Date(Date.UTC(2025, 11, 23) + i * 7 * 86400000).toISOString().slice(0, 10));
    const line = Array.from({ length: n }, (_, i) => 100 + i);
    const steps = ['2025-12-23', '2026-02-18', '2026-05-18', '2026-08-17', '2026-11-17'].map((traded) => ({ traded, filed: traded, period: traded }));
    const tm = { status: 'ready', ...normalizeTimeMachine({ version: 1, updatedAt: '2026-12-24T00:00:00Z', source: 'x', dates, spy: line, qqq: line, gurus: { 'warren-buffett': { filed: line, instant: line, steps, coverage: 99 } } }) };
    const text = (range) => {
      render(<TimeMachineView data={data()} tm={tm} query={{ range }} />);
      const t = screen.getByTestId('tm-method').textContent;
      cleanup();
      return t;
    };
    expect(text('1y')).toContain('2월 18일, 5월 18일, 8월 17일, 11월 17일에 갈아탔어요');
    expect(text('3m')).toContain('은 11월 17일에 갈아탔어요');
  });
});

describe('요약하지 못한 소식', () => {
  const raw = { id: 'news:x', guruId: 'cathie-wood', guruNameKr: '캐시 우드', rawType: 'news', rawTitle: 'Cathie Wood’s ARK Invest Buys the Dip in Three Beaten-Down Biotech Stocks While Trimming Tesla', sourceName: 'Yahoo Finance', url: 'https://a.com/1', publishedAt: '2026-12-23T00:00:00Z' };
  it('원래 제목을 함께 저장해 다시 요약할 때 그대로 쓴다', () => {
    const saved = buildFallbackSignal(raw);
    expect(originalTitle(saved)).toBe(raw.rawTitle);
    expect(saved.titleKr.length).toBeLessThanOrEqual(45);
  });
  it('이미 머리말이 겹쳐 저장된 소식도 풀어낸다', () => {
    expect(originalTitle({ titleKr: '캐시 우드 시장 소식 · 캐시 우드 시장 소식 · Cathie Wood’s AR…', summaryKr: 'Yahoo Finance 보도: 캐시 우드 시장 소식 · Cathie Wood’s ARK Invest Buys…. 원문 기사에서 상세 발언과 맥락을 확인할 수 있습니다.' })).toBe('Cathie Wood’s ARK Invest Buys');
    expect(originalTitle({ titleKr: '리 루 시장 소식 · Tracking Li Lu…', summaryKr: "Seeking Alpha 보도: Tracking Li Lu's Himalaya Capital Management 13F Portfolio - Q3 2026 Update. 원문 기사에서 상세 발언과 맥락을 확인할 수 있습니다." })).toBe("Tracking Li Lu's Himalaya Capital Management 13F Portfolio - Q3 2026 Update");
  });
  it('제목이 잘려 나갔으면 기사 주소에서 낱말을 보충한다', () => {
    expect(urlWords('https://www.cnbc.com/video/2026/12/23/brad-gerstner-there-is-a-very-robust-runway.html')).toBe('brad gerstner there is a very robust runway');
    expect(urlWords('https://news.google.com/rss/articles/CBMiabc')).toBe('');
    expect(urlWords('')).toBe('');
  });
  it('실패가 이어져도 제목이 자라지 않고, 성공하면 원래 제목으로 요약을 맡긴다', async () => {
    const prompts = [];
    let up = false;
    const fetchImpl = async (url, init) => {
      if (!String(url).includes('generativelanguage')) return { ok: false, status: 404, text: async () => '', json: async () => ({}) };
      if (!up) return { ok: false, status: 503 };
      prompts.push(JSON.parse(init.body).contents[0].parts[0].text);
      return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify([{ idx: 0, relevant: true, titleKr: '캐시 우드, 바이오 3종목 매수', summaryKr: '요약', tickers: [], stance: 'bullish', type: 'news' }]) }] } }] }) };
    };
    const quiet = { log: () => {}, warn: () => {}, error: () => {}, info: () => {} };
    const step = (existingData) => syncSignals({ existingData, gurus: [], apiKey: 'k', fetchImpl, delayMs: 0, now: new Date('2026-12-24T00:00:00Z'), logger: quiet });
    const first = { signals: [buildFallbackSignal(raw)] };
    const second = await step(first);
    const third = await step(second);
    expect(third.signals[0].titleKr).toBe(first.signals[0].titleKr);
    up = true;
    const done = await step(third);
    expect(prompts[0]).toContain(raw.rawTitle);
    expect(done.signals[0]).toMatchObject({ aiSummarized: true, titleKr: '캐시 우드, 바이오 3종목 매수' });
    expect(done.signals[0].rawTitle).toBeUndefined();
  });
});
