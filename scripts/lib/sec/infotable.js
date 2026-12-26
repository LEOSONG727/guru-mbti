// ─────────────────────────────────────────────────────────────
// SEC 13F 정보표(information table) XML 파서 — 순수 함수
//  - 기본 네임스페이스(xmlns="...") / 접두사(ns1:, n1:) 모두 지원
//  - 같은 CUSIP 다중 행(자회사·otherManager 분할 보고)은 합산
//  - putCall(Put/Call) 은 현물과 섞지 않고 position_type 으로 분리
// ─────────────────────────────────────────────────────────────
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { SyncGuardError } from '../dataroma_parser.js';
import { isEquityCusip } from './cusipRename.js';

const parser = new XMLParser({
  removeNSPrefix: true,
  ignoreAttributes: true,
  parseTagValue: false, // CUSIP "037833100" 의 앞자리 0 보존
  trimValues: true,
  isArray: (name) => name === 'infoTable',
});

const toNum = (v) => {
  if (v === null || v === undefined || v === '') return 0;
  const n = Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
};

export const POSITION_TYPES = ['STOCK', 'CALL', 'PUT'];

export function positionTypeOf(putCall) {
  const p = String(putCall || '').trim().toUpperCase();
  if (p === 'PUT') return 'PUT';
  if (p === 'CALL') return 'CALL';
  return 'STOCK';
}

/**
 * 13F 는 2023-01-03 이후 제출분부터 value 를 달러로 보고(그 전엔 천 달러).
 */
export function valueMultiplier(filingDate) {
  return filingDate && String(filingDate) < '2023-01-03' ? 1000 : 1;
}

/**
 * 2023-01-03 이후에도 value 를 천 달러 단위로 낸 공시를 찾아낸다 (2026-12 실데이터: 드러켄밀러·클라만).
 * 현물(SH) 행의 주당 환산가(value / shares) 중앙값이 $1 미만이면 천 달러 단위로 본다.
 *   - 정상 공시의 중앙값은 수십~수백 달러 (실데이터 최저 $12.9), 천 달러 단위 공시는 $0.06~0.17.
 *   - 판단에 쓸 현물 행이 3개 미만이면 보정하지 않는다.
 * @returns 1 | 1000
 */
export function detectThousandsScale(rows) {
  const px = rows
    .filter((r) => r.positionType === 'STOCK' && r.sharesType === 'SH' && r.shares > 0 && r.value > 0)
    .map((r) => r.value / r.shares)
    .sort((a, b) => a - b);
  if (px.length < 3) return 1;
  const mid = px.length % 2 ? px[(px.length - 1) / 2] : (px[px.length / 2 - 1] + px[px.length / 2]) / 2;
  return mid < 1 ? 1000 : 1;
}

/**
 * XML 문자열 → 원시 행 배열
 * @returns {Array<{nameOfIssuer,titleOfClass,cusip,value,shares,sharesType,positionType}>}
 */
export function parseInfoTableXml(xml, { filingDate = null, label = 'infotable' } = {}) {
  const text = String(xml || '');
  const valid = XMLValidator.validate(text);
  if (valid !== true) {
    throw new SyncGuardError(`[${label}] 13F 정보표 XML 이 올바르지 않습니다 (잘림/깨짐): ${valid?.err?.msg || 'invalid'}`);
  }
  let doc;
  try {
    doc = parser.parse(text);
  } catch (err) {
    throw new SyncGuardError(`[${label}] 13F 정보표 XML 파싱 실패: ${err.message}`);
  }
  const root = doc?.informationTable;
  if (!root) {
    throw new SyncGuardError(`[${label}] informationTable 루트를 찾을 수 없습니다 (13F 정보표가 아님).`);
  }
  const mult = valueMultiplier(filingDate);
  const rows = (root.infoTable || []).map((r) => {
    const sp = r.shrsOrPrnAmt || {};
    return {
      nameOfIssuer: String(r.nameOfIssuer || '').trim(),
      titleOfClass: String(r.titleOfClass || '').trim(),
      cusip: String(r.cusip || '').trim().toUpperCase(),
      value: toNum(r.value) * mult,
      shares: toNum(sp.sshPrnamt),
      sharesType: String(sp.sshPrnamtType || 'SH').trim().toUpperCase(),
      positionType: positionTypeOf(r.putCall),
    };
  });
  return rows;
}

/**
 * 같은 (CUSIP, positionType) 행을 합산. PRN(원금 표시 채권)은 제외하고 별도 집계.
 * @returns {{ positions: Array, prnCount: number, totalValue: number, rowCount: number }}
 */
export function aggregatePositions(rows) {
  const map = new Map();
  let prnCount = 0;
  let totalValue = 0;
  for (const r of rows) {
    totalValue += r.value;
    // v31: 전환사채를 PRN(원금) 대신 SH(주식)로 적는 곳이 있다. CUSIP 7~8번째 자리에 문자가 있으면 부채 증권이다
    if (r.sharesType === 'PRN' || (/^[0-9A-Z]{9}$/.test(r.cusip) && !isEquityCusip(r.cusip))) {
      prnCount += 1;
      continue;
    }
    if (!/^[0-9A-Z]{9}$/.test(r.cusip)) continue;
    const key = `${r.cusip}|${r.positionType}`;
    const cur = map.get(key);
    if (cur) {
      cur.value += r.value;
      cur.shares += r.shares;
      cur.rowCount += 1;
    } else {
      map.set(key, {
        key,
        cusip: r.cusip,
        positionType: r.positionType,
        nameOfIssuer: r.nameOfIssuer,
        titleOfClass: r.titleOfClass,
        value: r.value,
        shares: r.shares,
        rowCount: 1,
      });
    }
  }
  return { positions: [...map.values()], prnCount, totalValue, rowCount: rows.length };
}

/** primary_doc.xml (표지) → 요약·정정 정보 */
export function parsePrimaryDoc(xml) {
  let doc;
  try {
    doc = parser.parse(String(xml || ''));
  } catch {
    return {};
  }
  const sub = doc?.edgarSubmission || {};
  const form = sub.formData || {};
  const cover = form.coverPage || {};
  const summary = form.summaryPage || {};
  const amend = cover.amendmentInfo || {};
  const header = sub.headerData?.filerInfo || {};
  return {
    periodOfReport: cover.reportCalendarOrQuarter || header.periodOfReport || null,
    isAmendment: String(cover.isAmendment || '').toLowerCase() === 'true',
    amendmentType: amend.amendmentType ? String(amend.amendmentType).toUpperCase() : null, // RESTATEMENT | NEW HOLDINGS
    reportType: cover.reportType || null, // 13F HOLDINGS REPORT | 13F NOTICE | 13F COMBINATION REPORT
    tableEntryTotal: summary.tableEntryTotal !== undefined ? toNum(summary.tableEntryTotal) : null,
    tableValueTotal: summary.tableValueTotal !== undefined ? toNum(summary.tableValueTotal) : null,
  };
}

/** 정보표와 표지의 합계가 맞는지 검증 (구조 변경/잘린 다운로드 감지) */
export function validateAgainstSummary(label, parsed, summary, filingDate) {
  const { rowCount, totalValue } = parsed;
  if (rowCount === 0) {
    throw new SyncGuardError(`[${label}] 13F 정보표 행이 0건입니다.`);
  }
  if (summary?.tableEntryTotal && summary.tableEntryTotal !== rowCount) {
    throw new SyncGuardError(`[${label}] 표지 tableEntryTotal(${summary.tableEntryTotal}) ≠ 파싱 행 수(${rowCount}).`);
  }
  if (summary?.tableValueTotal) {
    const expected = summary.tableValueTotal * valueMultiplier(filingDate);
    const diff = Math.abs(expected - totalValue) / Math.max(expected, 1);
    if (diff > 0.01) {
      throw new SyncGuardError(`[${label}] 표지 tableValueTotal(${expected}) 과 정보표 합계(${totalValue}) 차이 ${(diff * 100).toFixed(2)}%.`);
    }
  }
  return true;
}
