import { round2 } from '../../../src/lib/numberFormat.js';
// ─────────────────────────────────────────────────────────────
// 직전 분기 vs 최신 분기 보유 주식 수(sshPrnamt) 비교 — 순수 함수
// ─────────────────────────────────────────────────────────────

export const CHANGE_CODES = ['NEW', 'ADD', 'REDUCE', 'SOLD', 'HOLD'];
export const CHANGE_KR = { NEW: '신규', ADD: '추가', REDUCE: '축소', SOLD: '청산', HOLD: '유지' };
const PCT_CAP = 99999.99; // guru_portfolios.change_percent NUMERIC(8,2)


export function classifyChange(prevShares, currShares) {
  const p = Number(prevShares) || 0;
  const c = Number(currShares) || 0;
  if (p <= 0 && c > 0) return { code: 'NEW', pct: null };
  if (p > 0 && c <= 0) return { code: 'SOLD', pct: -100 };
  if (p <= 0 && c <= 0) return { code: 'HOLD', pct: 0 };
  if (c === p) return { code: 'HOLD', pct: 0 };
  const pct = round2(((c - p) / p) * 100);
  return { code: c > p ? 'ADD' : 'REDUCE', pct: Math.max(-PCT_CAP, Math.min(PCT_CAP, pct)) };
}

/**
 * @param curr  aggregatePositions().positions (최신 분기)
 * @param prev  aggregatePositions().positions (직전 분기) — 없으면 null (첫 공시: 전부 NEW 로 보지 않고 HOLD 처리)
 * @returns rows: { key, cusip, positionType, nameOfIssuer, shares, prevShares, value, prevValue,
 *                  changeCode, changePct, weight }
 *   - 현물 비중 = 현물 value / 현물 합계, 옵션 비중 = 옵션 value / 전체 합계 (명목가치 기준)
 *   - SOLD 행은 weight 0, shares 0
 */
export function diffQuarters(curr, prev) {
  const prevMap = new Map((prev || []).map((p) => [p.key, p]));
  const stockTotal = curr.filter((p) => p.positionType === 'STOCK').reduce((s, p) => s + p.value, 0) || 1;
  const allTotal = curr.reduce((s, p) => s + p.value, 0) || 1;
  const rows = [];

  for (const p of curr) {
    const before = prevMap.get(p.key);
    const { code, pct } = prev ? classifyChange(before?.shares || 0, p.shares) : { code: 'HOLD', pct: 0 };
    const denom = p.positionType === 'STOCK' ? stockTotal : allTotal;
    rows.push({
      key: p.key,
      cusip: p.cusip,
      positionType: p.positionType,
      nameOfIssuer: p.nameOfIssuer,
      titleOfClass: p.titleOfClass,
      shares: p.shares,
      prevShares: before ? before.shares : 0,
      value: p.value,
      prevValue: before ? before.value : 0,
      changeCode: code,
      changePct: pct,
      weight: round2((p.value / denom) * 100),
    });
  }
  if (prev) {
    const currKeys = new Set(curr.map((p) => p.key));
    for (const p of prev) {
      if (currKeys.has(p.key) || p.shares <= 0) continue;
      rows.push({
        key: p.key,
        cusip: p.cusip,
        positionType: p.positionType,
        nameOfIssuer: p.nameOfIssuer,
        titleOfClass: p.titleOfClass,
        shares: 0,
        prevShares: p.shares,
        value: 0,
        prevValue: p.value,
        changeCode: 'SOLD',
        changePct: -100,
        weight: 0,
      });
    }
  }
  return rows.sort((a, b) => b.weight - a.weight || b.prevValue - a.prevValue);
}

/** 상위 5개 현물 비중 합 (분기 집중도) */
export function top5Weight(positions) {
  const stock = positions.filter((p) => p.positionType === 'STOCK');
  const total = stock.reduce((s, p) => s + p.value, 0);
  if (!total) return null;
  const top = [...stock].sort((a, b) => b.value - a.value).slice(0, 5).reduce((s, p) => s + p.value, 0);
  return round2((top / total) * 100);
}
