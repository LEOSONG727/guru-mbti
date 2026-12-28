// @vitest-environment jsdom
// v33 인수·합병·분사로 바뀐 종목을 매매로 세지 않는다. 숫자는 2026년 3분기 등 실제 13F 값이다
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, within, fireEvent } from '@testing-library/react';
import { CORPORATE_EVENTS } from '../src/data/corporateEvents.js';
import { applyCorporateEvents, applyCorporateEventsToRows, eventNote, relatedEventTickers } from '../src/lib/corporateEvents.js';
import { isBuyKind, isGoneKind, isSellKind } from '../src/lib/activity.js';
import { mapGuruRow, mapHoldingRow, npsComparison } from '../src/lib/consensus.js';
import { finalizeDataset } from '../src/lib/datasetCore.js';
import { holdingCounts, topMoves } from '../src/lib/dex.js';
import { buildGuruSummary } from '../src/lib/krFormat.js';
import { buildGuruCommentary } from '../src/lib/guruCommentary.js';
import { buildActionFeed } from '../src/lib/filters.js';
import { fetchGuruTickerHistory } from '../src/lib/dataSource.js';
import { buildDigest, buildWatchSection } from '../scripts/lib/alerts/digest.js';
import { composeFiling } from '../scripts/lib/social/compose.js';
import { buildHistory, groupRows } from '../scripts/lib/history.js';
import { guruQuarterSentences, guruQuarterView } from '../src/lib/quarters.js';
import { guruBody } from '../scripts/lib/seo/render.js';
import { GuruDetailV4 } from '../src/components/GuruDetailV4.jsx';

afterEach(cleanup);
const P = '2026-09-30';
const row = (guru_id, [ticker, cusip, company_name, weight, shares_held, value_usd, change_code, change_percent, prev_shares, prev_value_usd], period_of_report = P, more = {}) => ({
  guru_id, ticker, cusip, company_name, weight, shares_held, value_usd, change_code, change_percent, prev_shares, prev_value_usd, period_of_report, position_type: 'STOCK', source: 'sec', synced_at: '2026-11-20T00:00:00Z', ...more,
});
const NPS = [
  ['NVDA', '67066G104', 'Nvidia Corporation', 7.34, 51033345, 11654995331, 'ADD', 0.39, 50834621, 10171499316],
  ['PBUS', '46138E461', 'Invesco Exch Traded Fd Tr Ii', 2.28, 47382366, 3627120117, 'HOLD', 0, 47382366, 3546096271],
  ['SNDK', '80004C200', 'Sandisk Corp', 0.19, 169196, 294382428, 'NEW', 100, 0, 0],
  ['VMRK', '29476L107', 'Vivmark Residential', 0.03, 745788, 45314079, 'ADD', 1813.7, 38971, 2647300],
  ['HEI.A', '422806208', 'Heico Corp New', 0, 15485, 3535690, 'ADD', 93.51, 8002, 2063796],
  ['RKT', '77311W101', 'Rocket Cos Inc', 0, 24967, 287370, 'REDUCE', 90.82, 271984, 4283748],
  ['EA', '285512109', 'Electronic Arts Inc', 0, 0, 0, 'SOLD', 100, 486401, 99731661],
  ['AVB', '053484101', 'Avalonbay Cmntys Inc', 0, 0, 0, 'SOLD', 100, 244469, 46128856],
  ['IONQ', '46222L108', 'Ionq Inc', 0, 0, 0, 'SOLD', 100, 73376, 3908006],
].map((r) => row('nps', r));
const app = (rows) => applyCorporateEvents(rows.map(mapHoldingRow));
const by = (list, t) => list.find((h) => h.ticker === t);
const guruRow = (id, name_kr, category = 'guru') => ({ id, name_kr, name_en: id, firm_name: id, category, period_of_report: P, filing_date: '2026-11-13', quarter: '2026-Q3', portfolio_value_usd: 158700000000, prev_portfolio_value_usd: 150000000000 });

describe('확인된 사건 표', () => {
  it('빠진 칸과 겹치는 줄이 없고, 끝난 날이 그 분기에 들어간다', () => {
    const seen = new Set();
    for (const e of CORPORATE_EVENTS) {
      const label = `${e.type} ${e.cusip || e.to} ${e.q}`;
      expect(e.q, label).toMatch(/^\d{4}-(03-31|06-30|09-30|12-31)$/);
      expect(e.date <= e.q, label).toBe(true);
      expect(new Date(e.q) - new Date(e.date), label).toBeLessThan(94 * 86400000);
      if (e.type === 'spinoff') expect(e.to && e.from && e.fromName && e.ratio > 0, label).toBeTruthy();
      else expect(e.cusip, label).toMatch(/^[0-9A-Z]{9}$/);
      if (['stock', 'mixed', 'rename'].includes(e.type)) expect(e.to && e.toName && e.ratio > 0, label).toBeTruthy();
      const key = `${e.q}|${e.cusip || e.to}`;
      expect(seen.has(key), key).toBe(false);
      seen.add(key);
    }
  });
});

describe('국민연금 2026년 3분기', () => {
  const h = app(NPS);
  it('현금으로 인수된 EA와 합병된 아발론베이는 매도가 아니다', () => {
    for (const t of ['EA', 'AVB']) {
      expect(by(h, t).kind).toBe('merged');
      expect(isSellKind(by(h, t).kind) || isBuyKind(by(h, t).kind)).toBe(false);
      expect(isGoneKind(by(h, t).kind)).toBe(true);
    }
    expect(eventNote(by(h, 'EA'))).toBe('2026년 8월 4일 사우디 국부펀드(PIF) 등의 컨소시엄에 인수돼 상장이 끝났고, 주식은 현금으로 바뀌었어요.');
    expect(eventNote(by(h, 'AVB'))).toContain('빌마크 레지덴셜(VMRK) 주식으로 바뀌었어요');
  });
  it('빌마크는 +1,814%가 아니라 받은 주식을 뺀 +3.3%다', () => {
    const v = by(h, 'VMRK');
    expect(v.prevShares).toBe(Math.round(38971 + 244469 * 2.793));
    expect([v.kind, v.pct]).toEqual(['add', 3.33]);
    expect(v.prevValueUsd).toBe(2647300 + 46128856);
    expect(eventNote(v)).toContain('합병으로 받은 주식은 빼고 계산했어요');
  });
  it('진짜 매매는 그대로 둔다', () => {
    expect([by(h, 'IONQ').kind, by(h, 'SNDK').kind, by(h, 'RKT').kind, by(h, 'RKT').pct]).toEqual(['sell', 'new', 'reduce', 90.82]);
    expect(by(h, 'IONQ').event).toBeUndefined();
  });
  it('매매 수·TOP 3·요약·해설·피드에서 빠지고, 빠진 까닭을 밝힌다', () => {
    expect(holdingCounts(h)).toMatchObject({ buy: 4, newCount: 1, sell: 2, exitCount: 1, reduceCount: 1, hold: 1, mergedCount: 2 });
    expect(topMoves(h, 5).sells.map((x) => x.ticker)).toEqual(['IONQ', 'RKT']);
    const guru = mapGuruRow(guruRow('nps', '국민연금', 'institution'));
    const [, two, three] = buildGuruSummary(guru, h);
    expect(two).toContain('+93.5%');
    expect(two).not.toMatch(/빌마크|VMRK|1,?81\d/);
    expect(three).toContain('전량 매도는 1종목');
    expect(three).toContain('인수·합병으로 사라진 2종목');
    const text = buildGuruCommentary(guru, h).analysis.join(' ');
    expect(text).toContain('전량 매도 1');
    expect(text).toContain('매도로 세지 않았습니다');
    expect(text).not.toMatch(/전부 판 종목 가운데[^.]*일렉트로닉 아츠/);
    const data = finalizeDataset({ gurus: [guru], holdings: NPS.map(mapHoldingRow) }, 'live');
    expect(buildActionFeed(data).map((x) => x.ticker)).not.toContain('EA');
    expect(data.stocks.find((s) => s.ticker === 'EA')).toMatchObject({ exitCount: 0, sellCount: 0, holderCount: 0 });
    expect(npsComparison(data.holdings, data.stocks, 'nps', 'nps').map((x) => x.ticker)).not.toContain('AVB');
  });
});

describe('사정이 다른 경우', () => {
  const one = (id, rows, period = P) => app(rows.map((r) => row(id, r, period)));
  it('합병 상대 주식도 분기 말에 없으면 정말로 판 것이다', () => {
    const [h] = one('andreas-halvorsen', [['AVB', '053484101', 'Avalonbay', 0, 0, 0, 'SOLD', 100, 1339782, 250000000]]);
    expect(h.kind).toBe('sell');
    expect(eventNote(h)).toContain('바뀐 주식도 분기 말에 남아 있지 않아');
  });
  it('받은 뒤에 판 것은 축소로, 받은 것보다 더 산 것은 추가로 다시 정한다', () => {
    const cut = one('joel-greenblatt', [['AVB', '053484101', 'Avalonbay', 0, 0, 0, 'SOLD', 100, 152176, 1], ['VMRK', '29476L107', 'Vivmark', 0.1, 30384, 1, 'REDUCE', 79.73, 149905, 1]]);
    expect([by(cut, 'VMRK').kind, by(cut, 'VMRK').pct]).toEqual(['reduce', 94.72]);
    const more = one('kic', [['AVB', '053484101', 'Avalonbay', 0, 0, 0, 'SOLD', 100, 21074, 1], ['VMRK', '29476L107', 'Vivmark', 0.1, 245137, 1, 'ADD', 333.27, 56578, 1]]);
    expect([by(more, 'VMRK').kind, Math.round(by(more, 'VMRK').pct)]).toEqual(['add', 112]);
  });
  it('1:1로 바뀐 주식은 신규가 아니라 유지다 (프렘 왓사 올라 → 에퀴녹스)', () => {
    const h = one('prem-watsa', [['ORLA', '68634K106', 'Orla Mng Ltd New', 0, 0, 0, 'SOLD', 100, 58399504, 1], ['EQX', '29446Y502', 'Equinox Gold Corp', 20, 58399504, 649000000, 'NEW', 100, 0, 0]]);
    expect([by(h, 'ORLA').kind, by(h, 'EQX').kind, by(h, 'EQX').pct]).toEqual(['merged', 'hold', null]);
  });
  it('이름과 증권 코드만 바뀐 종목은 옛 줄을 지우고 이어서 비교한다', () => {
    const h = one('situational-awareness', [['09173B107', '09173B107', 'Bitfarms Ltd', 0, 0, 0, 'SOLD', 100, 19875840, 1], ['KEEL', '486917107', 'Keel Infrastructure', 1, 26451393, 1, 'NEW', 100, 0, 0]], '2026-06-30');
    expect(h.map((x) => [x.ticker, x.kind, x.pct])).toEqual([['KEEL', 'add', 33.08]]);
    const split = one('philippe-laffont', [['15961R105', '15961R105', 'Chargepoint', 0, 0, 0, 'SOLD', 100, 3081752, 1], ['CHPT', '15961R303', 'Chargepoint', 1, 154086, 1, 'NEW', 100, 0, 0]], '2025-09-30');
    expect(split.map((x) => [x.ticker, x.kind])).toEqual([['CHPT', 'hold']]);
  });
  it('받은 몫을 알 수 없는 인수는 상대 종목의 증감률을 말하지 않는다', () => {
    const h = one('george-soros', [['BLD', '89055F103', 'Topbuild', 0, 0, 0, 'SOLD', 100, 50000, 1], ['QXO', '82846H405', 'Qxo Inc', 1, 800000, 1, 'ADD', 1505.3, 49835, 1]]);
    expect([by(h, 'BLD').kind, by(h, 'QXO').kind, by(h, 'QXO').pct]).toEqual(['merged', 'add', null]);
    expect(eventNote(by(h, 'QXO'))).toContain('섞여 있을 수 있어요');
  });
  it('인수한 쪽의 거장이면 그렇게 적는다', () => {
    const [h] = one('nelson-peltz', [['JHG', 'G4474Y214', 'Janus Henderson', 0, 0, 0, 'SOLD', 100, 31867800, 1]]);
    expect(eventNote(h)).toContain('이 거장 쪽도 인수에 참여했어요');
  });
  it('분사로 받은 만큼 이하면 매수가 아니고, 더 많으면 신규 그대로다', () => {
    const got = one('tom-gayner', [['SPGI', '78409V104', 'S&P Global', 1, 117690, 1, 'HOLD', 0, 117690, 1], ['MBGL', '60744M106', 'Mobility Global', 0.1, 117690, 1, 'NEW', 100, 0, 0]]);
    expect(by(got, 'MBGL').kind).toBe('spunoff');
    expect(isBuyKind(by(got, 'MBGL').kind)).toBe(false);
    expect(by(got, 'MBGL').weight).toBeGreaterThan(0);
    const bought = one('joel-greenblatt', [['SPGI', '78409V104', 'S&P Global', 1, 48713, 1, 'ADD', 20, 40578, 1], ['MBGL', '60744M106', 'Mobility Global', 0.1, 2480506, 1, 'NEW', 100, 0, 0]]);
    expect(by(bought, 'MBGL').kind).toBe('new');
  });
  it('같은 티커라도 분기가 다르거나 증권 코드가 다르면 건드리지 않는다', () => {
    expect(one('nps', [['EA', '285512109', 'EA', 0, 0, 0, 'SOLD', 100, 10, 1]], '2026-06-30')[0].kind).toBe('sell');
    expect(one('nps', [['K', '999999999', 'Another K', 0, 0, 0, 'SOLD', 100, 10, 1]], '2025-12-31')[0].kind).toBe('sell');
  });
});

describe('메일·소셜·분기 기록·종목 추이', () => {
  const gurus = [guruRow('nps', '국민연금', 'institution')];
  it('메일과 소셜 문구도 매도·매수로 싣지 않는다', () => {
    const d = buildDigest({ quarter: '2026-Q3', gurus, holdings: NPS, siteUrl: 'https://13farcade.com' });
    expect(d.stats).toMatchObject({ newBuys: 1, soldOut: 1 });
    const w = buildWatchSection({ tickers: ['EA'], gurus, holdings: NPS, siteUrl: 'https://13farcade.com' });
    expect(w.items[0].moves[0].action).toContain('매도 아님');
    const post = composeFiling({ guru: gurus[0], holdings: NPS });
    expect(JSON.stringify(post)).not.toMatch(/일렉트로닉|아발론|1,?81[34]/);
    expect(applyCorporateEventsToRows(NPS).find((r) => r.ticker === 'EA').change_code).toBe('MERGED');
  });
  const q = (guru_id, period_of_report, ticker, cusip, shares, change_code, change_percent = null) => ({ guru_id, period_of_report, quarter: 'x', ticker, cusip, company_name: ticker, position_type: 'STOCK', shares, value_usd: shares * 10, weight: shares ? 1 : 0, change_code, change_percent, filing_url: null });
  const QR = [
    q('nps', '2026-06-30', 'EA', '285512109', 486401, null), q('nps', '2026-06-30', 'AVB', '053484101', 244469, null), q('nps', '2026-06-30', 'VMRK', '29476L107', 38971, null), q('nps', '2026-06-30', 'IONQ', '46222L108', 73376, null),
    q('nps', P, 'EA', '285512109', 0, 'SOLD', 100), q('nps', P, 'AVB', '053484101', 0, 'SOLD', 100), q('nps', P, 'VMRK', '29476L107', 745788, 'ADD', 1813.7), q('nps', P, 'IONQ', '46222L108', 0, 'SOLD', 100),
  ];
  it('분기 기록은 직전 분기 행에서 주식 수를 찾아 다시 분류하고, 글 통계용으로는 공시 그대로 준다', () => {
    const fixed = groupRows(QR).get('nps').get(P).stocks;
    expect([fixed.get('EA').changeCode, fixed.get('AVB').kind, fixed.get('VMRK').pct, fixed.get('IONQ').changeCode]).toEqual(['MERGED', 'merged', 3.33, 'SOLD']);
    const raw = groupRows(QR, { events: false }).get('nps').get(P).stocks;
    expect([raw.get('EA').changeCode, raw.get('VMRK').pct]).toEqual(['SOLD', 1813.7]);
    const rec = buildHistory({ rows: QR, gurus: [{ id: 'nps', category: 'institution' }] }).gurus.nps;
    expect(rec.quarters[P].counts).toEqual({ new: 0, add: 1, reduce: 0, sold: 1, merged: 2 });
    expect(rec.quarters[P].sold.map(([t]) => t)).toEqual(['IONQ']);
    const guru = { ...mapGuruRow(gurus[0]), periodOfReport: '2026-12-31' };
    expect(guruQuarterSentences(guruQuarterView(rec, P, { guru }), guru).join(' ')).toContain('인수·합병으로 사라진 2종목');
  });
  it('종목 추이 화면은 합병 상대의 행을 함께 받아 계산하고, 물어본 종목만 돌려준다', async () => {
    expect(relatedEventTickers('VMRK')).toContain('AVB');
    expect(relatedEventTickers('AAPL')).toEqual([]);
    let asked;
    const chain = { select: () => chain, eq: () => chain, in: (_c, list) => ((asked = list), chain), order: async () => ({ data: QR.filter((r) => asked.includes(r.ticker)), error: null }) };
    const { rows } = await fetchGuruTickerHistory('nps', 'VMRK', { client: { from: () => chain }, configured: true });
    expect(rows.map((r) => [r.ticker, r.changeCode, r.pct])).toEqual([['VMRK', null, null], ['VMRK', 'ADD', 3.33]]);
  });
});

describe('화면', () => {
  const guru = mapGuruRow(guruRow('nps', '국민연금', 'institution'));
  const data = finalizeDataset({ gurus: [guru], holdings: NPS.map(mapHoldingRow) }, 'live');
  it('구루 화면은 인수·합병을 따로 보여 주고 매도 칸에는 넣지 않는다', () => {
    const { container, getByRole } = render(<GuruDetailV4 data={data} guruId="nps" />);
    expect(container.textContent).toContain('전량 1 · 축소 1');
    expect(container.textContent).toContain('+3.3%');
    expect(container.textContent).not.toMatch(/1,?81[34]/);
    fireEvent.click(getByRole('tab', { name: /^인수·합병/ }));
    expect(container.textContent).toContain('빌마크 레지덴셜(VMRK) 주식으로 바뀌었어요');
    expect(within(container).queryByRole('tab', { name: /^분사로 받음/ })).toBeNull();
  });
  it('검색용 페이지도 같은 말을 한다', () => {
    const html = guruBody(data.gurusById.nps, data.holdingsByGuru.nps, { stockPages: new Map(), profile: null, allGurus: data.gurus });
    const sold = html.split('전량 매도한 종목')[1].split('<h2')[0];
    expect(sold).not.toMatch(/EA|AVB/);
    expect(html).toContain('인수·합병으로 사라진 종목');
  });
});
