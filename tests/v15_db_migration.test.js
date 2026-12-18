import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { expandSnapshotRows } from '../src/lib/datasetCore.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const PRIOR_MIGRATIONS = [
  'supabase_dataroma_schema.sql',
  'supabase/migrations/20261211000000_dataroma_sync_v2.sql',
  'supabase/migrations/20261212000000_sec_13f_v3.sql',
  'supabase/migrations/20261213000000_guru_dex_v4.sql',
  'supabase/migrations/20261214000000_widen_exch_code_v6.sql',
  'supabase/migrations/20261215000000_alert_subscribers_v8.sql',
  'supabase/migrations/20261216000000_dataset_snapshot_v9.sql',
  'supabase/migrations/20261217000000_alert_delivery_v9.sql',
  'supabase/migrations/20261218000000_alert_attribution_v12.sql',
];
const V15 = 'supabase/migrations/20261219000000_v15_security_and_snapshot.sql';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const UNSUB_TOKEN = '3f2b6c1e-8a4d-4e7f-9b1a-2c3d4e5f6a7b';

async function fullDb() {
  const db = new PGlite();
  await db.exec(`
    CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;

    CREATE SCHEMA IF NOT EXISTS auth;
    CREATE OR REPLACE FUNCTION auth.uid()
    RETURNS uuid
    LANGUAGE sql
    STABLE
    AS $$
      SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$;
    GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
    GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;

    CREATE TABLE public.profiles (
      id uuid primary key,
      username text,
      role text not null default 'user',
      is_muted boolean not null default false,
      CONSTRAINT profiles_username_key UNIQUE (username),
      CONSTRAINT unique_username UNIQUE (username)
    );
    ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "profiles: public read" ON public.profiles FOR SELECT TO public USING (true);
    CREATE POLICY "profiles: authenticated users can select" ON public.profiles FOR SELECT TO authenticated USING (true);
    CREATE POLICY "profiles: insert own" ON public.profiles FOR INSERT TO public WITH CHECK (true);
    CREATE POLICY "profiles: owner can update own row" ON public.profiles FOR UPDATE TO authenticated
      USING (auth.uid() = id)
      WITH CHECK (auth.uid() = id);
    CREATE POLICY "profiles: update own" ON public.profiles FOR UPDATE TO authenticated
      USING (auth.uid() = id);

    CREATE TABLE public.posts (id int primary key, body text);
    INSERT INTO public.posts VALUES (1, 'shared-app-row');
  `);

  for (const m of PRIOR_MIGRATIONS) {
    await db.exec(read(m));
  }

  // 기존 라이브 DB 상태 재현: alert_subscribers 에 중복 미사용 unsub_token 컬럼 + 유니크 인덱스 존재
  await db.exec(`
    ALTER TABLE public.alert_subscribers ADD COLUMN IF NOT EXISTS unsub_token UUID NOT NULL DEFAULT gen_random_uuid();
    CREATE UNIQUE INDEX IF NOT EXISTS alert_subscribers_unsub_token_key ON public.alert_subscribers (unsub_token);
  `);

  return db;
}

async function asRole(db, role, q, uid = null) {
  await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [uid || '']);
  await db.exec(`SET ROLE ${role}`);
  try {
    return await db.query(q);
  } finally {
    await db.exec('RESET ROLE');
    await db.query("SELECT set_config('request.jwt.claim.sub', '', false)");
  }
}

describe('v15 보안 · 인덱스 · 스냅샷 마이그레이션 (PGlite)', () => {
  it('최소 스키마(profiles(id)만 있고 auth.uid()가 없는 테스트 DB)에서도 재실행 안전하게 적용된다', async () => {
    const db = new PGlite();
    await db.exec(`
      CREATE ROLE anon NOLOGIN;
      CREATE ROLE authenticated NOLOGIN;
      CREATE ROLE service_role NOLOGIN BYPASSRLS;
      GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
      CREATE TABLE public.profiles (id uuid primary key);
      CREATE TABLE public.katalk_events (id int primary key, v text);
      INSERT INTO public.katalk_events VALUES (1, 'keep me');
    `);
    for (const m of PRIOR_MIGRATIONS) {
      await db.exec(read(m));
    }
    const sql = read(V15);
    await db.exec(sql);
    await db.exec(sql);
    expect((await db.query('SELECT v FROM public.katalk_events')).rows).toEqual([{ v: 'keep me' }]);
    await db.close();
  }, 60000);

  it('전체 스키마에서 멱등하게 적용되고 공유 앱 테이블(posts)을 보존한다', async () => {
    const db = await fullDb();
    const sql = read(V15);
    expect(sql.replace(/--.*$/gm, '')).not.toMatch(/\bDROP\s+TABLE\b|\bTRUNCATE\b|\bDELETE\s+FROM\b|\bposts\b|\bradar_/i);
    await db.exec(sql);
    await db.exec(sql); // 2회 실행 멱등성

    expect((await db.query('SELECT body FROM public.posts')).rows).toEqual([{ body: 'shared-app-row' }]);
    await db.close();
  }, 60000);

  it('refresh_dataset_snapshot() 은 SEC 구루만 포함하고 레거시/무보유 구루를 제외하며 version 1 호환을 유지한다', async () => {
    const db = await fullDb();
    await db.exec(read(V15));

    await db.exec(`
      INSERT INTO public.gurus (id, name_kr, name_en, firm_name, cik, mbti_type) VALUES
        ('sec-a', '에이', 'Guru A', 'Firm A', '0000000001', 'FCVS'),
        ('sec-b', '비', 'Guru B', 'Firm B', '0000000002', 'MTGA'),
        ('legacy-droma', '레거시', 'Legacy Guru', 'Legacy Firm', '0000000003', 'INTJ'),
        ('empty-guru', '빈구루', 'Empty Guru', 'Empty Firm', '0000000004', 'ENTP');

      INSERT INTO public.guru_portfolios (guru_id, ticker, company_name, weight, source, synced_at, quarter, change_type) VALUES
        ('sec-a', 'OLD', 'Old Co', 10, 'sec', '2026-01-01T00:00:00Z', '2025-Q4', '유지'),
        ('sec-a', 'AAPL', 'Apple Inc', 60, 'sec', '2026-02-01T00:00:00Z', '2026-Q1', '유지'),
        ('sec-a', 'MSFT', 'Microsoft', 40, 'sec', '2026-02-01T00:00:00Z', '2026-Q1', '추가'),
        ('sec-b', 'NVDA', 'NVIDIA', 100, 'sec', '2026-02-02T00:00:00Z', '2026-Q1', '신규'),
        ('sec-b', 'DROMA', 'Dataroma Old', 5, 'dataroma', '2026-03-01T00:00:00Z', '2026-Q1', '유지'),
        ('legacy-droma', 'KO', 'Coca Cola', 100, 'dataroma', '2025-12-01T00:00:00Z', '2025-Q4', '유지');

      INSERT INTO public.sync_runs (id, status, finished_at, quarter)
      VALUES (gen_random_uuid(), 'success', '2026-02-03T00:00:00Z', '2026-Q1');
    `);

    const count = (await db.query('SELECT public.refresh_dataset_snapshot() AS n')).rows[0].n;
    expect(count).toBe(3);

    const payload = (await db.query("SELECT payload FROM public.dataset_snapshots WHERE id = 'latest'")).rows[0].payload;
    expect(payload.version).toBe(1);
    expect(payload.holdingCols).toHaveLength(27);
    expect(payload.gurus.map((g) => g.id)).toEqual(['sec-a', 'sec-b']);

    const rows = expandSnapshotRows(payload.holdingCols, payload.holdings);
    expect(rows.map((r) => `${r.guru_id}:${r.ticker}`).sort()).toEqual(['sec-a:AAPL', 'sec-a:MSFT', 'sec-b:NVDA']);
    expect(rows.every((r) => r.source === 'sec')).toBe(true);
    await db.close();
  }, 60000);

  it('idx_alert_sends_subscriber_id 가 생성되고 unsub_token 은 제거되며 unsubscribe_token · alert_unsubscribe() 는 정상 동작한다', async () => {
    const db = await fullDb();
    await db.exec(read(V15));
    await db.exec(read(V15));

    const sendIdx = await db.query("SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'alert_sends' AND indexname = 'idx_alert_sends_subscriber_id'");
    expect(sendIdx.rows).toHaveLength(1);

    const cols = await db.query("SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'alert_subscribers'");
    const colNames = cols.rows.map((r) => r.column_name);
    expect(colNames).not.toContain('unsub_token');
    expect(colNames).toContain('unsubscribe_token');

    const subIdx = await db.query("SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'alert_subscribers'");
    const subIdxNames = subIdx.rows.map((r) => r.indexname);
    expect(subIdxNames).not.toContain('alert_subscribers_unsub_token_key');
    expect(subIdxNames).toContain('alert_subscribers_unsubscribe_token_key');

    await asRole(db, 'anon', "INSERT INTO public.alert_subscribers (email) VALUES ('sub@example.com')");
    await db.exec(`UPDATE public.alert_subscribers SET unsubscribe_token = '${UNSUB_TOKEN}' WHERE email = 'sub@example.com'`);

    expect((await asRole(db, 'anon', `SELECT public.alert_unsubscribe('${UNSUB_TOKEN}') AS ok`)).rows[0].ok).toBe(true);
    expect((await asRole(db, 'anon', `SELECT public.alert_unsubscribe('${UNSUB_TOKEN}') AS ok`)).rows[0].ok).toBe(false);
    expect((await db.query('SELECT count(*)::int AS c FROM public.alert_subscribers')).rows[0].c).toBe(0);
    await db.close();
  }, 60000);

  it('profiles RLS 는 익명 INSERT 및 role/is_muted 권한 상승을 막고 mbti_type 수정은 허용하며 중복 username 제약을 제거한다', async () => {
    const db = await fullDb();
    await db.exec(read(V15));
    await db.exec(read(V15));

    // 중복 username 제약 정리 확인
    const cons = await db.query("SELECT conname FROM pg_constraint WHERE conrelid = 'public.profiles'::regclass AND contype = 'u'");
    expect(cons.rows.map((r) => r.conname)).toEqual(['profiles_username_key']);

    // pg_policies 확인
    const pols = await db.query("SELECT policyname, cmd, roles, qual, with_check FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profiles' ORDER BY policyname");
    const byName = Object.fromEntries(pols.rows.map((p) => [p.policyname, p]));
    expect(byName['profiles: update own']).toBeUndefined();
    expect(byName['profiles: insert own']).toMatchObject({ cmd: 'INSERT' });
    expect(String(byName['profiles: insert own'].roles)).toContain('authenticated');
    expect(byName['profiles: insert own'].with_check).toMatch(/SELECT\s+auth\.uid\(\)/i);
    expect(byName['profiles: owner can update own row']).toMatchObject({ cmd: 'UPDATE' });
    expect(String(byName['profiles: owner can update own row'].roles)).toContain('authenticated');
    expect(byName['profiles: owner can update own row'].qual).toMatch(/SELECT\s+auth\.uid\(\)/i);
    expect(byName['profiles: owner can update own row'].with_check).toMatch(/SELECT\s+auth\.uid\(\)/i);

    // 1. 익명 INSERT 차단
    await expect(
      asRole(db, 'anon', `INSERT INTO public.profiles (id, username) VALUES ('${USER_A}', 'anon_user')`),
    ).rejects.toThrow(/row-level security policy/i);

    // 2. 타인 id 로 authenticated INSERT 차단
    await expect(
      asRole(db, 'authenticated', `INSERT INTO public.profiles (id, username) VALUES ('${USER_B}', 'spoof')`, USER_A),
    ).rejects.toThrow(/row-level security policy/i);

    // 3. 본인 id 로 authenticated INSERT 허용
    await asRole(db, 'authenticated', `INSERT INTO public.profiles (id, username) VALUES ('${USER_A}', 'alice')`, USER_A);
    await db.exec(`INSERT INTO public.profiles (id, username, role, is_muted) VALUES ('${USER_B}', 'bob', 'user', false)`);

    // 4. 본인 mbti_type 수정 허용
    await asRole(db, 'authenticated', `UPDATE public.profiles SET mbti_type = 'FCVS' WHERE id = '${USER_A}'`, USER_A);
    expect((await db.query(`SELECT mbti_type FROM public.profiles WHERE id = '${USER_A}'`)).rows[0].mbti_type).toBe('FCVS');

    // 5. 권한 상승(role 변경) 차단
    await expect(
      asRole(db, 'authenticated', `UPDATE public.profiles SET role = 'admin' WHERE id = '${USER_A}'`, USER_A),
    ).rejects.toThrow(/row-level security policy/i);

    // 6. 뮤트(is_muted) 우회 차단 (false -> true 및 true -> false 모두 차단)
    await expect(
      asRole(db, 'authenticated', `UPDATE public.profiles SET is_muted = true WHERE id = '${USER_A}'`, USER_A),
    ).rejects.toThrow(/row-level security policy/i);

    await db.exec(`UPDATE public.profiles SET is_muted = true WHERE id = '${USER_A}'`);
    await expect(
      asRole(db, 'authenticated', `UPDATE public.profiles SET is_muted = false WHERE id = '${USER_A}'`, USER_A),
    ).rejects.toThrow(/row-level security policy/i);

    // 뮤트 상태에서도 role/is_muted 를 유지한 채 mbti_type 은 수정 가능
    await asRole(db, 'authenticated', `UPDATE public.profiles SET mbti_type = 'MTGA' WHERE id = '${USER_A}'`, USER_A);
    expect((await db.query(`SELECT mbti_type, role, is_muted FROM public.profiles WHERE id = '${USER_A}'`)).rows[0]).toEqual({
      mbti_type: 'MTGA',
      role: 'user',
      is_muted: true,
    });

    // 7. 타인 행 수정 차단 (0 rows)
    const otherUpd = await asRole(db, 'authenticated', `UPDATE public.profiles SET mbti_type = 'XXXX' WHERE id = '${USER_B}'`, USER_A);
    expect(otherUpd.affectedRows).toBe(0);
    expect((await db.query(`SELECT mbti_type FROM public.profiles WHERE id = '${USER_B}'`)).rows[0].mbti_type).toBeNull();

    await db.close();
  }, 60000);
});
