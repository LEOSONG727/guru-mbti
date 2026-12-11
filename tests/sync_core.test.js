import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { runSync, urls, toIsoDate } from '../scripts/lib/sync_core.js';
import { SyncGuardError } from '../scripts/lib/dataroma_parser.js';

const fx = (name) => fs.readFileSync(path.join(__dirname, 'fixtures', name), 'utf8');
const silent = { log: () => {}, warn: () => {} };

function fakeDb({ gurusWithHoldings = 0, guruIds = [] } = {}) {
  return {
    assertSchemaReady: vi.fn(async () => {}),
    getExistingState: vi.fn(async () => ({ guruIds, gurusWithHoldings })),
    insertGurus: vi.fn(async () => {}),
    insertHoldings: vi.fn(async () => {}),
    deleteHoldingsExceptRun: vi.fn(async () => {}),
    updateGuru: vi.fn(async () => {}),
    logRun: vi.fn(async () => {}),
  };
}
const WRITE_METHODS = ['insertGurus', 'insertHoldings', 'deleteHoldingsExceptRun', 'updateGuru', 'logRun'];
const expectNoWrites = (db) => WRITE_METHODS.forEach((m) => expect(db[m]).not.toHaveBeenCalled());

/** url → fixture 라우팅. overrides: { [managerCode]: fixtureName | Error } */
function fakeFetch(overrides = {}) {
  return vi.fn(async (url) => {
    if (url === urls.home()) return overrides.home ?? fx('dataroma_home.html');
    const code = new URL(url).searchParams.get('m');
    if (url.includes('m_activity.php')) return code === 'BRK' ? fx('activity_brk.html') : '<html></html>';
    const o = overrides[code];
    if (o instanceof Error) throw o;
    if (o) return fx(o);
    return code === 'ARK' ? fx('holdings_ark.html') : fx('holdings_brk.html');
  });
}

const opts = { delayMs: 0, runId: '00000000-0000-4000-8000-000000000001', now: new Date('2025-11-17T00:00:00Z') };

describe('runSync 안전장치', () => {
  it('정상: 전체 수집·검증 후에만 쓰기, insert → delete 순서', async () => {
    const db = fakeDb({ guruIds: ['warren-buffett'], gurusWithHoldings: 20 });
    const { summary } = await runSync({ fetchHtml: fakeFetch(), db, logger: silent }, opts);

    expect(summary.gurus).toBe(25);
    expect(db.insertGurus).toHaveBeenCalledTimes(1);
    expect(db.insertGurus.mock.calls[0][0]).toHaveLength(24); // 버핏은 기존 구루
    expect(db.insertHoldings).toHaveBeenCalledTimes(25);
    // 각 구루마다 insert 가 delete 보다 먼저
    const ins = db.insertHoldings.mock.invocationCallOrder;
    const del = db.deleteHoldingsExceptRun.mock.invocationCallOrder;
    ins.forEach((o, i) => expect(o).toBeLessThan(del[i]));
    // 버핏 스냅샷: 18종목 + 최근 분기 청산 2건(VZ, TMUS), run id 부착
    const brkRows = db.insertHoldings.mock.calls.find((c) => c[0][0].guru_id === 'warren-buffett')[0];
    expect(brkRows).toHaveLength(20);
    expect(brkRows.filter((r) => r.change_type === '청산').map((r) => r.ticker)).toEqual(['VZ', 'TMUS']);
    expect(brkRows.every((r) => r.sync_run_id === opts.runId && r.quarter === '2025-Q3')).toBe(true);
    expect(brkRows[0].is_teaser).toBe(true);
    expect(db.updateGuru).toHaveBeenCalledWith('warren-buffett', expect.objectContaining({ portfolio_date: '2025-09-30', holdings_count: 18 }));
    expect(db.logRun).toHaveBeenCalledWith(expect.objectContaining({ status: 'success' }));
  });

  it('매니저 목록이 20명 미만이면 쓰기 없이 중단', async () => {
    const db = fakeDb();
    const fetchHtml = fakeFetch({ home: '<html><body><a href="/m/holdings.php?m=BRK">Warren Buffett - BRK</a></body></html>' });
    await expect(runSync({ fetchHtml, db, logger: silent }, opts)).rejects.toThrow(SyncGuardError);
    expectNoWrites(db);
  });

  it('특정 구루 HTML 이 깨지면(마지막 구루여도) 쓰기 없이 중단', async () => {
    const db = fakeDb();
    await expect(runSync({ fetchHtml: fakeFetch({ SAM: 'holdings_broken.html' }), db, logger: silent }, opts)).rejects.toThrow(/table#grid/);
    expectNoWrites(db);
  });

  it('특정 구루 종목이 0건이면 쓰기 없이 중단', async () => {
    const db = fakeDb();
    await expect(runSync({ fetchHtml: fakeFetch({ psc: 'holdings_empty.html' }), db, logger: silent }, opts)).rejects.toThrow(/0건/);
    expectNoWrites(db);
  });

  it('네트워크 오류(재시도 소진)도 쓰기 없이 중단', async () => {
    const db = fakeDb();
    await expect(runSync({ fetchHtml: fakeFetch({ ARK: new Error('ECONNRESET') }), db, logger: silent }, opts)).rejects.toThrow('ECONNRESET');
    expectNoWrites(db);
  });

  it('기존 DB 대비 구루 수가 급감하면 중단 (--allow-shrink 로 해제)', async () => {
    const db = fakeDb({ gurusWithHoldings: 80 });
    await expect(runSync({ fetchHtml: fakeFetch(), db, logger: silent }, opts)).rejects.toThrow(/기존 DB\(80명\)/);
    expectNoWrites(db);
    await expect(runSync({ fetchHtml: fakeFetch(), db, logger: silent }, { ...opts, allowShrink: true })).resolves.toBeTruthy();
  });

  it('전량매도(보조) 수집 실패는 경고만 하고 계속 진행', async () => {
    const db = fakeDb();
    const base = fakeFetch();
    const fetchHtml = vi.fn(async (url) => {
      if (url.includes('m_activity.php')) throw new Error('timeout');
      return base(url);
    });
    const logger = { log: () => {}, warn: vi.fn() };
    await runSync({ fetchHtml, db, logger }, opts);
    expect(logger.warn).toHaveBeenCalled();
    expect(db.insertHoldings).toHaveBeenCalledTimes(25);
  });

  it('쓰기 도중 insert 실패 시 delete 는 호출되지 않고 failed 로 기록', async () => {
    const db = fakeDb();
    db.insertHoldings.mockRejectedValueOnce(new Error('insert failed'));
    await expect(runSync({ fetchHtml: fakeFetch(), db, logger: silent }, opts)).rejects.toThrow('insert failed');
    expect(db.deleteHoldingsExceptRun).not.toHaveBeenCalled();
    expect(db.logRun).toHaveBeenCalledWith(expect.objectContaining({ status: 'failed' }));
  });

  it('dry-run 은 검증만 하고 DB 쓰기를 하지 않음', async () => {
    const db = fakeDb();
    const { summary } = await runSync({ fetchHtml: fakeFetch(), db, logger: silent }, { ...opts, dryRun: true });
    expect(summary.dryRun).toBe(true);
    expect(db.assertSchemaReady).not.toHaveBeenCalled();
    expectNoWrites(db);
  });
});

describe('toIsoDate', () => {
  it('Dataroma 날짜 → ISO', () => {
    expect(toIsoDate('30 Sep 2025')).toBe('2025-09-30');
    expect(toIsoDate('1 June 2026')).toBe('2026-06-01');
    expect(toIsoDate('garbage')).toBeNull();
  });
});
