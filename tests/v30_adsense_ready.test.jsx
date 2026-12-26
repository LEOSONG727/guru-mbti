// @vitest-environment jsdom
// v30: 광고 코드는 본문 페이지에만 · 없는 주소는 404 · 심사 동안 검색에 내놓을 페이지 · 읽을거리 11~20편의 숫자
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { REVIEW_MODE, STOCK_INDEX_HOLDERS, adsAllowed, isPausedPath, isSearchable } from '../src/lib/indexing.js';
import { ADSENSE_ACCOUNT, ensureAdsenseScript } from '../src/lib/ads.js';
import { STATIC_PAGES, routeMeta } from '../src/lib/seo.js';
import { parseRoute } from '../src/lib/router.js';
import { applyDocumentMeta } from '../src/lib/useDocumentMeta.js';
import { priceAsOf } from '../src/lib/priceDate.js';
import { ABOUT_OPERATOR } from '../src/lib/site.js';
import { ARTICLES, HOME_PICKS, findArticle } from '../src/data/articles/index.js';
import { ARTICLE_BODIES } from '../src/data/articles/bodies.js';
import { parseInline } from '../src/lib/articles.js';
import { NotFoundView } from '../src/components/NotFoundView.jsx';
import { buildSeoPages } from '../scripts/lib/seo/render.js';
import { MOVES, reactionStats } from '../scripts/lib/articleStatsMore.js';
import { MIN_SITEMAP_URLS } from '../scripts/lib/indexnow.js';

const SITE = 'https://13farcade.com';
const template = readFileSync('index.html', 'utf8');
const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'));
const stock = (ticker, holderCount) => ({ ticker, nameKr: `이름 ${ticker}`, companyName: ticker, holderCount, holders: [], newCount: 0, addCount: 0, reduceCount: 0, exitCount: 0 });
const data = { status: 'ready', gurus: [], allGurus: [], gurusById: {}, holdingsByGuru: {}, stocks: [stock('AAA', 15), stock('BBB', 14), stock('NTRA', 5)], quarter: '2026-Q3' };
const ads = (html) => (html.match(/adsbygoogle\.js/g) || []).length;

describe('광고 코드와 검색 공개', () => {
  const { files, urls } = buildSeoPages(data, template, { siteUrl: SITE, lastmod: '2026-12-26' });
  const html = (f) => files.find((x) => x.file === f)?.html;

  it('틀에는 광고 코드가 없고 소유 확인 표시만 있다', () => {
    expect(ads(template)).toBe(0);
    expect(template).toContain(`<meta name="google-adsense-account" content="${ADSENSE_ACCOUNT}" />`);
    expect(readFileSync('public/ads.txt', 'utf8')).toContain(ADSENSE_ACCOUNT.replace('ca-', ''));
  });

  it('본문 페이지에는 한 번, 빈 화면·게임·안 내놓는 페이지에는 없다', () => {
    for (const f of ['index.html', 'read.html', 'guide.html', 'about.html', 'gurus.html', 'stock/AAA.html', 'stock/NTRA.html', ...ARTICLES.map((a) => `read/${a.slug}.html`)]) expect(ads(html(f)), f).toBe(1);
    for (const f of ['app.html', '404.html', 'privacy.html', 'mbti.html', 'quiz.html', 'duo.html', 'newyear.html', 'predict.html', 'match.html', 'vs.html', 'quarters.html', 'stock/BBB.html', 'mbti/FCVS.html']) expect(ads(html(f)), f).toBe(0);
  });

  it('광고 코드가 있는 페이지는 모두 사이트맵에 있고, 사이트맵에는 noindex 페이지가 없다', () => {
    const listed = new Set(urls.map((u) => u.path));
    for (const { file, html: h } of files) {
      const canonical = h.match(/<link rel="canonical" href="https:\/\/13farcade\.com([^"]*)"/)?.[1];
      const open = h.includes('content="index,follow');
      expect(Boolean(canonical) && listed.has(canonical), file).toBe(open);
      if (ads(h)) expect(open, file).toBe(true);
    }
    for (const p of listed) expect(isPausedPath(p), p).toBe(false);
  });

  it('내려 둔 갈래: 게임·비교표·분기표. 거장·글·안내는 그대로', () => {
    expect([REVIEW_MODE, STOCK_INDEX_HOLDERS]).toEqual([true, 15]);
    for (const p of ['/mbti', '/mbti/FCVS', '/quiz', '/duo', '/newyear', '/predict', '/match', '/vs', '/vs/a-vs-b', '/quarters', '/quarters/2026q2', '/guru/nps/2026q2']) expect(isPausedPath(p), p).toBe(true);
    for (const p of ['/', '/guru/nps', '/read/who-files-13f-early', '/timemachine', '/season', '/styles', '/themes/ai', '/stock/VS', '/stock/MATCH', null]) expect(isPausedPath(p), String(p)).toBe(false);
    expect(isSearchable(STATIC_PAGES.quiz)).toBe(false);
    expect([adsAllowed(STATIC_PAGES.guide), adsAllowed(STATIC_PAGES.privacy), adsAllowed({ index: true, path: null })]).toEqual([true, false, false]);
  });

  it('화면이 뜬 뒤의 robots 표시도 같은 규칙을 쓴다', () => {
    const robots = () => document.head.querySelector('meta[name="robots"]').getAttribute('content');
    applyDocumentMeta(routeMeta(parseRoute('/quiz'), data));
    expect(robots()).toBe('noindex,follow');
    applyDocumentMeta(routeMeta(parseRoute('/guide'), data));
    expect(robots()).toContain('index,follow,');
  });

  it('점검 도구의 사이트맵 하한은 글·안내·거장 수보다 낮다', () => {
    expect(MIN_SITEMAP_URLS).toBeLessThan(ARTICLES.length + 13 + 47 + 20);
    expect(readFileSync('scripts/ping_indexnow.js', 'utf8')).toContain('MIN_URLS = MIN_SITEMAP_URLS');
  });
});

describe('패키지를 설치하지 않는 작업', () => {
  it('검색엔진 알림은 노드 기본 기능과 저장소 파일만 쓴다 (indexnow.yml 에는 npm ci 가 없다)', () => {
    expect(readFileSync('.github/workflows/indexnow.yml', 'utf8')).not.toContain('npm ci');
    const seen = new Set();
    const outside = [];
    const walk = (file) => {
      if (seen.has(file)) return;
      seen.add(file);
      for (const [, spec] of readFileSync(file, 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
        if (spec.startsWith('.')) walk(path.join(path.dirname(file), spec));
        else if (!spec.startsWith('node:')) outside.push(`${file}: ${spec}`);
      }
    };
    walk('scripts/ping_indexnow.js');
    expect(seen.size).toBeGreaterThan(2);
    expect(outside).toEqual([]);
  });
});

describe('광고 코드 불러오기', () => {
  const clear = () => document.querySelectorAll('script[src*="adsbygoogle.js"]').forEach((s) => s.remove());
  beforeEach(clear);
  afterEach(clear);
  it('여러 번 불러도 한 개만 넣는다', () => {
    ensureAdsenseScript();
    ensureAdsenseScript();
    const s = document.querySelectorAll('script[src*="adsbygoogle.js"]');
    expect(s).toHaveLength(1);
    expect(s[0].src).toContain(ADSENSE_ACCOUNT);
  });
});

describe('없는 주소', () => {
  it('아무 주소나 받아 주는 규칙이 없다. 앱이 직접 그리는 주소만 app.html 로 보낸다', () => {
    const app = vercel.rewrites.filter((r) => r.destination === '/app.html').map((r) => r.source);
    expect(app).toEqual(['/search', '/unsubscribe', '/stock/:ticker', '/guru/:id/stock/:ticker', '/mbti/:step', '/duo/:slug', '/vs/:pair']);
    // 미리 만든 HTML 이 먼저다
    const at = (s) => vercel.rewrites.findIndex((r) => r.source === s);
    expect(at('/stock/:ticker')).toBeLessThan(vercel.rewrites.findIndex((r) => r.source === '/stock/:ticker' && r.destination === '/app.html'));
    expect(vercel.rewrites.some((r) => r.source.includes('(?!'))).toBe(false);
  });

  it('404 화면과 파일: 길 안내가 있고 검색·광고에서 빠진다', () => {
    expect(renderToStaticMarkup(<NotFoundView />)).toContain('찾으시는 페이지가 없어요');
    expect(routeMeta(parseRoute('/no-such-page'), data)).toMatchObject({ path: null, index: false });
    const { files } = buildSeoPages(data, template, { siteUrl: SITE });
    const h = files.find((f) => f.file === '404.html').html;
    expect(h).toContain('찾으시는 페이지가 없어요');
    expect(h).toContain('noindex,follow');
    expect(h).not.toContain('rel="canonical"');
    expect(readFileSync('src/App.jsx', 'utf8')).toMatch(/default:[^\n]*\n\s*page = <NotFoundView \/>/);
  });
});

describe('주가 날짜', () => {
  it('뉴욕 휴장일에 받은 값은 그 전 거래일 종가다', () => {
    expect(priceAsOf({ updatedAt: '2026-12-26T02:20:54.658Z' }).label).toBe('12월 24일 종가'); // 성탄절 밤
    expect(priceAsOf({ updatedAt: '2026-12-25T16:00:00Z' })).toMatchObject({ label: '12월 24일 종가', intraday: false });
    expect(priceAsOf({ updatedAt: '2026-12-24T22:00:00Z' }).label).toBe('12월 24일 종가');
  });
});

describe('소개 문구', () => {
  it('AI 를 쓴다는 점을 숨기지 않고, 하지 않은 일을 했다고 적지 않는다', () => {
    const t = JSON.stringify(ABOUT_OPERATOR);
    expect(t).toContain('AI 도구의 도움을 받습니다');
    expect(t).not.toMatch(/직접 집필|전문가가|검수를 마친/);
  });
});

// ── 읽을거리 11~20편 ─────────────────────────────────────────
const S = JSON.parse(readFileSync('docs/articles/2026q3.json', 'utf8'));
const M = S.more;
const plain = (s) => parseInline(s).map((t) => t.text || t.bold || t.label).join('');
const strings = (x) => (typeof x === 'string' ? [x] : Array.isArray(x) ? x.flatMap(strings) : x && typeof x === 'object' ? Object.values(x).flatMap(strings) : []);
const textOf = (slug) => strings(ARTICLE_BODIES[slug].map(([, v]) => v)).map(plain).join('\n');
const table = (slug, n = 0) => ARTICLE_BODIES[slug].filter(([t]) => t === 'table')[n][1].rows.map((r) => r.map(plain));
const rawIds = (slug, n = 0) => ARTICLE_BODIES[slug].filter(([t]) => t === 'table')[n][1].rows.map((r) => r[0].match(/\/guru\/([a-z0-9-]+)/)?.[1]);
const bars = (slug, n = 0) => ARTICLE_BODIES[slug].filter(([t]) => t === 'bars')[n][1].rows.map(([, v]) => v);
const man = (n) => Math.round(n / 1e4);
const comma = (n) => n.toLocaleString('en-US');
const eok = (n) => comma(Math.round(n / 1e8));
const has = (slug, list) => { const t = textOf(slug); for (const s of list) expect(t, slug).toContain(s); };
const change = (a, b) => { const n = Math.round((b / a - 1) * 100); return `${n > 0 ? '+' : ''}${n}%`; };

describe('새 글의 숫자 = 계산 결과', () => {
  it('게이츠 재단', () => {
    const g = M.gates;
    const sold = g.brk.slice(1).map((n, i) => g.brk[i] - n);
    expect(sold).toEqual([2358460, 2358460, 2358460, 2358460, 2240537]);
    expect(bars('gates-foundation-selling-schedule')).toEqual(g.brk.map(man));
    expect(table('gates-foundation-selling-schedule').map((r) => r.slice(1))).toEqual(g.msft.slice(0, 4).map((n, i) => [comma(man(n)), i ? comma(man(g.msft[i - 1] - n)) : '-']));
    expect([g.adds, g.news, g.untouched, g.firstCount, Math.min(...g.brkPrice), Math.max(...g.brkPrice), g.msftWeight]).toEqual([0, ['HD', 'FDXF', 'DLTR'], 13, 25, 479, 503, 27.3]);
    expect(man(M.ackman.msft[3])).toBe(565);
  });

  it('드러켄밀러', () => {
    const d = M.druckenmiller;
    expect(table('druckenmiller-natera-weight').map((r) => r.slice(1))).toEqual(d.ntra.map((x) => [comma(man(x.shares)), `${x.price}달러`, `${x.weight.toFixed(1)}%`]));
    expect(bars('druckenmiller-natera-weight')).toEqual(d.kept);
    has('druckenmiller-natera-weight', [`모두 ${d.ever}개`, `종목은 ${d.allSix}개뿐`, `${Math.min(...d.isNew)}~${Math.max(...d.isNew)}개`, `${Math.min(...d.sold)}~${Math.max(...d.sold)}개`, `평균 ${Math.round(d.turnover)}%`, `65종목`]);
    expect(d.count[0]).toBe(65);
    expect(S.lifespan.soldNext['stanley-druckenmiller'].pct).toBe(56);
    expect(Math.round((1 - 313.89 / d.ntra[5].price) * 100)).toBe(24);
  });

  it('애크먼', () => {
    const a = M.ackman;
    expect(table('ackman-portfolio-own-company').map((r) => r.slice(1))).toEqual([2, 3, 4, 5].map((i) => [eok(a.total[i]), eok(a.without[i]), a.ps[i].weight ? `${a.ps[i].weight}%` : '-']));
    expect([change(a.without[3], a.without[5]), a.kept.length, a.first, a.uber, man(a.ps[5].shares)]).toEqual(['+42%', 6, 11, [7.6, 11.5], 18429]);
    expect(a.total[5] / a.total[3]).toBeGreaterThan(2);
    expect((a.without[4] - a.without[3]) / (a.without[5] - a.without[3])).toBeGreaterThan(0.8); // '대부분'
    expect([eok(a.firstTotal), a.amended]).toEqual(['195', '2026-11-16']);
    expect(a.msft.slice(3).map(man)).toEqual([565, 621, 406]);
    expect(a.moves.map((m) => [m.isNew.filter((t) => !t.startsWith('PS')).join(), m.sold.join()])).toEqual([['', ''], ['META', 'CMG'], ['MSFT', 'HLT'], ['V,MA,SPGI,NFLX', 'GOOG,GOOGL'], ['ICE,ALC', 'HTZ']]);
  });

  it('브리지워터', () => {
    const b = M.bridgewater;
    expect(table('bridgewater-is-not-dalio-picks').map((r) => r.slice(1))).toEqual(b.isNew.map((n, i) => [String(b.count[i + 1]), `${b.index[i + 1]}%`, String(b.tiny[i + 1]), `${n} / ${b.sold[i]}`]));
    expect(bars('bridgewater-is-not-dalio-picks')).toEqual(b.addMedian);
    has('bridgewater-is-not-dalio-picks', [`${b.medianWeight}%`, b.npsAddMedian.map((n) => `${n.toFixed(1)}%`).join(', '), `평균 ${Math.round(b.turnover)}%`, `${S.copy.gurus['ray-dalio'].instant}%`, `${S.copy.gurus['ray-dalio'].filed}%`]);
  });

  it('캐시 우드와 거장 32곳: 주가에 따른 매매', () => {
    const [ark, all] = [M.ark.reaction, M.reaction];
    expect(table('cathie-wood-buys-falling-stocks')).toEqual(ark.map((x, i) => [x.label, String(x.n), `${x.addPct}%`, `${Math.round(((x.cut + x.sold) / x.n) * 100)}%`, `${all[i].addPct}%`]));
    expect(ark.reduce((s, x) => s + x.n, 0)).toBe(219);
    expect([ark[4].add, ark[0].cut + ark[0].sold, ark[4].medianChange, ark[0].medianChange, M.panel]).toEqual([15, 32, 20.4, -14.6, 32]);
    expect(table('cathie-wood-buys-falling-stocks', 1).map((r) => r.slice(1))).toEqual(M.ark.tsla.map((x) => [comma(man(x.shares)), `${x.price}달러`, `${x.weight}%`]));
    expect(table('cheaper-than-guru-price-trap', 1)).toEqual(all.map((x) => [x.label, comma(x.n), `${x.addPct}%`, `${x.keepPct}%`, `${x.cutPct}%`, `${x.soldPct}%`]));
    expect(S.copy.gurus['cathie-wood'].filed).toBe(-1.3);
    const down = all[4];
    expect([Math.round(((down.cut + down.sold) / down.n) * 100), down.addPct, down.soldPct, all[2].soldPct]).toEqual([55, 33, 27, 9]);
  });

  it('기관 8곳', () => {
    const slug = 'public-funds-side-by-side';
    const rows = table(slug);
    const ids = rawIds(slug);
    expect([...ids].sort()).toEqual(M.institutions.map((x) => x.id).sort());
    ids.forEach((id, i) => {
      const x = M.institutions.find((y) => y.id === id);
      expect([rows[i][1], rows[i][2], rows[i][3], rows[i][5]], id).toEqual([comma(x.count), eok(x.totalUsd), x.top5 === 100 ? '100%' : `${x.top5}%`, x.turnover === null ? '-' : `${x.turnover.toFixed(1)}%`]);
      expect(rows[i][4], id).toContain(`${x.first[1].toFixed(1)}%`);
    });
    expect(M.institutions.filter((x) => x.partial).map((x) => x.id)).toEqual(['swiss-national-bank']); // 상위 종목만 저장한 곳은 공시 표지의 숫자를 쓴다
    for (const id of ['nps', 'kic', 'swiss-national-bank']) { const x = M.institutions.find((y) => y.id === id); expect(x.count > 550 && x.top5 < 30, id).toBe(true); }
    expect(Object.values(M.institutionsWith).map((l) => l.length)).toEqual([7, 5, 4, 5]);
    expect(M.institutionsWith.SPCX).not.toContain('bill-gates');
  });

  it('대형 기술주: 버크셔를 빼면', () => {
    expect(table('alphabet-buying-was-one-investor').map((r) => r.slice(1))).toEqual(M.m7.map((x) => [change(x.shares[0], x.shares[5]), change(x.exBerkshire[0], x.exBerkshire[5]), `${x.holders[0]} → ${x.holders[5]}`]));
    const googl = M.m7.find((x) => x.ticker === 'GOOGL');
    has('alphabet-buying-was-one-investor', [`${comma(man(googl.shares[0]))}만 주`, '1억 4,230만 주', `${comma(man(googl.exBerkshire[5]))}만 주`, `${M.m7Median[5]}%`, `${M.m7Median[0]}%`]);
    const aapl = M.m7.find((x) => x.ticker === 'AAPL');
    expect(Math.round((1 - aapl.exBerkshire[5] / aapl.shares[5]) * 100)).toBe(78);
    // 가장 크게 움직인 한 곳을 빼면
    const NAMES = { 'warren-buffett': '워런 버핏', 'christopher-hohn': '크리스토퍼 혼', 'ken-fisher': '켄 피셔', 'chase-coleman': '체이스 콜먼', 'brad-gerstner': '브래드 거스트너' };
    expect(table('alphabet-buying-was-one-investor', 1).map((r) => r.slice(1))).toEqual(M.m7.map((x) => [NAMES[x.mover.id], change(x.shares[0], x.shares[5]), change(x.exMover[0], x.exMover[5])]));
    expect(M.m7.filter((x) => (x.shares[5] > x.shares[0]) !== (x.exMover[5] > x.exMover[0]))).toHaveLength(5);
    const msft = M.m7.find((x) => x.ticker === 'MSFT');
    expect([msft.up, msft.down, msft.mover.to, man(msft.mover.from), man(msft.shares[0] - msft.shares[5]), Math.round((msft.mover.from / (msft.shares[0] - msft.shares[5])) * 100)]).toEqual([10, 10, 0, 1757, 2385, 74]);
    expect(M.m7Never.sort()).toEqual(['carl-icahn', 'chuck-akre', 'mohnish-pabrai', 'nelson-peltz', 'paul-singer', 'prem-watsa']);
  });

  it('의견이 갈린 종목', () => {
    const slug = 'gurus-disagree-on-popular-stocks';
    const rows = table(slug);
    M.contested.forEach((q, i) => {
      expect(rows[i].slice(1, 3)).toEqual([String(q.busy), String(q.split)]);
      expect(rows[i][3].match(/\d+\/\d+/g)).toEqual(q.oneSided.map(([, b, s]) => `${b}/${s}`));
    });
    const sum = (f) => M.contested.reduce((s, q) => s + f(q), 0);
    expect([sum((q) => q.busy), sum((q) => q.split), sum((q) => q.oneSided.length)]).toEqual([132, 103, 11]);
    expect(M.contested[4].top.slice(0, 2)).toEqual([['META', 10, 8], ['AMZN', 8, 9]]);
    expect(M.contested[0].top.slice(0, 2)).toEqual([['MSFT', 9, 9], ['META', 7, 7]]);
  });

  it('제출 시기', () => {
    const slug = 'who-files-13f-early';
    const [q2, q3] = M.filings;
    const kr = (iso) => `${Number(iso.slice(5, 7))}월 ${Number(iso.slice(8))}일`;
    rawIds(slug).forEach((id, i) => {
      const [a, b] = [q2, q3].map((q) => q.early.find(([x]) => x === id));
      expect(table(slug)[i].slice(1)).toEqual([kr(a[1]), kr(b[1]), `${a[2].toFixed(1)}%`]);
    });
    expect(q2.early.filter(([id]) => q3.early.some(([x]) => x === id))).toHaveLength(4);
    expect(bars(slug)).toEqual([q2.earlyTurnover, q2.lastDayTurnover, q3.earlyTurnover, q3.lastDayTurnover]);
    expect([q2.n, q2.lastDay, q3.n, q3.lastDay, q3.deadline, q2.lastDayIds.filter((x) => q3.lastDayIds.includes(x)).length]).toEqual([45, 32, 45, 28, '2026-11-16', 26]);
    expect((Date.parse(q3.deadline) - Date.parse('2026-09-30')) / 864e5).toBe(47);
  });

  it('보고가', () => {
    const p = M.price;
    expect(table('cheaper-than-guru-price-trap').map((r) => r.slice(1))).toEqual(p.berkshire.AXP.map((_, i) => ['AXP', 'KO', 'OXY'].map((t) => p.berkshire[t][i].toFixed(2))));
    expect([p.still, p.stillGurus, p.medianRange, p.over50]).toEqual([149, 19, 41, 62]);
  });

  it('첫 화면에 걸 글이 모두 있다', () => {
    expect(HOME_PICKS).toHaveLength(6);
    for (const s of HOME_PICKS) expect(findArticle(s), s).toBeTruthy();
    expect(ARTICLES).toHaveLength(20);
  });
});

describe('매매 반응 계산', () => {
  it('구간 경계와 늘림·줄임·모두 판 구분', () => {
    expect(MOVES).toHaveLength(5);
    const q = (rows) => ({ stocks: new Map(rows.map(([ticker, shares, value]) => [ticker, { ticker, shares, valueUsd: value }])) });
    const grouped = new Map([['g', new Map([['a', q([['UP', 100, 1000], ['DN', 100, 1000], ['OUT', 100, 1000], ['GONE', 100, 1000]])], ['b', q([['UP', 50, 700], ['DN', 200, 1200]])]])]]);
    const price = (p, t) => ({ UP: { a: 10, b: 14 }, DN: { a: 10, b: 6 }, OUT: { a: 10, b: 6.5 }, GONE: { a: 10, b: null } })[t][p];
    const r = reactionStats(grouped, ['g'], ['a', 'b'], price);
    expect(r.map((x) => [x.n, x.add, x.keep, x.cut, x.sold])).toEqual([[1, 0, 0, 1, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [2, 1, 0, 0, 1]]);
  });
});
