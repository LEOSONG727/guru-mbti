// @vitest-environment jsdom
// v27 저절로 자라는 장치: 분기 기록 쌓기 · 종목 추이 · 공유 카드 · 검색엔진 알림 · 고친 날짜
import React from 'react';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Buffer } from 'node:buffer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { buildHistory, buildStockHistory, completePeriods, groupRows, mergeGuruQuarters, mergeMarketQuarters, trendWindow } from '../scripts/lib/history.js';
import { assertHistory } from '../scripts/sync_history.js';
import { INDEXNOW_KEY, changedUrls, notifyAll, parseSitemap } from '../scripts/lib/indexnow.js';
import { OG_DIR, buildOgSvg, cardVersion, renderOgCards } from '../scripts/lib/ogcards.js';
import { datasetFromPayload, loadHistory } from '../scripts/prerender_seo.js';
import { REVISED, buildSeoPages, buildSitemap, collectCards } from '../scripts/lib/seo/render.js';
import { buildWatchSection } from '../scripts/lib/alerts/digest.js';
import { PRICE_CAP, PRICE_RANKED } from '../scripts/lib/prices.js';
import {
  ARCHIVE_GURUS, guruQuarterMeta, guruQuarterSentences, guruQuarterView, mainPeriod, marketQuarterSentences, marketQuarterView, normalizeGuruArchive,
  pastPeriods, periodToSlug, slugToPeriod, stockTrend, stockTrendSentences, weightText,
} from '../src/lib/quarters.js';
import { KOREAN_STOCK_META, getStockMeta, normalizeTicker, tickerVariants } from '../src/data/koreanStockMeta.js';
import { routeMeta, stockMeta } from '../src/lib/seo.js';
import { parseRoute } from '../src/lib/router.js';
import { analyticsRoute } from '../src/lib/analytics.js';
import { resetHistoryCache } from '../src/lib/historySource.js';
import { GuruQuarterView, QuartersView } from '../src/components/QuarterViews.jsx';
import { StockTrendCard } from '../src/components/HistoryCards.jsx';

const root = path.resolve(import.meta.dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const SITE = 'https://13farcade.com';
const payload = JSON.parse(read('tests/fixtures/seo/snapshot.json'));
const template = read('index.html');
const dataset = () => datasetFromPayload(payload).data;

const P = ['2025-12-31', '2026-03-31', '2026-06-30', '2026-09-30'];
const row = (guru_id, period_of_report, ticker, value_usd, change_code = 'HOLD', extra = {}) => ({
  guru_id, period_of_report, ticker, company_name: `${ticker} Inc`, position_type: 'STOCK', shares: change_code === 'SOLD' ? 0 : value_usd / 10, value_usd, weight: change_code === 'SOLD' ? 0 : value_usd / 100, change_code, change_percent: null, filing_url: null, ...extra,
});
/** 거장마다 네 분기: 애플은 늘 보유, 새 종목을 하나 사고 하나를 판다 */
const guruRows = (id, periods = P) =>
  periods.flatMap((p, i) => [
    row(id, p, 'AAPL', 6000, i ? 'ADD' : null, { change_percent: i ? 20 : null }),
    row(id, p, 'MSFT', 3000, i ? 'REDUCE' : null, { change_percent: i ? 10 : null }),
    ...(i === 1 ? [row(id, p, 'NVDA', 1000, 'NEW')] : []),
    ...(i === 2 ? [row(id, p, 'NVDA', 0, 'SOLD')] : []),
  ]);
const GURUS = [...ARCHIVE_GURUS, 'li-lu', 'terry-smith', 'citadel'].map((id) => ({ id, category: id === 'nps' || id === 'kic' || id === 'bill-gates' ? 'institution' : 'guru' }));
const allRows = (periods) => GURUS.flatMap((g) => guruRows(g.id, periods));

describe('분기 기록 만들기', () => {
  it('거장마다 분기별 보유·매매를 남기고, 가장 오래된 분기는 매매를 말하지 않는다', () => {
    const { gurus } = buildHistory({ rows: allRows(), gurus: GURUS, filings: [{ guru_id: 'warren-buffett', period_of_report: P[1], filing_date: '2026-05-15' }, { guru_id: 'warren-buffett', period_of_report: P[1], filing_date: '2026-06-01' }] });
    const q = gurus['warren-buffett'].quarters;
    expect(Object.keys(q)).toEqual(P);
    expect(q[P[0]].counts).toBeUndefined();
    expect(q[P[0]].rows[0]).toEqual(['AAPL', 'AAPL Inc', 60, 6000, null, null]);
    expect(q[P[1]]).toMatchObject({ filed: '2026-05-15', total: 10000, count: 3, counts: { new: 1, add: 1, reduce: 1, sold: 0 } });
    expect(q[P[1]].bought).toEqual([['NVDA', 'NVDA Inc', 10]]);
    expect(q[P[2]].sold).toEqual([['NVDA', 'NVDA Inc']]);
    expect(q[P[2]].count).toBe(2); // 전량 매도한 종목은 보유로 세지 않는다
  });
  it('옵션은 현물과 섞지 않고 따로 적는다', () => {
    const rows = [...allRows(), row('michael-burry', P[3], 'NVDA', 90000, 'NEW', { position_type: 'PUT' })];
    const q = buildHistory({ rows, gurus: GURUS }).gurus['michael-burry'].quarters[P[3]];
    expect(q).toMatchObject({ total: 9000, count: 2, options: 1, opts: [['NVDA', 'NVDA Inc', 'PUT', 90000]] });
  });
  it('DB 가 옛 분기를 지워도 쌓아 둔 기록은 남고, 매매를 아는 예전 기록을 부실한 새 기록이 덮지 않는다', () => {
    const first = buildHistory({ rows: allRows(), gurus: GURUS });
    const next = buildHistory({ rows: allRows([...P.slice(1), '2026-12-31']), gurus: GURUS, existing: first });
    const q = next.gurus['warren-buffett'].quarters;
    expect(Object.keys(q)).toEqual([...P, '2026-12-31']);
    expect(q[P[1]]).toEqual(first.gurus['warren-buffett'].quarters[P[1]]); // 이제 DB 에서는 비교할 직전 분기가 없다
    expect(Object.keys(next.index.quarters)).toEqual([...P, '2026-12-31']);
    expect(next.index.quarters[P[1]].bought.length).toBeGreaterThan(0);
  });
  it('같은 자료로 다시 만들면 결과가 같다 (필요 없는 커밋이 생기지 않는다)', () => {
    const a = buildHistory({ rows: allRows(), gurus: GURUS });
    expect(JSON.stringify(buildHistory({ rows: allRows(), gurus: GURUS, existing: a }))).toBe(JSON.stringify(a));
    // DB 에서 온 순서가 달라도 같다
    expect(JSON.stringify(buildHistory({ rows: allRows().reverse(), gurus: [...GURUS].reverse() }))).toBe(JSON.stringify(a));
  });
  it('합칠 때: 새 기록이 온전하면 정정 공시를 반영하고 제출일은 잃지 않는다', () => {
    const old = { [P[1]]: { filed: '2026-05-15', counts: { new: 1 }, rows: [1] } };
    expect(mergeGuruQuarters(old, { [P[1]]: { filed: null, counts: { new: 2 }, rows: [2] } })[P[1]]).toEqual({ filed: '2026-05-15', counts: { new: 2 }, rows: [2] });
    expect(mergeMarketQuarters({ [P[1]]: { panel: 33, compared: 33 } }, { [P[1]]: { panel: 20, compared: 20, gurus: {} } })[P[1]].panel).toBe(33);
  });
  it('분기 결산은 컨센서스와 같은 규칙: 기관과 초대형 퀀트를 뺀다', () => {
    const { index } = buildHistory({ rows: allRows(), gurus: GURUS });
    expect(index.quarters[P[3]].panel).toBe(GURUS.length - 4); // 국민연금·KIC·게이츠 재단·시타델
    expect(index.quarters[P[3]].bought[0]).toEqual(['AAPL', 'AAPL Inc', GURUS.length - 4, 0]);
    expect(index.quarters[P[0]].bought).toEqual([]);
  });
  it('받은 자료가 너무 적으면 저장하지 않는다', () => {
    expect(() => assertHistory({ stocks: { stocks: {} } }, { rows: 100 })).toThrow('너무 적습니다');
    expect(() => assertHistory({ stocks: null }, { rows: 50000 })).toThrow('추이');
  });
});

describe('종목 추이', () => {
  it('같은 거장만 이어서 센다: 초대형 퀀트는 빼고, 누가 담고 팔았는지 남긴다', () => {
    const h = buildStockHistory(groupRows(allRows()), Object.fromEntries(GURUS.map((g) => [g.id, g])));
    expect(h.panel).toBe(GURUS.length - 1);
    expect(h.ids).not.toContain('citadel');
    const t = stockTrend(h, 'NVDA');
    expect(t.quarters.map((q) => q.holders)).toEqual([0, 12, 0, 0]);
    expect(t.quarters[1].entered).toContain('warren-buffett');
    expect(t.quarters[2].left).toHaveLength(12);
    expect(t.quarters[0].buys).toBeNull();
  });
  it('공시 시즌: 몇 곳만 낸 새 분기는 넣지 않고, 옛 분기가 지워지기 시작하면 구간을 줄여 거장 수를 지킨다', () => {
    const byId = Object.fromEntries(GURUS.map((g) => [g.id, g]));
    const early = GURUS.slice(0, 3);
    const rows = [...early.flatMap((g) => guruRows(g.id, [...P.slice(1), '2026-12-31'])), ...GURUS.slice(3).flatMap((g) => guruRows(g.id))];
    const grouped = groupRows(rows);
    expect(completePeriods(grouped)).not.toContain('2026-12-31');
    const w = trendWindow(grouped, byId);
    expect(w.periods).toEqual(P.slice(1)); // 세 곳이 2025년 4분기를 잃었다
    expect(w.ids).toHaveLength(GURUS.length - 1);
  });
  it('문장에 어색한 조사(을(를)·이(가))가 없고, 변화가 없을 때도 말이 된다', () => {
    const base = { version: 1, periods: P.slice(2), panel: 2, ids: ['warren-buffett', 'li-lu'], stocks: { AAPL: { h: [2, 2], b: [null, 0], s: [null, 0], v: [1, 1], n: [[], []], x: [[], []] }, KO: { h: [2, 1], b: [null, 0], s: [null, 1], v: [1, 1], n: [[], []], x: [[], [1]] } } };
    expect(stockTrendSentences(stockTrend(base, 'AAPL'), {}, '애플')).toEqual(['애플 보유 거장은 2026년 2분기에도 2026년 3분기에도 2곳입니다.']);
    expect(stockTrendSentences(stockTrend(base, 'KO'), { 'li-lu': { id: 'li-lu', nameKr: '리 루' } }, 'KO').join(' ')).toBe('KO 보유 거장은 2026년 2분기 2곳에서 2026년 3분기 1곳으로 1곳 줄었습니다. 가장 최근에 모두 판 곳은 2026년 3분기의 리 루입니다.');
    expect(stockTrend(base, 'ZZZ')).toBeNull();
  });
});

describe('저장소에 쌓인 기록', () => {
  it('거장 10곳의 기록과 분기 결산이 있고, 문장에 빈칸이나 깨진 값이 없다', async () => {
    const history = await loadHistory();
    expect(Object.keys(history.gurus).sort()).toEqual([...ARCHIVE_GURUS].sort());
    for (const [id, a] of Object.entries(history.gurus)) {
      const periods = Object.keys(a.quarters);
      expect(periods.length, id).toBeGreaterThanOrEqual(6);
      for (const p of periods) {
        const g = { id, nameKr: id, periodOfReport: '2099-12-31' };
        const v = guruQuarterView(a, p, { guru: g });
        const text = [guruQuarterMeta(g, v).title, guruQuarterMeta(g, v).description, ...guruQuarterSentences(v, g)].join(' ');
        expect(text, `${id} ${p}`).not.toMatch(/undefined|NaN|null|\(\)|이\(가\)|을\(를\)/);
        expect(guruQuarterMeta(g, v).description.length).toBeLessThanOrEqual(160);
      }
    }
    for (const p of Object.keys(history.index.quarters)) expect(marketQuarterSentences(marketQuarterView(history.index, p)).join(' ')).not.toMatch(/undefined|NaN|이\(가\)/);
    const { periods, ids, stocks } = history.stocks;
    for (const [t, s] of Object.entries(stocks)) {
      for (const k of ['h', 'b', 's', 'v', 'n', 'x']) expect(s[k], `${t}.${k}`).toHaveLength(periods.length);
      expect(Math.max(...s.h)).toBeLessThanOrEqual(ids.length);
    }
  });
  it('모양이 다른 파일은 없는 것으로 친다', () => {
    expect(normalizeGuruArchive({ version: 9, guruId: 'x', quarters: {} })).toBeNull();
    expect(normalizeGuruArchive({ version: 1, guruId: 'x', quarters: { '2026-06-29': { rows: [[]] } } })).toBeNull();
    expect(normalizeGuruArchive('<!doctype html>')).toBeNull();
  });
});

describe('주소와 이름', () => {
  it('분기 주소', () => {
    expect(P.map(periodToSlug)).toEqual(['2025q4', '2026q1', '2026q2', '2026q3']);
    expect(slugToPeriod('2026Q2')).toBe('2026-06-30');
    for (const bad of ['2026q5', '26q1', '', null, '2026q22']) expect(slugToPeriod(bad)).toBeNull();
    expect(periodToSlug('2026-06-29')).toBeNull();
    expect(mainPeriod({ quarter: '2026-Q3' })).toBe('2026-09-30');
    expect(mainPeriod(null)).toBeNull();
    expect(pastPeriods({ quarters: { [P[0]]: 1, [P[3]]: 1, [P[2]]: 1 } }, P[3])).toEqual([P[2], P[0]]);
    expect(analyticsRoute(parseRoute('/guru/warren-buffett/2026q2'))).toBe('/guru/[id]/[quarter]');
    expect(analyticsRoute(parseRoute('/quarters/2026q2'))).toBe('/quarters/[quarter]');
  });
  it('기록 화면은 자료를 받은 뒤 스스로 제목을 단다 (그 전에는 미리 만든 제목을 덮지 않는다)', () => {
    expect(routeMeta(parseRoute('/guru/warren-buffett/2026q2'), dataset()).pending).toBe(true);
    expect(routeMeta(parseRoute('/quarters/2026q2'), dataset()).pending).toBe(true);
    expect(routeMeta(parseRoute('/quarters'), dataset())).toMatchObject({ path: '/quarters', index: true });
  });
  it('브룩필드: 제공처의 잘못된 티커 BAMAA 를 BN 으로 모은다', () => {
    expect(normalizeTicker('bamaa')).toBe('BN');
    expect(tickerVariants('BN')).toEqual(['BN', 'BAMAA']);
    expect(tickerVariants('AAPL')).toEqual(['AAPL']);
    const out = buildWatchSection({ tickers: ['BN'], gurus: [{ id: 'bill-ackman', name_kr: '빌 애크먼' }], holdings: [{ guru_id: 'bill-ackman', ticker: 'BAMAA', company_name: 'BROOKFIELD CORP', position_type: 'STOCK', change_code: 'REDUCE', weight: 6 }], siteUrl: SITE });
    expect(out.items[0]).toMatchObject({ ticker: 'BN', url: `${SITE}/stock/BN` });
  });
  it('한글 이름·설명이 있는 종목만 검색에 내놓는다. 이름은 서로 다르다', () => {
    const stock = { ticker: 'CLS', companyName: 'Celestica', holders: [], holderCount: 8 };
    expect(stockMeta({ ...stock, nameKr: '셀레스티카' }).index).toBe(true);
    expect(stockMeta(stock).index).toBe(false);
    expect(getStockMeta('CLS')).toMatchObject({ nameKr: '셀레스티카', sector: '정보기술' });
    for (const m of Object.values(KOREAN_STOCK_META)) expect(m.desc && m.sector, m.ticker).toBeTruthy();
  });
  it('아주 작은 비중도 0% 로 적지 않는다', () => {
    expect([24.9, 9.41, 0.06, 0].map(weightText)).toEqual(['25%', '9.4%', '0.06%', '0.01% 미만']);
  });
});

describe('빌드', () => {
  const history = () => buildHistory({ rows: allRows(), gurus: GURUS });
  const build = (opts = {}) => {
    const data = dataset();
    data.gurusById['warren-buffett'].filingDate = '2027-02-16';
    const out = buildSeoPages(data, template, { siteUrl: SITE, lastmod: '2026-12-15', minHolders: 3, ...opts });
    return { ...out, data, byFile: Object.fromEntries(out.files.map((f) => [f.file, f.html])) };
  };
  it('지난 분기만 페이지로 만들고 서로 잇는다. 최신 분기는 거장 화면이 맡는다', () => {
    const { byFile, urls, rssItems } = build({ history: history() });
    expect(byFile['guru/warren-buffett/2026q2.html']).toContain('<link rel="canonical" href="https://13farcade.com/guru/warren-buffett/2026q2" />');
    expect(byFile['guru/warren-buffett/2026q3.html']).toBeUndefined();
    expect(byFile['quarters/2026q2.html']).toContain('2026년 2분기 월가 거장 13F 결산');
    expect(byFile['quarters/2026q3.html']).toBeUndefined();
    expect(byFile['guru/warren-buffett.html']).toContain('href="/guru/warren-buffett/2026q1"');
    expect(byFile['quarters.html']).toContain('href="/quarters/2025q4"');
    expect(byFile['stock/AAPL.html']).toContain('분기별 보유 거장 추이');
    expect(urls.map((u) => u.path)).toEqual(expect.arrayContaining(['/quarters', '/quarters/2026q2', '/guru/nps/2025q4']));
    expect(rssItems.some((x) => x.guid === 'quarter:2026-06-30')).toBe(true);
  });
  it('기록 파일이 없어도 나머지는 그대로 만든다', () => {
    const { byFile } = build();
    expect(byFile['quarters.html']).toContain('분기 기록실');
    expect(byFile['stock/AAPL.html']).not.toContain('분기별 보유 거장 추이');
    expect(Object.keys(byFile).some((f) => /^guru\/.+\/|^quarters\//.test(f))).toBe(false);
  });
  it('sitemap: 바뀐 날을 아는 쪽만 날짜를 적고, 앞날의 날짜는 적지 않는다', () => {
    const now = new Date('2026-12-26T00:00:00Z');
    const { urls } = build({ history: history(), now, prices: { updatedAt: '2026-12-25T22:00:00Z', prices: {} } });
    const at = Object.fromEntries(urls.map((u) => [u.path, u.lastmod]));
    expect(at['/guru/warren-buffett']).toBe('2027-02-16');
    expect(at['/guru/warren-buffett/2026q2']).toBe('2027-02-16'); // '그 뒤'가 새 공시와 비교하므로 같이 바뀐다
    expect(at['/guide']).toBe(REVISED.guide); // v28: 고친 날이 적힌 안내 페이지
    expect(at['/styles']).toBeNull();
    expect(at['/radar']).toBe('2026-12-25');
    expect(at['/quarters/2026q2']).toBe(REVISED.quarters); // 2026년 3분기 마감(11월 16일)보다 틀을 고친 날이 늦다
    expect(buildSitemap(urls, SITE)).toContain('<url><loc>https://13farcade.com/styles</loc></url>');
  });
  it('robots 태그는 한 쪽에 하나다', () => {
    const { byFile } = build();
    for (const f of ['index.html', 'app.html', 'guru/warren-buffett.html']) expect(byFile[f].match(/<meta name="robots"/g), f).toHaveLength(1);
  });
  it('공유 카드를 만든 쪽만 그 그림을 쓴다', () => {
    const { byFile } = build({ ogImages: new Map([['guru/warren-buffett', '/og/c/guru/warren-buffett.png?v=abc']]) });
    expect(byFile['guru/warren-buffett.html']).toContain('<meta property="og:image" content="https://13farcade.com/og/c/guru/warren-buffett.png?v=abc" />');
    expect(byFile['guru/nps.html']).toContain('<meta property="og:image" content="https://13farcade.com/og-image.png" />');
  });
});

describe('공유 카드', () => {
  const card = { kind: 'guru', slug: 'a', kicker: 'PORTFOLIO', code: '2026 Q3', faces: [], label: 'L', title: '<b>"제목" & 하나', sub: 's', rows: [{ label: '애플', value: '25%' }] };
  let dir;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'og-')); });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('페이지마다 한 장, 이름이 겹치지 않는다', async () => {
    const cards = collectCards(dataset(), { history: await loadHistory(), minHolders: 3 });
    const names = cards.map((c) => `${c.kind}/${c.slug}`);
    expect(new Set(names).size).toBe(names.length);
    for (const c of cards) {
      expect(names.length).toBeGreaterThan(50);
      expect(JSON.stringify(c), `${c.kind}/${c.slug}`).not.toMatch(/undefined|NaN/);
      expect(c.slug).toMatch(/^[A-Za-z0-9.-]+$/);
    }
  });
  it('글자를 이스케이프하고, 숫자가 바뀌면 주소의 v 가 바뀐다', () => {
    expect(buildOgSvg(card)).toContain('&lt;b&gt;&quot;제목&quot; &amp;');
    expect(cardVersion(card)).not.toBe(cardVersion({ ...card, rows: [{ label: '애플', value: '26%' }] }));
  });
  it('같은 카드는 다시 그리지 않고, 쓰지 않는 옛 그림은 지운다', async () => {
    const draw = vi.fn(async () => Buffer.from('PNG'));
    const opt = { root, dist: path.join(dir, 'dist'), cacheDir: path.join(dir, 'cache'), render: draw, logger: { warn: () => {} } };
    const done = await renderOgCards([card], opt);
    expect(done.get('guru/a')).toBe(`/${OG_DIR}/guru/a.png?v=${cardVersion(card)}`);
    await renderOgCards([card], opt);
    expect(draw).toHaveBeenCalledTimes(1);
    await renderOgCards([{ ...card, title: '새 제목' }], opt);
    expect(fs.readdirSync(opt.cacheDir)).toHaveLength(1);
  });
  it('그림을 못 만들어도 배포를 멈추지 않고, 폴더 밖에는 쓰지 않는다', async () => {
    const warn = vi.fn();
    const base = { root, dist: path.join(dir, 'dist'), cacheDir: null, logger: { warn } };
    expect((await renderOgCards([card], { ...base, render: async () => { throw new Error('글꼴 없음'); } })).size).toBe(0);
    expect(warn).toHaveBeenCalled();
    expect((await renderOgCards([{ ...card, slug: '../../../x' }], { ...base, render: async () => Buffer.from('x') })).size).toBe(0);
    expect(fs.existsSync(path.join(dir, 'x.png'))).toBe(false);
  });
});

describe('검색엔진 알림', () => {
  const xml = buildSitemap([{ path: '/', lastmod: '2026-12-25' }, { path: '/guide', lastmod: null }, { path: '/stock/A&B', lastmod: '2026-12-25' }], SITE);
  it('열쇠 파일 내용이 이름과 같다', () => {
    expect(INDEXNOW_KEY).toMatch(/^[a-f0-9]{32}$/);
    expect(read(`public/${INDEXNOW_KEY}.txt`)).toBe(INDEXNOW_KEY);
  });
  it('sitemap 을 읽고 바뀐 주소만 고른다 (다른 호스트는 뺀다)', () => {
    const cur = parseSitemap(`${xml}<url><loc>https://evil.example/</loc></url>`, SITE);
    expect(cur).toEqual({ [`${SITE}/`]: '2026-12-25', [`${SITE}/guide`]: '', [`${SITE}/stock/A&B`]: '2026-12-25' });
    expect(changedUrls({ ...cur, [`${SITE}/`]: '2026-12-24', [`${SITE}/old`]: '' }, cur)).toEqual([`${SITE}/`, `${SITE}/old`]);
    expect(changedUrls(cur, cur)).toEqual([]);
  });
  it('한쪽이 거절하면 그쪽만 다음에 다시 보내고, 바뀐 것이 없으면 보내지 않는다', async () => {
    const cur = parseSitemap(xml, SITE);
    const sent = [];
    const fetchImpl = async (url, init) => {
      sent.push([url, JSON.parse(init.body)]);
      return { status: url.includes('naver') ? 403 : 202, text: async () => 'no' };
    };
    const a = await notifyAll({ current: cur, siteUrl: SITE, fetchImpl });
    expect(a.results.map((r) => [r.id, r.ok, r.count])).toEqual([['naver', false, 3], ['indexnow', true, 3]]);
    expect(sent[0][1]).toMatchObject({ host: '13farcade.com', key: INDEXNOW_KEY, keyLocation: `${SITE}/${INDEXNOW_KEY}.txt` });
    sent.length = 0;
    const b = await notifyAll({ state: a.state, current: cur, siteUrl: SITE, fetchImpl: async (url) => { sent.push(url); return { status: 200 }; } });
    expect(sent).toEqual(['https://searchadvisor.naver.com/indexnow']);
    expect((await notifyAll({ state: b.state, current: cur, siteUrl: SITE, fetchImpl: () => { throw new Error('부르면 안 된다'); } })).results.every((r) => r.count === 0)).toBe(true);
  });
});

describe('자동 작업', () => {
  it('주가 동기화가 분기 기록도 만들고 올린다. 종목 페이지가 모두 주가를 받을 만큼 넓다', () => {
    const y = read('.github/workflows/sync-prices.yml');
    expect(y).toContain('node scripts/sync_history.js');
    expect(y).toContain('public/data/quarters/*.json');
    expect(PRICE_RANKED).toBeGreaterThanOrEqual(500);
    expect(PRICE_CAP).toBeGreaterThan(PRICE_RANKED);
  });
});

describe('화면', () => {
  const history = buildHistory({ rows: allRows(), gurus: GURUS });
  beforeEach(() => {
    resetHistoryCache();
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      const u = String(url);
      const file = u.includes('stock-history') ? history.stocks : u.includes('index.json') ? history.index : history.gurus[u.match(/quarters\/(.+)\.json/)?.[1]];
      return file ? { ok: true, json: async () => file } : { ok: false };
    }));
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
  it('거장의 지난 분기: 보유 종목·매매·그 뒤 비교와 제목', async () => {
    render(<GuruQuarterView data={dataset()} guruId="warren-buffett" slug="2026q2" />);
    await screen.findByTestId('quarter-holdings');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('2026년 2분기 포트폴리오');
    expect(screen.getByTestId('quarter-later').textContent).toContain('→');
    expect(document.title).toContain('워런 버핏 2026년 2분기 포트폴리오');
    expect(document.head.querySelector('meta[name="robots"]').content).toContain('index,follow');
  });
  it('없는 분기는 안내를 보여 주고 검색에 내놓지 않는다', async () => {
    render(<GuruQuarterView data={dataset()} guruId="warren-buffett" slug="2020q1" />);
    await screen.findByText('이 분기의 기록이 없어요');
    expect(document.head.querySelector('meta[name="robots"]').content).toBe('noindex,follow');
  });
  it('파일을 못 받아도 멈추지 않는다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('끊김'); }));
    render(<QuartersView data={dataset()} />);
    await screen.findByText(/기록을 불러오지 못했어요/);
    cleanup();
    render(<StockTrendCard ticker="AAPL" label="애플" data={dataset()} />);
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(screen.queryByTestId('stock-trend')).toBeNull();
  });
  it('분기 기록실과 분기 결산, 종목 추이', async () => {
    const { unmount } = render(<QuartersView data={dataset()} />);
    expect((await screen.findAllByTestId('quarter-block')).length).toBe(3);
    unmount();
    const q = render(<QuartersView data={dataset()} slug="2026q2" />);
    await screen.findByText('가장 많이 산 종목');
    q.unmount();
    render(<StockTrendCard ticker="AAPL" label="애플" data={dataset()} />);
    expect((await screen.findByTestId('stock-trend')).textContent).toContain('2026년 3분기');
  });
});
