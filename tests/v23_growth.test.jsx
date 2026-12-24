// @vitest-environment jsdom
// v23 따라사기 타임머신 · 팩폭 심사 · 공유 버튼 · 집계 · 홈 배치 · 워크플로
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import { finalizeDataset } from '../src/lib/datasetCore.js';
import { mapGuruRow, mapHoldingRow } from '../src/lib/consensus.js';
import { buildTimeMachine, fetchQuotes, groupHoldings, indexOnOrBefore, lateTickers, optionHeavy, orderSteps, parseDaily, priceMatches, tickersOf, weeklyIndexes } from '../scripts/lib/timemachine.js';
import {
  decodeTeam, encodeTeam, maxDrawdown, normalizeTimeMachine, runTimeMachine, teamCurve, timeMachineRanking, timeMachineShareText, timeMachineShareUrl, wonKr,
} from '../src/lib/timeMachine.js';
import { roastPortfolio, roastShareText } from '../src/lib/roast.js';
import { buildEventArgs, track, EVENTS } from '../src/lib/events.js';
import { isKakaoConfigured, kakaoFeed, shareKakao } from '../src/lib/kakao.js';
import { wrapText } from '../src/lib/storyCard.js';
import { cleanUtm } from '../src/lib/attribution.js';
import { TimeMachineView } from '../src/components/TimeMachineView.jsx';
import { RoastPanel } from '../src/components/RoastPanel.jsx';
import { GamesDeck } from '../src/components/GamesDeck.jsx';
import { ShareBar } from '../src/components/ShareBar.jsx';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// ── 거래일 달력과 가격 ──
const days = [];
for (let t = Date.UTC(2025, 5, 2); t <= Date.UTC(2026, 11, 23); t += 86400000) {
  const d = new Date(t);
  if (![0, 6].includes(d.getUTCDay())) days.push(d.toISOString().slice(0, 10));
}
const series = (fn) => ({ dates: days, close: days.map(fn), adj: days.map(fn) });
const flat = () => 100;
/** 2026-02-10 하루에 두 배가 되는 종목 — 분기 말(2025-12-31)에 샀으면 얻고, 공시(2/17) 뒤에 사면 놓친다 */
const jump = (d) => (d >= '2026-02-10' ? 200 : 100);
const quotes = new Map([['SPY', series(flat)], ['QQQ', series(flat)], ['OLD', series(flat)], ['JMP', series(jump)]]);
const row = (guru_id, period, ticker, weight, price = 100) => ({ guru_id, period_of_report: period, ticker, weight, shares: 10, value_usd: price * 10, position_type: 'STOCK' });

describe('타임머신 계산', () => {
  const rows = [
    row('g', '2025-09-30', 'OLD', 100),
    row('g', '2025-12-31', 'JMP', 100),
    row('g', '2026-09-30', 'JMP', 100, 200),
  ];
  const { payload } = buildTimeMachine({ holdings: groupHoldings(rows), quotes, filings: { g: { '2025-12-31': '2026-02-17' } } });

  it('공시 뒤에 따라 사면 공시 전에 오른 만큼을 놓친다', () => {
    const last = (a) => a[a.length - 1];
    expect(last(payload.gurus.g.instant)).toBe(200);
    expect(last(payload.gurus.g.filed)).toBe(100);
    expect(payload.gurus.g.steps[1]).toEqual({ period: '2025-12-31', filed: '2026-02-17', traded: '2026-02-18' });
    expect(payload.dates[0]).toBe('2025-12-23');
    expect(last(payload.dates)).toBe('2026-12-23');
  });

  it('나중에 산 종목의 과거 상승은 섞이지 않는다 (지금 보유 종목 × 1년 수익률이 아님)', () => {
    const late = buildTimeMachine({ holdings: groupHoldings([row('g', '2025-09-30', 'OLD', 100), row('g', '2026-09-30', 'JMP', 100, 200)]), quotes });
    expect(late.payload.gurus.g.filed.at(-1)).toBe(100);
  });

  it('추가 공시로 늦게 드러난 종목은 그 날부터만 산다 (애크먼 2026Q2 처럼 공개 전 정보를 쓰지 않게)', () => {
    // 2025Q4: OLD 는 2/2 첫 공시, JMP(두 배 뛰는 종목)는 3/2 추가 공시로 처음 공개
    const list = [row('g', '2025-09-30', 'OLD', 100), row('g', '2025-12-31', 'OLD', 50), { ...row('g', '2025-12-31', 'JMP', 50), value_usd: 1007 }, row('g', '2026-09-30', 'OLD', 100)];
    const base = { holdings: groupHoldings(list), quotes, filings: { g: { '2025-12-31': '2026-02-02' } } };
    expect(buildTimeMachine(base).payload.gurus.g.filed.at(-1)).toBe(150);
    const known = buildTimeMachine({ ...base, extras: { g: { '2025-12-31': { filed: '2026-03-02', value: 1007, count: 1 } } } }).payload.gurus.g;
    expect(known.filed.at(-1)).toBe(100);
    expect(known.steps.map((x) => x.filed)).toEqual(['2025-11-14', '2026-02-02', '2026-03-02', '2026-11-16']);
    // 어느 종목인지 못 가리면 분기 전체를 추가 공시일에 안 것으로 본다
    const unknown = buildTimeMachine({ ...base, extras: { g: { '2025-12-31': { filed: '2026-03-02', value: 0, count: 0 } } } }).payload.gurus.g;
    expect(unknown.filed.at(-1)).toBe(100);
    expect(unknown.steps.map((x) => x.filed)).toEqual(['2025-11-14', '2026-03-02', '2026-11-16']);
    expect(lateTickers([{ ticker: 'A', value: 5 }, { ticker: 'B', value: 5 }], { count: 1, value: 5 })).toBeNull();
  });

  it('옵션이 보고액의 절반을 넘는 분기가 있는 기관을 찾는다', () => {
    const opt = (g, p, v) => ({ ...row(g, p, 'OLD', 10), position_type: 'PUT', value_usd: v });
    expect([...optionHeavy([row('a', '2025-09-30', 'OLD', 100), opt('a', '2025-09-30', 1001), row('b', '2025-09-30', 'OLD', 100), opt('b', '2025-09-30', 900)])]).toEqual(['a']);
  });

  it('갈아타는 순서: 새 분기로 옮긴 뒤 온 옛 분기 공시와 같은 날 덮이는 공시는 버린다', () => {
    const s = (at, period) => ({ at, period });
    expect(orderSteps([s(-1, 'a'), s(9, 'b'), s(9, 'c'), s(12, 'b'), s(Infinity, 'd')])).toEqual([s(-1, 'a'), s(9, 'c')]);
  });

  it('가격이 없는 종목이 많거나, 공시가 멈춘 거장은 뺀다', () => {
    const r = buildTimeMachine({ holdings: groupHoldings([row('thin', '2025-09-30', 'OLD', 60), row('thin', '2025-09-30', 'NOPE', 40), row('thin', '2026-09-30', 'OLD', 100), row('gone', '2025-09-30', 'OLD', 100)]), quotes });
    expect(r.payload.gurus).toEqual({});
    expect(Object.fromEntries(r.skipped)).toEqual({ thin: 'coverage 60', gone: 'stale' });
  });

  it('13F 단가와 종가가 어긋나면 잘못 이어진 종목으로 본다 (분할 배수는 허용)', () => {
    expect(priceMatches(100, 101)).toBe(true);
    expect(priceMatches(1000, 100)).toBe(true); // 10:1 분할 전 단가
    expect(priceMatches(50, 100)).toBe(true); // 역분할
    expect(priceMatches(130, 100)).toBe(false);
    expect(priceMatches(null, 100)).toBe(true);
  });

  it('보조 함수: 날짜 찾기 · 주간 표본 · 야후 응답 해석', () => {
    expect(indexOnOrBefore(['2026-01-02', '2026-01-05'], '2026-01-04')).toBe(0);
    expect(indexOnOrBefore(['2026-01-02'], '2026-01-01')).toBe(-1);
    const wk = weeklyIndexes(days.slice(0, 15)).map((i) => days[i]);
    expect(wk).toEqual(['2025-06-02', '2025-06-06', '2025-06-13', '2025-06-20']);
    const p = parseDaily({ chart: { result: [{ meta: { gmtoffset: -18000 }, timestamp: [1767623400, 1767709800, 1767796200], indicators: { quote: [{ close: [10, null, 12] }], adjclose: [{ adjclose: [9, null, 12] }] } }] } });
    expect(p).toEqual({ dates: ['2026-01-05', '2026-01-07'], close: [10, 12], adj: [9, 12] });
    expect(parseDaily({})).toBeNull();
    expect(tickersOf(groupHoldings([row('g', 'p', 'BRK-B', 1), row('g', 'p', '37833100A', 1)]))).toEqual(['BRK.B']);
  });

  it('가격 받기: 429 는 다시 시도하고, 못 받은 종목은 건너뛴다', async () => {
    let n = 0;
    const ok = { ok: true, status: 200, json: async () => ({ chart: { result: [{ meta: {}, timestamp: [1767623400, 1767709800], indicators: { quote: [{ close: [1, 2] }] } }] } }) };
    const fetchImpl = vi.fn(async (u) => (u.includes('/BAD?') ? { ok: false, status: 404 } : (n += 1) === 1 ? { ok: false, status: 429 } : ok));
    const q = await fetchQuotes(['AAA', 'BAD'], { fetchImpl, spacingMs: 0, logger: {} });
    expect([...q.keys()]).toEqual(['AAA']);
  });
});

const TM = {
  status: 'ready', version: 1, updatedAt: '2026-12-24T00:00:00Z',
  dates: Array.from({ length: 53 }, (_, i) => new Date(Date.UTC(2025, 11, 24) + i * 7 * 86400000).toISOString().slice(0, 10)),
  spy: Array.from({ length: 53 }, (_, i) => 100 + i * 0.2),
  qqq: Array.from({ length: 53 }, (_, i) => 100 + i * 0.3),
  gurus: {
    'warren-buffett': { filed: Array.from({ length: 53 }, (_, i) => 100 + i * 0.1), instant: Array.from({ length: 53 }, (_, i) => 100 + i * 0.4), coverage: 100, steps: [{ traded: '2025-12-24' }, { traded: '2026-02-18' }] },
    'cathie-wood': { filed: Array.from({ length: 53 }, (_, i) => 100 + i), instant: Array.from({ length: 53 }, (_, i) => 100 + i), coverage: 90, steps: [] },
  },
};

describe('타임머신 화면 계산', () => {
  it('팀 수익률은 시작 비중대로 나눠 산 합이다', () => {
    const c = teamCurve(TM, [{ id: 'warren-buffett', units: 1 }, { id: 'cathie-wood', units: 1 }], 'filed');
    expect(c.at(-1)).toBeCloseTo((105.2 + 152) / 2, 5);
  });
  it('결과: 금액 · 지수 대비 · 늦은 공시의 값', () => {
    const r = runTimeMachine(TM, { team: [{ id: 'warren-buffett', units: 1 }], seed: '1000' });
    expect(r).toMatchObject({ ret: 5.2, spyRet: 10.4, filedRet: 5.2, instantRet: 20.8, delayCost: -15.6, finalWon: 10_520_000, drawdown: 0 });
    expect(runTimeMachine(TM, { team: [{ id: 'cathie-wood', units: 1 }], range: '3m' }).dates).toHaveLength(14);
    expect(runTimeMachine({ status: 'unavailable' }, { team: [] })).toBeNull();
    expect(maxDrawdown([100, 120, 90, 130])).toBe(-25);
    expect(timeMachineRanking(TM).map((x) => [x.rank, x.id, x.beatSpy])).toEqual([[1, 'cathie-wood', true], [2, 'warren-buffett', false]]);
  });
  it('금액 표기와 주소', () => {
    expect([wonKr(10_570_000), wonKr(123_450_000), wonKr(100_000_000), wonKr(-50_000)]).toEqual(['1,057만 원', '1억 2,345만 원', '1억 원', '-5만 원']);
    const team = [{ id: 'warren-buffett', units: 5 }, { id: 'cathie-wood', units: 2 }];
    expect(decodeTeam(encodeTeam(team))).toEqual(team);
    expect(decodeTeam('a.1~a.2~b.99~<x>.1~c.1~d.1~e.1').map((t) => t.id)).toEqual(['a', 'c', 'd']);
    const u = new URL(timeMachineShareUrl({ team, mode: 'filed', range: '6m', seed: '100' }, 'kakao'));
    expect(u.pathname).toBe('/timemachine');
    expect(decodeTeam(u.searchParams.get('team'))).toEqual(team);
    for (const k of ['utm_source', 'utm_campaign', 'utm_content']) expect(cleanUtm(u.searchParams.get(k))).toBe(u.searchParams.get(k));
    expect(timeMachineShareText({ names: ['워런 버핏'], result: runTimeMachine(TM, { team: [team[0]] }), range: '1y' })).toContain('1,000만 원 → 1,052만 원 (+5.2%, S&P500 대비 -5.2%p)');
  });
  it('망가진 파일은 쓰지 않는다', () => {
    expect(normalizeTimeMachine({ ...TM, spy: [1] })).toBeNull();
    expect(normalizeTimeMachine({ version: 2 })).toBeNull();
    expect(Object.keys(normalizeTimeMachine({ ...TM, gurus: { ...TM.gurus, bad: { filed: [1], instant: [1] } } }).gurus)).toEqual(['warren-buffett', 'cathie-wood']);
  });
});

const g = (id, name, extra = {}) => ({ id, name_en: id, name_kr: name, category: 'guru', period_of_report: '2026-09-30', filing_date: '2026-11-16', ...extra });
const h = (guru_id, ticker, weight, code = 'HOLD', pct = null) => ({ guru_id, ticker, company_name: ticker, weight, value_usd: 1, shares_held: code === 'SOLD' ? 0 : 1, change_code: code, change_percent: pct, position_type: 'STOCK', period_of_report: '2026-09-30', source: 'sec' });
const DATA = finalizeDataset(
  {
    gurus: [g('warren-buffett', '워런 버핏'), g('cathie-wood', '캐시 우드'), g('stanley-druckenmiller', '스탠리 드러켄밀러'), g('nps', '국민연금', { category: 'institution' })].map(mapGuruRow),
    holdings: [h('warren-buffett', 'AAPL', 25), h('warren-buffett', 'KO', 11), h('cathie-wood', 'TSLA', 7, 'ADD', 22), h('stanley-druckenmiller', 'NTRA', 31), h('stanley-druckenmiller', 'TSLA', 0, 'SOLD', 100), h('nps', 'AAPL', 6), h('nps', 'TSLA', 1.4)].map(mapHoldingRow),
  },
  'live',
);

describe('팩폭 심사', () => {
  it('공시 숫자로만 판정하고, 기준 분기를 밝힌다', () => {
    const r = roastPortfolio(DATA, [{ ticker: 'TSLA', level: 'high' }, { ticker: 'PLTR', level: 'low' }]);
    const by = Object.fromEntries(r.judges.map((j) => [j.guru.id, j]));
    expect(by['cathie-wood'].line).toBe('내 1순위 테슬라를 3분기에 22% 더 샀어요.');
    expect(by['stanley-druckenmiller'].line).toBe('내 1순위 테슬라를 3분기에 전부 팔았어요.');
    expect(by['warren-buffett']).toMatchObject({ score: 0, sharedCount: 0 });
    expect(by['warren-buffett'].verdict.key).toBe('fail');
    expect(by['cathie-wood'].verdict.key).toBe('hold');
    expect(r.passCount).toBe(0);
    expect(new Set(r.judges.map((j) => j.sub)).size).toBe(4); // 네 곳이 같은 말을 하지 않는다
  });
  it('비중이 같으면 "1순위" 라고 하지 않는다', () => {
    const r = roastPortfolio(DATA, [{ ticker: 'AAPL', level: 'mid' }, { ticker: 'KO', level: 'mid' }]);
    expect(r.judges.every((j) => !j.line.includes('1순위'))).toBe(true);
  });
  it('공유 글에 종목 이름이 들어가지 않는다', () => {
    const t = roastShareText(roastPortfolio(DATA, [{ ticker: 'TSLA', level: 'high' }]));
    expect(t).not.toMatch(/테슬라|TSLA/);
    expect(t).toContain('워런 버핏 탈락');
  });
  it('데이터가 없거나 종목이 없으면 그리지 않는다', () => {
    expect(roastPortfolio({ status: 'loading' }, [{ ticker: 'A' }])).toBeNull();
    expect(roastPortfolio(DATA, [])).toBeNull();
  });
  it('화면: 네 곳의 판정과, 거장이 한 말이 아니라는 안내', () => {
    render(<RoastPanel data={DATA} picks={[{ ticker: 'AAPL', level: 'high' }]} />);
    expect(screen.getAllByTestId('roast-judge')).toHaveLength(4);
    expect(screen.getByText(/거장이 직접 한 말이 아니라/)).toBeTruthy();
  });
});

describe('집계', () => {
  const client = () => ({ rpc: vi.fn(async () => ({})) });
  it('대표 도메인에서만, 정한 이름만 보낸다', () => {
    const c = client();
    expect(track('duo_share', { channel: 'kakao', client: c, host: '13farcade.com', attribution: { utm_source: 'x', utm_campaign: 'launch' } })).toBe(true);
    expect(c.rpc).toHaveBeenCalledWith('arcade_count', { p_event: 'duo_share', p_channel: 'kakao', p_source: 'x', p_campaign: 'launch' });
    expect(track('duo_share', { client: c, host: 'guru-mbti-git-feat.vercel.app' })).toBe(false);
    expect(track('nope', { client: c, host: '13farcade.com' })).toBe(false);
    expect(buildEventArgs('tm_open', { attribution: { referrer_host: 't.co' } })).toMatchObject({ p_source: 't.co', p_channel: '-' });
  });
  it('한 방문에 한 번만 셀 이벤트는 한 번만', () => {
    const c = client();
    for (let i = 0; i < 3; i += 1) track('duo_open', { once: true, client: c, host: '13farcade.com', session: window.sessionStorage });
    expect(c.rpc).toHaveBeenCalledTimes(1);
  });
  it('화면과 DB 가 아는 이벤트 이름이 같다', () => {
    const sql = read('supabase/migrations/20261225010000_newyear_autopost_v24.sql');
    const list = sql.match(/p_event NOT IN \(([\s\S]*?)\)/)[1].match(/'([a-z_]+)'/g).map((x) => x.slice(1, -1));
    expect(new Set(list)).toEqual(EVENTS);
  });
});

describe('공유', () => {
  it('카카오 키가 없으면 카카오 버튼 대신 공유창 버튼, 공유창이 없으면 복사', async () => {
    expect(isKakaoConfigured('')).toBe(false);
    expect(isKakaoConfigured('0123456789abcdef0123456789abcdef')).toBe(true);
    expect(await shareKakao({ title: 'a', url: 'b' }, '')).toBe(false);
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { ...window.navigator, clipboard: { writeText }, share: undefined });
    const onShare = vi.fn();
    render(<ShareBar title="t" text="글" url={(s) => `https://13farcade.com/?utm_source=${s}`} kakao={{ title: 't' }} onShare={onShare} />);
    expect(screen.queryByTestId('share-bar-kakao')).toBeNull();
    fireEvent.click(screen.getByTestId('share-bar-sheet'));
    await waitFor(() => expect(onShare).toHaveBeenCalledWith('copy_link'));
    expect(writeText).toHaveBeenCalledWith('글\nhttps://13farcade.com/?utm_source=copy_link');
  });
  it('공유창을 닫으면 복사로 넘기지 않고, 세지도 않는다', async () => {
    const writeText = vi.fn();
    vi.stubGlobal('navigator', { ...window.navigator, clipboard: { writeText }, share: vi.fn(async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }); }) });
    const onShare = vi.fn();
    render(<ShareBar title="t" text="글" url={() => 'u'} onShare={onShare} />);
    fireEvent.click(screen.getByTestId('share-bar-sheet'));
    await waitFor(() => expect(navigator.share).toHaveBeenCalled());
    expect(writeText).not.toHaveBeenCalled();
    expect(onShare).not.toHaveBeenCalled();
  });
  it('카카오 피드 메시지 모양', () => {
    const m = kakaoFeed({ title: '제목', description: '설명', imageUrl: 'https://i', url: 'https://u' });
    expect(m).toMatchObject({ objectType: 'feed', content: { link: { mobileWebUrl: 'https://u', webUrl: 'https://u' }, imageWidth: 1200 }, buttons: [{ title: '나도 해 보기' }] });
  });
  it('스토리 카드 줄바꿈: 낱말 단위, 너무 긴 낱말만 자른다', () => {
    const ctx = { measureText: (t) => ({ width: [...t].length * 10 }) };
    expect(wrapText(ctx, '우리 투자 궁합 몇 퍼센트', 80)).toEqual(['우리 투자 궁합', '몇 퍼센트']);
    expect(wrapText(ctx, '가나다라마바사', 30)).toEqual(['가나다', '라마바', '사']);
    expect(wrapText(ctx, 'a\nb', 100)).toEqual(['a', 'b']);
  });
});

describe('화면', () => {
  it('타임머신: 결과 · 갈아타기 토글 · 순위에서 고르기 · 주소 저장', () => {
    window.history.replaceState(null, '', '/timemachine');
    render(<TimeMachineView data={DATA} tm={TM} query={{}} />);
    expect(screen.getByTestId('tm-final').textContent).toBe('1,052만 원');
    expect(screen.getByTestId('tm-vs-spy').textContent).toBe('S&P500보다 5.2%p 뒤처졌어요');
    expect(screen.getByTestId('tm-delay').textContent).toContain('45일 늦은 공시의 값은 15.6%p였어요');
    fireEvent.click(screen.getByTestId('tm-mode-instant'));
    expect(screen.getByTestId('tm-return').textContent).toBe('+20.8%');
    expect(window.location.search).toContain('mode=instant');
    fireEvent.click(screen.getByTestId('tm-mode-filed'));
    fireEvent.click(within(screen.getByTestId('tm-ranking')).getByText('캐시 우드'));
    expect(screen.getByTestId('tm-return').textContent).toBe('+52.0%');
    fireEvent.change(screen.getByTestId('tm-add'), { target: { value: 'warren-buffett' } });
    expect(within(screen.getByTestId('tm-team')).getAllByText('50%')).toHaveLength(2);
    fireEvent.click(screen.getByTestId('tm-seed-10000'));
    expect(screen.getByTestId('tm-final').textContent).toBe('1억 2,860만 원');
  });
  it('타임머신: 공유 주소로 열면 같은 조합, 데이터가 없으면 안내', () => {
    render(<TimeMachineView data={DATA} tm={TM} query={{ team: 'cathie-wood.1~nobody.1', range: '6m' }} />);
    expect(within(screen.getByTestId('tm-team')).getByText('캐시 우드')).toBeTruthy();
    expect(screen.getByTestId('tm-range-6m').getAttribute('aria-pressed')).toBe('true');
    cleanup();
    render(<TimeMachineView data={DATA} tm={{ status: 'unavailable' }} />);
    expect(screen.getByTestId('tm-unavailable')).toBeTruthy();
  });
  it('홈 게임 4개: 유형이 없으면 테스트로, 있으면 궁합으로', async () => {
    const { rerender } = render(<GamesDeck now={new Date('2026-12-25T00:00:00Z')} />);
    expect(screen.getByTestId('game-mbti').getAttribute('href')).toBe('/mbti/test');
    await waitFor(() => expect(screen.getByTestId('game-predict').textContent).toContain('D-42'));
    rerender(<GamesDeck savedMbti="FCVS" now={new Date('2027-03-01T00:00:00Z')} />);
    expect(screen.getByTestId('game-duo').getAttribute('href')).toBe('/duo');
    expect(screen.getByTestId('game-predict').textContent).toContain('GRADING');
  });
});

describe('운영', () => {
  it('주가 동기화가 타임머신을 만들고, SEC 동기화가 메일보다 먼저 예측 게임을 채점한다', () => {
    const prices = read('.github/workflows/sync-prices.yml');
    expect(prices).toContain('node scripts/sync_timemachine.js');
    expect(prices).toContain('public/data/timemachine.json');
    const sec = read('.github/workflows/sync-sec-13f.yml');
    expect(sec.indexOf('node scripts/run_predict.js')).toBeGreaterThan(0);
    expect(sec.indexOf('node scripts/run_predict.js')).toBeLessThan(sec.indexOf('node scripts/send_13f_alerts.js'));
  });
});
