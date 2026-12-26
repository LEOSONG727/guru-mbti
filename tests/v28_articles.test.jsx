// v28: 읽을거리 10편 — 글의 숫자가 계산 결과와 맞는지, 링크·주소·검색용 HTML 이 빠지지 않았는지
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ARTICLES, articlePath, articlesForGuru, articlesForStock, findArticle } from '../src/data/articles/index.js';
import { ARTICLE_BODIES } from '../src/data/articles/bodies.js';
import { isExternal, nextArticles, parseInline } from '../src/lib/articles.js';
import { ABOUT_OPERATOR } from '../src/lib/site.js';
import { routeMeta } from '../src/lib/seo.js';
import { parseRoute } from '../src/lib/router.js';
import { analyticsRoute } from '../src/lib/analytics.js';
import { KOREAN_STOCK_META } from '../src/data/koreanStockMeta.js';
import { articleBody, buildSeoPages, readBody } from '../scripts/lib/seo/render.js';
import { ARTICLE_CARDS } from '../scripts/lib/seo/cards.js';
import { crowdStats, lifespanStats, maxDrop, median, rankCorrelation } from '../scripts/lib/articleStats.js';
import { groupRows } from '../scripts/lib/history.js';
import { getSecGuru } from '../scripts/sec_gurus_cik.js';
import { ReadArticle, ReadIndex } from '../src/components/ReadViews.jsx';
import { ServiceAboutPage } from '../src/components/InfoPages.jsx';

const S = JSON.parse(readFileSync('docs/articles/2026q3.json', 'utf8'));
const template = readFileSync('index.html', 'utf8');
const strings = (x) => (typeof x === 'string' ? [x] : Array.isArray(x) ? x.flatMap(strings) : x && typeof x === 'object' ? Object.values(x).flatMap(strings) : typeof x === 'number' ? [String(x)] : []);
const textOf = (slug) => strings(ARTICLE_BODIES[slug].map(([, v]) => v)).join('\n');
const plain = (s) => parseInline(s).map((t) => t.text || t.bold || t.label).join('');
const table = (slug, n = 0) => ARTICLE_BODIES[slug].filter(([t]) => t === 'table')[n][1].rows.map((r) => r.map(plain));
const bars = (slug, n = 0) => ARTICLE_BODIES[slug].filter(([t]) => t === 'bars')[n][1].rows;
const links = (slug) => strings(ARTICLE_BODIES[slug]).flatMap(parseInline).filter((t) => t.href);
const signed = (n, d = 1) => `${n > 0 ? '+' : ''}${n.toFixed(d)}%`;
const idOf = (cell) => cell.match(/\/guru\/([a-z0-9-]+)/)?.[1];
const guruRows = (slug, n = 0) => ARTICLE_BODIES[slug].filter(([t]) => t === 'table')[n][1].rows.filter((r) => idOf(r[0])).map((r) => [idOf(r[0]), ...r.slice(1)]);
const eok = (usd) => Math.round(usd / 1e8).toLocaleString('en-US'); // 표 머리에 '억 달러'

describe('글의 숫자 = 계산 결과', () => {
  it('1년 따라 사기: 표의 모든 값과 요약', () => {
    const c = S.copy;
    const rows = guruRows('copy-13f-one-year');
    expect(rows).toHaveLength(10);
    for (const [id, ret, drop] of rows) expect([id, ret, drop]).toEqual([id, signed(c.gurus[id].filed), signed(c.gurus[id].drop)]);
    const order = Object.keys(c.gurus);
    expect(rows.map((r) => r[0])).toEqual([...order.slice(0, 5), ...order.slice(-5)]);
    const t = textOf('copy-13f-one-year');
    for (const s of [`S&P 500을 이긴 곳은 ${c.beatSpy}곳`, `이긴 곳은 ${c.beatQqq}곳`, `잃은 곳은 ${c.negative}곳`, `수익률은 ${c.median}%`, `ETF(${c.spy}%)`, `35곳 중 ${c.n - c.beatSpy}곳이 지수보다`]) expect(t).toContain(s);
    expect(t).toContain(`${c.gurus['warren-buffett'].filed.toFixed(1)}%로 S&P 500`);
    expect(table('copy-13f-one-year').find((r) => r[0].startsWith('S&P'))).toEqual(['S&P 500 ETF', signed(c.spy), signed(c.spyDrop)]);
  });

  it('45일의 값: 표와 회전율 막대', () => {
    const c = S.copy;
    for (const [id, instant, filed, gap] of guruRows('13f-45-days-late')) {
      expect([instant, filed]).toEqual([signed(c.gurus[id].instant), signed(c.gurus[id].filed)]);
      expect(Math.abs(Number(gap.replace('%p', '')) - (c.gurus[id].filed - c.gurus[id].instant))).toBeLessThan(0.11);
    }
    expect(bars('13f-45-days-late').map(([, v]) => v)).toEqual(c.late.groups.map((g) => g.gap));
    expect(c.late.groups.map((g) => g.n)).toEqual([12, 11, 12]);
    const t = textOf('13f-45-days-late');
    for (const s of [`${c.late.worse}곳은 늦게 산 쪽이`, `${c.late.better}곳은 오히려`, `${c.late.median}%포인트`, `순위 상관 ${c.late.corr}`, c.late.groups.map((g) => `${g.from}~${g.to}%`).join(', ')]) expect(t).toContain(s);
  });

  it('버리: 공시 금액 ÷ 주식 수, 옵션 합계', () => {
    const [, kind, shares, value] = S.burry.options[0];
    expect([kind, shares, Math.round((value / shares) * 100) / 100]).toEqual(['PUT', 5000000, 182.42]);
    expect(50000 * 100 * 1.84).toBe(9200000);
    expect(Math.round(S.burry.options.reduce((s, o) => s + o[3], 0) / 1e6)).toBe(1313);
    expect(Math.round(S.burry.stockUsd / 1e5)).toBe(681);
  });

  it('국민연금: 분기 표, 마이크로소프트 주식 수', () => {
    const rows = table('national-pension-us-stocks');
    S.nps.slice(1).forEach((q, i) => expect(rows[i].slice(1)).toEqual([String(q.count), String(q.add), String(q.reduce), `${q.isNew} / ${q.sold}`, `+${q.addMedian.toFixed(1)}%`]));
    expect(bars('national-pension-us-stocks').map(([, v]) => v)).toEqual(S.nps.map((q) => Math.round(q.tickers.MSFT.shares / 1e4)));
    const t = textOf('national-pension-us-stocks');
    expect(t).toContain(S.nps.map((q) => `${q.tickers.MSFT.weight}%`).join(' → '));
    expect(t).toContain(`${S.nps[1].small}종목은 5% 이하`);
    expect(new Set(S.nps.map((q) => q.tickers.IVV.shares)).size).toBe(1);
    expect(S.kic.slice(1).every((q) => q.reduce > q.add)).toBe(true);
    expect(t).toContain(`${S.kic[0].tickers.IVV.weight}%에서 ${S.kic[5].tickers.IVV.weight}%`);
  });

  it('버크셔: 분기 표, 알파벳 합계, 그대로인 종목', () => {
    const rows = table('berkshire-after-buffett');
    S.berkshire.slice(1).forEach((q, i) => expect(rows[i].slice(1)).toEqual([String(q.count), eok(q.totalUsd), `${q.top10}%`, `${q.isNew} / ${q.sold}`]));
    expect(bars('berkshire-after-buffett').map(([, v]) => v)).toEqual(S.berkshire.map((q) => Math.round((q.tickers.GOOGL.shares + q.tickers.GOOG.shares) / 1e4)));
    for (const t of ['AXP', 'KO', 'OXY']) expect(new Set(S.berkshire.map((q) => q.tickers[t].shares)).size).toBe(1);
    const bac = S.berkshire.map((q) => q.tickers.BAC.shares);
    expect(bac.every((n, i) => !i || n < bac[i - 1])).toBe(true);
    for (const t of ['V', 'MA', 'AMZN', 'UNH']) expect([S.berkshire[2].tickers[t].shares > 0, S.berkshire[3].tickers[t].shares]).toEqual([true, 0]);
  });

  it('많이 산 종목 · 신규 매수 · 집중 투자 · 퀀트 · 분사', () => {
    expect(table('most-bought-stocks-after-filing').map((r) => r.slice(2))).toEqual(S.crowd.map((c) => [signed(c.boughtAvg), signed(c.soldAvg), signed(c.spy)]));
    expect(S.crowd[0].both).toEqual(['MSFT', 'AMZN', 'GOOGL', 'META']);

    expect(bars('how-long-new-buys-last').map(([, v]) => v)).toEqual(S.lifespan.life.map((l) => l.pct));
    expect(textOf('how-long-new-buys-last')).toContain(S.lifespan.life.map((l) => `${l.n.toLocaleString('en-US')}건`).join(', '));
    for (const [id, n, pct] of guruRows('how-long-new-buys-last')) expect([id, n, pct]).toEqual([id, String(S.lifespan.soldNext[id].n), `${S.lifespan.soldNext[id].pct}%`]);
    expect(textOf('how-long-new-buys-last')).toContain(`${S.lifespan.size.big.pct}%가 남았습니다. 0.1~1%는 ${S.lifespan.size.mid.pct}%, 0.1%보다 작은 것은 ${S.lifespan.size.small.pct}%`);

    const c = S.copy.concentration;
    expect(table('concentrated-vs-diversified').slice(0, 3).map((r) => r.slice(1))).toEqual([c.over60, c.mid, c.under40].map((x) => [String(x.n), signed(x.median), signed(x.best), signed(x.worst), signed(x.drop)]));

    for (const [id, lines, total, stock, count] of guruRows('hedge-funds-you-should-not-copy')) {
      const o = S.options.find((x) => x.id === id);
      expect([lines, total, stock, count]).toEqual([o.lines.toLocaleString('en-US'), eok(o.reportedUsd), `${eok(o.stockUsd)} (${o.stockPct}%)`, o.stockCount.toLocaleString('en-US')]);
    }

    expect(table('spinoff-looks-like-new-buy').map((r) => [Number(r[3]), Number(r[4])])).toEqual(S.spinoffs.map((x) => [x.marked, x.received]));
    const sum = (k) => S.spinoffs.reduce((s, x) => s + x[k], 0);
    expect([sum('marked'), sum('heldParent'), sum('received')]).toEqual([23, 23, 18]);
    const spin = (child, id) => S.spinoffs.find((x) => x.child === child).rows.find((r) => r.id === id);
    expect(spin('FDXF', 'bill-gates')).toMatchObject({ shares: 1192181, parentBefore: 2384362 });
    const nps = spin('FDXF', 'nps');
    expect(Math.round((nps.shares / nps.max) * 100)).toBe(55);
    expect(spin('FDXF', 'andreas-halvorsen').shares / spin('FDXF', 'andreas-halvorsen').max).toBeGreaterThan(2);
    expect(spin('VSNT', 'joel-greenblatt').shares / spin('VSNT', 'joel-greenblatt').max).toBeGreaterThan(20);
  });

  it('공유 카드의 숫자는 본문에도 있다', () => {
    for (const a of ARTICLES) {
      const c = ARTICLE_CARDS[a.slug];
      expect(c, a.slug).toBeTruthy();
      const t = textOf(a.slug).replaceAll('**', '');
      for (const [, v] of c.rows) expect(t.includes(v.replace(/^주식 |^\+|%p$|%$|종목$|건$|곳$|번$|억 달러$|만 주$/g, '')), `${a.slug} ${v}`).toBe(true);
    }
  });
});

describe('계산 함수', () => {
  it('가운데 값 · 최대 하락 · 순위 상관', () => {
    expect([median([3, 1, 2]), median([4, 1, 2, 3]), median([])]).toEqual([2, 2.5, null]);
    expect(Math.round(maxDrop([100, 120, 90, 130]))).toBe(-25);
    expect([rankCorrelation([1, 2, 3], [10, 20, 30]), rankCorrelation([1, 2, 3], [3, 2, 1])]).toEqual([1, -1]);
  });

  const row = (g, p, t, shares, value, code = 'HOLD') => ({ guru_id: g, period_of_report: p, ticker: t, company_name: t, position_type: 'STOCK', shares, value_usd: value, weight: 1, change_code: code, change_percent: null, filing_url: null });
  const P = ['2025-06-30', '2025-09-30', '2025-12-31', '2026-03-31'];

  it('신규 매수 수명: 중간에 한 번 빠지면 남은 것으로 세지 않는다', () => {
    const rows = [
      ...P.map((p) => row('a', p, 'BASE', 1000, 100000)),
      row('a', P[1], 'X', 1000, 5000, 'NEW'), row('a', P[3], 'X', 1000, 5000, 'NEW'), // 다음 분기에 빠졌다가 다시
      row('a', P[1], 'Y', 1000, 5000, 'NEW'), row('a', P[2], 'Y', 1000, 5000), row('a', P[3], 'Y', 1000, 5000),
    ];
    const s = lifespanStats(groupRows(rows), { a: { id: 'a', category: 'guru' } }, P);
    expect(s.life.slice(0, 2).map((l) => [l.kept, l.n])).toEqual([[1, 2], [1, 2]]);
  });

  it('많이 산 종목: 공시가 끝난 뒤 첫 분기 말부터 다음 분기 말까지 잰다', () => {
    const rows = P.flatMap((p, i) => [row('a', p, 'X', 1000, [1, 2, 4, 5][i] * 1000), row('a', p, 'SPY', 1000, [10, 10, 10, 11][i] * 1000)]);
    const [c] = crowdStats({ quarters: { [P[1]]: { bought: [['X', 'X', 3, 1]], sold: [['X', 'X', 1, 0]] } } }, groupRows(rows), P);
    expect([c.period, c.from, c.to, c.boughtAvg, c.spy, c.both]).toEqual([P[1], P[2], P[3], 25, 10, ['X']]);
  });
});

describe('글 목록과 링크', () => {
  it('글마다 본문·날짜·이어지는 화면이 있고 주소가 겹치지 않는다', () => {
    expect(ARTICLES).toHaveLength(Object.keys(ARTICLE_BODIES).length);
    expect(new Set(ARTICLES.map((a) => a.slug)).size).toBe(ARTICLES.length);
    for (const a of ARTICLES) {
      expect(a.slug).toMatch(/^[a-z0-9][a-z0-9-]*$/);
      expect(a.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(a.more.length, a.slug).toBeGreaterThan(0);
      expect(plain(textOf(a.slug)).length, a.slug).toBeGreaterThan(1200);
      expect(nextArticles(a.slug).map((n) => n.slug)).not.toContain(a.slug);
      if (a.updated) expect(a.fixes?.length).toBeGreaterThan(0);
    }
    expect(articlesForGuru('michael-burry').map((a) => a.slug)).toEqual(['burry-put-options-notional']);
    expect(articlesForStock('FDXF')).toHaveLength(1);
    expect(articlesForStock('ZZZZ')).toEqual([]);
  });

  it('글 안의 링크: 밖은 https, 안은 실제 있는 주소', () => {
    const pages = new Set(JSON.parse(readFileSync('vercel.json', 'utf8')).rewrites[2].source.match(/\((.*)\)/)[1].split('|'));
    for (const a of ARTICLES) {
      for (const { href } of [...links(a.slug), ...a.more]) {
        if (isExternal(href)) { expect(href).toMatch(/^https:\/\//); continue; }
        const r = parseRoute(href);
        if (r.name === 'read' && r.params[0]) expect(findArticle(r.params[0]), href).toBeTruthy();
        else if (r.name === 'guru') expect(Boolean(getSecGuru(r.params[0])), href).toBe(true);
        else if (r.name === 'stock') expect(Boolean(KOREAN_STOCK_META[r.params[0]]), href).toBe(true);
        else expect(pages.has(r.name) || r.name === 'korea-funds', href).toBe(true);
      }
    }
  });

  it('표시가 덜 풀린 글자(**, 빈 괄호)가 화면에 남지 않는다', () => {
    for (const a of ARTICLES) for (const s of strings(ARTICLE_BODIES[a.slug])) expect(plain(s), a.slug).not.toMatch(/\*\*|\]\(/);
    expect(parseInline('가 **나** [다](/라) 마')).toEqual([{ text: '가 ' }, { bold: '나' }, { text: ' ' }, { label: '다', href: '/라' }, { text: ' 마' }]);
  });
});

describe('주소와 검색용 HTML', () => {
  it('/read, /read/<slug>, 없는 글', () => {
    expect(routeMeta(parseRoute('/read'), null)).toMatchObject({ path: '/read', index: true });
    expect(routeMeta(parseRoute('/read/13f-45-days-late'), null)).toMatchObject({ path: '/read/13f-45-days-late', index: true });
    expect(routeMeta(parseRoute('/read/none'), null)).toMatchObject({ path: null, index: false });
    expect(routeMeta(parseRoute('/read/13f-45-days-late/x'), null)).toMatchObject({ path: null, index: false });
    expect([analyticsRoute(parseRoute('/read')), analyticsRoute(parseRoute('/read/a'))]).toEqual(['/read', '/read/[slug]']);
  });

  it('글마다 정적 HTML · Article 표시 · 사이트맵 날짜 · RSS', () => {
    const empty = { status: 'ready', gurus: [], gurusById: {}, holdingsByGuru: {}, stocks: [], quarter: null };
    const { files, urls, rssItems } = buildSeoPages(empty, template, { siteUrl: 'https://13farcade.com', lastmod: '2026-12-26' });
    for (const a of ARTICLES) {
      const html = files.find((f) => f.file === `read/${a.slug}.html`).html;
      expect(html).toContain('"@type":"Article"');
      expect(html).toContain(`"datePublished":"${a.date}"`);
      expect(html).toContain('index,follow');
      expect(urls.find((u) => u.path === articlePath(a.slug)).lastmod).toBe(a.updated || a.date);
      expect(rssItems.some((r) => r.path === articlePath(a.slug))).toBe(true);
    }
    expect(files.find((f) => f.file === 'index.html').html).toContain('/read/copy-13f-one-year');
    expect(files.find((f) => f.file === 'about.html').html).toContain(ABOUT_OPERATOR[0].title);
  });

  it('화면과 정적 HTML 의 본문이 같은 문장이다', () => {
    const strip = (h) => h.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    for (const a of ARTICLES) {
      const screen = strip(renderToStaticMarkup(<ReadArticle slug={a.slug} />));
      const page = strip(articleBody(a));
      for (const [type, v] of ARTICLE_BODIES[a.slug]) {
        for (const s of type === 'p' || type === 'h2' ? [v] : type === 'list' ? v : type === 'box' ? [v.text] : v.rows.map((r) => String(r[0]))) {
          expect(screen, a.slug).toContain(plain(s));
          expect(page, a.slug).toContain(plain(s));
        }
      }
    }
    expect(strip(renderToStaticMarkup(<ReadIndex />))).toContain(ARTICLES[9].title);
    expect(strip(readBody())).toContain(ARTICLES[9].title);
    expect(renderToStaticMarkup(<ReadArticle slug="none" />)).toContain('글을 찾을 수 없어요');
    expect(strip(renderToStaticMarkup(<ServiceAboutPage />))).toContain('AI 도구의 도움을 받습니다');
  });
});
