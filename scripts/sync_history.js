#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────
// v27 분기 기록실·종목 추이 파일 만들기 (주가 동기화 뒤에 실행, sync-prices.yml)
//   필요: SUPABASE_URL + (SUPABASE_SERVICE_ROLE_KEY 또는 VITE_SUPABASE_ANON_KEY) — 공개 읽기 테이블만 조회한다
//   내용이 바뀌지 않으면 파일도 바뀌지 않는다 (날짜를 찍지 않는다 → 필요 없는 커밋·배포가 생기지 않게)
// ─────────────────────────────────────────────────────────────
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJsonIfExists } from './lib/jsonFile.js';
import { buildHistory } from './lib/history.js';
import { getSupabaseFromEnv, loadEnv } from './lib/runtime.js';
import { ARCHIVE_GURUS, normalizeGuruArchive, normalizeQuarterIndex } from '../src/lib/quarters.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA_DIR = path.join(ROOT, 'public', 'data');
const PAGE = 1000;
const MIN_ROWS = 5000; // 평소 5만 행. 절반도 못 받은 날에는 저장하지 않는다
const MIN_TREND_STOCKS = 200;

async function selectAll(makeQuery, label) {
  const out = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await makeQuery().range(from, from + PAGE - 1);
    if (error) throw new Error(`${label}: ${error.message}`);
    out.push(...data);
    if (data.length < PAGE) return out;
  }
}

/** 한 줄에 분기 하나씩: 커밋 기록에서 무엇이 바뀌었는지 보이게 */
const pretty = (file) => {
  const { quarters, ...head } = file;
  if (!quarters) return `${JSON.stringify(file)}\n`;
  const body = Object.entries(quarters).map(([p, q]) => `${JSON.stringify(p)}:${JSON.stringify(q)}`);
  return `${JSON.stringify(head).slice(0, -1)},"quarters":{\n${body.join(',\n')}\n}}\n`;
};

export async function readExisting(dir = DATA_DIR) {
  const gurus = {};
  for (const id of ARCHIVE_GURUS) {
    const a = normalizeGuruArchive(await readJsonIfExists(path.join(dir, 'quarters', `${id}.json`)));
    if (a) gurus[id] = a;
  }
  return { gurus, index: normalizeQuarterIndex(await readJsonIfExists(path.join(dir, 'quarters', 'index.json'))) };
}

export async function writeHistory(result, dir = DATA_DIR) {
  await mkdir(path.join(dir, 'quarters'), { recursive: true });
  for (const [id, file] of Object.entries(result.gurus)) await writeFile(path.join(dir, 'quarters', `${id}.json`), pretty(file));
  await writeFile(path.join(dir, 'quarters', 'index.json'), pretty(result.index));
  if (result.stocks) await writeFile(path.join(dir, 'stock-history.json'), pretty(result.stocks));
}

/** 받은 데이터가 절반뿐이거나 비었으면 멈춘다 (지난 파일을 그대로 둔다) */
export function assertHistory(result, { rows }) {
  if (rows < MIN_ROWS) throw new Error(`분기 보유 내역이 너무 적습니다 (${rows}행) — 기존 파일을 그대로 둡니다`);
  const n = Object.keys(result.stocks?.stocks || {}).length;
  if (n < MIN_TREND_STOCKS) throw new Error(`추이를 계산한 종목이 너무 적습니다 (${n}개) — 기존 파일을 그대로 둡니다`);
}

export async function main() {
  const db = getSupabaseFromEnv(loadEnv(), { requireServiceRole: false });
  const [gurus, rows, filings] = await Promise.all([
    selectAll(() => db.from('gurus').select('id, category').not('period_of_report', 'is', null).order('id'), 'gurus'),
    selectAll(
      () => db.from('guru_quarterly_holdings').select('guru_id, period_of_report, cusip, ticker, company_name, position_type, shares, value_usd, weight, change_code, change_percent, filing_url').order('id'),
      'guru_quarterly_holdings',
    ),
    selectAll(() => db.from('sec_filings').select('guru_id, period_of_report, filing_date').order('accession_number'), 'sec_filings'),
  ]);
  const result = buildHistory({ rows, filings, gurus, existing: await readExisting() });
  assertHistory(result, { rows: rows.length });
  await writeHistory(result);
  console.log(`[history] 보유 행 ${rows.length} · 거장 기록 ${Object.entries(result.gurus).map(([id, a]) => `${id} ${Object.keys(a.quarters).length}`).join(', ')}`);
  console.log(`[history] 분기 결산 ${Object.entries(result.index.quarters).map(([p, q]) => `${p}(${q.panel}곳)`).join(' ')}`);
  console.log(`[history] 종목 추이 ${Object.keys(result.stocks.stocks).length}개 · ${result.stocks.periods[0]} ~ ${result.stocks.periods.at(-1)} · 거장 ${result.stocks.panel}곳`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error('[history] 실패:', err.message);
    process.exit(1);
  });
}
