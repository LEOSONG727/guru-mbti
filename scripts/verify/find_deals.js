#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────
// v33 '전량 매도'로 저장된 종목 가운데 인수·합병으로 상장이 끝난 것 찾기. 읽기만 한다
//   ① 저장된 매도 줄(guru_quarterly_holdings)을 종목·분기로 묶고
//   ② SEC 전체 색인에서 그 분기의 상장폐지 신고(Form 25)와 회사 이름을 맞춰 본 뒤
//   ③ 그 무렵 회사가 낸 8-K 에서 '주식 1주를 무엇으로 바꿔 주나' 문장을 보여 준다
//   여기 나온다고 모두 인수는 아니다(거래소 이전·우선주 폐지도 Form 25 를 낸다). 문장을 읽고 확인한 것만
//   src/data/corporateEvents.js 에 적는다.
//   실행: node scripts/verify/find_deals.js [처음 분기 말, 기본 2025-09-30]
// ─────────────────────────────────────────────────────────────
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSecClient } from '../lib/sec/client.js';

const DAY = 86400000;
const GENERIC = new Set(['INC', 'INCORPORATED', 'CORP', 'CORPORATION', 'CO', 'COMPANY', 'LTD', 'LIMITED', 'PLC', 'NV', 'SA', 'AG', 'SE', 'LP', 'LLC', 'THE', 'NEW', 'ADR', 'ADS', 'COM', 'DEL', 'REIT', 'N', 'V', 'S', 'A', 'DE', 'MD', 'AND', 'CLASS', 'CL']);
const tokens = (s) => String(s || '').toUpperCase().replace(/\/[A-Z]{2,3}\/?/g, ' ').replace(/&/g, ' ').replace(/[^A-Z0-9 ]+/g, ' ').split(/\s+/).filter((t) => t && !GENERIC.has(t));
const isAbbr = (short, long) => {
  if (/[^S]YS$/.test(short) && isAbbr(short.replace(/YS$/, 'IES'), long)) return true; // CMNTYS = COMMUNITIES
  if (short[0] !== long[0]) return false;
  let i = 0;
  for (const c of long) if (c === short[i]) i += 1;
  return i === short.length;
};

/** 13F 의 줄인 이름과 SEC 색인의 이름이 같은 회사인가 ('AVALONBAY CMNTYS' = 'AVALONBAY COMMUNITIES') */
export function sameCompany(a, b) {
  const [x, y] = [tokens(a), tokens(b)];
  if (!x.length || !y.length) return false;
  const n = Math.min(x.length, y.length);
  if (n === 1 && (x.length !== y.length || Math.min(x[0].length, y[0].length) < 3)) return x[0] === y[0] && x[0].length >= 5;
  for (let i = 0; i < n; i += 1) if (!isAbbr(x[i], y[i]) && !isAbbr(y[i], x[i])) return false;
  return true;
}

/** SEC form.idx → 상장폐지 신고 [{ form, company, cik, date, file }] */
export const parseDelistings = (text) =>
  text.split('\n').map((l) => l.match(/^(25-NSE|25)\s{2,}(.+?)\s{2,}(\d+)\s+(\d{4}-?\d{2}-?\d{2})\s+(\S+)/)).filter(Boolean)
    .map(([, form, company, cik, date, file]) => ({ form, company, cik, date: date.includes('-') ? date : `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6)}`, file }));

/** 공시 HTML → '받을 권리' 문장 */
export function considerationSnippets(html, max = 2) {
  const text = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&#8217;|&rsquo;/g, "'").replace(/&#\d+;|&[a-z]+;/g, ' ').replace(/\s+/g, ' ');
  const out = [];
  const re = /(?:right to receive|exchanged for|converted (?:automatically )?into)/gi;
  let m;
  let last = -Infinity;
  while (out.length < max && (m = re.exec(text))) {
    if (m.index - last < 450) continue;
    last = m.index;
    out.push(text.slice(Math.max(0, m.index - 260), m.index + 330));
  }
  return out;
}

async function selectAll(db) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from('guru_quarterly_holdings').select('guru_id, period_of_report, cusip, ticker, company_name, shares, value_usd, change_code').eq('position_type', 'STOCK').order('id').range(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

async function main() {
  const since = process.argv[2] || '2025-09-30';
  const { createClient } = await import('@supabase/supabase-js');
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const sec = createSecClient({ userAgent: process.env.SEC_USER_AGENT || undefined, logger: { warn() {} } });
  const rows = await selectAll(db);
  const lastHeld = new Map();
  const value = new Map();
  for (const r of rows) {
    if (r.shares > 0 && r.period_of_report > (lastHeld.get(r.cusip) || '')) lastHeld.set(r.cusip, r.period_of_report);
    value.set(`${r.guru_id}|${r.cusip}|${r.period_of_report}`, r);
  }
  const periods = [...new Set(rows.map((r) => r.period_of_report))].sort();
  const exits = new Map();
  for (const r of rows) {
    if (r.change_code !== 'SOLD' || r.period_of_report < since) continue;
    const k = `${r.period_of_report}|${r.cusip}`;
    const prev = value.get(`${r.guru_id}|${r.cusip}|${periods[periods.indexOf(r.period_of_report) - 1]}`);
    const e = exits.get(k) || { period: r.period_of_report, cusip: r.cusip, ticker: r.ticker, name: r.company_name, who: [], usd: 0, gone: (lastHeld.get(r.cusip) || '') < r.period_of_report };
    e.who.push(`${r.guru_id} ${prev?.shares ?? '?'}`);
    e.usd += prev?.value_usd || 0;
    exits.set(k, e);
  }
  const quarters = [...new Set([...exits.values()].map((e) => e.period))].sort();
  const delisted = [];
  for (const p of quarters) {
    const idx = await sec.getText(`https://www.sec.gov/Archives/edgar/full-index/${p.slice(0, 4)}/QTR${Number(p.slice(5, 7)) / 3}/form.idx`);
    const list = parseDelistings(idx).filter((d) => !/^(NEW YORK STOCK EXCHANGE|NASDAQ|NYSE|CBOE)/i.test(d.company)).map((d) => ({ ...d, period: p }));
    console.log(`${p}: 상장폐지 신고 ${list.length}건`);
    delisted.push(...list);
  }
  const unmatched = [];
  for (const e of [...exits.values()].sort((a, b) => b.period.localeCompare(a.period) || b.usd - a.usd)) {
    const hit = delisted.filter((d) => d.period === e.period && sameCompany(e.name, d.company));
    if (!hit.length) {
      if (e.gone && e.usd >= 2e7) unmatched.push(e);
      continue;
    }
    console.log(`\n### ${e.period} ${e.ticker} ${e.name} (${e.cusip})${e.gone ? '' : ' [아직 보유한 곳 있음]'} · ${(e.usd / 1e6).toFixed(1)}백만 달러 · ${e.who.join(', ')}`);
    const d = hit[0];
    console.log(`Form ${d.form} ${d.date} ${d.company} CIK ${d.cik}${hit.length > 1 ? ` 외 ${hit.length - 1}건` : ''}`);
    try {
      const subs = await sec.getJson(`https://data.sec.gov/submissions/CIK${d.cik.padStart(10, '0')}.json`);
      const r = subs.filings.recent;
      const near = r.form.map((form, i) => ({ form, i })).filter(({ form, i }) => form === '8-K' && /2\.01|5\.01|3\.01|3\.03/.test(r.items[i]) && Math.abs(new Date(r.filingDate[i]) - new Date(d.date)) <= 15 * DAY);
      if (!near.length) {
        // 해외 회사는 8-K 대신 6-K·S-8 POS(남은 주식 등록 취소)에 합병 조건을 적는다
        const other = r.form.map((form, i) => ({ form, i })).filter(({ i }) => Math.abs(new Date(r.filingDate[i]) - new Date(d.date)) <= 10 * DAY);
        console.log(`  2.01 항목이 있는 8-K 없음. 가까운 공시: ${other.slice(0, 6).map(({ form, i }) => `${r.filingDate[i]} ${form}`).join(', ')}`);
        const seen = new Set();
        for (const { form, i } of other.filter((x) => /^(6-K|8-K|S-8 POS|POS AM|POSASR|F-3|F-10POS|SC 13E3|SCHEDULE 13E-3)/.test(x.form))) {
          if (seen.size >= 3) break;
          if (seen.has(form)) continue;
          seen.add(form);
          const url = `https://www.sec.gov/Archives/edgar/data/${d.cik}/${r.accessionNumber[i].replace(/-/g, '')}/${r.primaryDocument[i]}`;
          const found = considerationSnippets(await sec.getText(url));
          console.log(`  ${form} ${r.filingDate[i]} ${url}`);
          for (const s of found) console.log(`    … ${s} …`);
          if (found.length) break;
        }
      }
      for (const { i } of near.slice(0, 2)) {
        const url = `https://www.sec.gov/Archives/edgar/data/${d.cik}/${r.accessionNumber[i].replace(/-/g, '')}/${r.primaryDocument[i]}`;
        const found = considerationSnippets(await sec.getText(url));
        console.log(`  8-K ${r.filingDate[i]} [${r.items[i]}] ${url}`);
        for (const s of found) console.log(`    … ${s} …`);
        if (found.length) break;
      }
    } catch (err) {
      console.log(`  (공시를 읽지 못함: ${err.message})`);
    }
  }
  console.log('\n## 상장폐지 신고를 못 찾았고 그 뒤로 아무도 보유하지 않는 큰 종목');
  for (const e of unmatched) console.log(`${e.period} ${e.ticker} ${e.name} (${e.cusip}) ${(e.usd / 1e6).toFixed(1)}백만 달러 · ${e.who.join(', ')}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error('[deals] 실패:', err.message);
    process.exit(1);
  });
}
