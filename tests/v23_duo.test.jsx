// @vitest-environment jsdom
// v23 투자 MBTI 궁합: 점수 · 주소 · 공유 · 초대장에서 결과까지
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import {
  TYPE_CODES, allDuoPairs, buildDuo, duoCommonStocks, duoInviteUrl, duoMeta, duoResultUrl, duoScore, duoSlug, parseDuoSlug, rankedMatches,
  rememberInvite, takeInvite, DUO_INVITE_KEY,
} from '../src/lib/duo.js';
import { cleanUtm } from '../src/lib/attribution.js';
import { routeMeta } from '../src/lib/seo.js';
import { parseRoute } from '../src/lib/router.js';
import { analyticsRoute } from '../src/lib/analytics.js';
import { finalizeDataset } from '../src/lib/datasetCore.js';
import { mapGuruRow, mapHoldingRow } from '../src/lib/consensus.js';
import { buildSeoPages, buildSitemap } from '../scripts/lib/seo/render.js';
import { DuoView } from '../src/components/DuoView.jsx';
import App from '../src/App.jsx';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://13farcade.com';
const LOADING = { status: 'loading' };

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404, json: async () => ({}) })));
  window.scrollTo = () => {};
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('궁합 점수', () => {
  it('순서를 바꿔도 같은 점수이고, 136쌍 모두 31~99점 안이다', () => {
    const pairs = allDuoPairs();
    expect(pairs).toHaveLength(136);
    for (const [a, b] of pairs) {
      expect(duoScore(a, b)).toBe(duoScore(b, a));
      expect(duoScore(a, b)).toBeGreaterThanOrEqual(31);
      expect(duoScore(a, b)).toBeLessThanOrEqual(99);
    }
    expect(duoScore('FCVS', 'MCVS')).toBe(99); // 시장 보는 눈만 다름
    expect(duoScore('FCVS', 'FTGA')).toBe(31); // 시장 보는 눈만 같음
  });

  it('잘 맞는 점은 점수를 많이 준 축, 부딪히는 순간은 많이 깎인 축에서 나온다', () => {
    const d = buildDuo('FCVS', 'FTGS');
    expect(d.axes.map((x) => x.same)).toEqual([true, false, false, true]);
    expect(d.bad.map((x) => x.axis)).toEqual(['흐름에 대한 태도', '좋은 주식의 기준']);
    expect(d.good.map((x) => x.axis)).toEqual(['포트폴리오 모양', '시장을 보는 눈']);
    for (const [a, b] of allDuoPairs()) {
      const x = buildDuo(a, b);
      expect(x.good).toHaveLength(2);
      expect(x.bad).toHaveLength(2);
      expect(x.a.duty).not.toBe(x.b.duty);
    }
  });

  it('유형마다 가장 잘 맞는 상대가 하나씩 있다', () => {
    for (const c of TYPE_CODES) {
      const r = rankedMatches(c);
      expect(r).toHaveLength(16);
      expect(r[0].score).toBe(99);
      expect(r[15].score).toBe(31);
    }
  });
});

describe('주소 · 공유', () => {
  it('유형 코드만 받아들이고 순서를 고정한다', () => {
    expect(parseDuoSlug('ftgs-fcvs')).toEqual({ a: 'FTGS', b: 'FCVS' });
    expect(parseDuoSlug('FCVS')).toEqual({ a: 'FCVS', b: null });
    for (const bad of ['', 'x', 'FCVS-', 'FCVS-XXXX', 'FCVS-FTGS-MCVS', null]) expect(parseDuoSlug(bad)).toBeNull();
    expect(duoSlug('FTGS', 'FCVS')).toBe('FCVS-FTGS');
    expect(duoSlug('FCVS', 'FTGS')).toBe('FCVS-FTGS');
  });

  it('공유 주소의 utm 은 사이트가 받아 주는 값만 쓴다', () => {
    for (const s of ['kakao', 'x', 'share_sheet', 'copy_link']) {
      for (const u of [duoInviteUrl('FCVS', s), duoResultUrl('FTGS', 'FCVS', s)]) {
        const url = new URL(u);
        for (const v of url.searchParams.values()) expect(cleanUtm(v)).toBe(v);
        expect(url.searchParams.get('utm_source')).toBe(s);
      }
    }
    expect(new URL(duoResultUrl('FTGS', 'FCVS')).pathname).toBe('/duo/FCVS-FTGS');
  });

  it('메타: /duo 만 색인하고, 초대장·결과는 전용 카드 이미지를 쓴다', () => {
    expect(routeMeta(parseRoute('/duo'), LOADING)).toMatchObject({ path: '/duo', index: true });
    const m = routeMeta(parseRoute('/duo/ftgs-fcvs'), LOADING);
    expect(m).toMatchObject({ path: '/duo/FCVS-FTGS', index: false });
    expect(m.title).toContain('45%');
    expect(m.image).toContain('/og/duo/FCVS-FTGS.png');
    expect(routeMeta(parseRoute('/duo/FCVS'), LOADING).image).toContain('/og/duo/FCVS.png');
    expect(routeMeta(parseRoute('/duo/nope'), LOADING)).toMatchObject({ path: null, index: false });
    expect(analyticsRoute(parseRoute('/duo/FCVS-FTGS'))).toBe('/duo/[pair]');
    expect(analyticsRoute(parseRoute('/duo/FCVS'))).toBe('/duo/[type]');
  });

  it('카드 이미지 155장이 모두 있고, 빌드가 152쪽을 만들되 사이트맵에는 넣지 않는다', () => {
    for (const [a, b] of allDuoPairs()) expect(fs.existsSync(path.join(root, 'public/og/duo', `${duoSlug(a, b)}.png`)), duoSlug(a, b)).toBe(true);
    for (const c of TYPE_CODES) expect(fs.existsSync(path.join(root, 'public/og/duo', `${c}.png`))).toBe(true);
    for (const f of ['duo', 'predict', 'timemachine']) expect(fs.existsSync(path.join(root, 'public/og', `${f}.png`))).toBe(true);
    const EMPTY = { status: 'ready', gurus: [], gurusById: {}, holdingsByGuru: {}, stocks: [], quarter: null };
    const { files, urls } = buildSeoPages(EMPTY, fs.readFileSync(path.join(root, 'index.html'), 'utf8'), { siteUrl: SITE });
    expect(files.filter((f) => f.file.startsWith('duo/'))).toHaveLength(152);
    const pair = files.find((f) => f.file === 'duo/FCVS-FTGS.html').html;
    expect(pair).toContain('noindex,follow');
    expect(pair).toContain(`<meta property="og:url" content="${SITE}/duo/FCVS-FTGS" />`);
    expect(pair).toContain('투자 궁합 45%');
    const sitemap = buildSitemap(urls, SITE);
    expect(sitemap).toContain(`${SITE}/duo</loc>`);
    expect(sitemap).not.toContain('/duo/');
  });

  it('vercel.json 이 궁합 주소를 미리 만든 파일로 보낸다', () => {
    const { rewrites } = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
    const rule = rewrites.find((r) => r.destination === '/duo/:slug.html');
    const re = new RegExp(`^/duo/${rule.source.match(/:slug\((.*)\)$/)[1]}$`);
    expect(re.test('/duo/FCVS')).toBe(true);
    expect(re.test('/duo/FCVS-FTGS')).toBe(true);
    expect(re.test('/duo/abc')).toBe(false);
  });
});

describe('두 유형 거장이 함께 담은 종목', () => {
  const g = (id, mbti, extra = {}) => ({ id, name_en: id, name_kr: id, category: 'guru', mbti_type: mbti, period_of_report: '2026-09-30', ...extra });
  const h = (guru_id, ticker, weight) => ({ guru_id, ticker, company_name: ticker, weight, value_usd: 1, shares_held: 1, change_code: 'HOLD', position_type: 'STOCK', period_of_report: '2026-09-30', source: 'sec' });
  const data = finalizeDataset(
    {
      gurus: [g('warren-buffett', 'FCVS'), g('cathie-wood', 'FTGS'), g('other', 'FTGS')].map(mapGuruRow),
      holdings: [h('warren-buffett', 'AAPL', 25), h('warren-buffett', 'GOOG', 3), h('warren-buffett', 'GOOGL', 9), h('warren-buffett', 'KO', 11), h('cathie-wood', 'AAPL', 0.2), h('cathie-wood', 'GOOGL', 4), h('other', 'KO', 2)].map(mapHoldingRow),
    },
    'live',
  );
  it('같은 회사 주식은 합치고, 아주 작은 겹침은 뺀다', () => {
    const r = duoCommonStocks(data, 'FCVS', 'FTGS', 5);
    expect(r.map((x) => x.ticker)).toEqual(['GOOGL', 'KO']); // AAPL 0.2% 는 제외
    expect(r[0]).toMatchObject({ nameKr: '알파벳', a: { guruId: 'warren-buffett', weight: 12 }, b: { guruId: 'cathie-wood', weight: 4 } });
    expect(duoCommonStocks(LOADING, 'FCVS', 'FTGS')).toEqual([]);
  });
});

describe('초대 기억', () => {
  it('한 번 꺼내면 지워지고, 7일이 지나면 쓰지 않는다', () => {
    expect(rememberInvite('fcvs', window.localStorage, 1000)).toBe(true);
    expect(takeInvite(window.localStorage, 2000)).toBe('FCVS');
    expect(takeInvite(window.localStorage, 2000)).toBeNull();
    rememberInvite('FCVS', window.localStorage, 0);
    expect(takeInvite(window.localStorage, 8 * 86400000)).toBeNull();
    window.localStorage.setItem(DUO_INVITE_KEY, '{broken');
    expect(takeInvite(window.localStorage)).toBeNull();
    expect(rememberInvite('nope', window.localStorage)).toBe(false);
  });
});

describe('화면', () => {
  it('초대장을 열고 12문항을 마치면 궁합 결과로 간다', async () => {
    window.history.replaceState(null, '', '/duo/FCVS?utm_source=kakao');
    render(<App />);
    fireEvent.click(await screen.findByTestId('duo-start', {}, { timeout: 8000 }));
    expect(await screen.findByTestId('test-invited', {}, { timeout: 8000 })).toBeTruthy();
    for (let i = 1; i <= 12; i += 1) {
      await waitFor(() => expect(screen.getByText(`STAGE ${i}`)).toBeTruthy());
      fireEvent.click(document.querySelectorAll('main button[aria-pressed]')[1]); // 모두 B → FCVA
    }
    expect(await screen.findByTestId('duo-result', {}, { timeout: 8000 })).toBeTruthy();
    expect(window.location.pathname).toBe('/duo/FCVS-FCVA');
    expect(screen.getByTestId('duo-score').textContent).toBe('74%');
    expect(screen.getByText('나')).toBeTruthy();
    expect(screen.getByText('친구')).toBeTruthy();
  }, 30000);

  it('이미 유형이 있는 사람은 초대장에서 바로 궁합을 본다', () => {
    window.history.replaceState(null, '', '/duo/FCVS');
    render(<DuoView slug="FCVS" data={LOADING} savedCode="MCVS" />);
    fireEvent.click(screen.getByTestId('duo-open-result'));
    expect(window.location.pathname).toBe('/duo/FCVS-MCVS');
  });

  it('유형을 모르는 방문자에게는 공유 버튼 대신 테스트를 권한다', () => {
    render(<DuoView slug="FCVS-FTGS" data={LOADING} />);
    expect(screen.getByTestId('duo-visitor-cta')).toBeTruthy();
    expect(screen.queryByTestId('duo-share')).toBeNull();
  });

  it('뒤집힌 주소는 대표 주소로 바꾼다 (utm 유지)', () => {
    window.history.replaceState(null, '', '/duo/FTGS-FCVS?utm_source=x');
    render(<DuoView slug="FTGS-FCVS" data={LOADING} savedCode="FCVS" />);
    expect(window.location.pathname + window.location.search).toBe('/duo/FCVS-FTGS?utm_source=x');
  });

  it('공유창이 없는 브라우저에서는 링크를 복사하고, 글에 주소가 들어간다', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { ...window.navigator, clipboard: { writeText }, share: undefined });
    render(<DuoView slug="FCVS-FTGS" data={LOADING} savedCode="FCVS" />);
    fireEvent.click(screen.getByTestId('duo-share-sheet'));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    expect(writeText.mock.calls[0][0]).toContain('투자 궁합 45%');
    expect(writeText.mock.calls[0][0]).toContain('https://13farcade.com/duo/FCVS-FTGS?utm_source=copy_link');
  });
});

it('duoMeta: 데이터 없이도 모든 쌍의 제목이 만들어진다', () => {
  const titles = new Set(allDuoPairs().map(([a, b]) => duoMeta(duoSlug(a, b)).title));
  expect(titles.size).toBe(136);
});
