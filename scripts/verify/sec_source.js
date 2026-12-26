#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────
// v31 SEC 원문 다시 받기 — 글과 사이트의 숫자를 우리 계산과 따로 확인하기 위한 도구
//   수집 코드(scripts/lib/sec/**)를 일부러 쓰지 않는다. 같은 코드로 확인하면 같은 실수를 못 본다.
//   바깥 패키지도 쓰지 않는다. DB 에 쓰지 않고 파일 하나만 만든다.
//   실행: SEC_USER_AGENT="이름 메일" node scripts/verify/sec_source.js out.json.gz [시작 분기] [끝 분기]
// ─────────────────────────────────────────────────────────────
import { writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { SEC_GURUS } from '../sec_gurus_cik.js';

const [out = 'sec-source.json.gz', FROM = '2025-03-31', TO = '2099-12-31'] = process.argv.slice(2);
const UA = process.env.SEC_USER_AGENT || '13farcade 13farcade@gmail.com';
const GAP_MS = 160; // SEC 는 1초에 10번까지 허용한다
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let next = 0;
async function get(url) {
  for (let i = 0; ; i += 1) {
    const wait = Math.max(0, next - Date.now());
    next = Date.now() + wait + GAP_MS;
    await sleep(wait);
    const res = await fetch(url, { headers: { 'user-agent': UA } }).catch((e) => ({ ok: false, status: e.message }));
    if (res.ok) return res.text();
    if (i >= 4) throw new Error(`${url} → ${res.status}`);
    await sleep(2000 * (i + 1));
  }
}

const unescape = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, '&');
const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<(?:[\\w-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>`, 'i'));
  return m ? unescape(m[1].trim()) : '';
};

/** 정보표를 (CUSIP, 옵션 종류, 단위) 별로 더한다. 한 줄 한 줄의 수도 센다 */
function readTable(xml) {
  const rows = new Map();
  let lines = 0;
  for (const [, body] of xml.matchAll(/<(?:[\w-]+:)?infoTable(?:\s[^>]*)?>([\s\S]*?)<\/(?:[\w-]+:)?infoTable>/gi)) {
    lines += 1;
    const cusip = tag(body, 'cusip').toUpperCase().padStart(9, '0');
    const putCall = tag(body, 'putCall').toUpperCase();
    const unit = tag(body, 'sshPrnamtType').toUpperCase();
    const key = `${cusip}|${putCall}|${unit}`;
    const row = rows.get(key) || { cusip, putCall, unit, issuer: tag(body, 'nameOfIssuer'), title: tag(body, 'titleOfClass'), shares: 0, value: 0 };
    row.shares += Number(tag(body, 'sshPrnamt').replace(/,/g, '')) || 0;
    row.value += Number(tag(body, 'value').replace(/,/g, '')) || 0;
    rows.set(key, row);
  }
  return { lines, rows: [...rows.values()] };
}

async function readFiling(cik, f) {
  const dir = `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${f.accession.replace(/-/g, '')}`;
  const cover = await get(`${dir}/primary_doc.xml`);
  const names = JSON.parse(await get(`${dir}/index.json`)).directory.item.map((x) => x.name).filter((n) => /\.xml$/i.test(n) && !/primary_doc/i.test(n));
  const table = { lines: 0, rows: [] };
  for (const n of names) {
    const t = readTable(await get(`${dir}/${n}`));
    table.lines += t.lines;
    table.rows.push(...t.rows);
  }
  return {
    ...f,
    amendment: tag(cover, 'amendmentType') || null,
    coverLines: Number(tag(cover, 'tableEntryTotal')) || 0,
    coverValue: Number(tag(cover, 'tableValueTotal')) || 0,
    ...table,
  };
}

const result = { fetchedAt: new Date().toISOString(), from: FROM, filers: [] };
const failures = [];
for (const g of SEC_GURUS) {
  for (const cik of [g.cik, ...(g.extraFilers || []).map((x) => x.cik)]) {
    try {
      const sub = JSON.parse(await get(`https://data.sec.gov/submissions/CIK${cik.padStart(10, '0')}.json`));
      const r = sub.filings.recent;
      const list = r.accessionNumber
        .map((accession, i) => ({ accession, form: r.form[i], filed: r.filingDate[i], period: r.reportDate[i] }))
        .filter((f) => /^13F-(HR|NT)/.test(f.form) && f.period >= FROM && f.period <= TO);
      const filings = [];
      for (const f of list) {
        if (f.form.startsWith('13F-NT')) { filings.push(f); continue; }
        const full = await readFiling(cik, f);
        // 수천 종목을 담는 곳은 큰 종목만 남긴다 (줄 수·합계는 그대로)
        if (full.rows.length > 1500) {
          const kinds = {};
          for (const x of full.rows) {
            const k = x.putCall || x.unit;
            (kinds[k] ??= { n: 0, value: 0 }).n += 1;
            kinds[k].value += x.value;
          }
          full.kinds = kinds;
          full.rowsTotal = full.rows.length;
          full.rows = [...full.rows].sort((a, b) => b.value - a.value).slice(0, 400);
        }
        filings.push(full);
      }
      result.filers.push({ id: g.id, cik, name: sub.name, filings });
      console.log(`${g.id} ${cik} ${sub.name}: ${filings.length}건`);
    } catch (e) {
      failures.push(`${g.id} ${cik}: ${e.message}`);
      console.log(`실패 ${g.id} ${cik}: ${e.message}`);
    }
  }
}
await writeFile(out, gzipSync(JSON.stringify(result), { level: 9 }));
console.log(`저장 ${out} · 신고 주체 ${result.filers.length}곳 · 실패 ${failures.length}건`);
if (failures.length) process.exitCode = 1;
