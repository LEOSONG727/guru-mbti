#!/usr/bin/env node
// v28 읽을거리 숫자 다시 계산하기. 글을 쓸 때만 손으로 실행한다 (자동 작업 아님)
//   node scripts/article_stats.js            # Supabase 공개 테이블에서 읽는다
//   node scripts/article_stats.js --copy     # '1년 따라 사기' 숫자까지 새로 (글의 날짜와 표도 함께 고친다)
//   node scripts/article_stats.js <폴더>     # rows.json · gurus.json · filings.json 이 있는 폴더에서 읽는다
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildArticleStats } from './lib/articleStats.js';
import { readJsonIfExists } from './lib/jsonFile.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const json = async (...p) => JSON.parse(await readFile(path.join(...p), 'utf8'));

async function fromDb() {
  const { getSupabaseFromEnv, loadEnv } = await import('./lib/runtime.js');
  const db = getSupabaseFromEnv(loadEnv(), { requireServiceRole: false });
  const all = async (q) => {
    const out = [];
    for (let i = 0; ; i += 1000) {
      const { data, error } = await q().range(i, i + 999);
      if (error) throw new Error(error.message);
      out.push(...data);
      if (data.length < 1000) return out;
    }
  };
  return {
    rows: await all(() => db.from('guru_quarterly_holdings').select('guru_id, period_of_report, ticker, company_name, position_type, shares, value_usd, weight, change_code, change_percent, filing_url').order('id')),
    gurus: await all(() => db.from('gurus').select('id, category, portfolio_value_usd, holdings_count').not('period_of_report', 'is', null).order('id')),
    filings: await all(() => db.from('sec_filings').select('guru_id, period_of_report, filing_date, amendment_type, entry_count, total_value_usd').order('accession_number')),
  };
}

const dir = process.argv.slice(2).find((a) => !a.startsWith('--'));
const input = dir ? { rows: await json(dir, 'rows.json'), gurus: await json(dir, 'gurus.json'), filings: await json(dir, 'filings.json') } : await fromDb();
const stats = buildArticleStats({ ...input, tm: await json(ROOT, 'public', 'data', 'timemachine.json'), index: await json(ROOT, 'public', 'data', 'quarters', 'index.json') });
const [y, m] = stats.periods.at(-1).split('-');
const out = path.join(ROOT, 'docs', 'articles', `${y}q${Number(m) / 3}.json`);
// '1년 따라 사기'(copy)는 날마다 바뀌는 타임머신 자료로 계산한다. 글이 기준일을 적어 두었으므로 이미 있는 값은 지킨다 (--copy 를 붙이면 새로 계산)
const before = await readJsonIfExists(out);
if (before?.copy && !process.argv.includes('--copy')) stats.copy = before.copy;
await mkdir(path.dirname(out), { recursive: true });
await writeFile(out, `${JSON.stringify(stats, null, 1)}\n`);
console.log(`[articles] ${path.relative(ROOT, out)}`);
