// @vitest-environment jsdom
// v17 SEO 프리렌더 · 종목 인덱스 압축 · 메타/한글 사전 검증
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { datasetFromPayload } from '../scripts/prerender_seo.js';
import { buildSeoPages, buildRss, pickStockPages, pickRelatedStocks, STOCK_MIN_HOLDERS } from '../scripts/lib/seo/render.js';
import { stockMeta } from '../src/lib/seo.js';
import { getStockMeta } from '../src/data/koreanStockMeta.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const SITE = 'https://13farcade.com';
const template = read('index.html');
const payload = JSON.parse(read('tests/fixtures/seo/snapshot.json'));

function rootPlainText(html) {
  const m = html.match(/<div id="root">([\s\S]*?)<\/div>/);
  const inner = m ? m[1] : '';
  return inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

describe('v17 index.html 머리말 정리', () => {
  it('twitter:site 와 max-image-preview:large 가 포함되고 가짜 ca-pub-0000 예시는 제거된다', () => {
    expect(template).toContain('<meta name="twitter:site" content="@13FArcade" />');
    expect(template).toContain('<meta name="robots" content="max-image-preview:large" />');
    expect(template).not.toContain('ca-pub-0000000000000000');
  });
});

describe('v17 정적 프리렌더 본문 품질 (1,000자+)', () => {
  const prices = {
    updatedAt: '2026-12-18T15:56:21.324Z',
    benchmarks: { SPY: { p: 723.6, p1y: 691.97, r1y: 4.6, d1: 0.95 } },
    prices: {
      AAPL: { p: 200, p1y: 180, r1y: 11.1, d1: 0.5 },
      NVDA: { p: 100, p1y: 130, r1y: -23.1, d1: -0.9 },
      KO: { p: 60, p1y: 55, r1y: 9.1, d1: 0.2 },
    },
  };

  it('/guide, /about, /privacy, /radar, /ranking 정적 본문이 각 1,000자 이상이다 (데이터 유무 모두)', () => {
    const empty = { status: 'ready', gurus: [], allGurus: [], gurusById: {}, holdingsByGuru: {}, stocks: [], quarter: null };
    const emptyOut = Object.fromEntries(buildSeoPages(empty, template, { siteUrl: SITE }).files.map((f) => [f.file, f.html]));

    const { data, lastmod } = datasetFromPayload(payload);
    // 할인주 생성용 reportedPrice 보강
    for (const h of data.holdingsByGuru['warren-buffett'] || []) {
      if (h.ticker === 'AAPL') h.reportedPrice = 240;
      if (h.ticker === 'NVDA') h.reportedPrice = 120;
    }
    const richOut = Object.fromEntries(buildSeoPages(data, template, { siteUrl: SITE, lastmod, prices }).files.map((f) => [f.file, f.html]));

    for (const key of ['guide', 'about', 'privacy', 'radar', 'ranking']) {
      expect(rootPlainText(emptyOut[`${key}.html`]).length, `empty ${key}`).toBeGreaterThanOrEqual(1000);
      expect(rootPlainText(richOut[`${key}.html`]).length, `rich ${key}`).toBeGreaterThanOrEqual(1000);
    }

    expect(richOut['guide.html']).toContain('250만 원');
    expect(richOut['guide.html']).toContain('15%');
    expect(richOut['guide.html']).toContain('ETF');
    expect(richOut['guide.html']).toContain('면책 조항');

    expect(richOut['privacy.html']).toContain('DART');
    expect(richOut['privacy.html']).toContain('https://adssettings.google.com');
    expect(richOut['privacy.html']).toContain('https://policies.google.com/technologies/ads');
    expect(richOut['privacy.html']).toContain('https://www.aboutads.info/choices/');
    expect(richOut['privacy.html']).toContain('표시되는 경우');

    expect(richOut['about.html']).toContain('기관 선정 기준');
    expect(richOut['about.html']).toContain('주간 자동 동기화');
    expect(richOut['about.html']).toContain('면책 조항');

    expect(richOut['radar.html']).toContain('12월 18일 장중 기준');
    expect(richOut['radar.html']).toContain('할인 미국주식');
    expect(richOut['ranking.html']).toContain('운용 규모(AUM)');
    expect(richOut['ranking.html']).toContain('상위 5종목');
  });

  it('/feed, /styles, /mbti, /match, /quiz 도 실질적인 정적 본문과 내부 링크를 제공한다', () => {
    const { data, lastmod } = datasetFromPayload(payload);
    const byFile = Object.fromEntries(buildSeoPages(data, template, { siteUrl: SITE, lastmod }).files.map((f) => [f.file, f.html]));
    for (const key of ['feed', 'styles', 'mbti', 'match', 'quiz']) {
      const text = rootPlainText(byFile[`${key}.html`]);
      expect(text.length, key).toBeGreaterThan(150);
    }
    expect(byFile['styles.html']).toContain('/mbti/FCVS');
    expect(byFile['mbti.html']).toContain('/mbti/test');
    expect(byFile['match.html']).toContain('/match/warren-buffett');
    expect(byFile['quiz.html']).toContain('/themes');
  });

  it('WebSite JSON-LD 에서 Disallow: /search 와 충돌하는 SearchAction 을 제거한다', () => {
    const { data, lastmod } = datasetFromPayload(payload);
    const byFile = Object.fromEntries(buildSeoPages(data, template, { siteUrl: SITE, lastmod }).files.map((f) => [f.file, f.html]));
    expect(byFile['index.html']).toContain('"@type":"WebSite"');
    expect(byFile['index.html']).not.toContain('SearchAction');
  });
});

describe('v17 종목 인덱스 압축 · 관련 종목 개인화 · 메타 문구 · RSS · 한글 사전', () => {
  it('STOCK_MIN_HOLDERS 는 5이며 한글 사전이 있어도 5곳 미만 종목은 제외한다', () => {
    expect(STOCK_MIN_HOLDERS).toBe(5);
    const picked = pickStockPages([
      { ticker: 'KO', nameKr: '코카콜라', holderCount: 4 },
      { ticker: 'AAPL', nameKr: '애플', holderCount: 5 },
      { ticker: 'MSFT', nameKr: null, holderCount: 6 },
      { ticker: 'N07059210', nameKr: null, holderCount: 10 },
    ]);
    expect(picked.map((s) => s.ticker)).toEqual(['MSFT', 'AAPL']);
  });

  it('stockMeta 설명문은 현재 보유 수와 이번 분기 변동을 분리해 모순을 없앤다', () => {
    const meta = stockMeta(
      {
        ticker: 'TEST',
        nameKr: '테스트',
        holders: [{ guruId: 'warren-buffett', weight: 5 }],
        newCount: 0,
        addCount: 0,
        reduceCount: 2,
        exitCount: 1,
      },
      { 'warren-buffett': { id: 'warren-buffett', nameKr: '워렌 버핏' } },
      { quarter: '2026-Q3' },
    );
    expect(meta.description).toContain('현재 보유 1곳');
    expect(meta.description).toContain('이번 분기 변동(축소 2·청산 1)');
  });

  it('pickRelatedStocks 는 동일 섹터·동시 보유 종목을 우선 추천한다', () => {
    const stockPages = [
      { ticker: 'AAA', sector: '에너지', holderCount: 10, holders: [{ guruId: 'g1', weight: 5 }, { guruId: 'g2', weight: 3 }] },
      { ticker: 'BBB', sector: '에너지', holderCount: 6, holders: [{ guruId: 'g1', weight: 4 }, { guruId: 'g2', weight: 2 }] },
      { ticker: 'CCC', sector: '금융', holderCount: 30, holders: [{ guruId: 'g9', weight: 9 }] },
      { ticker: 'DDD', sector: '에너지', holderCount: 5, holders: [{ guruId: 'g8', weight: 1 }] },
    ];
    const rel = pickRelatedStocks(stockPages[0], stockPages, stockPages.slice().sort((a, b) => b.holderCount - a.holderCount), 3);
    expect(rel.map((s) => s.ticker)).toEqual(['BBB', 'DDD', 'CCC']);
  });

  it('RSS 는 isStale 구루를 뒤로 내리고 최신 레이더 브리핑을 상단에 둔다', () => {
    const { data, lastmod } = datasetFromPayload(payload);
    data.gurusById['warren-buffett'].isStale = true;
    data.gurusById['warren-buffett'].filingDate = '2026-12-17';
    data.gurusById['cathie-wood'].filingDate = '2026-11-16';
    const { rssItems } = buildSeoPages(data, template, {
      siteUrl: SITE,
      lastmod,
      prices: { updatedAt: '2026-12-18T12:00:00Z', prices: {} },
    });
    const feed = rssItems.filter((r) => !r.path.startsWith('/read/')); // v28 읽을거리는 올린 날짜 순서대로 끼어든다
    expect(feed[0].path).toBe('/radar');
    expect(feed[0].title).toContain('13F 아케이드 레이더 브리핑');
    expect(rssItems.at(-1).path).toBe('/guru/warren-buffett');
    const xml = buildRss(rssItems, SITE, { buildDate: '2026-12-18T12:00:00Z' });
    expect(xml).toContain('13F 아케이드 레이더 브리핑');
  });

  it('한글 종목 사전에 보유 구루 상위 미번역 주요 종목이 추가되었다', () => {
    for (const ticker of ['CBRS', 'VRT', 'ALAB', 'SNDK', 'FIX', 'SUNB', 'KVUE', 'LITE', 'BNY', 'MRSH', 'P', 'SGI', 'MDLN', 'RDDT']) {
      expect(getStockMeta(ticker)?.nameKr, ticker).toBeTruthy();
    }
  });
});
