// @vitest-environment jsdom
// v23 13F 예측 게임: 문제 만들기 · 채점 · 운영 계획 · DB 함수(PGlite) · 화면
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { PGlite } from '@electric-sql/pglite';
import { finalizeDataset } from '../src/lib/datasetCore.js';
import { mapGuruRow, mapHoldingRow } from '../src/lib/consensus.js';
import {
  NICK_A, NICK_B, buildPredictSeason, canFinalize, challengeFromQuery, companyRows, decodePicks, encodePicks, gradePicks, mapSeasonRow, nickLabel,
  predictShareUrl, randomNick, resolveSeason, seasonPhase,
} from '../src/lib/predict.js';
import { fallbackSeason, loadSeasons, readPlayer, submitPicks } from '../src/lib/predictApi.js';
import { FIRST_SEASON } from '../src/data/predictSeasons.js';
import { planPredict } from '../scripts/run_predict.js';
import { PredictView } from '../src/components/PredictView.jsx';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIGRATION = fs.readFileSync(path.join(root, 'supabase/migrations/20261224010000_growth_games_v23.sql'), 'utf8');
const Q3 = '2026-09-30';
const Q4 = '2026-12-31';

const g = (id, name, period, extra = {}) => ({ id, name_en: id, name_kr: name, category: 'guru', period_of_report: period, filing_date: '2027-02-16', portfolio_value_usd: 3e11, ...extra });
const h = (guru_id, ticker, code, weight, pct = null, period = Q3) => ({
  guru_id, ticker, company_name: ticker, weight: code === 'SOLD' ? 0 : weight, value_usd: code === 'SOLD' ? 0 : weight * 1e6, shares_held: code === 'SOLD' ? 0 : 10, change_code: code, change_percent: pct, position_type: 'STOCK', period_of_report: period, source: 'sec',
});
const build = (gurus, holdings) => finalizeDataset({ gurus: gurus.map(mapGuruRow), holdings: holdings.map(mapHoldingRow) }, 'live');
const base = (p, over = {}) => {
  const gurus = [g('warren-buffett', '워런 버핏', p, { portfolio_value_usd: over.total || 304.2e9 }), g('nps', '국민연금', p, { category: 'institution' }), g('stanley-druckenmiller', '스탠리 드러켄밀러', p), g('bill-ackman', '빌 애크먼', over.ackman || p)];
  const rows = over.rows || [
    h('warren-buffett', 'AAPL', 'HOLD', 25, 0, p), h('warren-buffett', 'BSP', 'NEW', 1, null, p), h('warren-buffett', 'GOOG', 'NEW', 1, null, p), h('warren-buffett', 'GOOGL', 'HOLD', 9, 0, p),
    h('nps', 'NVDA', 'ADD', 7.3, 0.4, p), h('nps', 'AAPL', 'ADD', 6.6, 0.4, p), h('nps', 'MSFT', 'ADD', 5, 0.4, p),
    h('stanley-druckenmiller', 'NTRA', 'REDUCE', 31, 0.8, p), h('stanley-druckenmiller', 'NVDA', 'ADD', 5, 40, p), h('stanley-druckenmiller', 'META', 'NEW', 3, null, p),
    h('bill-ackman', 'PS', 'HOLD', 33, 0, over.ackman || p), h('bill-ackman', 'UBER', 'REDUCE', 7.6, 0.2, over.ackman || p), h('bill-ackman', 'MSFT', 'REDUCE', 6.8, 34, over.ackman || p), h('bill-ackman', 'META', 'ADD', 3, 5, over.ackman || p),
    h('warren-buffett', 'TSM', 'NEW', 1, null, p),
  ];
  return build(gurus, rows);
};

describe('문제 만들기', () => {
  const s = buildPredictSeason(base(Q3), { now: new Date('2026-12-24T00:00:00Z') });
  it('다음 분기 문제 5개와 동점 문제, 마감은 13F 마감 11일 전', () => {
    expect(s).toMatchObject({ id: '2026Q4', period: Q4, deadline: '2027-02-16', closesAt: '2027-02-05T23:59:59+09:00' });
    expect(s.questions.map((q) => q.type)).toEqual(['new_count', 'top_holding', 'action', 'action', 'top_buy']);
    expect(s.questions.map((q) => q.id)).toEqual(['q1', 'q2', 'q3', 'q4', 'q5']);
    expect(s.tiebreak).toMatchObject({ base: 3040, min: 2130, max: 3950 });
  });
  it('같은 회사의 다른 주식을 이미 들고 있으면 새 종목으로 세지 않는다', () => {
    const rows = companyRows(base(Q3).holdingsByGuru['warren-buffett']);
    expect(rows.filter((c) => c.isNew).map((c) => c.key).sort()).toEqual(['BSP', 'TSM']);
    expect(s.questions[0].hint).toContain('2개');
  });
  it('물어볼 종목: 비중 20% 넘는 1위, 없으면 가장 크게 움직인 종목. 자기 회사 주식은 뺀다', () => {
    expect(s.questions[2]).toMatchObject({ guruId: 'stanley-druckenmiller', ticker: 'NTRA' });
    expect(s.questions[3]).toMatchObject({ guruId: 'bill-ackman', ticker: 'MSFT' });
  });
  it('데이터가 없으면 만들지 않는다', () => {
    expect(buildPredictSeason({ status: 'loading' })).toBeNull();
  });
});

describe('채점', () => {
  const s = { ...buildPredictSeason(base(Q3), { now: new Date('2026-12-24T00:00:00Z') }), status: 'open' };
  it('공시가 나온 기관의 문제만 답이 열리고, 1% 이하 변화는 그대로로 본다', () => {
    const none = resolveSeason(s, base(Q3), { today: '2027-02-10' });
    expect(none.resolved).toBe(0);
    const part = resolveSeason(s, base(Q4, { ackman: Q3 }), { today: '2027-02-16' });
    expect(part.answers.q1).toEqual(['2']);
    expect(part.answers.q3).toEqual(['same']);
    expect(part.answers.q4).toBeNull();
    expect(part.answers.q5).toBeNull(); // 마감 전에는 최다 매수 종목을 정하지 않는다
    expect(part.complete).toBe(false);
  });
  it('마감 뒤 모두 나오면 완성, 보기 밖의 답은 "다른 종목", 공동 1위는 모두 정답', () => {
    const r = resolveSeason(s, base(Q4), { today: '2027-02-17' });
    expect(r.complete).toBe(true);
    expect(r.answers.q2).toEqual(['NVDA']);
    expect(r.answers.q4).toEqual(['down']);
    expect(r.answers.q5).toEqual(['META']); // 드러켄밀러 신규 + 애크먼 추가
    expect(r.tiebreak).toBe(3042);
    const sold = resolveSeason(s, base(Q4, { rows: [h('warren-buffett', 'KO', 'HOLD', 9, 0, Q4), h('nps', 'TSLA', 'NEW', 9, null, Q4), h('stanley-druckenmiller', 'KO', 'NEW', 5, null, Q4), h('bill-ackman', 'MSFT', 'SOLD', 0, 100, Q4)] }), { today: '2027-02-17' });
    expect(sold.answers).toMatchObject({ q1: ['0'], q2: ['OTHER'], q3: ['exit'], q4: ['exit'] });
  });
  it('점수: 한 문제 20점, 확정 뒤 확인 못 한 문제는 모두 정답', () => {
    const picks = { q1: '2', q2: 'AAPL', q3: 'same', q4: 'up', q5: 'NVDA' };
    const answers = { q1: ['2'], q2: ['NVDA'], q3: ['same'], q4: null, q5: ['META', 'NVDA'] };
    expect(gradePicks(s, picks, answers)).toMatchObject({ hits: 3, waiting: 1 });
    expect(gradePicks(s, picks, answers, { final: true })).toMatchObject({ hits: 4, points: 80, waiting: 0 });
  });
  it('마감 7일 뒤에는 덜 나왔어도 확정한다', () => {
    expect(canFinalize(s, { complete: false }, '2027-02-22')).toBe(false);
    expect(canFinalize(s, { complete: false }, '2027-02-23')).toBe(true);
    expect(canFinalize(s, { complete: true }, '2027-02-17')).toBe(true);
  });
  it('시즌 단계', () => {
    expect(seasonPhase(s, new Date('2027-02-05T14:59:00Z'))).toBe('open');
    expect(seasonPhase(s, new Date('2027-02-05T15:00:01Z'))).toBe('locked');
    expect(seasonPhase({ ...s, status: 'graded' }, new Date())).toBe('graded');
  });
});

describe('운영 계획 (run_predict.js)', () => {
  const row = { ...FIRST_SEASON };
  it('받는 중이면 아무것도 하지 않는다', () => {
    expect(planPredict({ seasons: [row], data: base(Q3), now: new Date('2027-01-10T00:00:00Z') })).toEqual({ grade: [], open: null });
  });
  it('공시가 모두 나오면 채점하고, 바로 다음 시즌을 연다', () => {
    const p = planPredict({ seasons: [row], data: base(Q4), now: new Date('2027-02-18T00:00:00Z') });
    expect(p.grade.map((x) => x.season.id)).toEqual(['2026Q4']);
    expect(p.open).toMatchObject({ id: '2027Q1', period: '2027-03-31' });
  });
  it('이미 연 시즌은 다시 열지 않는다', () => {
    const done = { ...row, status: 'graded' };
    const next = { ...buildPredictSeason(base(Q4), { now: new Date('2027-02-18T00:00:00Z') }), status: 'open' };
    expect(planPredict({ seasons: [next, done], data: base(Q4), now: new Date('2027-03-01T00:00:00Z') })).toEqual({ grade: [], open: null });
  });
});

describe('도전장 · 별명', () => {
  const s = fallbackSeason();
  const picks = Object.fromEntries(s.questions.map((q) => [q.id, q.choices[1].key]));
  it('답을 숫자로 줄여 주소에 넣고 되돌린다', () => {
    expect(encodePicks(s, picks)).toBe('11111');
    expect(decodePicks(s, '11111')).toEqual(picks);
    for (const bad of ['', '1111', '99999', 'abcde', null]) expect(decodePicks(s, bad)).toBeNull();
    const u = new URL(predictShareUrl(s, picks, 'kakao'));
    expect(u.pathname).toBe('/predict');
    expect(u.searchParams.get('vs')).toBe('2026Q4.11111');
    expect(challengeFromQuery(s, u.searchParams.get('vs'))).toEqual(picks);
    expect(challengeFromQuery(s, '2026Q3.11111')).toBeNull();
  });
  it('별명은 정해진 낱말로만 만들어진다', () => {
    for (let i = 0; i < 50; i += 1) expect(nickLabel(randomNick())).toMatch(/^\S+ \S+ \d{4}$/);
    expect(nickLabel('3-1-0427')).toBe('여유로운 곰 0427');
    expect(nickLabel('99-99-0000')).toBe('이름 없는 플레이어');
    expect(nickLabel('<b>x</b>')).toBe('이름 없는 플레이어');
    expect(new Set(NICK_A).size * new Set(NICK_B).size).toBe(400);
  });
});

describe('DB 함수 (PGlite)', () => {
  let db;
  const T = (n) => `00000000-0000-4000-8000-00000000000${n}`;
  const one = async (q, p) => (await db.query(q, p)).rows[0];
  const anon = async (q, p) => {
    await db.exec('SET ROLE anon');
    try {
      return (await db.query(q, p)).rows[0];
    } finally {
      await db.exec('RESET ROLE');
    }
  };
  const PICKS = { q1: '1', q2: 'NVDA', q3: 'same', q4: 'down', q5: 'NVDA' };
  const submit = async (n, picks = PICKS, tb = 3040, nick = '1-2-0003', season = '2026Q4') =>
    (await anon('SELECT public.predict_submit($1, $2, $3, $4, $5) r', [season, T(n), nick, JSON.stringify(picks), tb])).r;

  beforeEach(async () => {
    db = new PGlite();
    await db.exec(`
      CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
      GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
    `);
    await db.exec(MIGRATION);
    await db.exec(MIGRATION); // 재실행 안전
    await db.exec("UPDATE public.predict_seasons SET opens_at = now() - interval '1 day', closes_at = now() + interval '1 day'");
  });

  it('첫 시즌 문제가 화면에 넣어 둔 문제와 같다', async () => {
    const fresh = new PGlite();
    await fresh.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;');
    await fresh.exec(MIGRATION);
    const r = (await fresh.query("SELECT id, period::text, questions, tiebreak, closes_at, status, answers, tiebreak_answer FROM public.predict_seasons")).rows[0];
    const m = mapSeasonRow(r);
    expect(m.questions).toEqual(FIRST_SEASON.questions);
    expect(m.tiebreak).toEqual(FIRST_SEASON.tiebreak);
    expect(m.period).toBe(FIRST_SEASON.period);
    expect(new Date(m.closesAt).getTime()).toBe(new Date(FIRST_SEASON.closesAt).getTime());
  });

  it('답을 내고 고칠 수 있고, 같은 토큰은 한 명으로 센다', async () => {
    expect(await submit(1)).toEqual({ status: 'ok', participants: 1 });
    expect(await submit(1, { ...PICKS, q1: '0' })).toEqual({ status: 'ok', participants: 1 });
    expect(await submit(2)).toEqual({ status: 'ok', participants: 2 });
    expect((await one('SELECT picks FROM public.predict_entries WHERE token = $1', [T(1)])).picks.q1).toBe('0');
  });

  it('보기에 없는 답·빠진 답·범위 밖 숫자·이상한 별명은 받지 않는다', async () => {
    expect((await submit(1, { ...PICKS, q1: '<script>' })).status).toBe('invalid');
    expect((await submit(1, { q1: '1' })).status).toBe('invalid');
    expect((await submit(1, PICKS, 1)).status).toBe('invalid');
    expect((await submit(1, PICKS, 3040, '욕설')).status).toBe('invalid');
    expect((await submit(1, PICKS, 3040, '1-2-0003', '2030Q1')).status).toBe('no_season');
    await submit(1, { ...PICKS, extra: 'x' });
    expect(Object.keys((await one('SELECT picks FROM public.predict_entries')).picks)).toEqual(['q1', 'q2', 'q3', 'q4', 'q5']);
  });

  it('마감이 지나면 받지 않는다', async () => {
    await db.exec("UPDATE public.predict_seasons SET closes_at = now() - interval '1 minute'");
    expect((await submit(1)).status).toBe('closed');
  });

  it('익명 사용자는 참가 기록을 직접 읽거나 쓰거나, 채점할 수 없다', async () => {
    await submit(1);
    await expect(anon('SELECT * FROM public.predict_entries')).rejects.toThrow(/permission denied/);
    await expect(anon("INSERT INTO public.predict_entries (season_id, token, nick, picks, tiebreak) VALUES ('2026Q4', gen_random_uuid(), '1-1-0001', '{}', 1)")).rejects.toThrow(/permission denied/);
    await expect(anon("SELECT public.predict_grade('2026Q4', '{}'::jsonb, 1)")).rejects.toThrow(/permission denied/);
    await expect(anon("UPDATE public.predict_seasons SET status = 'graded'")).rejects.toThrow(/permission denied/);
    await expect(anon('SELECT * FROM public.arcade_event_daily')).rejects.toThrow(/permission denied/);
    await expect(anon('SELECT * FROM public.arcade_funnel_30d')).rejects.toThrow(/permission denied/);
  });

  it('참가자가 10명이 되기 전에는 답 분포를 주지 않는다', async () => {
    for (let i = 0; i < 9; i += 1) await submit(i);
    expect((await anon("SELECT public.predict_stats('2026Q4') r")).r).toEqual({ participants: 9, picks: null });
    await submit(9, { ...PICKS, q1: '0' });
    const r = (await anon("SELECT public.predict_stats('2026Q4') r")).r;
    expect(r.participants).toBe(10);
    expect(r.picks.q1).toEqual({ 0: 1, 1: 9 });
  });

  it('채점: 점수 → 동점 문제 → 먼저 낸 순서. 화면 채점과 점수가 같다', async () => {
    await submit(1, PICKS, 3040); // q5 까지 모두 정답, 오차 60
    await submit(2, PICKS, 3100); // 모두 정답, 오차 0
    await submit(3, { ...PICKS, q1: '0', q3: 'up' }, 3100);
    expect((await anon("SELECT public.predict_board('2026Q4', $1) r", [T(1)])).r).toEqual({ participants: 3, top: null, me: null });
    const answers = { q1: ['1'], q2: ['NVDA'], q3: ['same'], q4: null, q5: ['META', 'NVDA'] };
    await db.exec('SET ROLE service_role');
    const n = (await db.query('SELECT public.predict_grade($1, $2, $3) n', ['2026Q4', JSON.stringify(answers), 3100])).rows[0].n;
    await db.exec('RESET ROLE');
    expect(n).toBe(3);
    const r = (await anon("SELECT public.predict_board('2026Q4', $1) r", [T(1)])).r;
    expect(r.top.map((x) => [x.rank, x.score, Number(x.diff)])).toEqual([[1, 100, 0], [2, 100, 60], [3, 60, 0]]);
    expect(r.me).toMatchObject({ rank: 2, score: 100 });
    expect(JSON.stringify(r)).not.toContain('0000-4000'); // 토큰은 나가지 않는다
    expect(gradePicks(FIRST_SEASON, { ...PICKS, q1: '0', q3: 'up' }, answers, { final: true }).points).toBe(60);
    expect((await submit(4)).status).toBe('closed');
  });

  it('횟수 세기: 정한 이름만, 하루 합계로, 끝없이 늘지 않게', async () => {
    const count = (e, c = '-', s = '-', m = '-') => anon('SELECT public.arcade_count($1, $2, $3, $4)', [e, c, s, m]);
    await count('duo_share', 'kakao', 'x', 'duo_invite');
    await count('duo_share', 'kakao', 'x', 'duo_invite');
    await count('hack', 'kakao');
    await count('duo_share', '이상한값', '<b>', "'; drop table");
    const rows = (await db.query('SELECT event, channel, source, campaign, hits::int FROM public.arcade_event_daily ORDER BY hits DESC')).rows;
    expect(rows).toEqual([
      { event: 'duo_share', channel: 'kakao', source: 'x', campaign: 'duo_invite', hits: 2 },
      { event: 'duo_share', channel: '-', source: '-', campaign: '-', hits: 1 },
    ]);
    await db.exec(`INSERT INTO public.arcade_event_daily (day, event, source, hits) SELECT (now() AT TIME ZONE 'Asia/Seoul')::date, 'tm_open', 's' || i, 1 FROM generate_series(1, 400) i`);
    await count('tm_open', '-', 'spam1');
    await count('tm_open', '-', 'spam2');
    expect(await one("SELECT hits::int FROM public.arcade_event_daily WHERE source = '(other)'")).toEqual({ hits: 2 });
    expect((await db.query("SELECT 1 FROM public.arcade_event_daily WHERE source LIKE 'spam%'")).rows).toHaveLength(0);
  });
});

describe('서버를 못 쓸 때', () => {
  it('첫 시즌 문제로 열고, 제출은 offline', async () => {
    expect((await loadSeasons(null)).seasons[0].id).toBe('2026Q4');
    const broken = { from: () => ({ select: () => ({ order: () => ({ limit: async () => ({ data: null, error: { message: 'x' } }) }) }) }), rpc: async () => ({ data: null, error: { message: 'x' } }) };
    expect(await loadSeasons(broken)).toMatchObject({ online: false });
    expect(await submitPicks(broken, { season: fallbackSeason(), token: 't', nick: 'n', picks: {}, tiebreak: 1 })).toEqual({ status: 'offline' });
  });
});

describe('화면', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.scrollTo = () => {};
  });
  afterEach(cleanup);
  const NOW = new Date('2027-01-05T00:00:00Z');
  const row = { id: '2026Q4', period: Q4, questions: FIRST_SEASON.questions, tiebreak: FIRST_SEASON.tiebreak, opens_at: FIRST_SEASON.opensAt, closes_at: FIRST_SEASON.closesAt, status: 'open', answers: null, tiebreak_answer: null };
  const client = (over = {}, rows = [row]) => {
    const rpc = vi.fn(async (name) => ({ data: { predict_submit: { status: 'ok', participants: 12 }, predict_stats: { participants: 12, picks: { q1: { 0: 9, 1: 3 } } }, ...over }[name] ?? null, error: null }));
    return { rpc, from: () => ({ select: () => ({ order: () => ({ limit: async () => ({ data: rows, error: null }) }) }) }) };
  };
  async function play(picks = [0, 0, 1, 2, 1]) {
    for (const [i, p] of picks.entries()) {
      await waitFor(() => expect(screen.getByTestId('predict-stage').textContent).toContain(`${i + 1}/6`));
      fireEvent.click(screen.getByTestId(`predict-choice-${p}`));
    }
    fireEvent.click(await screen.findByTestId('predict-submit'));
  }

  it('5문제와 동점 문제에 답하면 서버에 내고 예측표·공유가 나온다', async () => {
    const c = client();
    render(<PredictView data={{ status: 'loading' }} client={c} now={NOW} />);
    expect(screen.getByTestId('predict-clock').textContent).toContain('31일');
    await play();
    expect(await screen.findByTestId('predict-ticket')).toBeTruthy();
    const call = c.rpc.mock.calls.find(([n]) => n === 'predict_submit')[1];
    expect(call).toMatchObject({ p_season: '2026Q4', p_picks: { q1: '0', q2: 'NVDA', q3: 'same', q4: 'down', q5: 'NVDA' }, p_tiebreak: 3040 });
    expect(call.p_token).toMatch(/^[0-9a-f-]{36}$/);
    expect(screen.getByTestId('predict-done').textContent).toContain('예측을 받았어요');
    expect(await screen.findByText('참가자 75%가 같은 답')).toBeTruthy();
    expect(screen.getByTestId('predict-share')).toBeTruthy();
    expect(readPlayer().entries['2026Q4'].picks.q1).toBe('0');
  }, 20000);

  it('친구 도전장으로 들어오면 답을 낸 뒤 비교해 준다', async () => {
    render(<PredictView data={{ status: 'loading' }} client={client()} now={NOW} vs="2026Q4.00000" />);
    expect(screen.getByText(/친구가 도전장을 보냈어요/)).toBeTruthy();
    await play([0, 0, 1, 2, 1]);
    expect((await screen.findByTestId('predict-friend')).textContent).toContain('5문제 중 2개가 같아요');
  }, 20000);

  it('서버가 안 되면 이 브라우저에 저장했다고 알린다', async () => {
    render(<PredictView data={{ status: 'loading' }} client={null} now={NOW} />);
    await play();
    expect((await screen.findByTestId('predict-done')).textContent).toContain('이 브라우저에 저장');
  }, 20000);

  it('마감 뒤에는 나온 공시만큼 채점해 보여 준다', async () => {
    window.localStorage.setItem('arcade.predict.v1', JSON.stringify({ token: '00000000-0000-4000-8000-000000000001', nick: '3-1-0427', entries: { '2026Q4': { picks: { q1: '2', q2: 'AAPL', q3: 'same', q4: 'down', q5: 'META' }, tiebreak: 3040 } } }));
    render(<PredictView data={base(Q4, { ackman: Q3 })} client={client()} now={new Date('2027-02-12T00:00:00Z')} />);
    expect((await screen.findByTestId('predict-score')).textContent).toContain('2/5');
    expect(screen.getByTestId('predict-score').textContent).toContain('2문제가 남았어요');
    expect(screen.getAllByText('정답')).toHaveLength(2);
    expect(screen.queryByTestId('predict-edit')).toBeNull();
  });

  it('채점이 끝나면 순위표와 내 순위를 보여 준다', async () => {
    window.localStorage.setItem('arcade.predict.v1', JSON.stringify({ token: '00000000-0000-4000-8000-000000000001', nick: '3-1-0427', entries: { '2026Q4': { picks: { q1: '2', q2: 'NVDA', q3: 'same', q4: 'down', q5: 'META' }, tiebreak: 3040 } } }));
    const graded = { ...row, status: 'graded', answers: { q1: ['2'], q2: ['NVDA'], q3: ['same'], q4: ['down'], q5: ['META'] }, tiebreak_answer: 3042 };
    const board = { participants: 40, top: [{ rank: 1, nick: '0-0-0001', score: 100, diff: 0 }], me: { rank: 21, nick: '3-1-0427', score: 100, diff: 2 } };
    render(<PredictView data={{ status: 'loading' }} client={client({ predict_board: board }, [graded])} now={new Date('2027-02-20T00:00:00Z')} />);
    expect((await screen.findByTestId('predict-board')).textContent).toContain('여유로운 곰 0427 (나)');
    expect(screen.getByTestId('predict-score').textContent).toContain('5/5');
  });
});
