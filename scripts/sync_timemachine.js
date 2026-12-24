#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────
// v23 따라사기 타임머신 → public/data/timemachine.json (주가 동기화 뒤에 실행)
//   필요: SUPABASE_URL + (SUPABASE_SERVICE_ROLE_KEY 또는 VITE_SUPABASE_ANON_KEY) — 공개 읽기 테이블만 조회한다
// ─────────────────────────────────────────────────────────────
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isBroadQuantOrIndex } from '../src/data/guruStyles.js';
import { addDays } from '../src/lib/season.js';
import { getSupabaseFromEnv, loadEnv } from './lib/runtime.js';
import { buildTimeMachine, fetchQuotes, groupHoldings, tickersOf } from './lib/timemachine.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_FILE = process.env.TIMEMACHINE_OUT || path.join(ROOT, 'public', 'data', 'timemachine.json');
const PAGE = 1000;

async function selectAll(makeQuery, label) {
  const out = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await makeQuery().range(from, from + PAGE - 1);
    if (error) throw new Error(`${label}: ${error.message}`);
    out.push(...data);
    if (data.length < PAGE) return out;
  }
}

export async function main() {
  const db = getSupabaseFromEnv(loadEnv(), { requireServiceRole: false });
  const since = addDays(new Date().toISOString().slice(0, 10), -560); // 1년 전 시점에 이미 공시돼 있던 분기까지
  const [gurus, rows, filings] = await Promise.all([
    selectAll(() => db.from('gurus').select('id, category, name_kr').not('period_of_report', 'is', null).order('id'), 'gurus'),
    selectAll(
      () => db.from('guru_quarterly_holdings').select('guru_id, period_of_report, ticker, position_type, shares, value_usd, weight').gte('period_of_report', since).gte('weight', 0.1).gt('shares', 0).order('id'),
      'guru_quarterly_holdings',
    ),
    selectAll(() => db.from('sec_filings').select('accession_number, guru_id, period_of_report, filing_date').order('accession_number'), 'sec_filings'),
  ]);
  const keep = new Set(gurus.filter((g) => !isBroadQuantOrIndex(g)).map((g) => g.id));
  const filingDates = {};
  for (const f of filings) {
    const cur = (filingDates[f.guru_id] ||= {});
    if (!cur[f.period_of_report] || f.filing_date < cur[f.period_of_report]) cur[f.period_of_report] = f.filing_date;
  }
  const holdings = groupHoldings(rows.filter((r) => keep.has(r.guru_id)));
  const tickers = [...new Set(['SPY', 'QQQ', ...tickersOf(holdings)])];
  console.log(`[timemachine] 기관 ${Object.keys(holdings).length}곳 · 보유 행 ${rows.length} · 종목 ${tickers.length}`);
  const quotes = await fetchQuotes(tickers);
  const { payload, skipped } = buildTimeMachine({ holdings, filings: filingDates, quotes, gurus: keep });
  const n = Object.keys(payload.gurus).length;
  if (n < 15) throw new Error(`계산된 거장이 너무 적습니다 (${n}곳) — 기존 파일을 그대로 둡니다`);
  await mkdir(path.dirname(OUT_FILE), { recursive: true });
  await writeFile(OUT_FILE, `${JSON.stringify(payload)}\n`, 'utf8');
  const last = (a) => a[a.length - 1];
  console.log(`[timemachine] 저장 ${OUT_FILE}: ${payload.dates[0]} ~ ${last(payload.dates)} · ${n}곳 · SPY ${last(payload.spy)} · QQQ ${last(payload.qqq)}`);
  for (const [id, g] of Object.entries(payload.gurus).sort((a, b) => last(b[1].filed) - last(a[1].filed))) console.log(`  ${id.padEnd(26)} filed ${last(g.filed)}  instant ${last(g.instant)}  coverage ${g.coverage}%`);
  if (skipped.length) console.log('[timemachine] 제외:', skipped.map(([id, why]) => `${id}(${why})`).join(', '));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error('[timemachine] 실패:', err.message);
    process.exit(1);
  });
}
