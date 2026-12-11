import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

describe('Supabase 마이그레이션 (실제 Postgres/PGlite 에서 실행)', () => {
  it('기존 스키마 위에 비파괴로 적용되고, 재실행해도 안전하며, 컨센서스 뷰가 동작한다', async () => {
    const db = new PGlite();
    // 기존 스키마 (profiles 테이블은 Supabase Auth 쪽이라 테스트용으로 먼저 생성)
    await db.exec('CREATE TABLE public.profiles (id uuid primary key);');
    await db.exec(read('supabase_dataroma_schema.sql'));

    await db.exec(`
      INSERT INTO gurus (id, name_en, name_kr, firm_name, cik, mbti_type) VALUES
        ('a','A','에이','AF','1','FCVS'), ('b','B','비','BF','2','FTGS');
      INSERT INTO guru_portfolios (guru_id, ticker, company_name, weight, change_type) VALUES
        ('a','NVDA','NVIDIA',10,'신규'), ('b','NVDA','NVIDIA',5,'추가'),
        ('a','AAPL','Apple',20,'축소'), ('b','AAPL','Apple',0,'청산');
    `);

    const migration = read('supabase/migrations/20261211000000_dataroma_sync_v2.sql');
    expect(migration.replace(/--.*$/gm, '')).not.toMatch(/\bDROP\s+TABLE\b|\bTRUNCATE\b|\bDELETE\s+FROM\b/i);
    await db.exec(migration);
    await db.exec(migration); // 재실행 안전

    // 기존 데이터 보존
    const count = await db.query('SELECT COUNT(*)::int AS n FROM guru_portfolios');
    expect(count.rows[0].n).toBe(4);

    const { rows } = await db.query('SELECT * FROM v_stock_consensus ORDER BY ticker');
    expect(rows).toEqual([
      expect.objectContaining({ ticker: 'AAPL', holder_count: 1, buy_count: 0, sell_count: 2, exit_count: 1 }),
      expect.objectContaining({ ticker: 'NVDA', holder_count: 2, buy_count: 2, new_count: 1, sell_count: 0 }),
    ]);

    // 새 컬럼에 쓰기 가능
    await db.exec(`UPDATE gurus SET quarter='2025-Q3', portfolio_date='2025-09-30', last_synced_at=now() WHERE id='a';
                   INSERT INTO sync_runs (id, status) VALUES ('00000000-0000-4000-8000-000000000001','success');`);
    await db.close();
  }, 30000);
});
