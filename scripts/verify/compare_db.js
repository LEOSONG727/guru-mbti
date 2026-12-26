#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────
// v31 저장된 보유 내역(guru_quarterly_holdings)을 SEC 원문과 한 줄씩 대조한다. 읽기만 한다
//   실행: node scripts/verify/compare_db.js sec-source.json.gz
//   ① 표지 합계 = 표의 합  ② 기관·분기마다 종목 수·주식 수·금액  ③ 같은 종목을 여러 기관이 신고한 단가에서 벗어난 줄
// ─────────────────────────────────────────────────────────────
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { createClient } from '@supabase/supabase-js';

const file = process.argv[2] || 'sec-source.json.gz';
const sec = JSON.parse(gunzipSync(await readFile(file)));
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const eok = (n) => Math.round(n / 1e8).toLocaleString('en-US');
const isDebt = (cusip) => !/^[0-9A-Z]{6}[0-9]{2}[0-9A-Z]$/.test(cusip);

/** 처음 낸 것 → 고쳐 낸 것(RESTATEMENT)은 통째로 바꾸고, 더 낸 것(NEW HOLDINGS)은 보탠다 */
export function mergeFilings(filings) {
  const byPeriod = new Map();
  for (const f of [...filings].filter((x) => x.form.startsWith('13F-HR')).sort((a, b) => a.filed.localeCompare(b.filed) || a.accession.localeCompare(b.accession))) {
    const cur = byPeriod.get(f.period);
    if (!cur || /RESTATEMENT/i.test(f.amendment || '')) byPeriod.set(f.period, [f]);
    else cur.push(f);
  }
  return byPeriod;
}

const source = new Map(); // `${guru}|${period}` → { rows, filings }
for (const filer of sec.filers) {
  for (const [period, list] of mergeFilings(filer.filings)) {
    const key = `${filer.id}|${period}`;
    const cur = source.get(key) || { rows: new Map(), filings: [] };
    for (const f of list) {
      cur.filings.push(f);
      for (const r of f.rows) {
        const k = `${r.cusip}|${r.putCall}|${r.unit}`;
        const x = cur.rows.get(k);
        if (x) { x.shares += r.shares; x.value += r.value; } else cur.rows.set(k, { ...r });
      }
    }
    source.set(key, cur);
  }
}

console.log('## 1. 고쳐 내거나 더 낸 공시');
for (const filer of sec.filers) for (const f of filer.filings) if (f.form.endsWith('/A')) console.log(`${filer.id} ${f.period} ${f.filed} ${f.amendment} ${f.lines}줄 ${eok(f.coverValue)}억`);

console.log('## 2. 표지와 표가 다른 공시');
for (const filer of sec.filers) for (const f of filer.filings) {
  if (!f.form.startsWith('13F-HR') || f.rowsTotal) continue;
  const v = f.rows.reduce((s, r) => s + r.value, 0);
  if (f.lines !== f.coverLines || Math.abs(v - f.coverValue) > Math.max(1000, v * 1e-5)) console.log(`${filer.id} ${f.period} ${f.filed} 줄 ${f.lines}/${f.coverLines} 금액 ${v}/${f.coverValue}`);
}

const rows = [];
for (let from = 0; ; from += 1000) {
  const { data, error } = await db.from('guru_quarterly_holdings').select('guru_id, period_of_report, cusip, ticker, company_name, position_type, shares, value_usd, weight, change_code, change_percent').order('id').range(from, from + 999);
  if (error) throw new Error(error.message);
  rows.push(...data);
  if (data.length < 1000) break;
}
const stored = new Map();
for (const r of rows) {
  const key = `${r.guru_id}|${r.period_of_report}`;
  if (!stored.has(key)) stored.set(key, []);
  if (r.shares > 0) stored.get(key).push(r);
}
console.log(`## 3. 저장된 ${rows.length}줄 대조 (값이 같은 줄끼리 맞춘다)`);
let same = 0;
let checked = 0;
for (const [key, list] of [...stored].sort()) {
  const src = source.get(key);
  if (!src) { if (list.length) console.log(`${key} 원문 없음 (저장 ${list.length}줄)`); continue; }
  const pool = new Map();
  for (const r of src.rows.values()) {
    const k = `${r.putCall || 'STOCK'}|${r.value}`;
    if (!pool.has(k)) pool.set(k, []);
    pool.get(k).push(r);
  }
  const missing = [];
  const shareDiff = [];
  for (const r of list) {
    checked += 1;
    const k = `${r.position_type}|${r.value_usd}`;
    const hit = pool.get(k)?.length ? pool.get(k).splice(Math.max(0, pool.get(k).findIndex((x) => x.cusip === r.cusip)), 1)[0] : null;
    if (!hit) { missing.push(r); continue; }
    if (hit.shares !== r.shares) shareDiff.push([r, hit]); else same += 1;
  }
  const left = [...pool.values()].flat();
  const partial = src.filings.some((f) => f.rowsTotal);
  const leftSh = left.filter((r) => r.unit !== 'PRN' && r.value > 0);
  const leftPrn = left.filter((r) => r.unit === 'PRN');
  const note = [];
  if (missing.length) note.push(`원문에서 못 찾은 줄 ${missing.length} [${missing.slice(0, 4).map((r) => `${r.ticker}/${r.cusip}/${r.position_type} ${r.shares}주 ${r.value_usd}`).join('; ')}]`);
  if (shareDiff.length) note.push(`주식 수가 다른 줄 ${shareDiff.length} [${shareDiff.slice(0, 8).map(([r, h]) => `${r.ticker} ${h.shares}→${r.shares} (×${(r.shares / h.shares).toFixed(3)})`).join('; ')}]`);
  if (!partial && leftSh.length && list.length !== 150) note.push(`저장 안 된 주식·옵션 ${leftSh.length} [${leftSh.sort((a, b) => b.value - a.value).slice(0, 4).map((r) => `${r.issuer}/${r.cusip}/${r.putCall || 'SH'} ${r.value}`).join('; ')}]`);
  if (leftPrn.length) note.push(`채권 ${leftPrn.length}줄 ${eok(leftPrn.reduce((s, r) => s + r.value, 0))}억`);
  if (note.length) console.log(`${key}: ${note.join(' | ')}`);
}
console.log(`주식 수와 금액이 모두 같은 줄 ${same} / ${checked}`);

console.log('## 4. 다른 기관이 신고한 단가와 30% 넘게 다른 줄 (신고 실수 의심)');
const unit = new Map();
for (const [key, s] of source) for (const r of s.rows.values()) if (!r.putCall && r.unit !== 'PRN' && r.shares > 0 && r.value > 0) {
  const k = `${key.split('|')[1]}|${r.cusip}`;
  if (!unit.has(k)) unit.set(k, []);
  unit.get(k).push({ id: key.split('|')[0], ...r, price: r.value / r.shares });
}
for (const [k, list] of [...unit].sort()) {
  if (list.length < 3) continue;
  const s = list.map((x) => x.price).sort((a, b) => a - b);
  const mid = s[Math.floor(s.length / 2)];
  for (const x of list) if (Math.abs(x.price / mid - 1) > 0.3 && Math.max(x.value, x.shares) > 1e6) console.log(`${k} ${x.issuer} ${x.id}: ${x.shares}주 ${x.value}달러 = ${x.price.toFixed(4)} (가운데 ${mid.toFixed(2)}, ${list.length}곳)`);
}

console.log('## 5. 채권인데 주식으로 저장된 줄');
for (const r of rows) if (r.shares > 0 && r.cusip && isDebt(r.cusip)) console.log(`${r.guru_id} ${r.period_of_report} ${r.cusip} ${r.ticker} ${r.company_name} ${r.position_type} 비중 ${r.weight} ${r.change_code}`);

console.log('## 6. 티커 대신 코드가 저장된 줄 (최근 분기)');
const last = [...new Set(rows.map((r) => r.period_of_report))].sort().at(-1);
for (const r of rows) if (r.period_of_report === last && r.shares > 0 && r.ticker === r.cusip) {
  const t = [...(source.get(`${r.guru_id}|${last}`)?.rows.values() || [])].find((x) => x.cusip === r.cusip);
  console.log(`${r.guru_id} ${r.cusip} ${r.company_name} | ${t?.title} | ${eok(r.value_usd)}억 비중 ${r.weight}`);
}
