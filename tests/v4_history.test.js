import { describe, it, expect, vi } from 'vitest';
import { computePositionHistory } from '../scripts/lib/sec/history.js';
import { runSecSync, submissionsUrl, toQuarterlyRows } from '../scripts/lib/sec/sync_sec_core.js';
import { mapHoldingRow, mapGuruRow, consensusHoldings, buildStockIndex } from '../src/lib/consensus.js';
import { finalizeDataset } from '../src/lib/dataSource.js';

// ── 6개 분기 fixture (최신 → 과거) ─────────────────────────────
// 각 포지션: [cusip, shares, value, putCall?]
const P = (cusip, shares, value, positionType = 'STOCK') => ({ key: `${cusip}|${positionType}`, cusip, positionType, shares, value, nameOfIssuer: cusip });
const SIX = [
  // 2026-Q3 (최신)
  { period: '2026-09-30', positions: [P('AAPL00001', 160, 400), P('NVDA00001', 300, 300), P('KO0000001', 100, 100), P('TSLA00001', 10, 50), P('NEW000001', 50, 150)] },
  // 2026-Q2
  { period: '2026-06-30', positions: [P('AAPL00001', 200, 500), P('NVDA00001', 200, 180), P('KO0000001', 100, 95), P('TSLA00001', 40, 160), P('GONE00001', 70, 70)] },
  // 2026-Q1
  { period: '2026-03-31', positions: [P('AAPL00001', 250, 550), P('NVDA00001', 100, 80), P('KO0000001', 100, 90), P('TSLA00001', 60, 210), P('GONE00001', 70, 60)] },
  // 2025-Q4
  { period: '2025-12-31', positions: [P('AAPL00001', 250, 520), P('NVDA00001', 50, 35), P('KO0000001', 100, 88), P('GONE00001', 70, 65)] },
  // 2025-Q3
  { period: '2025-09-30', positions: [P('AAPL00001', 250, 480), P('KO0000001', 100, 85), P('TSLA00001', 80, 300)] },
  // 2025-Q2 (가장 오래된 분기: 직전 비교 없음)
  { period: '2025-06-30', positions: [P('AAPL00001', 200, 380), P('KO0000001', 100, 80), P('TSLA00001', 80, 280)] },
];

describe('computePositionHistory — 4~6개 분기 지표', () => {
  const { metrics, quarterRows } = computePositionHistory(SIX);
  const m = (cusip, t = 'STOCK') => metrics.get(`${cusip}|${t}`);

  it('buying_streak: NVDA 는 2025-Q4 신규 이후 3분기 연속 추가 → 4', () => {
    // Q4 NEW(0→50), Q1 ADD(→100), Q2 ADD(→200), Q3 ADD(→300)
    expect(m('NVDA00001')).toMatchObject({ buyingStreak: 4, sellingStreak: 0, holdingQuarters: 4, firstHeldQuarter: '2025-Q4', firstHeldBeforeWindow: false });
  });

  it('selling_streak: AAPL 은 최근 2분기 연속 축소 → 2 (그 전 분기는 유지라 끊김)', () => {
    // Q4→Q1 동일(250) = 유지, Q1→Q2 축소, Q2→Q3 축소 ⇒ 2
    expect(m('AAPL00001').sellingStreak).toBe(2);
    expect(m('AAPL00001').buyingStreak).toBe(0);
  });

  it('TSLA: 3분기 연속 축소 + 중간 공백 후 재매수 → 최초 보유는 재매수 분기', () => {
    // Q3'25 80 → Q4'25 0(SOLD) → Q1'26 60(NEW) → Q2 40(REDUCE) → Q3 10(REDUCE)
    expect(m('TSLA00001')).toMatchObject({ sellingStreak: 2, buyingStreak: 0, holdingQuarters: 3, firstHeldQuarter: '2026-Q1', firstHeldBeforeWindow: false });
  });

  it('장기 보유: KO 는 수집 창 전체(6분기) 보유 → before_window=true, 매매 streak 0', () => {
    expect(m('KO0000001')).toMatchObject({ holdingQuarters: 6, firstHeldQuarter: '2025-Q2', firstHeldBeforeWindow: true, buyingStreak: 0, sellingStreak: 0 });
  });

  it('이번 분기 전량 매도: GONE → selling_streak 1, 보유 0분기, 최초 보유 없음', () => {
    expect(m('GONE00001')).toMatchObject({ sellingStreak: 1, buyingStreak: 0, holdingQuarters: 0, firstHeldQuarter: null });
  });

  it('신규 편입: NEW → buying_streak 1, 보유 1분기', () => {
    expect(m('NEW000001')).toMatchObject({ buyingStreak: 1, holdingQuarters: 1, firstHeldQuarter: '2026-Q3' });
  });

  it('peak_weight: 수집 창 내 최고 비중과 그 분기', () => {
    // TSLA 비중: Q2'25 280/740=37.84, Q3'25 300/865=34.68, Q1'26 210/990=21.21 ...
    expect(m('TSLA00001')).toMatchObject({ peakWeight: 37.84, peakWeightQuarter: '2025-Q2' });
    // NVDA: Q3'26 300/1000 = 30.0 가 최고
    expect(m('NVDA00001')).toMatchObject({ peakWeight: 30, peakWeightQuarter: '2026-Q3' });
    expect(m('AAPL00001').historyQuarters).toBe(6);
  });

  it('분기별 행: 가장 오래된 분기는 변동 판정 없음(null), 중간 SOLD 행 포함', () => {
    expect(quarterRows.filter((r) => r.period === '2025-06-30').every((r) => r.changeCode === null)).toBe(true);
    const tslaQ4 = quarterRows.find((r) => r.period === '2025-12-31' && r.cusip === 'TSLA00001');
    expect(tslaQ4).toMatchObject({ changeCode: 'SOLD', shares: 0, weight: 0, prevShares: 80 });
    expect(quarterRows.find((r) => r.period === '2026-09-30' && r.cusip === 'NVDA00001')).toMatchObject({ changeCode: 'ADD', changePct: 50, weight: 30 });
  });

  it('4개 분기만 있어도 동작 · 옵션은 별도 키', () => {
    const four = SIX.slice(0, 4).map((q, i) => (i === 0 ? { ...q, positions: [...q.positions, P('NVDA00001', 999, 90, 'PUT')] } : q));
    const r = computePositionHistory(four);
    expect(r.metrics.get('KO0000001|STOCK')).toMatchObject({ holdingQuarters: 4, firstHeldBeforeWindow: true, historyQuarters: 4 });
    expect(r.metrics.get('NVDA00001|PUT')).toMatchObject({ buyingStreak: 1 });
    expect(r.metrics.get('NVDA00001|STOCK').buyingStreak).toBe(3); // 창이 4분기면 Q4'25 NEW 는 가장 오래된 분기라 판정 제외
    expect(computePositionHistory([])).toEqual({ quarterRows: [], metrics: new Map() });
  });
});

// ── 동기화: 6개 분기 수집 · 히스토리 저장 · 최선 노력 ─────────────
const NS = 'http://www.sec.gov/edgar/document/thirteenf/informationtable';
const xmlOf = (ps) =>
  `<informationTable xmlns="${NS}">` +
  ps.map((p) => `<infoTable><nameOfIssuer>CO ${p.cusip}</nameOfIssuer><titleOfClass>COM</titleOfClass><cusip>${p.cusip}</cusip><value>${p.value}</value><shrsOrPrnAmt><sshPrnamt>${p.shares}</sshPrnamt><sshPrnamtType>SH</sshPrnamtType></shrsOrPrnAmt></infoTable>`).join('') +
  '</informationTable>';
const primaryOf = (ps) =>
  `<edgarSubmission xmlns="http://www.sec.gov/edgar/thirteenffiler"><formData><coverPage/><summaryPage><tableEntryTotal>${ps.length}</tableEntryTotal><tableValueTotal>${ps.reduce((s, p) => s + p.value, 0)}</tableValueTotal></summaryPage></formData></edgarSubmission>`;

function fakeSecHistory({ brokenPeriod = null } = {}) {
  const routes = {};
  const accs = SIX.map((q, i) => [`h-${i}`, q.period.replace(/-\d\d$/, '-15'), q.period]);
  routes[submissionsUrl('9')] = {
    name: 'HISTORY CAPITAL LLC',
    filings: { recent: { accessionNumber: accs.map((a) => a[0]), form: accs.map(() => '13F-HR'), filingDate: accs.map((a) => a[1]), reportDate: accs.map((a) => a[2]) } },
  };
  SIX.forEach((q, i) => {
    const base = `https://www.sec.gov/Archives/edgar/data/9/h${i}`;
    routes[`${base}/primary_doc.xml`] = primaryOf(q.positions);
    routes[`${base}/index.json`] = { directory: { item: [{ name: 'primary_doc.xml' }, { name: 'info.xml' }] } };
    routes[`${base}/info.xml`] = q.period === brokenPeriod ? '<html>broken</html>' : xmlOf(q.positions);
  });
  const get = vi.fn(async (url) => {
    if (!(url in routes)) {
      const e = new Error(`404 ${url}`);
      e.status = 404;
      throw e;
    }
    return routes[url];
  });
  return { getJson: get, getText: get };
}
const figiAll = vi.fn(async (_u, init) => ({
  ok: true,
  status: 200,
  json: async () => JSON.parse(init.body).map((j) => ({ data: [{ ticker: j.idValue.replace(/0+\d$/, ''), exchCode: 'US', marketSector: 'Equity' }] })),
}));
function fakeDb() {
  const m = () => vi.fn(async () => {});
  return {
    assertSecSchemaReady: m(), getExistingSecState: vi.fn(async () => ({ guruIds: [], cikToId: {}, secGurusWithHoldings: 0 })), getMany: vi.fn(async () => new Map()),
    upsertCusipMap: m(), insertGurus: m(), insertHoldings: m(), deleteHoldingsExceptRun: m(), insertQuarterlyHoldings: m(), deleteQuarterlyExceptRun: m(),
    upsertSecFilings: m(), updateGuru: m(), logRun: m(),
  };
}
const GURU = [{ id: 'hist', cik: '0000000009', secNameIncludes: ['HISTORY CAPITAL'], nameEn: 'H', nameKr: '히스토리', firm: 'History Capital', category: 'guru', description: 'd' }];
const deps = (sec, db) => ({ sec, db, figiFetch: figiAll, logger: { log() {}, warn() {} }, sleep: async () => {} });
const opts = { gurus: GURU, runId: '00000000-0000-4000-8000-0000000000bb', now: new Date('2026-12-14T00:00:00Z') };

describe('runSecSync v4 — 최근 6개 분기 히스토리', () => {
  it('6개 분기 수집 → 분기별 행 저장(insert→delete) + 현재 보유 행에 streak 컬럼', async () => {
    const db = fakeDb();
    const { summary } = await runSecSync(deps(fakeSecHistory(), db), opts);
    expect(summary.history.quartersPerGuru).toEqual({ hist: 6 });

    const q = db.insertQuarterlyHoldings.mock.calls[0][0];
    expect(new Set(q.map((r) => r.period_of_report)).size).toBe(6);
    expect(q.every((r) => r.sync_run_id === opts.runId && r.guru_id === 'hist')).toBe(true);
    expect(q.find((r) => r.period_of_report === '2025-06-30').change_code).toBeNull();
    expect(q.find((r) => r.period_of_report === '2026-09-30' && r.cusip === 'NVDA00001')).toMatchObject({ change_code: 'ADD', weight: 30, quarter: '2026-Q3', ticker: 'NVDA' });
    expect(db.insertQuarterlyHoldings.mock.invocationCallOrder[0]).toBeLessThan(db.deleteQuarterlyExceptRun.mock.invocationCallOrder[0]);

    const rows = db.insertHoldings.mock.calls[0][0];
    expect(rows.find((r) => r.cusip === 'NVDA00001')).toMatchObject({ buying_streak: 4, holding_quarters: 4, first_held_quarter: '2025-Q4', peak_weight: 30, history_quarters: 6 });
    expect(rows.find((r) => r.cusip === 'KO0000001')).toMatchObject({ holding_quarters: 6, first_held_before_window: true });
    expect(rows.find((r) => r.cusip === 'GONE00001')).toMatchObject({ change_code: 'SOLD', selling_streak: 1 });
    expect(db.updateGuru).toHaveBeenCalledWith('hist', expect.objectContaining({ history_quarters: 6, prev_portfolio_value_usd: 1005 }));
  });

  it('historyQuarters=4 이면 4개 분기만', async () => {
    const db = fakeDb();
    const { summary } = await runSecSync(deps(fakeSecHistory(), db), { ...opts, historyQuarters: 4, dryRun: true });
    expect(summary.history.quartersPerGuru.hist).toBe(4);
  });

  it('오래된 분기(3번째 이후) 공시가 깨지면 히스토리만 잘라내고 계속', async () => {
    const db = fakeDb();
    const { summary } = await runSecSync(deps(fakeSecHistory({ brokenPeriod: '2025-12-31' }), db), opts);
    expect(summary.history.quartersPerGuru.hist).toBe(3);
    expect(db.insertHoldings).toHaveBeenCalled();
  });

  it('현재·직전 분기 공시가 깨지면 여전히 전체 중단(쓰기 0회)', async () => {
    const db = fakeDb();
    await expect(runSecSync(deps(fakeSecHistory({ brokenPeriod: '2026-06-30' }), db), opts)).rejects.toThrow();
    expect(db.insertHoldings).not.toHaveBeenCalled();
    expect(db.insertQuarterlyHoldings).not.toHaveBeenCalled();
  });

  it('toQuarterlyRows: 분기별 공시 링크 연결', () => {
    const snap = {
      guru: { id: 'x' },
      loaded: [{ period: '2026-09-30', filingUrl: 'u3' }, { period: '2026-06-30', filingUrl: 'u2' }],
      history: computePositionHistory(SIX.slice(0, 2)),
    };
    const rows = toQuarterlyRows(snap, new Map(), { runId: 'r', syncedAt: 't' });
    expect(new Set(rows.filter((r) => r.period_of_report === '2026-06-30').map((r) => r.filing_url))).toEqual(new Set(['u2']));
  });
});

// ── 컨센서스: SEC 공식 공시만 ──────────────────────────────────
describe('SEC 공식 공시만으로 사이트 구성 (v7: 옛 Dataroma 구루·행 완전 제외)', () => {
  const row = (guru_id, ticker, change_code, source) => mapHoldingRow({ guru_id, ticker, company_name: ticker, weight: 5, change_code, change_type: 'x', source });
  const holdings = [row('buffett', 'AAPL', 'ADD', 'sec'), row('old-guru', 'AAPL', 'NEW', 'dataroma'), row('old-guru', 'XYZ', 'NEW', 'dataroma'), row('buffett', 'KO', 'HOLD', 'sec')];
  const gurus = [mapGuruRow({ id: 'buffett', name_kr: '버핏' }), mapGuruRow({ id: 'old-guru', name_kr: '옛 구루' })];

  it('SEC 데이터가 있으면 Dataroma 구루·행은 도감·검색·컨센서스 어디에도 남지 않는다', () => {
    const d = finalizeDataset({ gurus, holdings }, 'live');
    expect(d.gurusById['old-guru']).toBeUndefined();
    expect(d.gurus.map((g) => g.id)).toEqual(['buffett']);
    expect(d.allGurus.map((g) => g.id)).toEqual(['buffett']);
    expect(d.holdings.every((h) => h.source === 'sec')).toBe(true);
    const by = Object.fromEntries(d.consensusStocks.map((s) => [s.ticker, s]));
    expect(by.AAPL).toMatchObject({ buyCount: 1, newCount: 0, holderCount: 1 });
    expect(by.XYZ).toBeUndefined();
    expect(d.stocks.find((s) => s.ticker === 'XYZ')).toBeUndefined(); // 종목 검색에서도 제외
  });

  it('SEC 데이터가 전혀 없으면(오프라인 샘플 등) 기존대로 집계', () => {
    const legacyOnly = holdings.filter((h) => h.source === 'dataroma');
    const d = finalizeDataset({ gurus, holdings: legacyOnly }, 'live');
    expect(d.gurusById['old-guru'].isLegacy).toBe(false);
    expect(buildStockIndex(consensusHoldings(legacyOnly, d.gurusById)).length).toBe(2);
  });
});
