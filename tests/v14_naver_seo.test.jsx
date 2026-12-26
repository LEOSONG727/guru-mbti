// @vitest-environment jsdom
// v14 네이버·구글 검색 노출: 검색어에 맞춘 제목 · Yeti robots · RSS · 날짜별 sitemap · 로딩 중 제목 유지
import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderHook } from '@testing-library/react';
import { datasetFromPayload } from '../scripts/prerender_seo.js';
import { REVISED, buildSeoPages, buildSitemap, buildRobots, buildRss, rssDate } from '../scripts/lib/seo/render.js';
import { seoTitle, searchName, searchAliases, nameWithAliases, fmtWeight, featuredHolders, staticPageMeta, routeMeta, STATIC_PAGES } from '../src/lib/seo.js';
import { parseRoute } from '../src/lib/router.js';
import { useDocumentMeta } from '../src/lib/useDocumentMeta.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const SITE = 'https://13farcade.com';
const payload = JSON.parse(read('tests/fixtures/seo/snapshot.json'));
const template = read('index.html');
const titleOf = (html) => html.match(/<title>([\s\S]*?)<\/title>/)[1];

function build(mutate, opts = {}) {
  const { data, lastmod } = datasetFromPayload(payload);
  if (mutate) mutate(data);
  const out = buildSeoPages(data, template, { siteUrl: SITE, lastmod, ...opts });
  return { data, lastmod, ...out, byFile: Object.fromEntries(out.files.map((f) => [f.file, f.html])) };
}

describe('제목 도우미', () => {
  it('seoTitle: 검색어 · 공시 분기 · 사이트 이름 순서', () => {
    expect(seoTitle('워런 버핏 포트폴리오', '2026년 3분기')).toBe('워런 버핏 포트폴리오 (2026년 3분기 13F) | 13F ARCADE');
    expect(seoTitle('투자 MBTI')).toBe('투자 MBTI | 13F ARCADE');
  });
  it('검색 표기: 워런 버핏 · 칼 아이칸 · 세스 클라만 (DB 표기는 별칭으로)', () => {
    expect(searchName({ id: 'warren-buffett', nameKr: '워렌 버핏' })).toBe('워런 버핏');
    expect(searchName({ id: 'carl-icahn', nameKr: '카를 아이칸' })).toBe('칼 아이칸');
    expect(searchName({ id: 'seth-klarman', nameKr: '세스 클라르만' })).toBe('세스 클라만');
    expect(searchName({ id: 'bill-ackman', nameKr: '빌 애크먼' })).toBe('빌 애크먼');
    expect(searchAliases({ id: 'warren-buffett', nameKr: '워렌 버핏', nameEn: 'Warren Buffett', firmName: 'Berkshire Hathaway' })).toEqual(['워렌 버핏', '버크셔 해서웨이', 'Warren Buffett']);
    // 별칭이 없으면 운용사 이름까지
    expect(searchAliases({ id: 'someone', nameKr: '누군가', nameEn: 'Someone', firmName: 'Some Capital' })).toEqual(['Someone', 'Some Capital']);
  });
  it('이름에 이미 든 별칭은 빼고, 괄호로 끝나는 이름은 괄호 안에 이어 쓴다', () => {
    expect(nameWithAliases({ id: 'point72', nameKr: '포인트72 (스티브 코헨)', nameEn: 'Steve Cohen (Point72)' })).toBe('포인트72 (스티브 코헨·Steve Cohen (Point72))');
    expect(nameWithAliases({ id: 'saudi-pif', nameKr: '사우디 국부펀드 (PIF)', nameEn: 'Public Investment Fund', firmName: 'Public Investment Fund' })).toBe('사우디 국부펀드 (PIF·Public Investment Fund)');
    expect(nameWithAliases({ id: 'renaissance', nameKr: '르네상스 테크놀로지스', nameEn: 'Jim Simons (Renaissance)' })).toBe('르네상스 테크놀로지스(짐 사이먼스·Jim Simons (Renaissance))');
    expect(nameWithAliases({ id: 'x', nameKr: '엑스' })).toBe('엑스');
  });
  it('비중 표기: 10% 이상 정수, 그 아래 소수 한 자리', () => {
    expect(fmtWeight(24.95)).toBe('25%');
    expect(fmtWeight(8.16)).toBe('8.2%');
    expect(fmtWeight(0.04)).toBe('0%');
    expect(fmtWeight('x')).toBe('');
  });
  it('종목 제목에는 많이 찾는 거장(버핏·국민연금)이 먼저 나온다', () => {
    const s = { holders: [{ guruId: 'two-sigma', weight: 9 }, { guruId: 'nps', weight: 0.5 }, { guruId: 'warren-buffett', weight: 1 }, { guruId: 'gone', weight: 0 }] };
    expect(featuredHolders(s).map((x) => x.guruId)).toEqual(['warren-buffett', 'nps', 'two-sigma']);
  });
});

describe('빌드 결과', () => {
  it('국민연금은 "국민연금 미국주식"으로 찾히게', () => {
    const { byFile } = build();
    expect(titleOf(byFile['guru/nps.html'])).toBe('국민연금 미국주식 포트폴리오 · 엔비디아 보유 비중 6% (2026년 3분기 13F) | 13F ARCADE');
    expect(byFile['guru/nps.html']).toContain('<h1 style="font-size:26px">국민연금 미국주식 포트폴리오');
  });
  it('종목 페이지 제목·본문', () => {
    const { byFile } = build(null, { minHolders: 3 });
    expect(titleOf(byFile['stock/AAPL.html'])).toBe('애플(AAPL) 주식 보유 거장 4곳 · 워런 버핏·국민연금 (2026년 3분기 13F) | 13F ARCADE');
    expect(byFile['stock/AAPL.html']).toContain('<h1 style="font-size:26px">애플 (AAPL) 주식 보유 거장 4곳</h1>');
  });
  it('설명은 160자를 넘지 않는다', () => {
    const { byFile } = build();
    for (const [f, html] of Object.entries(byFile)) {
      const d = html.match(/<meta name="description" content="([^"]*)"/)?.[1] || '';
      const plain = d.replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
      expect(plain.length, f).toBeLessThanOrEqual(160);
    }
  });
  it('색인하는 페이지마다 RSS 주소를 알린다', () => {
    const { byFile } = build();
    expect(byFile['guru/warren-buffett.html']).toContain('<link rel="alternate" type="application/rss+xml" title="13F ARCADE · 거장 13F 공시" href="https://13farcade.com/rss.xml" />');
    expect(byFile['index.html']).toContain('href="https://13farcade.com/rss.xml"');
  });
  it('컨센서스·순위·피드 제목은 데이터 분기를 따르고, 데이터가 없으면 분기 없이', () => {
    expect(staticPageMeta('consensus', { quarter: '2026-Q4' }).title).toBe('구루 컨센서스 · 월가 거장들이 많이 산 미국주식·판 종목 (2026년 4분기 13F) | 13F ARCADE');
    expect(staticPageMeta('consensus', null).title).toBe(STATIC_PAGES.consensus.title);
    expect(staticPageMeta('guide', { quarter: '2026-Q4' }).title).toBe(STATIC_PAGES.guide.title);
    const { data } = build();
    expect(routeMeta(parseRoute('/consensus'), data).title).toBe(staticPageMeta('consensus', data).title);
  });
});

describe('robots · sitemap · RSS', () => {
  it('robots.txt: 네이버 Yeti 묶음을 따로 두고 같은 규칙을 반복한다', () => {
    const txt = buildRobots(SITE);
    expect(txt).toContain('User-agent: *\nAllow: /\nDisallow: /search\nDisallow: /unsubscribe\n');
    expect(txt).toContain('User-agent: Yeti\nAllow: /\nDisallow: /search\nDisallow: /unsubscribe\n');
    expect(txt.trim().endsWith('Sitemap: https://13farcade.com/sitemap.xml')).toBe(true);
  });
  it('sitemap: 구루 페이지 날짜는 그 구루의 13F 제출일 (v27: 페이지 틀을 고친 날보다 이르면 틀을 고친 날)', () => {
    const { urls } = build((d) => {
      d.gurusById['warren-buffett'].filingDate = '2027-02-14';
    });
    const xml = buildSitemap(urls, SITE);
    expect(xml).toContain('<loc>https://13farcade.com/guru/warren-buffett</loc><lastmod>2027-02-14</lastmod>');
    expect(xml).toContain(`<loc>https://13farcade.com/guru/cathie-wood</loc><lastmod>${REVISED.guru}</lastmod>`);
  });
  it('rss.xml: 구루별 최신 공시, 제출일 최신순, 올바른 날짜 형식', () => {
    const { rssItems, lastmod } = build((d) => {
      d.gurusById['cathie-wood'].filingDate = '2026-12-16';
    });
    const xml = buildRss(rssItems, SITE, { buildDate: lastmod });
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"')).toBe(true);
    expect(xml).toContain('<atom:link href="https://13farcade.com/rss.xml" rel="self" type="application/rss+xml" />');
    expect(xml).toContain('<language>ko</language>');
    const links = [...xml.matchAll(/<link>([^<]+)<\/link>/g)].map((m) => m[1]).filter((l) => !l.includes('/read/')); // v28 읽을거리는 올린 날짜 순서대로 끼어든다
    expect(links[0]).toBe('https://13farcade.com/');
    expect(links[1]).toBe('https://13farcade.com/guru/cathie-wood'); // 가장 최근 제출
    expect(xml).toContain('<pubDate>Wed, 16 Dec 2026 00:00:00 GMT</pubDate>');
    expect(xml).toContain('<title>캐시 우드 포트폴리오 · 엔비디아 보유 비중 5% (2026년 3분기 13F)</title>');
    // 이름에 든 HTML 은 이스케이프
    expect(xml).not.toContain('<script>');
  });
  it('rssDate 는 날짜가 아니면 null', () => {
    expect(rssDate('2026-02-14T00:00:00Z')).toBe('Sat, 14 Feb 2026 00:00:00 GMT');
    expect(rssDate(null)).toBeNull();
    expect(rssDate('soon')).toBeNull();
  });
});

describe('화면: 데이터를 받기 전에는 미리 만든 제목을 덮지 않는다', () => {
  beforeEach(() => {
    document.head.innerHTML = '<title>워런 버핏 포트폴리오 · 애플 보유 비중 25% (2026년 3분기 13F) | 13F ARCADE</title><meta name="description" content="미리 만든 설명"><link rel="canonical" href="https://13farcade.com/guru/warren-buffett">';
  });
  it('로딩 중인 구루 화면', () => {
    renderHook(() => useDocumentMeta(parseRoute('/guru/warren-buffett'), { status: 'loading' }));
    expect(document.title).toBe('워런 버핏 포트폴리오 · 애플 보유 비중 25% (2026년 3분기 13F) | 13F ARCADE');
    expect(document.head.querySelector('meta[name="description"]').getAttribute('content')).toBe('미리 만든 설명');
  });
  it('데이터가 오면 같은 형식으로 바꾼다', () => {
    const { data } = datasetFromPayload(payload);
    renderHook(() => useDocumentMeta(parseRoute('/guru/warren-buffett'), data));
    expect(document.title).toBe('워런 버핏 포트폴리오 · 애플 보유 비중 22% (2026년 3분기 13F) | 13F ARCADE');
  });
});
