// @vitest-environment jsdom
// v10 검색 노출: 실제 주소 · 페이지별 제목/설명 · 미리 만든 HTML · sitemap
import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { datasetFromPayload } from '../scripts/prerender_seo.js';
import { buildSeoPages, buildSitemap, buildRobots, applyHead, pickStockPages, esc, STATIC_PAGE_KEYS, STOCK_MIN_HOLDERS } from '../scripts/lib/seo/render.js';
import { routeMeta, isIndexableTicker, STATIC_PAGES } from '../src/lib/seo.js';
import { parseRoute, isInternalNavClick } from '../src/lib/router.js';
import { applyDocumentMeta } from '../src/lib/useDocumentMeta.js';
import { GURUS_LIST } from '../src/data/gurusList.js';
import { ARTICLES } from '../src/data/articles/index.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const SITE = 'https://13farcade.com';
const payload = JSON.parse(read('tests/fixtures/seo/snapshot.json'));
// 실제 빌드 결과와 같은 머리말을 가진 index.html (vite 는 script 태그만 바꾼다)
const template = read('index.html');
const profiles = Object.fromEntries(GURUS_LIST.map((g) => [g.id, g]));

function build(opts = {}) {
  const { data, lastmod } = datasetFromPayload(payload);
  const out = buildSeoPages(data, template, { siteUrl: SITE, profiles, lastmod, ...opts });
  const byFile = Object.fromEntries(out.files.map((f) => [f.file, f.html]));
  return { data, ...out, byFile };
}
const titleOf = (html) => html.match(/<title>([\s\S]*?)<\/title>/)[1];
const canonicalOf = (html) => html.match(/<link rel="canonical" href="([^"]*)"/)?.[1] || null;

describe('빌드 때 만드는 페이지', () => {
  it('구루마다 자기 주소·제목·설명·본문을 가진 파일이 생긴다', () => {
    const { byFile } = build();
    const wb = byFile['guru/warren-buffett.html'];
    expect(wb).toBeTruthy();
    expect(titleOf(wb)).toBe('워런 버핏 포트폴리오 · 애플 보유 비중 22% (2026년 3분기 13F) | 13F ARCADE');
    expect(canonicalOf(wb)).toBe('https://13farcade.com/guru/warren-buffett');
    expect(wb).toContain('<meta property="og:url" content="https://13farcade.com/guru/warren-buffett" />');
    expect(wb).toMatch(/<meta name="description" content="워런 버핏\(워렌 버핏·버크셔 해서웨이·Warren Buffett\)의 2026년 3분기 SEC 13F 공시 미국주식 보유 종목 5개: 애플 22%, 코카콜라 9%, 버크셔 해서웨이 B 1\.2%, 엔비디아 1%, Asml Hldg Nv 0\.5%\./);
    expect(wb).toContain('<meta name="robots" content="index,follow,max-image-preview:large" />');
    // 본문: 제목·보유 종목 표·다른 구루 링크가 JS 없이 읽힌다 (기본 5곳 미만 종목은 링크 없이 한글명만 표시)
    expect(wb).toContain('<h1 style="font-size:26px">워런 버핏 포트폴리오 <small>(워렌 버핏 · Warren Buffett)</small>');
    expect(wb).toContain('애플 (AAPL)');
    expect(wb).not.toContain('<a href="/stock/AAPL">');
    expect(build({ minHolders: 3 }).byFile['guru/warren-buffett.html']).toContain('<a href="/stock/AAPL">애플 (AAPL)</a>');
    expect(wb).toContain('<a href="/guru/cathie-wood">');
    expect(wb).toContain('"@type":"BreadcrumbList"');
    // 앱 스크립트는 그대로 남아 있다
    expect(wb).toContain('<script type="module" src="/src/main.jsx"></script>');
    // 페이지마다 제목이 다르다
    const titles = Object.entries(byFile).filter(([f]) => f.startsWith('guru/')).map(([, h]) => titleOf(h));
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('보유 종목이 없는 구루는 페이지를 만들지 않는다 (사이트에도 안 보이므로)', () => {
    const { byFile } = build();
    expect(byFile['guru/no-holdings.html']).toBeUndefined();
  });

  it('종목 페이지: 5곳 이상 보유한 종목만 색인하고(한글 사전 예외 없음), CUSIP 그대로인 행은 제외', () => {
    expect(STOCK_MIN_HOLDERS).toBe(5);
    const { byFile, data } = build();
    expect(byFile['stock/AAPL.html']).toBeUndefined(); // 4곳
    expect(byFile['stock/NVDA.html']).toBeUndefined(); // 3곳
    expect(byFile['stock/KO.html']).toBeUndefined(); // 1곳 · 한글 사전에 있어도 제외
    expect(byFile['stock/ZZZQ.html']).toBeUndefined(); // 2곳 · 사전에 없음
    expect(byFile['stock/N07059210.html']).toBeUndefined(); // 티커 변환 안 된 CUSIP
    expect(pickStockPages(data.stocks).map((s) => s.ticker)).not.toContain('N07059210');

    // 종목 HTML 렌더링 형식 검증 (5곳 이상 조건만 완화해 fixture 검증)
    const relaxed = build({ minHolders: 3 });
    const nv = relaxed.byFile['stock/NVDA.html'];
    expect(nv).toBeTruthy();
    expect(titleOf(nv)).toBe('엔비디아(NVDA) 주식 보유 거장 3곳 · 워런 버핏·국민연금 (2026년 3분기 13F) | 13F ARCADE');
    expect(canonicalOf(nv)).toBe('https://13farcade.com/stock/NVDA');
    expect(nv).toContain('<a href="/guru/nps">국민연금 (National Pension Service)</a>');
    expect(nv).toMatch(/현재 보유 3곳 · 이번 분기 변동\(신규 1·확대 2·축소 0·청산 0\)/);
  });

  it('점이 들어간 티커(BRK-B → BRK.B)는 stock/BRK.B.html 로 저장된다', () => {
    const { byFile } = build({ minHolders: 1 });
    expect(byFile['stock/BRK.B.html']).toBeTruthy();
    expect(canonicalOf(byFile['stock/BRK.B.html'])).toBe('https://13farcade.com/stock/BRK.B');
  });

  it('홈·안내 페이지도 각자 제목과 대표 주소를 가진다', () => {
    const { byFile } = build();
    expect(canonicalOf(byFile['index.html'])).toBe('https://13farcade.com/');
    expect(byFile['index.html']).toContain('<a href="/guru/warren-buffett">');
    expect(byFile['index.html']).toContain('"@type":"WebSite"');
    for (const k of ['gurus', 'consensus', 'ranking', 'feed', 'guide', 'about', 'privacy', 'styles', 'mbti']) {
      // 컨센서스·순위·피드는 공시 분기가 붙는다 (v14)
      const expected = ['consensus', 'ranking', 'feed'].includes(k) ? STATIC_PAGES[k].title.replace(' | 13F ARCADE', ' (2026년 3분기 13F) | 13F ARCADE') : STATIC_PAGES[k].title;
      expect(titleOf(byFile[`${k}.html`])).toBe(esc(expected));
      expect(canonicalOf(byFile[`${k}.html`])).toBe(`https://13farcade.com${STATIC_PAGES[k].path}`);
    }
  });

  it('앱 대체 파일(app.html)은 대표 주소가 없어 홈으로 잘못 묶이지 않는다', () => {
    const { byFile } = build();
    expect(canonicalOf(byFile['app.html'])).toBeNull();
    expect(byFile['app.html']).toContain('<div id="root"></div>');
    expect(byFile['app.html']).toContain('<meta name="robots" content="noindex,follow" />');
  });

  it('이름에 든 HTML 은 이스케이프된다', () => {
    const { byFile } = build();
    const evil = byFile['guru/evil.html'];
    expect(evil).not.toContain('<script>alert(1)</script>');
    expect(evil).toContain('&lt;script&gt;');
    expect(evil).toContain('이블 &quot;따옴표&quot;');
  });

  it('sitemap 에 홈·안내·구루·종목 주소가 들어가고, 검색 화면과 보유 거장이 적은 종목은 빠진다', () => {
    const { urls } = build();
    const xml = buildSitemap(urls, SITE);
    expect(xml).toContain('<loc>https://13farcade.com/</loc><lastmod>2026-12-15</lastmod>');
    expect(xml).toContain('<loc>https://13farcade.com/guru/warren-buffett</loc>');
    expect(xml).not.toContain('/stock/NVDA'); // fixture 내 3곳 보유
    expect(xml).not.toContain('/stock/KO'); // fixture 내 1곳 보유
    expect(xml).not.toContain('/search');
    expect(xml).not.toContain('/stock/ZZZQ');
    const relaxedXml = buildSitemap(build({ minHolders: 1 }).urls, SITE);
    // v29: 페이지를 만들어도 보유 거장이 적으면 검색에는 내놓지 않는다. 글에서 다룬 종목만 들어간다
    const covered = new Set(ARTICLES.flatMap((a) => a.stocks));
    for (const [, t] of relaxedXml.matchAll(/\/stock\/([^<]+)</g)) expect(covered.has(t), t).toBe(true);
    expect(buildRobots(SITE)).toContain('Disallow: /unsubscribe');
  });

  it('데이터가 없어도 안내 페이지와 sitemap 은 만든다', () => {
    const empty = { status: 'ready', gurus: [], gurusById: {}, holdingsByGuru: {}, stocks: [], quarter: null };
    const { files, urls } = buildSeoPages(empty, template, { siteUrl: SITE });
    expect(files.map((f) => f.file)).toEqual(expect.arrayContaining(['index.html', 'app.html', 'gurus.html', 'guide.html']));
    // 안내 21 에서 내려 둔 8 (mbti·match·vs·quiz·duo·predict·newyear·quarters, v30) 을 뺀 13 + 국민연금·KIC 1 (v14) + 서학개미 1 (v19) + 테마 6 (v16) + 홈 1 + 읽을거리
    expect(urls.length).toBe(13 + 1 + 1 + 6 + 1 + ARTICLES.length);
  });

  it('index.html 머리말 자리를 못 찾으면 조용히 넘어가지 않고 멈춘다', () => {
    expect(() => applyHead('<html><head></head></html>', STATIC_PAGES.home, SITE)).toThrow();
  });
});

describe('화면에서 바뀌는 제목·대표 주소', () => {
  const { data } = datasetFromPayload(payload);
  it('구루·종목 화면은 빌드 때와 같은 문구', () => {
    const m = routeMeta(parseRoute('/guru/warren-buffett'), data);
    expect(m.title).toBe('워런 버핏 포트폴리오 · 애플 보유 비중 22% (2026년 3분기 13F) | 13F ARCADE');
    expect(m.path).toBe('/guru/warren-buffett');
    expect(routeMeta(parseRoute('/stock/nvda'), data).path).toBe('/stock/NVDA');
  });
  it('없는 구루·검색 화면·구루×종목 화면은 색인하지 않는다', () => {
    expect(routeMeta(parseRoute('/guru/nobody'), data)).toMatchObject({ index: false, path: null });
    expect(routeMeta(parseRoute('/search', '?q=NVDA'), data)).toMatchObject({ index: false, path: null });
    expect(routeMeta(parseRoute('/guru/warren-buffett/stock/AAPL'), data)).toMatchObject({ index: false, path: null });
    expect(routeMeta(parseRoute('/mbti/result'), data).index).toBe(false);
    expect(routeMeta(parseRoute('/no-such-page'), data).index).toBe(false);
  });
  it('티커 판별', () => {
    expect(isIndexableTicker('BRK.B')).toBe(true);
    expect(isIndexableTicker('N07059210')).toBe(false);
    expect(isIndexableTicker('WBD*')).toBe(false);
  });

  describe('document 머리말', () => {
    beforeEach(() => {
      document.head.innerHTML = '<title>x</title><meta name="description" content="x"><link rel="canonical" href="https://13farcade.com/">';
    });
    it('제목·설명·canonical·robots 를 바꾼다', () => {
      applyDocumentMeta({ title: 'T', description: 'D', path: '/guru/a', index: true });
      expect(document.title).toBe('T');
      expect(document.head.querySelector('meta[name="description"]').getAttribute('content')).toBe('D');
      expect(document.head.querySelector('link[rel="canonical"]').getAttribute('href')).toBe('https://13farcade.com/guru/a');
      expect(document.head.querySelector('meta[name="robots"]').getAttribute('content')).toBe('index,follow,max-image-preview:large');
    });
    it('색인 안 하는 화면은 canonical 을 지우고 noindex', () => {
      applyDocumentMeta({ title: 'T', description: 'D', path: null, index: false });
      expect(document.head.querySelector('link[rel="canonical"]')).toBeNull();
      expect(document.head.querySelector('meta[name="robots"]').getAttribute('content')).toBe('noindex,follow');
    });
  });
});

describe('사이트 안 링크 처리', () => {
  const origin = 'https://13farcade.com';
  const anchor = (href, attrs = {}) => {
    const a = document.createElement('a');
    a.setAttribute('href', href);
    for (const [k, v] of Object.entries(attrs)) a.setAttribute(k, v);
    return a;
  };
  const click = (over = {}) => ({ defaultPrevented: false, button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...over });
  it('같은 사이트 경로 링크만 새로고침 없이 이동한다', () => {
    // jsdom 의 a.href 는 현재 문서 기준이므로 상대 경로 비교는 href 속성으로 한다
    expect(isInternalNavClick(click(), anchor('/guru/a'), new URL(anchor('/guru/a').href).origin)).toBe(true);
    expect(isInternalNavClick(click(), anchor('https://www.sec.gov/x'), origin)).toBe(false);
    expect(isInternalNavClick(click(), anchor('//evil.com/x'), origin)).toBe(false);
    expect(isInternalNavClick(click({ metaKey: true }), anchor('/guru/a'), origin)).toBe(false);
    expect(isInternalNavClick(click(), anchor('/guru/a', { target: '_blank' }), origin)).toBe(false);
  });
});

describe('Vercel 설정', () => {
  const v = JSON.parse(read('vercel.json'));
  it('확장자 없는 주소로 미리 만든 HTML 을 주고, 앱이 그리는 주소만 앱 대체 파일로 보낸다', () => {
    // cleanUrls 를 켜면 *.html 요청이 308 으로 넘어가 구글 소유 확인 파일이 실패할 수 있어 끈다
    expect(v.cleanUrls).toBe(false);
    expect(v.rewrites[0]).toEqual({ source: '/guru/:id', destination: '/guru/:id.html' });
    expect(v.rewrites[1]).toEqual({ source: '/stock/:ticker', destination: '/stock/:ticker.html' });
    expect(v.rewrites.at(-1)).toEqual({ source: '/vs/:pair', destination: '/app.html' }); // v30: 앱이 그리는 주소만 받고, 나머지는 404.html
    expect(v.rewrites.some((r) => r.source.startsWith('/(') || r.source.includes('(.*)'))).toBe(false);
    expect(JSON.parse(read('package.json')).scripts.build).toBe('vite build && node scripts/prerender_seo.js');
  });
  it('안내 페이지 목록이 빌드 때 만드는 파일과 같다', () => {
    const m = v.rewrites[2].source.match(/^\/:page\(([^)]+)\)$/);
    expect(m[1].split('|').sort()).toEqual([...STATIC_PAGE_KEYS].sort());
    expect(v.rewrites[2].destination).toBe('/:page.html');
  });
  it('구글 서치콘솔 소유 확인 파일이 그대로 루트에 있다', () => {
    expect(read('public/google817a9b9d20abe604.html')).toBe('google-site-verification: google817a9b9d20abe604.html');
  });
});
