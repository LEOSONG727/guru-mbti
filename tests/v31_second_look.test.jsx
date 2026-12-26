// @vitest-environment jsdom
// v31 두 번째 점검: SEC 원문과 대조해 찾은 오류가 다시 생기지 않게 막는다
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { securityLabel, shareRenames, tickerForCusip } from '../scripts/lib/sec/cusipRename.js';
import { KNOWN_SPLITS } from '../scripts/lib/sec/splits.js';
import { applyFilingFix, findPriceOutliers } from '../scripts/lib/sec/filingFixes.js';
import { aggregatePositions } from '../scripts/lib/sec/infotable.js';
import { syncPrices, parseYahooChart } from '../scripts/lib/prices.js';
import { adjustedHistory, buildTimeMachine, groupHoldings } from '../scripts/lib/timemachine.js';
import { GURU_NAMES_KR, guruNameKr } from '../src/lib/guruNames.js';
import { mapGuruRow } from '../src/lib/consensus.js';
import { splitFactor } from '../src/lib/splitAdjust.js';
import { resolvePriceSummary } from '../src/lib/stockPrice.js';
import { buildDiscountPicks } from '../src/lib/radar.js';
import { filingNote } from '../src/data/filingNotes.js';
import { ServiceAboutPage, GuidePage } from '../src/components/InfoPages.jsx';

afterEach(cleanup);
const ROOT = path.resolve(import.meta.dirname, '..');
const read = (f) => readFileSync(path.join(ROOT, f), 'utf8');
const walk = (dir) => readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));

describe('자료 수집: 원문 대조로 찾은 것', () => {
  it('CUSIP 이 바뀌기 전에 이미 판 거장에게도 같은 변경을 적용하고, 두 CUSIP 을 함께 가진 거장은 건드리지 않는다', () => {
    const pos = (cusip) => ({ key: `${cusip}|STOCK`, cusip, positionType: 'STOCK' });
    const kept = { loaded: [{ period: 'q2', positions: [pos('NEW000001')] }, { period: 'q1', positions: [pos('OLD000001')] }], renames: new Map([['OLD000001|STOCK', 'NEW000001|STOCK']]) };
    const sold = { loaded: [{ period: 'q2', positions: [] }, { period: 'q1', positions: [pos('OLD000001')] }], renames: new Map() };
    const both = { loaded: [{ period: 'q1', positions: [pos('OLD000001'), pos('NEW000001')] }], renames: new Map() };
    const [a, b, c] = shareRenames([kept, sold, both]);
    expect(a.get('OLD000001|STOCK')).toBe('NEW000001|STOCK');
    expect(b.get('OLD000001|STOCK')).toBe('NEW000001|STOCK');
    expect(c.size).toBe(0);
  });
  it('인수·상장폐지로 티커를 못 찾는 종목은 마지막 티커를, 이름이 바뀐 티커는 지금 티커를 쓴다', () => {
    expect(tickerForCusip('881624209', null)).toBe('TEVA');
    expect(tickerForCusip('26614N102', 'DWDP')).toBe('DD');
    expect(tickerForCusip('037833100', 'AAPL')).toBe('AAPL');
    expect(tickerForCusip('G9460G101', 'VALN')).toBe('VAL'); // 발라리스. OpenFIGI 가 다른 나라 티커를 준다
    expect(tickerForCusip('999999999', null)).toBeNull();
  });
  it('보통주로 오해할 증권에는 표시를 붙인다', () => {
    expect(securityLabel('DEP SHS RP1/20 A')).toBe(' (우선주)');
    expect(securityLabel('UNIT 05/15/2027')).toBe(' (전환 유닛)');
    expect(securityLabel('UNIT SER 1')).toBe(''); // QQQ
    expect(securityLabel('*W EXP 09/09/2027')).toBe(' (워런트)');
    expect(securityLabel('CAP STK CL A')).toBe('');
  });
  it('듀폰 2026년 6월 1:3 병합이 분할표에 있다', () => {
    expect(KNOWN_SPLITS['26614N201']).toEqual([{ date: '2026-06-24', ratio: [1, 3] }]);
  });
  it('주식 수와 금액이 뒤바뀐 신고는 확인한 접수번호만 바로잡고, 비슷한 줄은 알리기만 한다', () => {
    const row = { cusip: 'G4766E116', shares: 257785398, value: 10692053 };
    expect(applyFilingFix('0000949509-25-000007', row)).toMatchObject({ shares: 10692053, value: 257785398 });
    expect(applyFilingFix('0000000000-25-000001', row)).toBe(row);
    expect(applyFilingFix('0001104659-26-096910', { cusip: '22788C105', shares: 94500, value: 18029183 })).toMatchObject({ shares: 94500, value: 72116732 }); // 아크의 크라우드스트라이크
    const p = (guruId, shares, value) => ({ guruId, period: 'q', positions: [{ cusip: 'X', positionType: 'STOCK', shares, value, nameOfIssuer: 'X' }] });
    const out = findPriceOutliers([p('a', 1e6, 24e6), p('b', 2e6, 48e6), p('c', 24e6, 1e6)]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ guruId: 'c', swapped: true });
  });
  it('전환사채를 주식(SH)으로 적은 줄은 주식으로 세지 않는다', () => {
    const r = (cusip, sharesType) => ({ nameOfIssuer: 'BLOOM', titleOfClass: 'NOTE', cusip, value: 100, shares: 10, sharesType, putCall: null });
    const { positions, prnCount } = aggregatePositions([r('093712AH0', 'SH'), r('093712107', 'SH')]);
    expect(positions.map((x) => x.cusip)).toEqual(['093712107']);
    expect(prnCount).toBe(1);
  });
});

describe('주가: 거래가 끝난 종목과 새로 상장한 종목', () => {
  const T = Date.parse('2026-12-24T21:00:00Z') / 1000;
  const chart = (price, { at = T, first = 0 } = {}) => ({ chart: { result: [{ meta: { regularMarketPrice: price, regularMarketTime: at, firstTradeDate: first, regularMarketChangePercent: 0 }, indicators: { quote: [{ close: [50, price] }] } }] } });
  const run = (map, existingData = null, now = new Date('2026-12-26T00:00:00Z')) =>
    syncPrices({
      tickers: ['SPY', 'QQQ', ...Object.keys(map)], existingData, spacingMs: 0, retries: 0, now, logger: {},
      fetchImpl: async (u) => {
        const t = Object.keys(map).find((k) => u.includes(`/${k}?`));
        if (t && !map[t]) return { ok: false, status: 404 };
        return { ok: true, status: 200, json: async () => (t ? map[t] : chart(100)) };
      },
    });
  it('일주일 넘게 거래가 없는 종목은 지금 주가로 보여 주지 않는다', async () => {
    const { payload, stats } = await run({ EA: chart(209.7, { at: T - 40 * 86400 }), KO: chart(70) });
    expect(payload.prices.EA).toBeUndefined();
    expect(payload.prices.KO.p).toBe(70);
    expect(stats.ended).toEqual(['EA']);
    expect(JSON.stringify(payload)).not.toContain('traded');
  });
  it('못 받은 종목은 일주일까지만 예전 값을 쓴다', async () => {
    const first = await run({ EA: null }, { prices: { EA: { p: 209.7, p1y: 209, r1y: 0, d1: 0 } } }, new Date('2026-12-20T00:00:00Z'));
    expect(first.payload.prices.EA).toMatchObject({ p: 209.7, since: '2026-12-20' });
    const later = await run({ EA: null }, first.payload, new Date('2026-12-26T00:00:00Z'));
    expect(later.payload.prices.EA.since).toBe('2026-12-20');
    const gone = await run({ EA: null }, later.payload, new Date('2026-12-29T00:00:00Z'));
    expect(gone.payload.prices.EA).toBeUndefined();
  });
  it('상장한 지 1년이 안 된 종목에는 1년 수익률이 없다', () => {
    expect(parseYahooChart(chart(60, { first: T - 100 * 86400 }))).toMatchObject({ p: 60, p1y: null, r1y: null });
    expect(parseYahooChart(chart(60, { first: T - 900 * 86400 })).r1y).toBe(20);
  });
});

describe('분기 말 뒤의 주식 분할', () => {
  const data = {
    status: 'ready', latestPeriod: '2026-09-30',
    gurusById: { g: { id: 'g', nameKr: '거장', category: 'guru' } },
    holdings: [{ guruId: 'g', ticker: 'SNDK', companyName: 'Sandisk', weight: 5, valueUsd: 1739.89 * 1000, sharesHeld: 1000, positionType: 'STOCK', kind: 'add' }],
  };
  const prices = { status: 'ready', prices: { SNDK: { p: 87.46, p1y: 30, r1y: 191.5, d1: 0, s: [['2026-11-20', 8]] } } };
  it('보고가를 나눈 뒤의 단위로 바꿔 견준다 (샌디스크 8:1)', () => {
    expect(splitFactor(prices.prices.SNDK, '2026-09-30')).toBe(8);
    expect(splitFactor(prices.prices.SNDK, '2026-12-31')).toBe(1); // 다음 분기 공시부터는 이미 새 단위
    expect(splitFactor(prices.prices.SNDK, null)).toBe(1);
    expect(resolvePriceSummary('SNDK', data, prices)).toMatchObject({ avgReported: 217.49, diffPct: -59.8, split: 8 });
    expect(buildDiscountPicks(data, prices)[0]).toMatchObject({ ticker: 'SNDK', reportedPrice: 217.49, discountPct: -59.8 });
  });
  it('야후 응답에서 분할을 읽고, 1년 수익률은 하루 단위 첫 값에서 센다', () => {
    const q = parseYahooChart({ chart: { result: [{ meta: { regularMarketPrice: 20 }, events: { splits: { 1: { date: Date.parse('2026-11-20T14:30:00Z') / 1000, numerator: 8, denominator: 1 }, 2: { date: Date.parse('2026-06-24T13:30:00Z') / 1000, numerator: 1, denominator: 3 } } }, indicators: { quote: [{ close: [16, 30, 20] }] } }] } });
    expect(q).toMatchObject({ p1y: 16, r1y: 25, s: [['2026-06-24', 1 / 3], ['2026-11-20', 8]] });
    expect(read('scripts/lib/prices.js')).toContain('range=1y&interval=1d&events=split');
  });
});

describe('따라사기 타임머신: 담은 비중', () => {
  it('전체 비중을 기준으로 세고, 비중이 큰데 빠진 종목을 알려 준다', () => {
    const dates = Array.from({ length: 480 }, (_, i) => new Date(Date.UTC(2025, 5, 1) + i * 86400000).toISOString().slice(0, 10));
    const flat = { dates, close: dates.map(() => 10), adj: dates.map(() => 10) };
    const row = (ticker, weight, period) => ({ guru_id: 'g', period_of_report: period, ticker, position_type: 'STOCK', shares: weight, value_usd: weight * 10, weight });
    const rows = ['2025-06-30', '2026-06-30'].flatMap((p) => [row('AAA', 80, p), row('GONE', 15, p), ...Array.from({ length: 100 }, (_, i) => row(`T${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + Math.floor(i / 26))}`, 0.05, p))]);
    const quotes = new Map([['SPY', flat], ['QQQ', flat], ['AAA', flat]]);
    const { payload, missing } = buildTimeMachine({ holdings: groupHoldings(rows), quotes });
    expect(payload.gurus.g.coverage).toBe(80);
    expect(missing.map((m) => m.ticker)).toEqual(['GONE', 'GONE']);
  });
});

describe('따라사기 타임머신: 신고 단가와 종가가 다른 종목', () => {
  const m = (o) => new Map(Object.entries(o));
  it('분사로 옛 종가가 깎인 종목은 같은 회사로 본다', () => {
    expect(adjustedHistory(m({ q1: 1.241, q2: 1.241, q3: 1 }), 'q1', 1.241)).toBe(true); // 페덱스
    expect(adjustedHistory(m({ q1: 6.67, q2: 6.66, q3: 6.665 }), 'q3', 6.665)).toBe(true); // 코르테바: 공시 뒤에 분사
  });
  it('배수가 제멋대로이거나 이 신고만 다르면 뺀다', () => {
    expect(adjustedHistory(m({ q1: 7.43, q2: 5.71, q3: 13.9 }), 'q1', 7.43)).toBe(false); // 다른 나라 회사의 티커
    expect(adjustedHistory(m({ q1: 1, q2: 1 }), 'q1', 0.3)).toBe(false); // 신고 실수
    expect(adjustedHistory(undefined, 'q1', 1)).toBe(false);
  });
});

describe('이름·문구', () => {
  it('한 사람은 어디서나 한 이름으로 나온다', () => {
    expect(guruNameKr('carl-icahn', '카를 아이칸')).toBe('칼 아이칸');
    expect(mapGuruRow({ id: 'seth-klarman', name_kr: '세스 클라르만' }).nameKr).toBe('세스 클라만');
    expect(mapGuruRow({ id: 'nps', name_kr: '국민연금' }).nameKr).toBe('국민연금');
    const files = ['src', 'scripts'].flatMap(walk).filter((f) => /\.(js|jsx|mjs|json)$/.test(f) && !['src/lib/seo.js', 'src/lib/guruNames.js'].includes(f.split(path.sep).join('/')));
    expect(files.filter((f) => /카를 아이칸|클라르만|클라먼|그린블랫/.test(read(f)))).toEqual([]);
    expect(Object.keys(GURU_NAMES_KR)).toHaveLength(4);
  });
  it('안내 글이 실제 자료와 어긋나지 않는다', () => {
    const { container } = render(<><ServiceAboutPage /><GuidePage /></>);
    const text = container.textContent + read('scripts/lib/seo/render.js');
    for (const bad of ['N/A로', '2026년에 13F-HR을 실제로 제출한 곳만', '10%대 이하', '강한 신호', '강한 확신의 신호']) expect(text, bad).not.toContain(bad);
    expect(read('src/components/RankingView.jsx')).not.toContain('외부 주가 데이터 없음');
  });
  it('오크트리의 3분기 목록이 없는 까닭은 그 분기에만 보인다', () => {
    expect(filingNote({ id: 'howard-marks', periodOfReport: '2026-06-30' })).toContain('13F-NT');
    expect(filingNote({ id: 'howard-marks', periodOfReport: '2026-12-31' })).toBeNull();
    expect(filingNote({ id: 'nps', periodOfReport: '2026-06-30' })).toBeNull();
  });
});

describe('글의 1년 따라 사기 숫자', () => {
  it('같은 날짜의 타임머신 자료와 어긋나지 않는다 (v30 은 빠진 종목이 있는 옛 숫자를 묶어 두고 있었다)', () => {
    const { copy } = JSON.parse(read('docs/articles/2026q3.json'));
    const tm = JSON.parse(read('public/data/timemachine.json'));
    if (tm.dates.at(-1) !== copy.to) return; // 타임머신은 날마다 새 주가로 바뀐다
    for (const [id, g] of Object.entries(copy.gurus)) {
      expect(Math.abs(tm.gurus[id].filed.at(-1) - 100 - g.filed), id).toBeLessThan(0.3);
      expect(Math.abs(tm.gurus[id].instant.at(-1) - 100 - g.instant), id).toBeLessThan(0.3);
    }
  });
  it('계산 방법 글에 담지 못한 비중을 적는다', async () => {
    const { ARTICLE_BODIES } = await import('../src/data/articles/bodies.js');
    const box = JSON.stringify(ARTICLE_BODIES['copy-13f-one-year']);
    expect(box).toContain('전체의 90%를 채울 때까지만');
    expect(box).toContain('인수되거나 상장 폐지돼 주가를 구할 수 없는 종목');
    expect(box).not.toContain('0.1%도 안 되는');
  });
});
