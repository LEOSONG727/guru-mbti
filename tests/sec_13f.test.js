import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  parseInfoTableXml,
  aggregatePositions,
  parsePrimaryDoc,
  validateAgainstSummary,
  valueMultiplier,
  detectThousandsScale,
} from '../scripts/lib/sec/infotable.js';
import { pickRecentPeriods, planPeriodFilings, pickInfoTableFile, periodToQuarter, quartersBetween, filingIndexUrl } from '../scripts/lib/sec/filings.js';
import { classifyChange, diffQuarters, top5Weight } from '../scripts/lib/sec/diff.js';
import { createCusipResolver, pickFigiRecord, normalizeFigiTicker, openFigiLimits } from '../scripts/lib/sec/openfigi.js';
import { createSecClient } from '../scripts/lib/sec/client.js';
import { runSecSync, submissionsUrl } from '../scripts/lib/sec/sync_sec_core.js';
import { findCusipRenames } from '../scripts/lib/sec/cusipRename.js';
import { SEC_GURUS, verifySecName } from '../scripts/sec_gurus_cik.js';
import { SyncGuardError } from '../scripts/lib/dataroma_parser.js';

const fx = (n) => fs.readFileSync(path.join(__dirname, 'fixtures', 'sec', n), 'utf8');
const silent = { log: () => {}, warn: () => {} };

// ═══ 1. 13F XML 파서 ═══════════════════════════════════════════
describe('parseInfoTableXml', () => {
  it('기본 네임스페이스(xmlns=...) XML 파싱 + CUSIP 앞자리 0 보존', () => {
    const rows = parseInfoTableXml(fx('infotable_default_ns.xml'), { filingDate: '2026-11-16' });
    expect(rows).toHaveLength(7);
    expect(rows[0]).toEqual({
      nameOfIssuer: 'APPLE INC', titleOfClass: 'COM', cusip: '037833100', value: 40000000000, shares: 160000000, sharesType: 'SH', positionType: 'STOCK',
    });
    expect(rows[4].cusip).toBe('02005N100');
  });

  it('접두사 네임스페이스(ns1:) XML + putCall 옵션 분리', () => {
    const rows = parseInfoTableXml(fx('infotable_prefixed_options.xml'), { filingDate: '2026-11-03' });
    expect(rows.map((r) => [r.cusip, r.positionType])).toEqual([
      ['67066G104', 'PUT'],
      ['69608A108', 'PUT'],
      ['69608A108', 'STOCK'],
      ['406216101', 'CALL'],
      ['60855R100', 'STOCK'],
    ]);
  });

  it('네임스페이스 없는 XML + 2023 이전 제출분은 천 달러 → 달러 환산', () => {
    const rows = parseInfoTableXml(fx('infotable_no_ns.xml'), { filingDate: '2022-11-14' });
    expect(rows[0]).toMatchObject({ cusip: '037833100', value: 1500000, shares: 10000 });
    expect(valueMultiplier('2023-01-03')).toBe(1);
    expect(valueMultiplier('2022-12-30')).toBe(1000);
  });

  it('정보표가 아니거나 깨진 XML 이면 SyncGuardError', () => {
    expect(() => parseInfoTableXml('<html><body>Not Found</body></html>')).toThrow(SyncGuardError);
    expect(() => parseInfoTableXml('<informationTable><infoTable><cusip>1')).toThrow(SyncGuardError);
  });
});

describe('aggregatePositions — 동일 CUSIP 다중 행 합산 / 옵션 분리 / PRN 제외', () => {
  it('자회사·otherManager 분할 보고를 합산', () => {
    const agg = aggregatePositions(parseInfoTableXml(fx('infotable_default_ns.xml'), { filingDate: '2026-11-16' }));
    const by = Object.fromEntries(agg.positions.map((p) => [p.key, p]));
    expect(by['037833100|STOCK']).toMatchObject({ shares: 240000000, value: 60000000000, rowCount: 2 });
    expect(by['02005N100|STOCK']).toMatchObject({ shares: 15365612, value: 578054324, rowCount: 2 });
    expect(agg.positions).toHaveLength(4); // AAPL, AXP, OXY, ALLY (PRN 제외)
    expect(agg.prnCount).toBe(1);
    expect(agg.rowCount).toBe(7);
  });

  it('같은 CUSIP 이라도 현물·풋·콜은 별도 포지션', () => {
    const agg = aggregatePositions(parseInfoTableXml(fx('infotable_prefixed_options.xml')));
    const pltr = agg.positions.filter((p) => p.cusip === '69608A108');
    expect(pltr.map((p) => p.positionType).sort()).toEqual(['PUT', 'STOCK']);
    expect(agg.positions.find((p) => p.key === '69608A108|STOCK').shares).toBe(200000);
  });
});

describe('표지(primary_doc) 대조 검증', () => {
  it('표지 합계와 정보표가 일치하면 통과', () => {
    const summary = parsePrimaryDoc(fx('primary_doc_q3.xml'));
    expect(summary).toMatchObject({ isAmendment: false, tableEntryTotal: 7, reportType: '13F HOLDINGS REPORT' });
    const agg = aggregatePositions(parseInfoTableXml(fx('infotable_default_ns.xml'), { filingDate: '2026-11-16' }));
    expect(validateAgainstSummary('t', agg, summary, '2026-11-16')).toBe(true);
  });
  it('행 수 불일치(잘린 다운로드 등)는 throw', () => {
    const agg = aggregatePositions(parseInfoTableXml(fx('infotable_default_ns.xml'), { filingDate: '2026-11-16' }));
    expect(() => validateAgainstSummary('t', agg, { tableEntryTotal: 8 }, '2026-11-16')).toThrow(/tableEntryTotal/);
    expect(() => validateAgainstSummary('t', agg, { tableValueTotal: 1 }, '2026-11-16')).toThrow(/tableValueTotal/);
  });
  it('정정 공시 유형 파싱', () => {
    expect(parsePrimaryDoc(fx('primary_doc_amend_restatement.xml'))).toMatchObject({ isAmendment: true, amendmentType: 'RESTATEMENT' });
    expect(parsePrimaryDoc(fx('primary_doc_amend_newholdings.xml')).amendmentType).toBe('NEW HOLDINGS');
  });
});

// ═══ 2. 공시 선택 ══════════════════════════════════════════════
const submissions = (rows, name = 'TEST FUND LLC') => ({
  name,
  filings: {
    recent: {
      accessionNumber: rows.map((r) => r[0]),
      form: rows.map((r) => r[1]),
      filingDate: rows.map((r) => r[2]),
      reportDate: rows.map((r) => r[3]),
      primaryDocument: rows.map(() => 'primary_doc.xml'),
    },
  },
});

describe('pickRecentPeriods / planPeriodFilings', () => {
  it('최근 2개 분기만, 13F-NT 는 제외 (퍼싱스퀘어 실제 패턴)', () => {
    const subs = submissions([
      ['A-5', '13F-NT', '2026-11-16', '2026-09-30'],
      ['A-4', '13F-NT', '2026-08-14', '2026-06-30'],
      ['A-3', '13F-HR', '2026-05-15', '2026-03-31'],
      ['A-2', '13F-HR', '2026-02-17', '2025-12-31'],
      ['A-1', '13F-HR', '2025-11-14', '2025-09-30'],
      ['X', '10-K', '2026-02-01', '2025-12-31'],
    ]);
    expect(pickRecentPeriods(subs, 2).map((g) => g.period)).toEqual(['2026-03-31', '2025-12-31']);
  });

  it('정정 공시: RESTATEMENT 는 원본을 대체, NEW HOLDINGS 는 합산', () => {
    const restated = planPeriodFilings([
      { accessionNumber: 'o', form: '13F-HR', filingDate: '2026-08-14' },
      { accessionNumber: 'r', form: '13F-HR/A', filingDate: '2026-08-20', amendmentType: 'RESTATEMENT' },
    ]);
    expect(restated.base.accessionNumber).toBe('r');
    expect(restated.additions).toEqual([]);

    const added = planPeriodFilings([
      { accessionNumber: 'o', form: '13F-HR', filingDate: '2026-08-14' },
      { accessionNumber: 'n', form: '13F-HR/A', filingDate: '2026-08-20', amendmentType: 'NEW HOLDINGS' },
    ]);
    expect(added.base.accessionNumber).toBe('o');
    expect(added.additions.map((f) => f.accessionNumber)).toEqual(['n']);
    expect(added.effective.accessionNumber).toBe('n');

    // 원본 없이 NEW HOLDINGS 만 있으면 적용 불가
    expect(planPeriodFilings([{ form: '13F-HR/A', filingDate: 'x', amendmentType: 'NEW HOLDINGS' }])).toBeNull();
  });

  it('정보표 파일명은 제각각 (실제 Berkshire: 60471.xml)', () => {
    const dir = (names) => ({ directory: { item: names.map(([name, size]) => ({ name, size })) } });
    expect(pickInfoTableFile(dir([['0001193125-26-463399.txt', ''], ['60471.xml', '44737'], ['primary_doc.xml', '5553']]))).toBe('60471.xml');
    expect(pickInfoTableFile(dir([['primary_doc.xml', '1'], ['a.xml', '10'], ['form13fInfoTable.xml', '5']]))).toBe('form13fInfoTable.xml');
    expect(pickInfoTableFile(dir([['primary_doc.xml', '1']]))).toBeNull();
  });

  it('URL·분기 헬퍼', () => {
    expect(filingIndexUrl('0001067983', '0001193125-26-463399')).toBe(
      'https://www.sec.gov/Archives/edgar/data/1067983/000119312526463399/0001193125-26-463399-index.htm',
    );
    expect(periodToQuarter('2026-09-30')).toBe('2026-Q3');
    expect(quartersBetween('2025-09-30', '2026-09-30')).toBe(4);
    expect(submissionsUrl('1067983')).toBe('https://data.sec.gov/submissions/CIK0001067983.json');
  });
});

// ═══ 3. 분기 Diff ══════════════════════════════════════════════
describe('diffQuarters — NEW / ADD / REDUCE / SOLD / HOLD + 비중', () => {
  const pos = (cusip, shares, value, positionType = 'STOCK') => ({ key: `${cusip}|${positionType}`, cusip, positionType, shares, value, nameOfIssuer: cusip });

  it('classifyChange', () => {
    expect(classifyChange(0, 100)).toEqual({ code: 'NEW', pct: null });
    expect(classifyChange(100, 0)).toEqual({ code: 'SOLD', pct: -100 });
    expect(classifyChange(100, 150)).toEqual({ code: 'ADD', pct: 50 });
    expect(classifyChange(200, 170)).toEqual({ code: 'REDUCE', pct: -15 });
    expect(classifyChange(100, 100)).toEqual({ code: 'HOLD', pct: 0 });
    expect(classifyChange(3, 10000000).pct).toBe(99999.99); // DB NUMERIC(8,2) 상한
  });

  it('비중은 현물 합계 대비, 옵션은 전체 대비, SOLD 는 비중 0', () => {
    const prev = [pos('AAA', 100, 100), pos('BBB', 200, 200), pos('CCC', 50, 50), pos('DDD', 10, 10)];
    const curr = [pos('AAA', 150, 300), pos('BBB', 170, 170), pos('DDD', 10, 30), pos('EEE', 40, 400), pos('AAA', 1000, 100, 'PUT')];
    const rows = diffQuarters(curr, prev);
    const by = Object.fromEntries(rows.map((r) => [r.key, r]));
    expect(by['AAA|STOCK']).toMatchObject({ changeCode: 'ADD', changePct: 50, weight: 33.33, prevShares: 100 });
    expect(by['BBB|STOCK']).toMatchObject({ changeCode: 'REDUCE', changePct: -15, weight: 18.89 });
    expect(by['DDD|STOCK']).toMatchObject({ changeCode: 'HOLD', weight: 3.33 });
    expect(by['EEE|STOCK']).toMatchObject({ changeCode: 'NEW', weight: 44.44 });
    expect(by['CCC|STOCK']).toMatchObject({ changeCode: 'SOLD', weight: 0, shares: 0, prevShares: 50 });
    expect(by['AAA|PUT']).toMatchObject({ changeCode: 'NEW', positionType: 'PUT', weight: 10 }); // 100 / 1000(전체)
    // 현물 비중 합계 = 100%
    const stockSum = rows.filter((r) => r.positionType === 'STOCK').reduce((s, r) => s + r.weight, 0);
    expect(stockSum).toBeCloseTo(100, 1);
    expect(rows[0].key).toBe('EEE|STOCK'); // 비중 내림차순
  });

  it('직전 분기 없음(첫 공시) → 변동 판단 불가로 HOLD, SOLD 없음', () => {
    const rows = diffQuarters([pos('AAA', 1, 1)], null);
    expect(rows).toEqual([expect.objectContaining({ changeCode: 'HOLD' })]);
  });

  it('top5Weight 는 현물만', () => {
    expect(top5Weight([pos('A', 1, 50), pos('B', 1, 30), pos('C', 1, 10), pos('D', 1, 5), pos('E', 1, 3), pos('F', 1, 2), pos('A', 1, 999, 'PUT')])).toBe(98);
  });
});

// ═══ 4. OpenFIGI ═══════════════════════════════════════════════
const figiResponder = (known) =>
  vi.fn(async (_url, init) => {
    const jobs = JSON.parse(init.body);
    return {
      ok: true,
      status: 200,
      json: async () =>
        jobs.map((j) =>
          known[j.idValue]
            ? { data: [{ figi: `BBG${j.idValue}`, ticker: known[j.idValue], exchCode: 'US', marketSector: 'Equity', name: j.idValue, securityType2: 'Common Stock' }] }
            : { warning: 'No identifier found.' },
        ),
    };
  });

describe('CUSIP → 티커 (OpenFIGI + 캐시)', () => {
  it('미국 상장 주식 레코드 우선 · BRK/B 표기 정규화', () => {
    expect(pickFigiRecord([{ ticker: 'AAPL', exchCode: 'GR', marketSector: 'Equity' }, { ticker: 'AAPL', exchCode: 'US', marketSector: 'Equity' }]).exchCode).toBe('US');
    expect(normalizeFigiTicker('BRK/B')).toBe('BRK.B');
    expect(openFigiLimits(null)).toEqual({ batchSize: 10, minIntervalMs: 2600 });
    expect(openFigiLimits('k').batchSize).toBe(100);
  });

  it('캐시에 있는 CUSIP 은 재요청하지 않고, 나머지는 배치(10건)로 요청', async () => {
    const fetchImpl = figiResponder(Object.fromEntries(Array.from({ length: 15 }, (_, i) => [`C${String(i).padStart(8, '0')}`, `T${i}`])));
    const cache = { getMany: vi.fn(async () => new Map([['C00000000', { cusip: 'C00000000', ticker: 'CACHED', resolved: true }]])) };
    const resolve = createCusipResolver({ fetchImpl, cache, sleep: async () => {}, logger: silent });
    const cusips = Array.from({ length: 15 }, (_, i) => `C${String(i).padStart(8, '0')}`);
    const out = await resolve([...cusips, 'C00000001']); // 중복 제거
    expect(out.cacheHits).toBe(1);
    expect(out.requested).toBe(14);
    expect(fetchImpl).toHaveBeenCalledTimes(2); // 10 + 4
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body)).toHaveLength(10);
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body)[0]).toEqual({ idType: 'ID_CUSIP', idValue: 'C00000001' });
    expect(out.map.get('C00000000').ticker).toBe('CACHED');
    expect(out.map.get('C00000014').ticker).toBe('T14');
  });

  it('최근 매핑 실패는 캐시로 재요청 생략, 30일 지나면 재시도', async () => {
    const now = Date.parse('2026-12-11T00:00:00Z');
    const fetchImpl = figiResponder({});
    const cache = {
      getMany: async () =>
        new Map([
          ['RECENT001', { cusip: 'RECENT001', ticker: null, resolved: false, mapped_at: '2026-12-01T00:00:00Z' }],
          ['OLD000001', { cusip: 'OLD000001', ticker: null, resolved: false, mapped_at: '2026-10-01T00:00:00Z' }],
        ]),
    };
    const out = await createCusipResolver({ fetchImpl, cache, sleep: async () => {}, now: () => now, logger: silent })(['RECENT001', 'OLD000001']);
    expect(out.requested).toBe(1);
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body)[0].idValue).toBe('OLD000001');
    expect(out.newRows[0]).toMatchObject({ cusip: 'OLD000001', resolved: false, ticker: null });
  });
});

describe('SEC 클라이언트 — User-Agent 필수 · 150ms 간격', () => {
  it('UA 헤더 포함, 요청 간 최소 간격 보장', async () => {
    let t = 0;
    const waits = [];
    const fetchImpl = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}), text: async () => '' }));
    const client = createSecClient({ fetchImpl, userAgent: 'GuruMBTI me@x.com', now: () => t, sleep: async (ms) => { waits.push(ms); t += ms; } });
    await Promise.all([client.getJson('a'), client.getJson('b'), client.getText('c')]);
    expect(fetchImpl.mock.calls[0][1].headers['User-Agent']).toBe('GuruMBTI me@x.com');
    expect(waits).toEqual([150, 150]); // 1번째 즉시, 2·3번째는 150ms 대기
    expect(() => createSecClient({ userAgent: 'no-email' })).toThrow(/SEC_USER_AGENT/);
  });
});

describe('SEC 기관명 자동 검증', () => {
  it('키워드 포함 여부로 판정', () => {
    expect(verifySecName('BERKSHIRE HATHAWAY INC', ['BERKSHIRE HATHAWAY']).ok).toBe(true);
    expect(verifySecName('Pershing Square Capital Management, L.P.', ['PERSHING SQUARE']).ok).toBe(true);
    expect(verifySecName('SOME OTHER FUND', ['BAUPOST'])).toMatchObject({ ok: false, missing: ['BAUPOST'] });
  });
  it('구루 목록: 25~35개, CIK 10자리, id 중복 없음, 국민연금·ARK·버리·드러켄밀러·애크먼·달리오 포함', () => {
    expect(SEC_GURUS.length).toBeGreaterThanOrEqual(25);
    expect(new Set(SEC_GURUS.map((g) => g.id)).size).toBe(SEC_GURUS.length);
    expect(new Set(SEC_GURUS.map((g) => g.cik)).size).toBe(SEC_GURUS.length);
    for (const g of SEC_GURUS) expect(g.cik, g.id).toMatch(/^\d{10}$/);
    for (const id of ['nps', 'cathie-wood', 'michael-burry', 'stanley-druckenmiller', 'bill-ackman', 'ray-dalio', 'warren-buffett', 'li-lu', 'terry-smith']) {
      expect(SEC_GURUS.some((g) => g.id === id), id).toBe(true);
    }
  });
});

// ═══ 5. 동기화 오케스트레이션 (가드) ═══════════════════════════
const NS = 'http://www.sec.gov/edgar/document/thirteenf/informationtable';
const xmlOf = (positions) =>
  `<informationTable xmlns="${NS}">` +
  positions
    .map(
      ([cusip, shares, value, putCall]) =>
        `<infoTable><nameOfIssuer>CO ${cusip}</nameOfIssuer><titleOfClass>COM</titleOfClass><cusip>${cusip}</cusip><value>${value}</value>` +
        `<shrsOrPrnAmt><sshPrnamt>${shares}</sshPrnamt><sshPrnamtType>SH</sshPrnamtType></shrsOrPrnAmt>${putCall ? `<putCall>${putCall}</putCall>` : ''}</infoTable>`,
    )
    .join('') +
  '</informationTable>';
const primaryOf = (positions, amend) =>
  `<edgarSubmission xmlns="http://www.sec.gov/edgar/thirteenffiler"><formData><coverPage>${amend ? `<isAmendment>true</isAmendment><amendmentInfo><amendmentType>${amend}</amendmentType></amendmentInfo>` : ''}</coverPage>` +
  `<summaryPage><tableEntryTotal>${positions.length}</tableEntryTotal><tableValueTotal>${positions.reduce((s, p) => s + p[2], 0)}</tableValueTotal></summaryPage></formData></edgarSubmission>`;

const GURUS = [
  { id: 'alpha', cik: '0000000001', secNameIncludes: ['ALPHA CAPITAL'], nameEn: 'Alpha', nameKr: '알파', firm: 'Alpha Capital', category: 'guru', description: 'd' },
  { id: 'beta', cik: '0000000002', secNameIncludes: ['BETA PARTNERS'], nameEn: 'Beta', nameKr: '베타', firm: 'Beta Partners', category: 'guru', description: 'd' },
  { id: 'stale', cik: '0000000003', secNameIncludes: ['STALE FUND'], nameEn: 'Stale', nameKr: '스테일', firm: 'Stale Fund', category: 'guru', description: 'd' },
];
const CUSIPS = { '03783NEW1': 'AAPL', '037833100': 'AAPL', '67066G104': 'NVDA', '025816109': 'AXP', '191216100': 'KO', '88160R101': 'TSLA' };

function fakeSec(overrides = {}) {
  const filers = {
    1: {
      name: 'ALPHA CAPITAL LLC',
      periods: [
        ['a-q3', '2026-11-14', '2026-09-30', [['037833100', 150, 3000], ['67066G104', 50, 1000], ['191216100', 10, 100], ['88160R101', 999, 500, 'Put']]],
        ['a-q2', '2026-08-14', '2026-06-30', [['037833100', 100, 2000], ['025816109', 40, 800], ['191216100', 10, 90]]],
      ],
    },
    2: {
      name: 'BETA PARTNERS LP',
      periods: [
        ['b-q3', '2026-11-13', '2026-09-30', [['67066G104', 80, 1600], ['037833100', 20, 400]]],
        ['b-q2', '2026-08-13', '2026-06-30', [['67066G104', 60, 1100], ['037833100', 40, 700]]],
      ],
    },
    3: {
      name: 'STALE FUND LLC',
      periods: [
        ['s-q1', '2026-05-15', '2026-03-31', [['191216100', 5, 50]]],
        ['s-q4', '2026-02-14', '2025-12-31', [['191216100', 5, 45]]],
      ],
    },
  };
  const routes = {};
  for (const [cik, f] of Object.entries(filers)) {
    routes[submissionsUrl(cik)] = submissions(f.periods.map(([acc, fd, rd]) => [acc, '13F-HR', fd, rd]), f.name);
    for (const [acc, , , positions] of f.periods) {
      const base = `https://www.sec.gov/Archives/edgar/data/${cik}/${acc.replace(/-/g, '')}`;
      routes[`${base}/primary_doc.xml`] = primaryOf(positions);
      routes[`${base}/index.json`] = { directory: { item: [{ name: 'primary_doc.xml' }, { name: `${acc}.xml`, size: '10' }] } };
      routes[`${base}/${acc}.xml`] = xmlOf(positions);
    }
  }
  Object.assign(routes, overrides);
  const get = vi.fn(async (url) => {
    if (!(url in routes)) {
      const e = new Error(`404 ${url}`);
      e.status = 404;
      throw e;
    }
    const v = routes[url];
    if (v instanceof Error) throw v;
    return typeof v === 'function' ? v() : v;
  });
  return { getJson: get, getText: get };
}

function fakeDb(existing = {}) {
  return {
    assertSecSchemaReady: vi.fn(async () => {}),
    getExistingSecState: vi.fn(async () => ({ guruIds: [], cikToId: {}, secGurusWithHoldings: 0, ...existing })),
    getMany: vi.fn(async () => new Map()),
    upsertCusipMap: vi.fn(async () => {}),
    insertGurus: vi.fn(async () => {}),
    insertHoldings: vi.fn(async () => {}),
    deleteHoldingsExceptRun: vi.fn(async () => {}),
    insertQuarterlyHoldings: vi.fn(async () => {}),
    deleteQuarterlyExceptRun: vi.fn(async () => {}),
    upsertSecFilings: vi.fn(async () => {}),
    updateGuru: vi.fn(async () => {}),
    logRun: vi.fn(async () => {}),
  };
}
const WRITES = ['upsertCusipMap', 'insertGurus', 'insertHoldings', 'deleteHoldingsExceptRun', 'insertQuarterlyHoldings', 'deleteQuarterlyExceptRun', 'upsertSecFilings', 'updateGuru', 'logRun'];
const expectNoWrites = (db) => WRITES.forEach((m) => expect(db[m], m).not.toHaveBeenCalled());
const opts = { gurus: GURUS, runId: '00000000-0000-4000-8000-0000000000aa', now: new Date('2026-12-14T00:00:00Z') };
const deps = (sec, db, figi = figiResponder(CUSIPS)) => ({ sec, db, figiFetch: figi, logger: silent, sleep: async () => {} });

describe('천 달러 단위 공시 보정 (2026-12 실데이터: 드러켄밀러·클라만)', () => {
  const R = (value, shares, o = {}) => ({ value, shares, sharesType: 'SH', positionType: 'STOCK', ...o });
  it('주당 환산가 중앙값이 $1 미만이면 천 달러 단위로 본다', () => {
    // 듀케인 실제 공시처럼 AMZN 가치가 1,000주당 249 → $0.249/주
    expect(detectThousandsScale([R(249, 1000), R(413, 1000), R(62, 1000), R(922, 1000)])).toBe(1000);
  });
  it('정상 달러 단위 공시는 그대로 (실데이터 최저 중앙값 $12.9 수준)', () => {
    expect(detectThousandsScale([R(12880, 1000), R(54600, 1000), R(40880, 1000)])).toBe(1);
    expect(detectThousandsScale([R(249000, 1000), R(0.5, 1), R(150000, 1000)])).toBe(1); // 동전주 하나로는 안 바뀐다
  });
  it('판단할 현물 행이 3개 미만이거나 옵션·PRN 만 있으면 보정하지 않는다', () => {
    expect(detectThousandsScale([R(1, 1000), R(2, 1000)])).toBe(1);
    expect(detectThousandsScale([R(1, 1000, { positionType: 'PUT' }), R(1, 1000, { sharesType: 'PRN' }), R(1, 1000, { positionType: 'CALL' })])).toBe(1);
  });
  it('sync: 표지 합계는 원래 단위로 대조하고, 저장값만 ×1000 (주당가가 현실 범위로 돌아온다)', async () => {
    // alpha 의 3분기 공시를 천 달러 단위로 바꿔 낸다: 150주 × $20 = $3,000 → 공시값 3
    const thousands = [['037833100', 150, 3], ['67066G104', 50, 1], ['191216100', 10, 0.1], ['88160R101', 999, 0.5, 'Put']];
    const base = 'https://www.sec.gov/Archives/edgar/data/1/aq3';
    const sec = fakeSec({ [`${base}/a-q3.xml`]: xmlOf(thousands), [`${base}/primary_doc.xml`]: primaryOf(thousands) });
    const db = fakeDb();
    const logger = { log: () => {}, warn: vi.fn() };
    await runSecSync({ ...deps(sec, db), logger }, opts);
    const alpha = db.insertHoldings.mock.calls.find((c) => c[0][0].guru_id === 'alpha')[0];
    const aapl = alpha.find((r) => r.ticker === 'AAPL' && r.position_type === 'STOCK');
    expect(aapl.value_usd).toBe(3000);
    expect(aapl.reported_price).toBe(20);
    expect(aapl.change_code).toBe('ADD'); // 직전 분기(정상 달러 단위)와 비교해도 증감이 맞다
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('[SCALE] alpha 2026-09-30'));
    // 정상 단위 공시(beta)는 보정하지 않는다
    expect(logger.warn.mock.calls.some(([m]) => m.includes('[SCALE] beta'))).toBe(false);
  });
});

describe('runSecSync', () => {
  it('정상: 전체 수집·검증 후 쓰기, insert→delete 순서, diff·옵션·공시 링크 저장', async () => {
    const db = fakeDb();
    const { summary } = await runSecSync(deps(fakeSec(), db), opts);
    expect(summary).toMatchObject({ gurus: 3, latestPeriod: '2026-09-30', quarter: '2026-Q3', stale: ['stale(2026-03-31)'] });

    const ins = db.insertHoldings.mock.invocationCallOrder;
    db.deleteHoldingsExceptRun.mock.invocationCallOrder.forEach((d, k) => expect(ins[k]).toBeLessThan(d));

    const alpha = db.insertHoldings.mock.calls.find((c) => c[0][0].guru_id === 'alpha')[0];
    const by = Object.fromEntries(alpha.map((r) => [`${r.ticker}|${r.position_type}`, r]));
    expect(by['AAPL|STOCK']).toMatchObject({ change_code: 'ADD', change_type: '추가', change_percent: 50, weight: 73.17, prev_shares: 100, is_teaser: true, source: 'sec' });
    expect(by['NVDA|STOCK']).toMatchObject({ change_code: 'NEW', change_type: '신규', weight: 24.39 });
    expect(by['KO|STOCK']).toMatchObject({ change_code: 'HOLD', change_type: '유지' });
    expect(by['AXP|STOCK']).toMatchObject({ change_code: 'SOLD', change_type: '청산', weight: 0, shares_held: 0 });
    expect(by['TSLA|PUT']).toMatchObject({ position_type: 'PUT', change_code: 'NEW', reported_price: null });
    expect(by['AAPL|STOCK'].filing_url).toBe('https://www.sec.gov/Archives/edgar/data/1/aq3/a-q3-index.htm');
    expect(by['AAPL|STOCK']).toMatchObject({ period_of_report: '2026-09-30', filing_date: '2026-11-14', quarter: '2026-Q3' });

    const beta = db.insertHoldings.mock.calls.find((c) => c[0][0].guru_id === 'beta')[0];
    expect(beta.find((r) => r.ticker === 'AAPL')).toMatchObject({ change_code: 'REDUCE', change_percent: 50 });

    expect(db.updateGuru).toHaveBeenCalledWith('alpha', expect.objectContaining({ period_of_report: '2026-09-30', filing_url: expect.stringContaining('a-q3-index.htm'), is_stale: false, top5_weight: 100 }));
    expect(db.updateGuru).toHaveBeenCalledWith('stale', expect.objectContaining({ is_stale: true }));
    expect(db.upsertSecFilings.mock.calls[0][0].map((f) => f.accession_number)).toEqual(['a-q3', 'a-q2']);
    expect(db.upsertCusipMap).toHaveBeenCalledTimes(1);
    expect(db.insertGurus.mock.calls[0][0].map((g) => g.cik)).toEqual(['0000000001', '0000000002', '0000000003']);
    expect(db.logRun).toHaveBeenCalledWith(expect.objectContaining({ status: 'success' }));
  });

  it('법인이 바뀐 구루(extraFilers)는 두 CIK 의 신고를 분기별로 합친다: 새 법인만 낸 분기도 최신으로 읽고, 겹치는 분기는 합산 (2026 애크먼 실사례)', async () => {
    // 새 법인(9): 3분기 전체 신고 + 2분기에는 KO 9주만 / 예전 법인(8): 2분기 대부분, 3분기는 보유 내역 없는 13F-NT
    const q3 = [['037833100', 120, 2400], ['191216100', 14, 140]];
    const q2New = [['191216100', 9, 81]];
    const q2Old = [['037833100', 100, 2000], ['191216100', 5, 45]];
    const file = (cik, acc, positions) => {
      const base = `https://www.sec.gov/Archives/edgar/data/${cik}/${acc.replace(/-/g, '')}`;
      return {
        [`${base}/primary_doc.xml`]: primaryOf(positions),
        [`${base}/index.json`]: { directory: { item: [{ name: 'primary_doc.xml' }, { name: 'infotable.xml', size: '10' }] } },
        [`${base}/infotable.xml`]: xmlOf(positions),
      };
    };
    const sec = fakeSec({
      [submissionsUrl(9)]: submissions([['n-q3', '13F-HR', '2026-11-16', '2026-09-30'], ['n-q2', '13F-HR', '2026-08-14', '2026-06-30']], 'NEW HOLDCO INC.'),
      [submissionsUrl(8)]: submissions([['o-q3', '13F-NT', '2026-11-16', '2026-09-30'], ['o-q2', '13F-HR', '2026-08-13', '2026-06-30']], 'OLD MANAGER, L.P.'),
      ...file(9, 'n-q3', q3),
      ...file(9, 'n-q2', q2New),
      ...file(8, 'o-q2', q2Old),
    });
    const moved = { id: 'moved', cik: '0000000009', secNameIncludes: ['NEW HOLDCO'], extraFilers: [{ cik: '0000000008', secNameIncludes: ['OLD MANAGER'] }], nameEn: 'Moved', nameKr: '무브', firm: 'New', category: 'guru', description: 'd' };
    const db = fakeDb();
    const { summary } = await runSecSync(deps(sec, db), { ...opts, gurus: [...GURUS, moved] });
    expect(summary.stale).toEqual(['stale(2026-03-31)']);
    const rows = db.insertHoldings.mock.calls.find((c) => c[0][0].guru_id === 'moved')[0];
    expect(rows.find((r) => r.ticker === 'AAPL')).toMatchObject({ change_code: 'ADD', change_percent: 20, prev_shares: 100, period_of_report: '2026-09-30' });
    expect(rows.find((r) => r.ticker === 'KO')).toMatchObject({ change_code: 'HOLD', prev_shares: 14 }); // 9주 + 5주
    expect(rows.every((r) => r.filing_url.includes('/data/9/nq3/'))).toBe(true);
    expect(db.updateGuru).toHaveBeenCalledWith('moved', expect.objectContaining({ cik: '0000000009', is_stale: false, prev_portfolio_value_usd: 2126 }));
    const filings = db.upsertSecFilings.mock.calls.find((c) => c[0][0].guru_id === 'moved')[0];
    expect(filings.map((f) => [f.accession_number, f.cik])).toEqual([['n-q3', '0000000009'], ['n-q2', '0000000009'], ['o-q2', '0000000008']]);
  });

  it('extraFilers 의 기관명이 다르면 DB 쓰기 전에 멈춘다', async () => {
    const db = fakeDb();
    const bad = { ...GURUS[0], extraFilers: [{ cik: '0000000002', secNameIncludes: ['NOT BETA'] }] };
    await expect(runSecSync(deps(fakeSec(), db), { ...opts, gurus: [bad] })).rejects.toThrow(/기관명 불일치/);
    expectNoWrites(db);
  });

  it('CUSIP 만 바뀐 종목(같은 티커)은 신규·전량 매도 두 줄이 아니라 한 종목의 증감으로 본다 (2026-Q3 엑슨모빌 실사례)', async () => {
    const q3 = [['67066G104', 80, 1600], ['03783NEW1', 20, 400]];
    const base = 'https://www.sec.gov/Archives/edgar/data/2/bq3';
    const sec = fakeSec({ [`${base}/b-q3.xml`]: xmlOf(q3), [`${base}/primary_doc.xml`]: primaryOf(q3) });
    const db = fakeDb();
    await runSecSync(deps(sec, db), opts);
    const beta = db.insertHoldings.mock.calls.find((c) => c[0][0].guru_id === 'beta')[0];
    const aapl = beta.filter((r) => r.ticker === 'AAPL');
    expect(aapl).toHaveLength(1);
    expect(aapl[0]).toMatchObject({ cusip: '03783NEW1', change_code: 'REDUCE', change_percent: 50, prev_shares: 40, shares_held: 20 });
    const quarterly = db.insertQuarterlyHoldings.mock.calls.flatMap((c) => c[0]).filter((r) => r.guru_id === 'beta' && r.ticker === 'AAPL');
    expect(quarterly.map((r) => [r.quarter, r.cusip, r.change_code]).sort()).toEqual([
      ['2026-Q2', '03783NEW1', null],
      ['2026-Q3', '03783NEW1', 'REDUCE'],
    ]);
  });

  it('티커 미확인 CUSIP 도 발행사명·주식 종류가 같으면 묶고, 보통주↔우선주는 따로 두되 "(우선주)" 로 표시한다 (테바 ADR·버리 브루커 실사례)', async () => {
    const xmlNamed = (positions) =>
      `<informationTable xmlns="${NS}">` +
      positions
        .map(
          ([cusip, shares, value, name, title]) =>
            `<infoTable><nameOfIssuer>${name}</nameOfIssuer><titleOfClass>${title}</titleOfClass><cusip>${cusip}</cusip><value>${value}</value>` +
            `<shrsOrPrnAmt><sshPrnamt>${shares}</sshPrnamt><sshPrnamtType>SH</sshPrnamtType></shrsOrPrnAmt></infoTable>`,
        )
        .join('') +
      '</informationTable>';
    const q3 = [
      ['M8769Q102', 30, 600, 'TEVA PHARMACEUTICAL INDS LTD', 'SHS'],
      ['116794207', 10, 270, 'BRUKER CORP', '6.375 PREF SER A'],
      ['67066G104', 80, 1600, 'NVIDIA CORPORATION', 'COM'],
    ];
    const q2 = [
      ['881624209', 20, 340, 'TEVA PHARMACEUTICAL INDS LTD', 'SPONSORED ADS'],
      ['116794108', 50, 2000, 'BRUKER CORP', 'COM'],
      ['67066G104', 60, 1100, 'NVIDIA CORPORATION', 'COM'],
    ];
    const b3 = 'https://www.sec.gov/Archives/edgar/data/2/bq3';
    const b2 = 'https://www.sec.gov/Archives/edgar/data/2/bq2';
    const sec = fakeSec({
      [`${b3}/b-q3.xml`]: xmlNamed(q3),
      [`${b3}/primary_doc.xml`]: primaryOf(q3),
      [`${b2}/b-q2.xml`]: xmlNamed(q2),
      [`${b2}/primary_doc.xml`]: primaryOf(q2),
    });
    const db = fakeDb();
    // 테바 ADR(881624209)·브루커 우선주(116794207)는 OpenFIGI 가 티커를 못 찾는 상황
    await runSecSync(deps(sec, db, figiResponder({ ...CUSIPS, M8769Q102: 'TEVA', '116794108': 'BRKR' })), opts);
    const beta = db.insertHoldings.mock.calls.find((c) => c[0][0].guru_id === 'beta')[0];

    const teva = beta.filter((r) => /Teva/.test(r.company_name));
    expect(teva).toHaveLength(1); // 전량 매도 + 신규 두 줄이 아니라 한 줄
    expect(teva[0]).toMatchObject({ ticker: 'TEVA', cusip: 'M8769Q102', change_code: 'ADD', prev_shares: 20, shares_held: 30 });

    const bruker = beta.filter((r) => /Bruker/.test(r.company_name));
    expect(bruker.map((r) => [r.cusip, r.change_code, r.company_name]).sort()).toEqual([
      ['116794108', 'SOLD', 'Bruker Corp'],
      ['116794207', 'NEW', 'Bruker Corp (우선주)'],
    ]);

    const quarterly = db.insertQuarterlyHoldings.mock.calls.flatMap((c) => c[0]).filter((r) => r.guru_id === 'beta' && /Teva/.test(r.company_name));
    expect(quarterly.map((r) => [r.quarter, r.cusip, r.change_code]).sort()).toEqual([
      ['2026-Q2', 'M8769Q102', null],
      ['2026-Q3', 'M8769Q102', 'ADD'],
    ]);
  });

  it('같은 분기에 같은 티커 CUSIP 이 둘 다 있으면 별개 증권일 수 있어 묶지 않는다', () => {
    const tickerOf = (c) => ({ A1: 'XOM', B2: 'XOM', C3: 'KO' })[c] || null;
    const pos = (cusip, positionType = 'STOCK') => ({ cusip, positionType, key: `${cusip}|${positionType}` });
    expect(findCusipRenames([{ positions: [pos('B2')] }, { positions: [pos('A1')] }], tickerOf)).toEqual(new Map([['A1|STOCK', 'B2|STOCK']]));
    expect(findCusipRenames([{ positions: [pos('A1'), pos('B2')] }, { positions: [pos('A1')] }], tickerOf).size).toBe(0);
    expect(findCusipRenames([{ positions: [pos('B2', 'PUT')] }, { positions: [pos('A1')] }], tickerOf).size).toBe(0); // 옵션과 현물은 별개
    expect(findCusipRenames([{ positions: [pos('B2')] }, { positions: [pos('Z9')] }], tickerOf).size).toBe(0); // 티커 미확인은 그대로
  });

  it('기관명 불일치: 모든 불일치를 한 번에 보고하고 쓰기 0회 (dry-run 포함)', async () => {
    const sec = fakeSec({
      [submissionsUrl('2')]: submissions([['b', '13F-HR', '2026-11-13', '2026-09-30']], 'WRONG CO'),
      [submissionsUrl('3')]: submissions([['s', '13F-HR', '2026-11-13', '2026-09-30']], 'ALSO WRONG'),
    });
    const db = fakeDb();
    const err = await runSecSync(deps(sec, db), { ...opts, dryRun: true }).catch((e) => e);
    expect(err).toBeInstanceOf(SyncGuardError);
    expect(err.message).toMatch(/불일치 2건/);
    expect(err.message).toMatch(/beta.*WRONG CO/);
    expect(err.message).toMatch(/stale.*ALSO WRONG/);
    expectNoWrites(db);
  });

  it('표지 합계 불일치(정보표가 잘림) → 쓰기 0회', async () => {
    const sec = fakeSec({ 'https://www.sec.gov/Archives/edgar/data/2/bq3/b-q3.xml': xmlOf([['67066G104', 80, 1600]]) });
    const db = fakeDb();
    await expect(runSecSync(deps(sec, db), opts)).rejects.toThrow(/tableEntryTotal/);
    expectNoWrites(db);
  });

  it('정보표 XML 이 깨지면 쓰기 0회', async () => {
    const sec = fakeSec({ 'https://www.sec.gov/Archives/edgar/data/1/aq3/a-q3.xml': '<html>maintenance</html>' });
    const db = fakeDb();
    await expect(runSecSync(deps(sec, db), opts)).rejects.toThrow(SyncGuardError);
    expectNoWrites(db);
  });

  it('SEC 네트워크 오류 → 쓰기 0회', async () => {
    const sec = fakeSec({ [submissionsUrl('2')]: new Error('ECONNRESET') });
    const db = fakeDb();
    await expect(runSecSync(deps(sec, db), opts)).rejects.toThrow('ECONNRESET');
    expectNoWrites(db);
  });

  it('OpenFIGI 장애로 티커 미확인 비율 > 25% → 쓰기 0회', async () => {
    const db = fakeDb();
    await expect(runSecSync(deps(fakeSec(), db, figiResponder({})), opts)).rejects.toThrow(/티커 미확인 비율/);
    expectNoWrites(db);
  });

  it('CIK 가 DB 의 다른 구루에 연결돼 있으면 중단', async () => {
    const db = fakeDb({ cikToId: { '0000000001': 'someone-else' } });
    await expect(runSecSync(deps(fakeSec(), db), opts)).rejects.toThrow(/someone-else/);
    expectNoWrites(db);
  });

  it('dry-run: 검증만, 캐시는 읽되 쓰기 0회 · 스키마 점검 생략', async () => {
    const db = fakeDb();
    const { summary } = await runSecSync(deps(fakeSec(), db), { ...opts, dryRun: true });
    expect(summary.dryRun).toBe(true);
    expect(summary.nameChecks).toEqual(['alpha: ALPHA CAPITAL LLC', 'beta: BETA PARTNERS LP', 'stale: STALE FUND LLC']);
    expect(db.getMany).toHaveBeenCalled();
    expect(db.assertSecSchemaReady).not.toHaveBeenCalled();
    expectNoWrites(db);
  });

  it('쓰기 중 insert 실패 시 delete 미호출 + failed 기록', async () => {
    const db = fakeDb();
    db.insertHoldings.mockRejectedValueOnce(new Error('insert failed'));
    await expect(runSecSync(deps(fakeSec(), db), opts)).rejects.toThrow('insert failed');
    expect(db.deleteHoldingsExceptRun).not.toHaveBeenCalled();
    expect(db.logRun).toHaveBeenCalledWith(expect.objectContaining({ status: 'failed' }));
  });

  it('NEW HOLDINGS 정정 공시는 원본과 합산', async () => {
    const amendBase = 'https://www.sec.gov/Archives/edgar/data/2/bamend';
    const add = [['025816109', 30, 600]];
    const sec = fakeSec({
      [submissionsUrl('2')]: submissions(
        [
          ['b-amend', '13F-HR/A', '2026-11-20', '2026-09-30'],
          ['b-q3', '13F-HR', '2026-11-13', '2026-09-30'],
          ['b-q2', '13F-HR', '2026-08-13', '2026-06-30'],
        ],
        'BETA PARTNERS LP',
      ),
      [`${amendBase}/primary_doc.xml`]: primaryOf(add, 'NEW HOLDINGS'),
      [`${amendBase}/index.json`]: { directory: { item: [{ name: 'primary_doc.xml' }, { name: 'infotable.xml' }] } },
      [`${amendBase}/infotable.xml`]: xmlOf(add),
    });
    const db = fakeDb();
    await runSecSync(deps(sec, db), { ...opts, onlyGuru: 'beta' });
    const rows = db.insertHoldings.mock.calls[0][0];
    expect(rows.map((r) => r.ticker).sort()).toEqual(['AAPL', 'AXP', 'NVDA']);
    expect(rows[0].filing_url).toContain('b-amend-index.htm'); // 표시용 공시는 최신 정정본
  });
});
