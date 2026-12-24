// @vitest-environment jsdom
// v25 화면 안정성: 지금 시즌 따라가기 · 못 보낸 예측 다시 보내기 · 배포 뒤 옛 화면 복구 · 개인정보 변경 예고
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { FIRST_SEASON } from '../src/data/predictSeasons.js';
import { SEASONS_QUERY, fallbackSeason, loadSeasons, loadStaticSeasons, readPlayer, savePlayer } from '../src/lib/predictApi.js';
import { mapSeasonRow, predictBadge } from '../src/lib/predict.js';
import { claimReload, isStaleChunkError } from '../src/lib/staleChunk.js';
import { PRIVACY_NOTICES, privacyTimeline } from '../src/lib/site.js';
import { ErrorBoundary } from '../src/components/ErrorBoundary.jsx';
import { PredictView } from '../src/components/PredictView.jsx';
import { PrivacyPage } from '../src/components/InfoPages.jsx';
import { buildSeoPages, privacyStaticHtml } from '../scripts/lib/seo/render.js';

const EMPTY = { status: 'ready', gurus: [], allGurus: [], gurusById: {}, holdingsByGuru: {}, stocks: [], quarter: null };
const row = (over = {}) => ({ id: '2026Q4', period: '2026-12-31', questions: FIRST_SEASON.questions, tiebreak: FIRST_SEASON.tiebreak, opens_at: FIRST_SEASON.opensAt, closes_at: FIRST_SEASON.closesAt, status: 'open', answers: null, tiebreak_answer: null, ...over });
const Q1 = row({ id: '2027Q1', period: '2027-03-31', opens_at: '2027-02-24T00:00:00Z', closes_at: '2027-05-07T14:59:59Z' });
const PICKS = Object.fromEntries(FIRST_SEASON.questions.map((q) => [q.id, q.choices[0].key]));

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('예측 게임: 다음 시즌에도 화면이 따라간다', () => {
  const file = (rows) => async () => ({ ok: true, json: async () => rows });
  it('배포 때 저장한 시즌을 읽고, 없거나 깨졌으면 빈 목록', async () => {
    expect((await loadStaticSeasons(file([Q1, row({ status: 'graded' })]))).map((s) => s.id)).toEqual(['2027Q1', '2026Q4']);
    expect(await loadStaticSeasons(async () => ({ ok: false }))).toEqual([]);
    expect(await loadStaticSeasons(file({ no: 1 }))).toEqual([]);
    expect(SEASONS_QUERY).toMatch(/^predict_seasons\?select=id,period,questions,[a-z_,]+&order=period\.desc&limit=4$/);
  });
  it('서버를 못 읽으면 첫 시즌이 아니라 저장해 둔 지금 시즌을 쓴다', async () => {
    const broken = { from: () => ({ select: () => ({ order: () => ({ limit: async () => ({ data: null, error: { message: 'down' } }) }) }) }) };
    expect(await loadSeasons(broken, { fetchImpl: file([Q1]) })).toMatchObject({ online: false, seasons: [{ id: '2027Q1' }] });
    expect((await loadSeasons(broken, { fetchImpl: file([]) })).seasons[0].id).toBe('2026Q4');
  });
  it('서버가 대답하지 않아도 끝없이 기다리지 않는다', async () => {
    vi.useFakeTimers();
    try {
      const silent = { from: () => ({ select: () => ({ order: () => ({ limit: () => new Promise(() => {}) }) }) }) };
      const p = loadSeasons(silent, { fetchImpl: file([Q1]) });
      await vi.advanceTimersByTimeAsync(8100);
      expect((await p).seasons[0].id).toBe('2027Q1');
    } finally {
      vi.useRealTimers();
    }
  });
  it('홈 배지: 마감 60일 전부터 D-day, 마감 뒤 채점 중, 채점되면 결과, 다음 시즌이면 다시 D-day', () => {
    const at = (d) => new Date(`${d}T00:00:00Z`);
    expect(predictBadge(fallbackSeason(), at('2027-01-06'))).toBe('D-30');
    expect(predictBadge(fallbackSeason(), at('2027-02-10'))).toBe('GRADING');
    expect(predictBadge(mapSeasonRow(row({ status: 'graded' })), at('2027-02-25'))).toBe('RESULT');
    expect(predictBadge(mapSeasonRow(Q1), at('2027-02-26'))).toBe('PREDICT');
    expect(predictBadge(mapSeasonRow(Q1), at('2027-04-07'))).toBe('D-30');
  });
  it('검색용 페이지도 지금 시즌 문제를 보여 준다', () => {
    const template = readFileSync(path.resolve(import.meta.dirname, '../index.html'), 'utf8');
    const page = (season, now) => buildSeoPages(EMPTY, template, { siteUrl: 'https://13farcade.com', season, now: new Date(now) }).files.find((f) => f.file === 'predict.html').html;
    expect(page(mapSeasonRow(Q1), '2027-03-01T00:00:00Z')).toContain('2027년 1분기 문제');
    const locked = page(null, '2027-02-10T00:00:00Z');
    expect(locked).toContain('2026년 4분기 문제');
    expect(locked).toContain('참여가 마감됐고');
  });
  it('서버가 쉴 때 낸 답은 다시 열면 자동으로 보내고, 그 전에는 받았다고 말하지 않는다', async () => {
    savePlayer({ ...readPlayer(), entries: { '2026Q4': { picks: PICKS, tiebreak: 3000, at: '2026-12-24T00:00:00Z', synced: false } } });
    const sent = [];
    let online = false;
    const client = {
      from: () => ({ select: () => ({ order: () => ({ limit: async () => ({ data: [row()], error: null }) }) }) }),
      rpc: async (fn, args) => {
        if (fn !== 'predict_submit') return { data: null, error: { message: 'x' } };
        sent.push(args);
        return online ? { data: { status: 'ok', participants: 1 }, error: null } : { data: null, error: { message: 'down' } };
      },
    };
    const now = new Date('2026-12-25T00:00:00Z');
    render(<PredictView data={EMPTY} client={client} now={now} />);
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(screen.getByTestId('predict-done').textContent).toContain('이 브라우저에 저장했어요');
    cleanup();
    online = true;
    render(<PredictView data={EMPTY} client={client} now={now} />);
    await waitFor(() => expect(screen.getByTestId('predict-done').textContent).toContain('예측을 받았어요'));
    expect(sent).toHaveLength(2);
    expect(sent[1]).toMatchObject({ p_season: '2026Q4', p_picks: PICKS, p_tiebreak: 3000 });
    expect(readPlayer().entries['2026Q4'].synced).toBe(true);
    cleanup();
    render(<PredictView data={EMPTY} client={client} now={now} />);
    await screen.findByTestId('predict-done');
    expect(sent).toHaveLength(2);
  });
});

describe('배포 뒤 옛 화면 복구', () => {
  it('파일을 못 찾는 오류만 골라낸다 (브라우저마다 말이 다르다)', () => {
    for (const m of ['Failed to fetch dynamically imported module: https://13farcade.com/assets/DuoView-x.js', 'Importing a module script failed.', 'error loading dynamically imported module: /a.js']) expect(isStaleChunkError(new TypeError(m))).toBe(true);
    expect(isStaleChunkError(new TypeError("Cannot read properties of undefined (reading 'map')"))).toBe(false);
  });
  it('1분에 한 번만 새로고침한다. 저장소를 못 쓰면 하지 않는다', () => {
    const s = window.sessionStorage;
    expect(claimReload({ storage: s, now: 1e12 })).toBe(true);
    expect(claimReload({ storage: s, now: 1e12 + 5000 })).toBe(false);
    expect(claimReload({ storage: s, now: 1e12 + 61000 })).toBe(true);
    expect(claimReload({ storage: { getItem: () => { throw new Error('차단'); } } })).toBe(false);
  });
  it('오류 화면이 스스로 한 번 새로고침하고, 다른 오류에는 안내만 보여 준다', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const reload = vi.spyOn(ErrorBoundary.prototype, 'componentDidCatch');
    const Boom = ({ message }) => {
      throw new TypeError(message);
    };
    const calls = [];
    class Probe extends ErrorBoundary {
      handleReload = () => calls.push(1);
    }
    render(<Probe><Boom message="Failed to fetch dynamically imported module: /assets/x.js" /></Probe>);
    expect(calls).toHaveLength(1);
    cleanup();
    render(<Probe><Boom message="Failed to fetch dynamically imported module: /assets/x.js" /></Probe>);
    expect(calls).toHaveLength(1); // 곧바로 또 실패하면 되풀이하지 않는다
    expect(screen.getByRole('alert').textContent).toContain('새로고침');
    cleanup();
    window.sessionStorage.clear();
    render(<Probe><Boom message="x is not a function" /></Probe>);
    expect(calls).toHaveLength(1);
    expect(reload).toHaveBeenCalled();
  });
});

describe('개인정보처리방침 변경 예고', () => {
  const at = (d) => new Date(`${d}T03:00:00Z`);
  it('모든 변경은 시행 7일 전에 알린다', () => {
    for (const n of PRIVACY_NOTICES) expect((new Date(n.effectiveOn) - new Date(n.postedOn)) / 86400000).toBeGreaterThanOrEqual(7);
  });
  it('날짜가 지나면 예고가 적용된 변경으로 바뀌고 시행일이 따라간다', () => {
    expect(privacyTimeline(at('2026-12-25'))).toMatchObject({ effectiveDate: '2026년 12월 15일', notices: [{ upcoming: true }, { upcoming: true }] });
    const mid = privacyTimeline(at('2026-12-31'));
    expect(mid.effectiveDate).toBe('2026년 12월 31일');
    expect(mid.notices.map((n) => n.title)).toEqual(['변경 예고: 2027년 1월 2일부터', '2026년 12월 31일부터 적용된 변경']);
    expect(privacyTimeline(at('2027-03-01'))).toMatchObject({ effectiveDate: '2027년 1월 2일', notices: [{ upcoming: false }, { upcoming: false }] });
    // 한국 자정 기준
    expect(privacyTimeline(new Date('2026-12-30T15:00:00Z')).effectiveDate).toBe('2026년 12월 31일');
  });
  it('화면과 검색용 페이지가 같은 날짜·내용을 보여 준다', () => {
    const now = at('2027-01-05');
    render(<PrivacyPage now={now} />);
    const html = privacyStaticHtml(now);
    for (const text of [document.body.textContent, html]) {
      expect(text).toContain('2027년 1월 2일부터 적용된 변경');
      expect(text).not.toContain('변경 예고');
      expect(text).toContain('예측 게임의 참가 기록');
    }
  });
});
