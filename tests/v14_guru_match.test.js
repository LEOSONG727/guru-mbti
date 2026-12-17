// v14 내 종목으로 닮은 구루 찾기: 겹침 계산 · 후보 거장 고르기 · 공유 주소(종목 없음) · 공유 페이지
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import {
  MAX_PICKS,
  nextLevel,
  matchKey,
  userWeights,
  guruWeights,
  portfolioOverlap,
  matchPool,
  matchLevelLabel,
  matchGurus,
} from '../src/lib/guruMatch.js';
import { matchShareUrl, matchShareText, matchXIntentUrl, matchGuruMeta, matchOgImageUrl, isMatchGuruId } from '../src/lib/matchShare.js';
import { MATCH_OG_IDS } from '../src/lib/matchOgIds.js';
import { cleanUtm } from '../src/lib/attribution.js';
import { routeMeta } from '../src/lib/seo.js';
import { parseRoute } from '../src/lib/router.js';
import { analyticsRoute } from '../src/lib/analytics.js';
import { buildSeoPages } from '../scripts/lib/seo/render.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const h = (guruId, ticker, weight, extra = {}) => ({ guruId, ticker, weight, positionType: 'STOCK', ...extra });
const G = (id, extra = {}) => ({ id, nameKr: id, nameEn: id, firmName: `${id} firm`, category: 'guru', periodOfReport: '2026-09-30', quarter: '2026-Q3', ...extra });

const data = {
  status: 'ready',
  gurus: [
    G('buffett'),
    G('wood'),
    G('quant', { isBroad: true }),
    G('old', { isStale: true }),
    G('nps', { category: 'institution' }),
    G('empty'),
  ],
  holdingsByGuru: {
    buffett: [h('buffett', 'AAPL', 25), h('buffett', 'AXP', 15), h('buffett', 'KO', 10), h('buffett', 'BRK.B', 5)],
    wood: [h('wood', 'TSLA', 12), h('wood', 'PLTR', 6), h('wood', 'AAPL', 1), h('wood', 'TSLA', 3, { positionType: 'CALL' })],
    quant: [h('quant', 'AAPL', 40), h('quant', 'TSLA', 40)],
    old: [h('old', 'AAPL', 90)],
    nps: [h('nps', 'AAPL', 8), h('nps', 'NVDA', 7)],
    empty: [],
  },
  stocks: [],
  quarter: '2026-Q3',
};
data.gurusById = Object.fromEntries(data.gurus.map((g) => [g.id, g]));
const picks = (...ts) => ts.map((t) => (Array.isArray(t) ? { ticker: t[0], level: t[1] } : { ticker: t, level: 'mid' }));

describe('겹침 계산', () => {
  it('같은 회사의 다른 주식은 한 종목으로 본다', () => {
    expect(matchKey('goog')).toBe('GOOGL');
    expect(matchKey('BRK-A')).toBe('BRK.B');
    expect(matchKey('NVDA')).toBe('NVDA');
  });

  it('내 비중: 조금·보통·많이 = 1·2·3, 합계 100', () => {
    const m = userWeights(picks(['AAPL', 'high'], ['KO', 'low'], 'GOOG', 'GOOGL'));
    expect([...m.keys()]).toEqual(['AAPL', 'KO', 'GOOGL']);
    expect(m.get('AAPL')).toBeCloseTo(37.5);
    expect(m.get('GOOGL')).toBeCloseTo(50); // GOOG + GOOGL 합침 (2 + 2)
    expect([...m.values()].reduce((a, b) => a + b, 0)).toBeCloseTo(100);
    expect(nextLevel('mid')).toBe('high');
    expect(nextLevel('high')).toBe('low');
  });

  it('거장 비중은 주식 롱만 (콜·풋 제외)', () => {
    const m = guruWeights(data.holdingsByGuru.wood);
    expect(m.get('TSLA').weight).toBe(12);
  });

  it('겹침 = 종목마다 작은 비중의 합 (최대 100)', () => {
    const { score, overlap } = portfolioOverlap(userWeights(picks('AAPL', 'KO')), guruWeights(data.holdingsByGuru.buffett));
    expect(score).toBe(35); // min(50,25) + min(50,10)
    expect(overlap.map((o) => o.key)).toEqual(['AAPL', 'KO']);
    expect(matchLevelLabel(score)).toBe('많이 닮음');
    expect(matchLevelLabel(0)).toBe('안 겹침');
  });
});

describe('닮은 거장 고르기', () => {
  it('초대형 퀀트·오래된 공시는 빼고, 기관은 따로', () => {
    expect(matchPool(data.gurusById.quant)).toBeNull();
    expect(matchPool(data.gurusById.old)).toBeNull();
    expect(matchPool(data.gurusById.nps)).toBe('institution');
    const r = matchGurus(data, picks('AAPL', 'AXP', 'KO'));
    expect(r.gurus.map((x) => x.guru.id)).toEqual(['buffett', 'wood']);
    expect(r.gurus[0].heldCount).toBe(3);
    expect(r.institutions.map((x) => x.guru.id)).toEqual(['nps']);
    expect(r.eligibleCount).toBe(2); // 보유 종목이 있는 후보 거장만
  });

  it('아무도 안 들고 있는 종목은 따로 알려 준다', () => {
    const r = matchGurus(data, picks('TSLA', 'ZZZZ'));
    expect(r.gurus[0].guru.id).toBe('wood');
    expect(r.unmatched).toEqual(['ZZZZ']);
  });

  it('빈 입력·데이터 없음이면 빈 결과', () => {
    expect(matchGurus(data, []).gurus).toEqual([]);
    expect(matchGurus({ status: 'loading' }, picks('AAPL')).gurus).toEqual([]);
    expect(MAX_PICKS).toBe(10);
  });
});

describe('공유 (넣은 종목은 나가지 않는다)', () => {
  it('공유 주소에는 거장 id 와 utm 만', () => {
    const u = new URL(matchShareUrl('warren-buffett', 'x'));
    expect(u.pathname).toBe('/match/warren-buffett');
    expect(Object.fromEntries(u.searchParams)).toEqual({ utm_source: 'x', utm_medium: 'share', utm_campaign: 'guru_match', utm_content: 'warren-buffett' });
    for (const v of u.searchParams.values()) expect(cleanUtm(v)).toBe(v); // 기록 규칙을 통과하는 값
  });

  it('공유 글·X 글쓰기 주소에 종목 티커가 없다', () => {
    const text = matchShareText('워렌 버핏', 35.2);
    expect(text).toContain('워렌 버핏');
    expect(text).toContain('35%');
    const x = decodeURIComponent(matchXIntentUrl('warren-buffett', '워렌 버핏', 35.2));
    for (const t of ['AAPL', 'KO', 'AXP']) expect(x).not.toContain(t);
  });

  it('카드 이미지가 있는 거장만 전용 이미지, 나머지는 기본 이미지', () => {
    expect(MATCH_OG_IDS).toContain('warren-buffett');
    for (const id of MATCH_OG_IDS) {
      expect(isMatchGuruId(id)).toBe(true);
      expect(fs.existsSync(path.join(ROOT, 'public/og/match', `${id}.png`))).toBe(true);
    }
    expect(matchOgImageUrl('warren-buffett')).toBe('https://13farcade.com/og/match/warren-buffett.png?v=1');
    expect(matchOgImageUrl('no-such-guru')).toBe('https://13farcade.com/og-image.png');
  });
});

describe('공유 페이지 /match/<거장>', () => {
  it('메타: 거장별 제목·카드 이미지, 색인 안 함', () => {
    const g = { id: 'warren-buffett', nameKr: '워렌 버핏', firmName: 'Berkshire Hathaway' };
    const m = matchGuruMeta(g);
    expect(m.title).toContain('워렌 버핏');
    expect(m.description).toContain('워렌 버핏(Berkshire Hathaway)과');
    expect(m.index).toBe(false);
    expect(routeMeta(parseRoute('/match'), data)).toMatchObject({ path: '/match', index: true });
    expect(routeMeta(parseRoute('/match/buffett'), data)).toMatchObject({ path: '/match/buffett', index: false });
    expect(routeMeta(parseRoute('/match/nobody'), data)).toMatchObject({ path: null, index: false });
    expect(analyticsRoute(parseRoute('/match/buffett'))).toBe('/match/[id]');
    expect(analyticsRoute(parseRoute('/match'))).toBe('/match');
  });

  it('빌드: match.html + 거장마다 match/<id>.html (sitemap 에는 /match 만)', () => {
    const template = read('index.html');
    const { files, urls } = buildSeoPages(data, template, { siteUrl: 'https://13farcade.com' });
    const names = files.map((f) => f.file);
    expect(names).toEqual(expect.arrayContaining(['match.html', 'match/buffett.html', 'match/wood.html']));
    expect(urls.filter((u) => u.path.startsWith('/match')).map((u) => u.path)).toEqual(['/match']);
    const html = files.find((f) => f.file === 'match/buffett.html').html;
    expect(html).toContain('noindex');
    expect(html).toContain('href="/match"');
  });

  it('vercel.json: /match/<id> 은 미리 만든 HTML 로 (앱 대체 규칙보다 먼저)', () => {
    const rw = JSON.parse(read('vercel.json')).rewrites;
    const i = rw.findIndex((r) => r.source === '/match/:id([a-z0-9][a-z0-9-]*)');
    expect(rw[i].destination).toBe('/match/:id.html');
    expect(i).toBeLessThan(rw.length - 1);
  });
});
