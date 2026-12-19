// @vitest-environment jsdom
// v9: 첫 화면 스냅샷(한 번 요청) · 13F 알림 메일 발송 · 수신 거부
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { PGlite } from '@electric-sql/pglite';
import { expandSnapshotRows, fetchSnapshotDataset, fetchLiveDataset } from '../src/lib/dataSource.js';
import { unsubscribeAlert, isUnsubscribeToken, UNSUBSCRIBE_MESSAGES } from '../src/lib/alerts.js';
import { UnsubscribePage } from '../src/components/UnsubscribePage.jsx';
import { buildDigest, renderHtml, renderText, stockLabel, quarterKr, unsubscribeUrlFor, MAX_GURUS_IN_MAIL, mergeCusipChanges, isFundLike } from '../scripts/lib/alerts/digest.js';
import { createResendMailer, RESEND_URL } from '../scripts/lib/alerts/mailer.js';
import { runAlerts } from '../scripts/lib/alerts/run_alerts.js';
import { refreshSnapshot } from '../scripts/lib/sec/sync_sec_core.js';
import { parseRoute } from '../src/lib/router.js';

afterEach(cleanup);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const BASE = [
  'supabase/migrations/20261211000000_dataroma_sync_v2.sql',
  'supabase/migrations/20261212000000_sec_13f_v3.sql',
  'supabase/migrations/20261213000000_guru_dex_v4.sql',
  'supabase/migrations/20261214000000_widen_exch_code_v6.sql',
  'supabase/migrations/20261215000000_alert_subscribers_v8.sql',
];
const SNAPSHOT = 'supabase/migrations/20261216000000_dataset_snapshot_v9.sql';
const DELIVERY = 'supabase/migrations/20261217000000_alert_delivery_v9.sql';
const silent = { log: () => {}, warn: () => {} };
const TOKEN = '3f2b6c1e-8a4d-4e7f-9b1a-2c3d4e5f6a7b';

async function supabaseLikeDb() {
  const db = new PGlite();
  // Supabase 와 같은 역할 + 기본 권한(새 테이블·함수를 anon 에게도 허용)을 재현
  await db.exec(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
    CREATE TABLE public.profiles (id uuid primary key);
  `);
  await db.exec(read('supabase_dataroma_schema.sql'));
  for (const m of BASE) await db.exec(read(m));
  return db;
}
const asRole = async (db, role, q) => {
  await db.exec(`SET ROLE ${role}`);
  try {
    return await db.query(q);
  } finally {
    await db.exec('RESET ROLE');
  }
};

// ── 1. 첫 화면 스냅샷 ─────────────────────────────────────
describe('첫 화면 스냅샷 마이그레이션 (PGlite 실제 Postgres)', () => {
  it('기존 데이터는 그대로 두고, 구루·최신 보유 종목을 한 덩어리로 만든다 (재실행 안전)', async () => {
    const sql = read(SNAPSHOT).replace(/--.*$/gm, '');
    expect(sql).not.toMatch(/\bDROP\b|\bTRUNCATE\b|\bDELETE\s+FROM\b/i);
    const db = await supabaseLikeDb();
    await db.exec(`
      INSERT INTO public.gurus (id, name_kr, name_en, firm_name, cik, mbti_type) VALUES ('a', '가', 'A', 'A Co', '0000000001', 'INTJ'), ('b', '나', 'B', 'B Co', '0000000002', 'ENTP');
      INSERT INTO public.guru_portfolios (guru_id, ticker, company_name, weight, source, synced_at, quarter, change_type)
        VALUES ('a', 'OLD', 'Old Co', 1, 'sec', '2026-01-01', '2025-Q4', '유지'),
               ('a', 'AAPL', 'Apple', 50, 'sec', '2026-02-01', '2026-Q1', '유지'),
               ('a', 'ASML', 'ASML Holding', 50, 'sec', '2026-02-01', '2026-Q1', '유지'),
               ('b', 'KO', 'Coca Cola', 100, 'sec', '2026-02-02', '2026-Q1', '유지'),
               ('b', 'DROMA', 'Dataroma row', 1, 'dataroma', '2026-03-01', '2026-Q1', '유지');
      INSERT INTO public.sync_runs (id, status, finished_at, quarter) VALUES (gen_random_uuid(), 'success', '2026-02-03T00:00:00Z', '2026-Q1');
    `);
    await db.exec(read(SNAPSHOT));
    await db.exec(read(SNAPSHOT));
    const n = (await db.query('SELECT public.refresh_dataset_snapshot() AS n')).rows[0].n;
    expect(n).toBe(3);
    const p = (await db.query("SELECT payload FROM public.dataset_snapshots WHERE id = 'latest'")).rows[0].payload;
    expect(p.version).toBe(1);
    expect(p.gurus.map((g) => g.id)).toEqual(['a', 'b']);
    const rows = expandSnapshotRows(p.holdingCols, p.holdings);
    expect(rows.map((r) => r.ticker).sort()).toEqual(['AAPL', 'ASML', 'KO']);
    expect(rows.every((r) => r.source === 'sec')).toBe(true);
    expect(p.lastRun.quarter).toBe('2026-Q1');
    // 다시 만들어도 한 행
    await db.query('SELECT public.refresh_dataset_snapshot()');
    expect((await db.query('SELECT count(*)::int AS c FROM public.dataset_snapshots')).rows[0].c).toBe(1);
    expect((await db.query('SELECT count(*)::int AS c FROM public.guru_portfolios')).rows[0].c).toBe(5);
    await db.close();
  }, 60000);

  it('익명 사용자는 스냅샷 읽기만 되고, 갱신·쓰기는 막힌다', async () => {
    const db = await supabaseLikeDb();
    await db.exec(read(SNAPSHOT));
    await db.exec("INSERT INTO public.gurus (id, name_kr, name_en, firm_name, cik, mbti_type) VALUES ('a', '가', 'A', 'A Co', '0000000001', 'INTJ')");
    await db.query('SELECT public.refresh_dataset_snapshot()');
    for (const role of ['anon', 'authenticated']) {
      expect((await asRole(db, role, 'SELECT id FROM public.dataset_snapshots')).rows).toEqual([{ id: 'latest' }]);
      await expect(asRole(db, role, 'SELECT public.refresh_dataset_snapshot()')).rejects.toThrow(/permission denied/);
      await expect(asRole(db, role, "UPDATE public.dataset_snapshots SET holdings_count = 0")).rejects.toThrow(/permission denied/);
      await expect(asRole(db, role, "DELETE FROM public.dataset_snapshots")).rejects.toThrow(/permission denied/);
      await expect(asRole(db, role, "INSERT INTO public.dataset_snapshots (id, payload, holdings_count) VALUES ('x', '{}', 0)")).rejects.toThrow(/permission denied/);
    }
    await db.close();
  }, 60000);
});

const snapClient = (payload, error = null) => {
  const calls = [];
  const chain = {
    select: () => chain,
    eq: () => chain,
    maybeSingle: async () => ({ data: payload ? { payload } : null, error }),
  };
  return { calls, from: (t) => (calls.push(t), chain) };
};
const PAYLOAD = {
  version: 1,
  gurus: [{ id: 'a', name_kr: '가', name_en: 'A', mbti_type: 'INTJ', category: 'guru' }],
  holdingCols: ['guru_id', 'ticker', 'company_name', 'weight', 'synced_at', 'source', 'quarter'],
  holdings: [['a', 'ASML', 'ASML Holding', 60, '2026-02-01', 'sec', '2026-Q1'], ['a', 'AAPL', 'Apple', 40, '2026-02-01', 'sec', '2026-Q1']],
  lastRun: { finished_at: '2026-02-03T00:00:00Z' },
};

describe('화면: 스냅샷 한 번으로 불러오기', () => {
  it('열 이름 + 값 배열을 행 객체로 되돌린다', () => {
    expect(expandSnapshotRows(['a', 'b'], [[1, 2], [3]])).toEqual([{ a: 1, b: 2 }, { a: 3, b: null }]);
    expect(expandSnapshotRows(null, [[1]])).toEqual([]);
  });

  it('스냅샷이 있으면 테이블을 따로 조회하지 않는다', async () => {
    const client = snapClient(PAYLOAD);
    const ds = await fetchLiveDataset(client);
    expect(client.calls).toEqual(['dataset_snapshots']);
    expect(ds.gurus).toHaveLength(1);
    expect(ds.holdings.map((h) => h.ticker).sort()).toEqual(['AAPL', 'ASML']);
    expect(ds.lastSyncedAt).toBe('2026-02-03T00:00:00Z');
  });

  it('스냅샷이 없거나 형식이 다르거나 오류면 null → 기존 테이블 조회로 내려간다', async () => {
    expect(await fetchSnapshotDataset(snapClient(null))).toBeNull();
    expect(await fetchSnapshotDataset(snapClient({ ...PAYLOAD, version: 2 }))).toBeNull();
    expect(await fetchSnapshotDataset(snapClient({ ...PAYLOAD, holdings: [] }))).toBeNull();
    expect(await fetchSnapshotDataset(snapClient(PAYLOAD, { message: 'relation does not exist' }))).toBeNull();
  });

  it('동기화가 끝나면 스냅샷을 갱신하고, 실패해도 동기화는 실패로 만들지 않는다', async () => {
    expect(await refreshSnapshot({ refreshDatasetSnapshot: async () => 8156 }, silent)).toBe(8156);
    const warn = vi.fn();
    expect(await refreshSnapshot({ refreshDatasetSnapshot: async () => { throw new Error('boom'); } }, { log: () => {}, warn })).toBeNull();
    expect(warn).toHaveBeenCalled();
    expect(await refreshSnapshot({}, silent)).toBeNull();
  });
});

// ── 2. 알림 메일: 장부·수신 거부 마이그레이션 ─────────────────
describe('알림 발송 장부 · 수신 거부 마이그레이션 (PGlite)', () => {
  async function setup() {
    const db = await supabaseLikeDb();
    await db.exec("INSERT INTO public.alert_subscribers (email) VALUES ('before@example.com')"); // 기존 신청자
    await db.exec(read(DELIVERY));
    await db.exec(read(DELIVERY)); // 재실행 안전
    return db;
  }

  it('기존 신청자에게도 수신 거부 토큰이 생기고, 신청자는 토큰을 직접 정할 수 없다', async () => {
    const sql = read(DELIVERY).replace(/--.*$/gm, '');
    expect(sql).not.toMatch(/\bDROP\b|\bTRUNCATE\b/i);
    const db = await setup();
    const t = (await db.query("SELECT unsubscribe_token FROM public.alert_subscribers WHERE email = 'before@example.com'")).rows[0].unsubscribe_token;
    expect(isUnsubscribeToken(t)).toBe(true);
    await asRole(db, 'anon', "INSERT INTO public.alert_subscribers (email) VALUES ('new@example.com')");
    await expect(asRole(db, 'anon', `INSERT INTO public.alert_subscribers (email, unsubscribe_token) VALUES ('x@example.com', '${TOKEN}')`)).rejects.toThrow(/permission denied/);
    await db.close();
  }, 60000);

  it('발송 장부는 익명 사용자에게 완전히 막혀 있다', async () => {
    const db = await setup();
    for (const role of ['anon', 'authenticated']) {
      for (const t of ['alert_digests', 'alert_sends']) {
        await expect(asRole(db, role, `SELECT * FROM public.${t}`)).rejects.toThrow(/permission denied/);
      }
      await expect(asRole(db, role, "INSERT INTO public.alert_digests (quarter, period_of_report, guru_ids, subject) VALUES ('q', '2026-09-30', '{}', 's')")).rejects.toThrow(/permission denied/);
    }
    await db.close();
  }, 60000);

  it('토큰으로 수신 거부하면 이메일 주소가 바로 삭제되고, 틀린 토큰은 아무것도 지우지 않는다', async () => {
    const db = await setup();
    await db.exec(`UPDATE public.alert_subscribers SET unsubscribe_token = '${TOKEN}' WHERE email = 'before@example.com'`);
    await db.exec("INSERT INTO public.alert_subscribers (email) VALUES ('stay@example.com')");
    expect((await asRole(db, 'anon', `SELECT public.alert_unsubscribe('${'0'.repeat(8)}-0000-4000-8000-${'0'.repeat(12)}') AS ok`)).rows[0].ok).toBe(false);
    expect((await asRole(db, 'anon', `SELECT public.alert_unsubscribe('${TOKEN}') AS ok`)).rows[0].ok).toBe(true);
    expect((await asRole(db, 'anon', `SELECT public.alert_unsubscribe('${TOKEN}') AS ok`)).rows[0].ok).toBe(false);
    expect((await db.query('SELECT email FROM public.alert_subscribers')).rows).toEqual([{ email: 'stay@example.com' }]);
    await db.close();
  }, 60000);
});

// ── 3. 메일 본문 ─────────────────────────────────────────
const GURUS = [
  { id: 'big-inst', name_kr: '큰 기관', category: 'institution', portfolio_value_usd: 9e11, prev_portfolio_value_usd: 9e11, period_of_report: '2026-09-30', filing_date: '2026-11-14' },
  { id: 'warren-buffett', name_kr: '워런 버핏', category: 'guru', portfolio_value_usd: 3e11, prev_portfolio_value_usd: 3e11, period_of_report: '2026-09-30', filing_date: '2026-11-14' },
  { id: 'howard-marks', name_kr: '하워드 막스', category: 'guru', portfolio_value_usd: 1e10, prev_portfolio_value_usd: 1e10, period_of_report: '2026-09-30', filing_date: '2026-11-13' },
  { id: 'old', name_kr: '지난 분기', category: 'guru', portfolio_value_usd: 1e9, period_of_report: '2026-06-30', filing_date: '2026-08-14' },
];
const HOLD = [
  { guru_id: 'warren-buffett', ticker: 'ASML', company_name: 'ASML HOLDING NV', change_code: 'NEW', value_usd: 5e9, weight: 1.7, position_type: 'STOCK' },
  { guru_id: 'warren-buffett', ticker: 'KO', company_name: 'COCA COLA CO', change_code: 'SOLD', prev_value_usd: 2e10, position_type: 'STOCK' },
  { guru_id: 'warren-buffett', ticker: 'G7997R103', company_name: 'SEADRILL LTD', change_code: 'NEW', value_usd: 1e6, weight: 0.0, position_type: 'STOCK' },
  { guru_id: 'warren-buffett', ticker: 'SPY', company_name: 'SPDR', change_code: 'NEW', value_usd: 9e12, weight: 50, position_type: 'PUT' },
  // 지주회사 전환으로 CUSIP 이 바뀐 엑슨모빌: 신규 + 전량 매도가 아니라 보유 유지
  { guru_id: 'warren-buffett', ticker: 'XOM', company_name: 'EXXONMOBIL HOLDINGS CORPORATIO', change_code: 'NEW', value_usd: 3e9, weight: 1.0, shares_held: 1000, position_type: 'STOCK' },
  { guru_id: 'warren-buffett', ticker: 'XOM', company_name: 'EXXON MOBIL CORP', change_code: 'SOLD', prev_value_usd: 2.9e9, prev_shares: 995, position_type: 'STOCK' },
  { guru_id: 'howard-marks', ticker: 'ASML', company_name: 'ASML HOLDING NV', change_code: 'NEW', value_usd: 1e8, weight: 1.0, position_type: 'STOCK' },
  { guru_id: 'howard-marks', ticker: 'XOM', company_name: 'EXXONMOBIL HOLDINGS CORPORATIO', change_code: 'NEW', value_usd: 1e7, weight: 0.1, shares_held: 10, position_type: 'STOCK' },
  { guru_id: 'howard-marks', ticker: 'XOM', company_name: 'EXXON MOBIL CORP', change_code: 'SOLD', prev_value_usd: 1e7, prev_shares: 10, position_type: 'STOCK' },
  { guru_id: 'howard-marks', ticker: 'TSM', company_name: 'TAIWAN SEMICONDUCTOR', change_code: 'ADD', value_usd: 4e8, weight: 4.0, shares_held: 200, prev_shares: 100, position_type: 'STOCK' },
  { guru_id: 'howard-marks', ticker: 'FCOM', company_name: 'Fidelity Covington Trust Msci', change_code: 'NEW', value_usd: 9e8, weight: 9.0, position_type: 'STOCK' },
  { guru_id: 'big-inst', ticker: 'ASML', company_name: 'ASML HOLDING NV', change_code: 'NEW', value_usd: 1e6, weight: 0.01, position_type: 'STOCK' },
  { guru_id: 'big-inst', ticker: 'IWM', company_name: 'ISHARES TR', change_code: 'NEW', value_usd: 1e6, weight: 0.01, position_type: 'STOCK' },
];
const SITE = 'https://13farcade.com';

describe('알림 메일 본문', () => {
  it('분기·종목 이름을 읽기 쉽게 만든다 (티커 대신 코드가 남은 종목은 코드를 숨김)', () => {
    expect(quarterKr('2026-Q3')).toBe('2026년 3분기');
    expect(stockLabel({ ticker: 'G7997R103', company_name: 'SEADRILL LTD' })).toBe('Seadrill Ltd');
    expect(stockLabel({ ticker: 'ZZZQ', company_name: 'SOME   CO' })).toBe('Some Co(ZZZQ)');
    expect(stockLabel({ ticker: 'SPCX', company_name: 'Space Exploration Techn Corp' })).toBe('스페이스X(SPCX)');
    expect(stockLabel({ ticker: 'BSP', company_name: 'Bending Spoons Spa' })).toBe('벤딩 스푼스(BSP)');
  });

  it('CUSIP 만 바뀐 같은 종목은 신규 매수·전량 매도가 아니라 보유로 합친다', () => {
    const merged = mergeCusipChanges(HOLD.filter((h) => h.ticker === 'XOM'));
    expect(merged).toHaveLength(2);
    const wb = merged.find((h) => h.guru_id === 'warren-buffett');
    expect(wb.change_code).toBe('HOLD');
    expect(wb.prev_shares).toBe(995);
    expect(merged.find((h) => h.guru_id === 'howard-marks').change_code).toBe('HOLD');
    expect(mergeCusipChanges([{ ...HOLD[4], shares_held: 1500 }, HOLD[5]])[0].change_code).toBe('ADD');
  });

  it('ETF·인덱스 펀드는 종목 움직임에서 뺀다', () => {
    expect(isFundLike({ ticker: 'FCOM', company_name: 'Fidelity Covington Trust Msci' })).toBe(true);
    expect(isFundLike({ ticker: 'IWM', company_name: 'ISHARES TR' })).toBe(true);
    expect(isFundLike({ ticker: 'XLK', company_name: 'SELECT SECTOR SPDR TR' })).toBe(true);
    expect(isFundLike({ ticker: 'NTRS', company_name: 'NORTHERN TRUST CORP' })).toBe(false);
    expect(isFundLike({ ticker: 'XOM', company_name: 'EXXON MOBIL CORP' })).toBe(false);
  });

  it('비중이 큰 움직임만, 구루 먼저, 함께 산 종목은 위에 싣는다', () => {
    const d = buildDigest({ quarter: '2026-Q3', gurus: GURUS.slice(0, 3), holdings: HOLD, siteUrl: SITE });
    expect(d.subject).toBe('[13F ARCADE 주간 요약] 2026년 3분기 새 공시 3곳: 워런 버핏·하워드 막스 등');
    expect(d.guruCount).toBe(3);
    // 큰 기관은 0.01% 매수뿐이라 '큰 변화 없음'으로
    expect(d.gurus.map((g) => g.id)).toEqual(['warren-buffett', 'howard-marks']);
    expect(d.quiet).toEqual(['큰 기관']);
    // 함께 산 종목: ASML 3곳 (XOM 은 CUSIP 변경이라 빠짐)
    expect(d.together).toHaveLength(1);
    expect(d.together[0]).toMatchObject({ ticker: 'ASML', count: 3, url: `${SITE}/stock/ASML` });
    expect(d.together[0].who[0]).toBe('워런 버핏');
    const wb = d.gurus[0];
    expect(wb.newBuys.map((x) => x.ticker)).toEqual(['ASML']);
    expect(wb.newBuys[0].url).toBe(`${SITE}/guru/warren-buffett/stock/ASML`);
    expect(wb.soldOut.map((x) => x.ticker)).toEqual(['KO']);
    expect(wb.soldOut[0].prevWeight).toBeCloseTo(6.67, 1);
    expect(wb.url).toBe(`${SITE}/guru/warren-buffett`);
    const hm = d.gurus[1];
    expect(hm.newBuys.map((x) => x.ticker)).toEqual(['ASML']);
    expect(hm.added[0]).toMatchObject({ ticker: 'TSM', sharesPct: 100, addedWeight: 2 });
    // 확신 매수: 비중 1% 이상 신규
    expect(d.conviction.map((c) => `${c.guru}:${c.ticker}`)).toEqual(['워런 버핏:ASML', '하워드 막스:ASML']);
    expect(d.stats).toEqual({ filers: 3, newBuys: 4, soldOut: 1 });
    const text = renderText(d, { unsubscribeUrl: 'u' });
    expect(text).not.toMatch(/XOM|FCOM|IWM|SPY/);
    expect(text).toContain('직전 비중 6.7%');
    expect(text).toContain('주식 수 +100%, 비중 4.0%');
  });

  it(`움직임이 있는 기관이 많으면 ${MAX_GURUS_IN_MAIL}곳까지만 싣고 나머지는 숫자로`, () => {
    const many = Array.from({ length: MAX_GURUS_IN_MAIL + 3 }, (_, i) => ({ id: `g${i}`, name_kr: `기관${i}`, category: 'institution', portfolio_value_usd: i }));
    const holdings = many.map((g) => ({ guru_id: g.id, ticker: 'AAPL', company_name: 'APPLE INC', change_code: 'NEW', weight: 1, position_type: 'STOCK' }));
    const d = buildDigest({ quarter: '2026-Q3', gurus: many, holdings, siteUrl: SITE });
    expect(d.gurus).toHaveLength(MAX_GURUS_IN_MAIL);
    expect(d.moreGurus).toBe(3);
    expect(d.together[0]).toMatchObject({ count: MAX_GURUS_IN_MAIL + 3, whoMore: MAX_GURUS_IN_MAIL });
  });

  it('HTML 은 이스케이프되고, 메일 앱용 표 레이아웃·수신 거부 링크가 들어간다', () => {
    const evil = [{ id: 'x', name_kr: '<script>alert(1)</script>', category: 'guru', portfolio_value_usd: 1 }];
    const d = buildDigest({ quarter: '2026-Q3', gurus: evil, holdings: [{ guru_id: 'x', ticker: 'AAPL', company_name: 'APPLE <b>', change_code: 'NEW', weight: 5, position_type: 'STOCK' }], siteUrl: SITE });
    const url = unsubscribeUrlFor(SITE, TOKEN);
    expect(url).toBe(`${SITE}/unsubscribe?t=${TOKEN}`);
    const html = renderHtml(d, { unsubscribeUrl: url });
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain(url);
    expect(html).toContain('13F ARCADE');
    expect(html).toContain('role="presentation"');
    expect(html).not.toMatch(/<style[\s>]/);
    expect(renderText(d, { unsubscribeUrl: url })).toContain(url);
  });
});
// ── 4. 메일 발송기 (Resend) ───────────────────────────────
describe('메일 발송기', () => {
  const ok = (id = 'em_1') => ({ ok: true, status: 200, json: async () => ({ id }), headers: { get: () => null } });

  it('키가 없으면 만들지 않는다', () => {
    expect(() => createResendMailer({ apiKey: '', from: 'a@b.c' })).toThrow(/RESEND_API_KEY/);
    expect(() => createResendMailer({ apiKey: 'k', from: '' })).toThrow(/ALERT_FROM_EMAIL/);
  });

  it('받는 사람 한 명씩, 중복 방지 키와 함께 보낸다', async () => {
    const fetchImpl = vi.fn(async () => ok());
    const m = createResendMailer({ apiKey: 'test-key', from: '13F <alerts@13farcade.com>', replyTo: 'me@example.com', fetchImpl, sleep: async () => {}, logger: silent });
    const res = await m.send({ to: 'a@example.com', subject: 's', html: '<p>h</p>', text: 't', idempotencyKey: '13f-digest-1-2' });
    expect(res.id).toBe('em_1');
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(RESEND_URL);
    expect(init.headers.Authorization).toBe('Bearer test-key');
    expect(init.headers['Idempotency-Key']).toBe('13f-digest-1-2');
    const body = JSON.parse(init.body);
    expect(body.to).toEqual(['a@example.com']);
    expect(body.reply_to).toBe('me@example.com');
  });

  it('한도 초과(429)면 기다렸다 다시 보내고, 다른 오류는 그대로 알린다', async () => {
    const sleep = vi.fn(async () => {});
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 429, json: async () => ({}), headers: { get: () => '1' } })
      .mockResolvedValueOnce(ok('em_2'))
      .mockResolvedValueOnce({ ok: false, status: 422, json: async () => ({ message: 'invalid to' }), headers: { get: () => null } });
    const m = createResendMailer({ apiKey: 'k', from: 'a@b.c', fetchImpl, sleep, logger: silent });
    expect((await m.send({ to: 'a@example.com', subject: 's', html: 'h', text: 't' })).id).toBe('em_2');
    expect(sleep).toHaveBeenCalledWith(1000);
    await expect(m.send({ to: 'bad', subject: 's', html: 'h', text: 't' })).rejects.toThrow(/422.*invalid to/);
  });
});

// ── 5. 발송 흐름 ──────────────────────────────────────────
function memoryDb({ subscribers = [], digests = [], sends = [] } = {}) {
  const state = { digests: [...digests], sends: [...sends], nextId: 100 };
  return {
    state,
    listAlertGurus: async () => GURUS,
    listAlertHoldings: async (ids) => HOLD.filter((h) => ids.includes(h.guru_id)),
    listDigests: async (period) => state.digests.filter((d) => d.period_of_report === period),
    insertDigest: async (row) => {
      const d = { ...row, id: state.nextId++, created_at: '2026-11-20T00:00:00Z' };
      state.digests.push(d);
      return d;
    },
    listActiveSubscribers: async () => subscribers,
    listSends: async (ids) => state.sends.filter((s) => ids.includes(s.digest_id)),
    recordSend: async (row) => {
      const i = state.sends.findIndex((s) => s.digest_id === row.digest_id && s.subscriber_id === row.subscriber_id);
      if (i >= 0) state.sends[i] = row;
      else state.sends.push(row);
    },
  };
}
const NOW = new Date('2026-11-20T01:00:00Z');
const SUBS = [
  { id: 1, email: 'one@example.com', unsubscribe_token: TOKEN, created_at: '2026-11-01T00:00:00Z' },
  { id: 2, email: 'two@example.com', unsubscribe_token: '11111111-2222-4333-8444-555555555555', created_at: '2026-11-02T00:00:00Z' },
  { id: 3, email: 'late@example.com', unsubscribe_token: '66666666-7777-4888-9999-000000000000', created_at: '2026-12-01T00:00:00Z' },
];

describe('알림 발송 흐름', () => {
  it('새 공시가 있으면 요약을 1건 기록하고, 그보다 먼저 신청한 사람에게만 한 번씩 보낸다', async () => {
    const db = memoryDb({ subscribers: SUBS });
    const mailer = { send: vi.fn(async ({ to }) => ({ id: `em-${to}` })) };
    const res = await runAlerts({ db, mailer, logger: silent }, { siteUrl: SITE, now: NOW });
    expect(res).toMatchObject({ status: 'done', sent: 2, failed: 0 });
    expect(db.state.digests).toHaveLength(1);
    expect(db.state.digests[0].guru_ids.sort()).toEqual(['big-inst', 'howard-marks', 'warren-buffett']);
    expect(mailer.send.mock.calls.map((c) => c[0].to)).toEqual(['one@example.com', 'two@example.com']);
    const first = mailer.send.mock.calls[0][0];
    expect(first.html).toContain(unsubscribeUrlFor(SITE, TOKEN));
    expect(first.headers['List-Unsubscribe']).toContain(TOKEN);
    expect(first.idempotencyKey).toBe('13f-digest-100-1');

    // 다시 돌려도 새 요약도, 중복 발송도 없다
    const again = await runAlerts({ db, mailer, logger: silent }, { siteUrl: SITE, now: NOW });
    expect(again).toMatchObject({ status: 'done', sent: 0, skipped: 2 });
    expect(db.state.digests).toHaveLength(1);
    expect(mailer.send).toHaveBeenCalledTimes(2);
  });

  it('v18.2: 관심 종목을 고른 구독자에게는 그 종목 매매를 메일 맨 위에 붙인다', async () => {
    const subs = [
      { ...SUBS[0], tickers: ['ASML', 'NVDA'] },
      { ...SUBS[1], tickers: [] },
    ];
    const db = memoryDb({ subscribers: subs });
    const mailer = { send: vi.fn(async ({ to }) => ({ id: `em-${to}` })) };
    await runAlerts({ db, mailer, logger: silent }, { siteUrl: SITE, now: NOW });
    const [withWatch, plain] = mailer.send.mock.calls.map((c) => c[0]);
    expect(withWatch.text).toContain('■ 내 관심 종목');
    expect(withWatch.text).toMatch(/ASML.*신규 매수/);
    expect(withWatch.html).toContain('MY WATCHLIST');
    expect(plain.text).not.toContain('내 관심 종목');
    expect(plain.html).not.toContain('MY WATCHLIST');
  });

  it('v18.2: 관심 종목 매매가 없으면 없다고 알려 준다', async () => {
    const db = memoryDb({ subscribers: [{ ...SUBS[0], tickers: ['NVDA'] }] });
    const mailer = { send: vi.fn(async () => ({ id: 'x' })) };
    await runAlerts({ db, mailer, logger: silent }, { siteUrl: SITE, now: NOW });
    expect(mailer.send.mock.calls[0][0].text).toContain('관심 종목(NVDA)을 사고팔지 않았어요');
  });

  it('실패한 발송은 다음 실행에 다시 보내되 3번까지만', async () => {
    const db = memoryDb({ subscribers: SUBS.slice(0, 1) });
    const mailer = { send: vi.fn(async () => { throw new Error('down'); }) };
    for (let i = 0; i < 5; i++) await runAlerts({ db, mailer, logger: silent }, { siteUrl: SITE, now: NOW });
    expect(mailer.send).toHaveBeenCalledTimes(3);
    expect(db.state.sends[0]).toMatchObject({ status: 'failed', attempts: 3 });
  });

  it('7일이 지난 요약은 다시 보내지 않는다', async () => {
    const db = memoryDb({ subscribers: SUBS, digests: [{ id: 1, period_of_report: '2026-09-30', guru_ids: ['warren-buffett', 'howard-marks', 'big-inst'], created_at: '2026-11-01T00:00:00Z' }] });
    const mailer = { send: vi.fn(async () => ({ id: 'x' })) };
    const res = await runAlerts({ db, mailer, logger: silent }, { siteUrl: SITE, now: NOW });
    expect(res.status).toBe('nothing-to-send');
    expect(mailer.send).not.toHaveBeenCalled();
  });

  it('발송 설정이 없으면 요약만 기록하고 아무에게도 보내지 않는다', async () => {
    const db = memoryDb({ subscribers: SUBS });
    const warn = vi.fn();
    const res = await runAlerts({ db, mailer: null, logger: { log: () => {}, warn } }, { siteUrl: SITE, now: NOW });
    expect(res.status).toBe('no-mailer');
    expect(db.state.digests).toHaveLength(1);
    expect(warn).toHaveBeenCalled();
  });

  it('미리보기(dry-run)는 아무것도 쓰거나 보내지 않는다', async () => {
    const db = memoryDb({ subscribers: SUBS });
    const mailer = { send: vi.fn() };
    const res = await runAlerts({ db, mailer, logger: silent }, { siteUrl: SITE, now: NOW, dryRun: true });
    expect(res.status).toBe('dry-run');
    expect(res.subject).toContain('2026년 3분기');
    expect(db.state.digests).toHaveLength(0);
    expect(mailer.send).not.toHaveBeenCalled();
  });

  it('--preview 는 이미 요약이 나간 분기도 메일을 다시 만들기만 하고 쓰거나 보내지 않는다', async () => {
    const db = memoryDb({ subscribers: SUBS, digests: [{ id: 1, period_of_report: '2026-09-30', guru_ids: ['warren-buffett', 'howard-marks', 'big-inst'], created_at: '2026-11-01T00:00:00Z' }] });
    const mailer = { send: vi.fn() };
    const res = await runAlerts({ db, mailer, logger: silent }, { siteUrl: SITE, now: NOW, preview: true });
    expect(res.status).toBe('preview');
    expect(res.html).toContain('13F ARCADE');
    expect(res.digest.guruCount).toBe(3);
    expect(db.state.digests).toHaveLength(1);
    expect(db.state.sends).toHaveLength(0);
    expect(mailer.send).not.toHaveBeenCalled();
  });

  it('테스트 발송은 지정한 주소 한 곳에만 보내고 장부에 남기지 않는다', async () => {
    const db = memoryDb({ subscribers: SUBS });
    const mailer = { send: vi.fn(async () => ({ id: 'test' })) };
    const res = await runAlerts({ db, mailer, logger: silent }, { siteUrl: SITE, now: NOW, testTo: 'owner@example.com' });
    expect(res.status).toBe('test-sent');
    expect(mailer.send).toHaveBeenCalledTimes(1);
    expect(mailer.send.mock.calls[0][0]).toMatchObject({ to: 'owner@example.com' });
    expect(mailer.send.mock.calls[0][0].subject).toMatch(/^\[테스트\]/);
    expect(db.state.digests).toHaveLength(0);
    expect(db.state.sends).toHaveLength(0);
  });
});

// ── 6. 수신 거부 화면 ─────────────────────────────────────
describe('수신 거부 화면', () => {
  it('메일 링크 주소를 수신 거부 페이지로 읽는다', () => {
    const r = parseRoute('/unsubscribe', `?t=${TOKEN}`);
    expect(r.name).toBe('unsubscribe');
    expect(r.query.t).toBe(TOKEN);
  });

  it('페이지를 여는 것만으로는 해지되지 않고, 버튼을 눌러야 처리된다', async () => {
    const client = { rpc: vi.fn(async () => ({ data: true, error: null })) };
    render(<UnsubscribePage token={TOKEN} client={client} />);
    expect(client.rpc).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '수신 거부하기' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(UNSUBSCRIBE_MESSAGES.done));
    expect(client.rpc).toHaveBeenCalledWith('alert_unsubscribe', { p_token: TOKEN });
  });

  it('잘못된 링크는 서버에 묻지 않고 안내만 한다', () => {
    const client = { rpc: vi.fn() };
    render(<UnsubscribePage token="not-a-token" client={client} />);
    expect(screen.getByRole('status').textContent).toBe(UNSUBSCRIBE_MESSAGES.invalid);
    expect(screen.queryByRole('button', { name: '수신 거부하기' })).toBeNull();
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it('이미 해지된 링크·서버 오류도 알아듣게 알려 준다', async () => {
    expect(await unsubscribeAlert({ client: { rpc: async () => ({ data: false, error: null }) }, token: TOKEN })).toMatchObject({ status: 'notFound' });
    expect(await unsubscribeAlert({ client: { rpc: async () => ({ data: null, error: { message: 'x' } }) }, token: TOKEN })).toMatchObject({ status: 'unavailable' });
    expect(await unsubscribeAlert({ client: null, token: TOKEN })).toMatchObject({ status: 'unavailable' });
  });
});
