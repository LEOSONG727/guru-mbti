// v6 hotfix 회귀 테스트: Sync SEC 13F #2·#3 실동기화 실패
//   [FATAL] [DB] cusip_ticker_map upsert 실패: value too long for type character varying(10)
import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { createCusipResolver, COLUMN_LIMITS } from '../scripts/lib/sec/openfigi.js';

const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const MIGRATIONS = [
  'supabase/migrations/20261211000000_dataroma_sync_v2.sql',
  'supabase/migrations/20261212000000_sec_13f_v3.sql',
  'supabase/migrations/20261213000000_guru_dex_v4.sql',
];
const HOTFIX = 'supabase/migrations/20261214000000_widen_exch_code_v6.sql';
const silent = { log: () => {}, warn: () => {} };

async function baseDb() {
  const db = new PGlite();
  await db.exec('CREATE TABLE public.profiles (id uuid primary key); CREATE TABLE public.katalk_events (id int primary key, v text);');
  await db.exec("INSERT INTO public.katalk_events VALUES (1, 'keep me');");
  await db.exec(read('supabase_dataroma_schema.sql'));
  for (const m of MIGRATIONS) await db.exec(read(m));
  return db;
}

// OpenFIGI 가 10자를 넘는 exchCode · 60자를 넘는 securityType · 형식이 다른 figi 를 돌려주는 경우
const LONG_EXCH = 'NOT LISTED (OTC)';
const figiFetch = vi.fn(async (_url, init) => ({
  ok: true,
  status: 200,
  json: async () =>
    JSON.parse(init.body).map((j, i) => ({
      data: [
        {
          figi: i === 0 ? 'BBG000B9XRY4' : 'not-a-figi-value-123',
          ticker: i === 0 ? 'AAPL' : 'ZZWS',
          exchCode: i === 0 ? 'US' : LONG_EXCH,
          marketSector: 'Equity',
          name: `NAME ${j.idValue}`,
          securityType2: i === 0 ? 'Common Stock' : 'X'.repeat(80),
        },
      ],
    })),
}));

const upsertSql = (r) =>
  `INSERT INTO cusip_ticker_map (cusip, ticker, name, exch_code, security_type, figi, resolved, source)
   VALUES ('${r.cusip}', ${r.ticker ? `'${r.ticker}'` : 'NULL'}, 'n', ${r.exch_code ? `'${r.exch_code}'` : 'NULL'},
           ${r.security_type ? `'${r.security_type}'` : 'NULL'}, ${r.figi ? `'${r.figi}'` : 'NULL'}, ${r.resolved}, '${r.source}')
   ON CONFLICT (cusip) DO UPDATE SET exch_code = EXCLUDED.exch_code`;

describe('v6 hotfix: cusip_ticker_map.exch_code 길이 초과', () => {
  it('기존 스키마(VARCHAR(10))에서는 실제로 동기화 때와 같은 오류가 난다 (원인 재현)', async () => {
    const db = await baseDb();
    await expect(db.exec(`INSERT INTO cusip_ticker_map (cusip, exch_code) VALUES ('123456789', '${LONG_EXCH}')`)).rejects.toThrow(/value too long for type character varying\(10\)/);
    await db.close();
  }, 30000);

  it('hotfix 마이그레이션: 비파괴 · 재실행 안전 · 기존 행 보존 · 다른 서비스 테이블 보존', async () => {
    const db = await baseDb();
    await db.exec("INSERT INTO cusip_ticker_map (cusip, ticker, exch_code) VALUES ('037833100', 'AAPL', 'US')");
    const sql = read(HOTFIX);
    expect(sql.replace(/--.*$/gm, '')).not.toMatch(/\bDROP\b|\bTRUNCATE\b|\bDELETE\s+FROM\b|katalk/i);
    await db.exec(sql);
    await db.exec(sql); // 재실행 안전
    const col = await db.query("SELECT character_maximum_length n FROM information_schema.columns WHERE table_name='cusip_ticker_map' AND column_name='exch_code'");
    expect(col.rows[0].n).toBe(40);
    expect((await db.query("SELECT ticker, exch_code FROM cusip_ticker_map WHERE cusip='037833100'")).rows[0]).toEqual({ ticker: 'AAPL', exch_code: 'US' });
    expect((await db.query('SELECT v FROM katalk_events')).rows[0].v).toBe('keep me');
    await db.close();
  }, 30000);

  it('resolver 가 만든 행은 길이를 맞춰서 hotfix 스키마에 그대로 upsert 된다', async () => {
    const out = await createCusipResolver({ fetchImpl: figiFetch, sleep: async () => {}, logger: silent })(['037833100', '999999999']);
    const [ok, odd] = out.newRows;
    expect(ok).toMatchObject({ ticker: 'AAPL', exch_code: 'US', figi: 'BBG000B9XRY4', security_type: 'Common Stock' });
    expect(odd.exch_code).toBe(LONG_EXCH); // 16자 → 40자 안이라 그대로 보존
    expect(odd.security_type).toHaveLength(COLUMN_LIMITS.security_type);
    expect(odd.figi).toBeNull(); // 12자 FIGI 형식이 아니면 버린다 (VARCHAR(12))

    const db = await baseDb();
    await db.exec(read(HOTFIX));
    for (const r of out.newRows) await db.exec(upsertSql(r));
    expect((await db.query('SELECT COUNT(*)::int n FROM cusip_ticker_map')).rows[0].n).toBe(2);
    await db.close();
  }, 30000);

  it('exchCode 가 40자를 넘어도 잘라서 동기화가 멈추지 않는다', async () => {
    const fetchImpl = vi.fn(async (_u, init) => ({
      ok: true,
      status: 200,
      json: async () => JSON.parse(init.body).map(() => ({ data: [{ figi: 'BBG000000001', ticker: 'ABC', exchCode: 'E'.repeat(70), marketSector: 'Equity' }] })),
    }));
    const out = await createCusipResolver({ fetchImpl, sleep: async () => {}, logger: silent })(['111111111']);
    expect(out.newRows[0].exch_code).toHaveLength(COLUMN_LIMITS.exch_code);
  });
});
