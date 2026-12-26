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
import { buildTimeMachine, fetchQuotes, groupHoldings, optionHeavy, tickersOf } from './lib/timemachine.js';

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

const MIN_QUOTE_RATIO = 0.85;

export async function main() {
  const db = getSupabaseFromEnv(loadEnv(), { requireServiceRole: false });
  const since = addDays(new Date().toISOString().slice(0, 10), -560); // 1년 전 시점에 이미 공시돼 있던 분기까지
  const [gurus, rows, filings] = await Promise.all([
    selectAll(() => db.from('gurus').select('id, category, name_kr').not('period_of_report', 'is', null).order('id'), 'gurus'),
    selectAll(
      () => db.from('guru_quarterly_holdings').select('guru_id, period_of_report, ticker, position_type, shares, value_usd, weight').gte('period_of_report', since).gt('weight', 0).gt('shares', 0).order('id'),
      'guru_quarterly_holdings',
    ),
    selectAll(() => db.from('sec_filings').select('accession_number, guru_id, period_of_report, filing_date, amendment_type, entry_count, total_value_usd').order('accession_number'), 'sec_filings'),
  ]);
  const optioned = optionHeavy(rows);
  const keep = new Set(gurus.filter((g) => !isBroadQuantOrIndex(g) && !optioned.has(g.id)).map((g) => g.id));
  const filingDates = {};
  const extras = {};
  for (const f of filings) {
    const cur = (filingDates[f.guru_id] ||= {});
    if (!cur[f.period_of_report] || f.filing_date < cur[f.period_of_report]) cur[f.period_of_report] = f.filing_date;
  }
  for (const f of filings) {
    if (f.amendment_type !== 'NEW HOLDINGS' || f.filing_date <= filingDates[f.guru_id][f.period_of_report]) continue;
    const cur = (extras[f.guru_id] ||= {});
    const prev = cur[f.period_of_report];
    // 추가 공시가 여러 번이면 무엇이 언제 나왔는지 가릴 수 없다 → 마지막 날짜로 본다 (count 0)
    cur[f.period_of_report] = prev
      ? { filed: prev.filed > f.filing_date ? prev.filed : f.filing_date, value: 0, count: 0 }
      : { filed: f.filing_date, value: Number(f.total_value_usd), count: Number(f.entry_count) };
  }
  const holdings = groupHoldings(rows.filter((r) => keep.has(r.guru_id)));
  const tickers = [...new Set(['SPY', 'QQQ', ...tickersOf(holdings)])];
  console.log(`[timemachine] 기관 ${Object.keys(holdings).length}곳 · 보유 행 ${rows.length} · 종목 ${tickers.length}`);
  const quotes = await fetchQuotes(tickers);
  console.log(`[timemachine] 가격 ${quotes.size}/${tickers.length}종목`);
  // v31: 야후가 막혀 많이 못 받은 날은 어제 파일을 그대로 둔다 (담은 비중이 줄어 결과가 달라진다)
  if (quotes.size < tickers.length * MIN_QUOTE_RATIO) throw new Error(`가격을 ${quotes.size}/${tickers.length}종목만 받았습니다 — 기존 파일을 그대로 둡니다`);
  const { payload, skipped, audit, missing } = buildTimeMachine({ holdings, filings: filingDates, extras, quotes, gurus: keep });
  const n = Object.keys(payload.gurus).length;
  if (n < 15) throw new Error(`계산된 거장이 너무 적습니다 (${n}곳) — 기존 파일을 그대로 둡니다`);
  await mkdir(path.dirname(OUT_FILE), { recursive: true });
  await writeFile(OUT_FILE, `${JSON.stringify(payload)}\n`, 'utf8');
  const last = (a) => a[a.length - 1];
  console.log(`[timemachine] 저장 ${OUT_FILE}: ${payload.dates[0]} ~ ${last(payload.dates)} · ${n}곳 · SPY ${last(payload.spy)} · QQQ ${last(payload.qqq)}`);
  for (const [id, g] of Object.entries(payload.gurus).sort((a, b) => last(b[1].filed) - last(a[1].filed))) console.log(`  ${id.padEnd(26)} filed ${last(g.filed)}  instant ${last(g.instant)}  coverage ${g.coverage}%  | ${audit[id].map(([p, f, i]) => `${p} ${f}/${i}`).join('  ')}`);
  for (const m of missing) console.log(`[timemachine] 빠진 큰 종목 ${m.guruId} ${m.period} ${m.ticker} ${m.weight}% (${m.why})`);
  if (optioned.size) console.log('[timemachine] 옵션이 절반을 넘어 제외:', [...optioned].join(', '));
  if (skipped.length) console.log('[timemachine] 제외:', skipped.map(([id, why]) => `${id}(${why})`).join(', '));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error('[timemachine] 실패:', err.message);
    process.exit(1);
  });
}
