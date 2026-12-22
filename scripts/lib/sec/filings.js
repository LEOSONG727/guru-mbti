// ─────────────────────────────────────────────────────────────
// EDGAR submissions JSON → 최근 2개 분기 13F-HR(/A) 선택 — 순수 함수
// ─────────────────────────────────────────────────────────────

export const HR_FORMS = new Set(['13F-HR', '13F-HR/A']);

export const accNoDash = (acc) => String(acc).replace(/-/g, '');
export const cikInt = (cik) => String(Number(cik));
export const filingIndexUrl = (cik, acc) =>
  `https://www.sec.gov/Archives/edgar/data/${cikInt(cik)}/${accNoDash(acc)}/${acc}-index.htm`;
export const filingFileUrl = (cik, acc, name) =>
  `https://www.sec.gov/Archives/edgar/data/${cikInt(cik)}/${accNoDash(acc)}/${name}`;
export const filingDirJsonUrl = (cik, acc) =>
  `https://www.sec.gov/Archives/edgar/data/${cikInt(cik)}/${accNoDash(acc)}/index.json`;

/** submissions.filings.recent (열 지향 배열) → 행 배열 */
export function recentFilingsToRows(submissions) {
  const r = submissions?.filings?.recent || {};
  const n = (r.accessionNumber || []).length;
  const rows = [];
  for (let i = 0; i < n; i += 1) {
    rows.push({
      accessionNumber: r.accessionNumber[i],
      form: r.form?.[i],
      filingDate: r.filingDate?.[i],
      reportDate: r.reportDate?.[i],
      primaryDocument: r.primaryDocument?.[i] || null,
    });
  }
  return rows;
}

/**
 * 최신 N개 분기(reportDate)별 13F-HR / 13F-HR/A 그룹.
 * 13F-NT(통지)·13F-NT/A 는 보유 내역이 없으므로 제외한다.
 * @returns {Array<{ period, filings: Array }>} 최신 분기부터, filings 는 제출일 오름차순
 */
export function pickRecentPeriods(submissions, count = 2) {
  const rows = recentFilingsToRows(submissions).filter((f) => HR_FORMS.has(f.form) && f.reportDate);
  const byPeriod = new Map();
  for (const f of rows) {
    if (!byPeriod.has(f.reportDate)) byPeriod.set(f.reportDate, []);
    byPeriod.get(f.reportDate).push(f);
  }
  return [...byPeriod.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .slice(0, count)
    .map(([period, filings]) => ({
      period,
      filings: filings.sort((a, b) => (a.filingDate < b.filingDate ? -1 : a.filingDate > b.filingDate ? 1 : 0)),
    }));
}

/**
 * 신고 주체가 여러 곳인 구루: 주체별 최근 분기를 분기 기준으로 묶는다 (한 곳뿐이면 pickRecentPeriods 와 같은 순서).
 * @param filers [{ cik, submissions }]
 * @returns {Array<{ period, filers: Array<{ cik, period, filings }> }>} 최신 분기부터
 */
export function groupFilersByPeriod(filers, count = 2) {
  const byPeriod = new Map();
  for (const { cik, submissions } of filers) {
    for (const g of pickRecentPeriods(submissions, count)) {
      if (!byPeriod.has(g.period)) byPeriod.set(g.period, []);
      byPeriod.get(g.period).push({ cik, ...g });
    }
  }
  return [...byPeriod.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .slice(0, count)
    .map(([period, list]) => ({ period, filers: list }));
}

/**
 * 한 분기의 원본·정정 공시를 적용 순서대로 계획한다.
 *  - 가장 최근 RESTATEMENT(정정 전체 재보고) 또는 원본 13F-HR 을 기준(base)으로 삼고
 *  - 그 이후 제출된 NEW HOLDINGS(추가 보고) 정정분을 합친다.
 * @param filings  제출일 오름차순, 각 항목에 amendmentType(정정만) 이 채워져 있어야 함
 * @returns {{ base, additions: Array, effective }} effective = 표시용 최신 공시
 */
export function planPeriodFilings(filings) {
  let baseIdx = -1;
  for (let i = filings.length - 1; i >= 0; i -= 1) {
    const f = filings[i];
    if (f.form === '13F-HR' || (f.form === '13F-HR/A' && f.amendmentType === 'RESTATEMENT')) {
      baseIdx = i;
      break;
    }
  }
  if (baseIdx < 0) return null;
  const base = filings[baseIdx];
  const additions = filings.slice(baseIdx + 1).filter((f) => f.form === '13F-HR/A' && f.amendmentType === 'NEW HOLDINGS');
  const effective = additions.length ? additions[additions.length - 1] : base;
  return { base, additions, effective };
}

/** 공시 디렉터리 index.json → 정보표 XML 파일명 (primary_doc.xml 제외, 이름 규칙이 제각각) */
export function pickInfoTableFile(indexJson) {
  const items = indexJson?.directory?.item || [];
  const xmls = items.filter((it) => /\.xml$/i.test(it.name) && !/^primary_doc\.xml$/i.test(it.name));
  if (!xmls.length) return null;
  const named = xmls.find((it) => /info.?table|form13f/i.test(it.name));
  if (named) return named.name;
  return xmls.sort((a, b) => Number(b.size || 0) - Number(a.size || 0))[0].name;
}

/** 분기 'YYYY-MM-DD' → '2026-Q3' */
export function periodToQuarter(period) {
  const m = String(period || '').match(/^(\d{4})-(\d{2})-\d{2}$/);
  if (!m) return null;
  return `${m[1]}-Q${Math.ceil(Number(m[2]) / 3)}`;
}

/** 두 분기 사이 분기 수 차이 (a 가 b 보다 몇 분기 이전인가) */
export function quartersBetween(older, newer) {
  const q = (p) => {
    const m = String(p || '').match(/^(\d{4})-(\d{2})/);
    return m ? Number(m[1]) * 4 + Math.ceil(Number(m[2]) / 3) : null;
  };
  const a = q(older);
  const b = q(newer);
  return a === null || b === null ? null : b - a;
}
