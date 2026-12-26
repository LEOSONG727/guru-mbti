// v29: 보유 거장이 적은 종목은 페이지는 남기고 검색에서만 뺀다
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isStockIndexed, routeMeta, stockMeta } from '../src/lib/seo.js';
import { STOCK_INDEX_HOLDERS } from '../src/lib/indexing.js';
import { parseRoute } from '../src/lib/router.js';
import { ARTICLES } from '../src/data/articles/index.js';
import { STOCK_MIN_HOLDERS, buildSeoPages, buildSitemap } from '../scripts/lib/seo/render.js';
import { changedUrls, parseSitemap } from '../scripts/lib/indexnow.js';

const SITE = 'https://13farcade.com';
const template = readFileSync('index.html', 'utf8');
const stock = (ticker, holderCount, nameKr = `이름 ${ticker}`) => ({ ticker, nameKr, companyName: ticker, holderCount, holders: Array.from({ length: holderCount }, (_, i) => ({ guruId: `g${i}`, weight: 1, kind: 'hold' })), newCount: 0, addCount: 0, reduceCount: 0, exitCount: 0 });
const stocks = [stock('AAA', STOCK_INDEX_HOLDERS), stock('BBB', STOCK_INDEX_HOLDERS - 1), stock('CCC', 5), stock('FDXF', 5), stock('DDD', 20, null), stock('EEE', 4)];
const data = { status: 'ready', gurus: [], allGurus: [], gurusById: {}, holdingsByGuru: {}, stocks, quarter: '2026-Q3' };

describe('종목 페이지를 검색에 내놓는 기준', () => {
  it('기준 수 이상 · 글에서 다룬 종목만, 한글 이름은 꼭 있어야 한다', () => {
    expect(STOCK_INDEX_HOLDERS).toBeGreaterThan(STOCK_MIN_HOLDERS);
    expect(Object.fromEntries(stocks.map((s) => [s.ticker, isStockIndexed(s)]))).toEqual({ AAA: true, BBB: false, CCC: false, FDXF: true, DDD: false, EEE: false });
    expect(isStockIndexed(null)).toBe(false);
    for (const t of ARTICLES.flatMap((a) => a.stocks)) expect(isStockIndexed(stock(t, 5)), t).toBe(true);
  });

  it('빠진 종목도 페이지는 만들고 noindex 로 표시하며 사이트맵에서 뺀다', () => {
    const { files, urls } = buildSeoPages(data, template, { siteUrl: SITE, lastmod: '2026-12-26' });
    const html = (t) => files.find((f) => f.file === `stock/${t}.html`)?.html;
    expect(html('BBB')).toContain('<meta name="robots" content="noindex,follow" />');
    expect(html('CCC')).toContain('noindex,follow');
    expect(html('AAA')).toContain('content="index,follow');
    expect(html('FDXF')).toContain('content="index,follow');
    expect(html('EEE')).toBeUndefined(); // 5곳 미만은 전처럼 페이지도 만들지 않는다
    expect(urls.map((u) => u.path).filter((p) => p.startsWith('/stock/')).sort()).toEqual(['/stock/AAA', '/stock/FDXF']);
  });

  it('화면이 뜬 뒤에도 같은 표시를 쓴다', () => {
    for (const s of stocks.slice(0, 5)) expect(routeMeta(parseRoute(`/stock/${s.ticker}`), data).index, s.ticker).toBe(isStockIndexed(s));
    expect(stockMeta(stocks[1]).path).toBe('/stock/BBB'); // 대표 주소는 그대로
  });

  it('사이트맵에서 빠진 주소도 검색엔진에 알린다', () => {
    const before = parseSitemap(buildSitemap([{ path: '/stock/AAA' }, { path: '/stock/BBB' }], SITE), SITE);
    const after = parseSitemap(buildSitemap([{ path: '/stock/AAA' }], SITE), SITE);
    expect(changedUrls(before, after)).toEqual([`${SITE}/stock/BBB`]);
  });
});
