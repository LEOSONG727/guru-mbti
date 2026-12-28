// 운영 스크립트 공용 런타임: 환경변수, HTTP fetch(재시도), Supabase DB 어댑터
import fs from 'node:fs';
import path from 'node:path';
import axios from 'axios';
import { createClient } from '@supabase/supabase-js';

/** process.env 우선, 없으면 프로젝트 루트 .env 에서 보충 (CI 에서는 GitHub Secrets 가 env 로 주입됨) */
export function loadEnv(root = process.cwd()) {
  const env = { ...process.env };
  const envPath = path.resolve(root, '.env');
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
      const m = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
      if (!m || env[m[1]]) continue;
      let v = (m[2] || '').trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      env[m[1]] = v;
    }
  }
  return env;
}

export function getSupabaseFromEnv(env, { requireServiceRole = true } = {}) {
  const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY || (requireServiceRole ? null : env.VITE_SUPABASE_ANON_KEY);
  if (!url || !key) {
    throw new Error(
      'SUPABASE_URL(또는 VITE_SUPABASE_URL) 과 SUPABASE_SERVICE_ROLE_KEY 가 필요합니다. README 의 "GitHub Secrets 설정" 을 참고하세요.',
    );
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

export function createFetchHtml({ retries = 3, baseDelayMs = 4000, timeoutMs = 30000, logger = console } = {}) {
  return async function fetchHtml(url) {
    let lastErr;
    for (let attempt = 1; attempt <= retries; attempt += 1) {
      try {
        const res = await axios.get(url, {
          timeout: timeoutMs,
          responseType: 'text',
          headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'en-US,en;q=0.9' },
        });
        if (typeof res.data !== 'string' || res.data.length < 200) throw new Error(`응답 본문이 비정상적으로 짧습니다 (${url})`);
        return res.data;
      } catch (err) {
        lastErr = err;
        logger.warn(`[HTTP] ${url} 실패 (${attempt}/${retries}): ${err.message}`);
        if (attempt < retries) await new Promise((r) => setTimeout(r, baseDelayMs * attempt));
      }
    }
    throw new Error(`[HTTP] ${url} 재시도 ${retries}회 모두 실패: ${lastErr?.message}`);
  };
}

const PAGE = 1000;
async function selectAll(query) {
  const out = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query().range(from, from + PAGE - 1);
    if (error) throw error;
    out.push(...data);
    if (data.length < PAGE) break;
  }
  return out;
}

/** sync_core.runSync 가 요구하는 DB 인터페이스의 Supabase 구현 */
export function createSupabaseDb(supabase) {
  const must = (res, what) => {
    if (res.error) throw new Error(`[DB] ${what} 실패: ${res.error.message}`);
    return res.data;
  };
  return {
    async assertSchemaReady() {
      const res = await supabase.from('guru_portfolios').select('sync_run_id').limit(1);
      if (res.error) {
        throw new Error(
          `마이그레이션이 적용되지 않았습니다 (guru_portfolios.sync_run_id 없음). supabase/migrations/20261211000000_dataroma_sync_v2.sql 을 먼저 실행하세요. (${res.error.message})`,
        );
      }
    },
    async getExistingState() {
      const gurus = must(await supabase.from('gurus').select('id'), 'gurus 조회');
      const rows = await selectAll(() => supabase.from('guru_portfolios').select('guru_id').gt('weight', 0).order('id'));
      return { guruIds: gurus.map((g) => g.id), gurusWithHoldings: new Set(rows.map((r) => r.guru_id)).size };
    },
    async insertGurus(rows) {
      must(await supabase.from('gurus').insert(rows), 'gurus insert');
    },
    async insertHoldings(rows) {
      for (let i = 0; i < rows.length; i += 200) {
        must(await supabase.from('guru_portfolios').insert(rows.slice(i, i + 200)), 'guru_portfolios insert');
      }
    },
    async deleteHoldingsExceptRun(guruId, runId) {
      // sync_run_id 가 NULL 인 레거시 행도 함께 정리
      must(
        await supabase.from('guru_portfolios').delete().eq('guru_id', guruId).or(`sync_run_id.is.null,sync_run_id.neq.${runId}`),
        'guru_portfolios 이전 스냅샷 삭제',
      );
    },
    async updateGuru(id, patch) {
      must(await supabase.from('gurus').update(patch).eq('id', id), 'gurus update');
    },
    async logRun(row) {
      must(await supabase.from('sync_runs').upsert(row), 'sync_runs 기록');
    },
    // ── SEC 13F (v3) 용 ──
    async assertSecSchemaReady() {
      const checks = [
        ['guru_portfolios', 'position_type', '20261212000000_sec_13f_v3.sql'],
        ['cusip_ticker_map', 'cusip', '20261212000000_sec_13f_v3.sql'],
        ['sec_filings', 'accession_number', '20261212000000_sec_13f_v3.sql'],
        ['gurus', 'is_stale', '20261212000000_sec_13f_v3.sql'],
        ['guru_quarterly_holdings', 'id', '20261213000000_guru_dex_v4.sql'],
        ['guru_portfolios', 'buying_streak', '20261213000000_guru_dex_v4.sql'],
      ];
      for (const [table, col, file] of checks) {
        const res = await supabase.from(table).select(col).limit(1);
        if (res.error) {
          throw new Error(`마이그레이션이 적용되지 않았습니다 (${table}.${col}). supabase/migrations/${file} 을 먼저 실행하세요. (${res.error.message})`);
        }
      }
    },
    async getExistingSecState() {
      const gurus = must(await supabase.from('gurus').select('id, cik'), 'gurus 조회');
      const rows = await selectAll(() => supabase.from('guru_portfolios').select('guru_id').eq('source', 'sec').gt('weight', 0).order('id'));
      return {
        guruIds: gurus.map((g) => g.id),
        cikToId: Object.fromEntries(gurus.filter((g) => g.cik).map((g) => [g.cik, g.id])),
        secGurusWithHoldings: new Set(rows.map((r) => r.guru_id)).size,
      };
    },
    /** OpenFIGI 캐시 조회 (createCusipResolver 의 cache 인터페이스) */
    async getMany(cusips) {
      const out = new Map();
      for (let i = 0; i < cusips.length; i += 300) {
        const res = await supabase.from('cusip_ticker_map').select('*').in('cusip', cusips.slice(i, i + 300));
        if (res.error) {
          console.warn(`[DB] cusip_ticker_map 조회 실패 — 캐시 없이 진행: ${res.error.message}`);
          return new Map();
        }
        for (const r of res.data) out.set(r.cusip, r);
      }
      return out;
    },
    async upsertCusipMap(rows) {
      for (let i = 0; i < rows.length; i += 500) {
        must(await supabase.from('cusip_ticker_map').upsert(rows.slice(i, i + 500), { onConflict: 'cusip' }), 'cusip_ticker_map upsert');
      }
    },
    async insertQuarterlyHoldings(rows) {
      for (let i = 0; i < rows.length; i += 500) {
        must(await supabase.from('guru_quarterly_holdings').insert(rows.slice(i, i + 500)), 'guru_quarterly_holdings insert');
      }
    },
    async deleteQuarterlyExceptRun(guruId, runId) {
      must(
        await supabase.from('guru_quarterly_holdings').delete().eq('guru_id', guruId).or(`sync_run_id.is.null,sync_run_id.neq.${runId}`),
        'guru_quarterly_holdings 이전 스냅샷 삭제',
      );
    },
    async upsertSecFilings(rows) {
      if (rows.length) must(await supabase.from('sec_filings').upsert(rows, { onConflict: 'accession_number' }), 'sec_filings upsert');
    },
    // v9: 첫 화면용 스냅샷 갱신 (DB 함수가 구루·보유 종목을 JSON 한 덩어리로 다시 만든다)
    async refreshDatasetSnapshot() {
      return must(await supabase.rpc('refresh_dataset_snapshot'), 'dataset_snapshots 갱신');
    },
    // v9: 알림 메일 (send_13f_alerts.js)
    async listAlertGurus() {
      return must(
        await supabase.from('gurus').select('id, name_kr, name_en, category, period_of_report, filing_date, portfolio_value_usd, prev_portfolio_value_usd'),
        'gurus 조회(알림)',
      );
    },
    async listAlertHoldings(guruIds) {
      return selectAll(() =>
        supabase
          .from('guru_portfolios')
          .select('guru_id, period_of_report, cusip, ticker, company_name, change_code, value_usd, prev_value_usd, weight, position_type, shares_held, prev_shares')
          .eq('source', 'sec')
          .in('guru_id', guruIds)
          .order('id'),
      );
    },
    async listDigests(period) {
      return must(await supabase.from('alert_digests').select('*').eq('period_of_report', period).order('created_at'), 'alert_digests 조회');
    },
    async insertDigest(row) {
      return must(await supabase.from('alert_digests').insert(row).select().single(), 'alert_digests insert');
    },
    async listActiveSubscribers() {
      // v16 이후: 종목 맞춤 알림(tickers). 컬럼이 없는 DB(마이그레이션 전)면 예전 컬럼만 읽는다
      try {
        return await selectAll(() => supabase.from('alert_subscribers').select('id, email, unsubscribe_token, created_at, guru_id, tickers').order('id'));
      } catch (err) {
        console.warn(`[ALERT] 관심 종목(tickers) 컬럼을 읽지 못해 예전 방식으로 진행: ${err?.message || err}`);
        return selectAll(() => supabase.from('alert_subscribers').select('id, email, unsubscribe_token, created_at, guru_id').order('id'));
      }
    },
    async listSends(digestIds) {
      if (!digestIds.length) return [];
      return selectAll(() => supabase.from('alert_sends').select('digest_id, subscriber_id, status, attempts').in('digest_id', digestIds).order('id'));
    },
    async recordSend(row) {
      must(
        await supabase.from('alert_sends').upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: 'digest_id,subscriber_id' }),
        'alert_sends 기록',
      );
    },
    // classify_gurus.js 용
    async listGurus() {
      return must(await supabase.from('gurus').select('id, name_kr, mbti_type'), 'gurus 조회');
    },
    async listHoldings() {
      return selectAll(() => supabase.from('guru_portfolios').select('*').order('id'));
    },
    async setMbti(id, mbtiType) {
      must(await supabase.from('gurus').update({ mbti_type: mbtiType }).eq('id', id), 'mbti update');
    },
  };
}

export function parseArgs(argv) {
  const flags = new Set(argv.filter((a) => a.startsWith('--')));
  const positional = argv.filter((a) => !a.startsWith('--'));
  return { flags, positional, has: (f) => flags.has(f) };
}
