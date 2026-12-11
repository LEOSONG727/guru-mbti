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

  it('v3(SEC 13F): 비파괴·재실행 안전, 옵션 행은 컨센서스 뷰에서 제외, position_type 제약', async () => {
    const db = new PGlite();
    await db.exec('CREATE TABLE public.profiles (id uuid primary key); CREATE TABLE public.katalk_events (id int primary key, v text);');
    await db.exec("INSERT INTO public.katalk_events VALUES (1, 'keep me');");
    await db.exec(read('supabase_dataroma_schema.sql'));
    await db.exec(read('supabase/migrations/20261211000000_dataroma_sync_v2.sql'));
    await db.exec(`
      INSERT INTO gurus (id, name_en, name_kr, firm_name, cik, mbti_type) VALUES ('a','A','에이','AF','1','FCVS'), ('b','B','비','BF','2','FCVS');
      INSERT INTO guru_portfolios (guru_id, ticker, company_name, weight, change_type) VALUES ('a','NVDA','NVIDIA',10,'신규');
    `);

    const v3 = read('supabase/migrations/20261212000000_sec_13f_v3.sql');
    expect(v3.replace(/--.*$/gm, '')).not.toMatch(/\bDROP\s+(TABLE|COLUMN)\b|\bTRUNCATE\b|\bDELETE\s+FROM\b|katalk/i);
    await db.exec(v3);
    await db.exec(v3); // 재실행 안전

    // 기존 행은 기본값 STOCK / dataroma 로 채워짐, 다른 서비스 테이블 보존
    const legacy = await db.query("SELECT position_type, source FROM guru_portfolios WHERE ticker='NVDA'");
    expect(legacy.rows[0]).toEqual({ position_type: 'STOCK', source: 'dataroma' });
    expect((await db.query('SELECT v FROM katalk_events')).rows[0].v).toBe('keep me');

    await db.exec(`
      INSERT INTO guru_portfolios (guru_id, ticker, company_name, weight, change_type, position_type, source, cusip, change_code)
        VALUES ('b','NVDA','NVIDIA',5,'신규','PUT','sec','67066G104','NEW'), ('b','NVDA','NVIDIA',3,'추가','STOCK','sec','67066G104','ADD');
      INSERT INTO cusip_ticker_map (cusip, ticker, resolved) VALUES ('67066G104','NVDA',true);
      INSERT INTO sec_filings (accession_number, guru_id, cik, form_type, period_of_report, filing_date, filing_url)
        VALUES ('0001-26-1','b','0000000002','13F-HR','2026-09-30','2026-11-14','https://www.sec.gov/x');
      UPDATE gurus SET category='institution', is_stale=true, top5_weight=71.2, filing_url='https://www.sec.gov/x' WHERE id='b';
    `);
    const { rows } = await db.query("SELECT holder_count, buy_count, new_count FROM v_stock_consensus WHERE ticker='NVDA'");
    expect(rows[0]).toEqual({ holder_count: 2, buy_count: 2, new_count: 1 }); // PUT 행(b 신규)은 제외 → a 신규 + b 추가

    await expect(db.exec("INSERT INTO guru_portfolios (guru_id, ticker, company_name, weight, change_type, position_type) VALUES ('a','X','X',1,'유지','SWAP')")).rejects.toThrow();

    // ── v4: 분기 히스토리 + streak 컬럼 ──
    const v4 = read('supabase/migrations/20261213000000_guru_dex_v4.sql');
    expect(v4.replace(/--.*$/gm, '')).not.toMatch(/\bDROP\s+(TABLE|COLUMN)\b|\bTRUNCATE\b|\bDELETE\s+FROM\b|katalk/i);
    await db.exec(v4);
    await db.exec(v4); // 재실행 안전
    await db.exec(`
      INSERT INTO guru_quarterly_holdings (guru_id, period_of_report, quarter, cusip, ticker, position_type, shares, value_usd, weight, change_code)
        VALUES ('b','2026-09-30','2026-Q3','67066G104','NVDA','STOCK',300,300,30,'ADD'), ('b','2026-09-30','2026-Q3','67066G104','NVDA','STOCK',300,300,30,'ADD'),
               ('b','2025-06-30','2025-Q2','67066G104','NVDA','STOCK',50,35,3.5,NULL);
      UPDATE guru_portfolios SET buying_streak=4, holding_quarters=4, first_held_quarter='2025-Q4', first_held_before_window=false, peak_weight=30, peak_weight_quarter='2026-Q3' WHERE guru_id='b' AND position_type='STOCK';
      UPDATE gurus SET prev_portfolio_value_usd=1005, history_quarters=6 WHERE id='b';
    `);
    // 같은 키 중복 insert 허용 (insert(new run) → delete(old run) 교체 패턴)
    expect((await db.query("SELECT COUNT(*)::int n FROM guru_quarterly_holdings WHERE guru_id='b'")).rows[0].n).toBe(3);
    await expect(db.exec("INSERT INTO guru_quarterly_holdings (guru_id, period_of_report, ticker, position_type) VALUES ('b','2026-09-30','X','SWAP')")).rejects.toThrow();
    expect((await db.query("SELECT buying_streak FROM guru_portfolios WHERE guru_id='b' AND position_type='STOCK'")).rows[0].buying_streak).toBe(4);
    expect((await db.query('SELECT v FROM katalk_events')).rows[0].v).toBe('keep me');
    await db.close();
  }, 30000);
});
