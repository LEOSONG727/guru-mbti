// ─────────────────────────────────────────────────────────────
// v31 신고한 쪽이 잘못 적은 줄 바로잡기 — 순수 함수
//   13F 원문에도 실수가 있다. 원문 그대로 저장하면 비중·증감·따라사기 결과가 모두 틀어진다.
//   확인한 것만 하나씩 적고, 의심스러운 것은 고치지 않고 알리기만 한다 (findPriceOutliers).
// ─────────────────────────────────────────────────────────────

/** key: `${접수번호}|${CUSIP}` */
export const KNOWN_FILING_FIXES = Object.freeze({
  // 오크트리 2025년 3분기: 인디비어의 주식 수와 금액 칸이 뒤바뀌었다 (257,785,398주 · 10,692,053달러 = 주당 0.04달러).
  // 바꿔 넣으면 주당 24.11달러로 같은 날 다른 기관 두 곳이 신고한 단가와 같다
  '0000949509-25-000007|G4766E116': 'swap',
});

export function applyFilingFix(accession, row, fixes = KNOWN_FILING_FIXES) {
  if (fixes[`${accession}|${row.cusip}`] !== 'swap') return row;
  return { ...row, shares: row.value, value: row.shares };
}

/**
 * 같은 날 같은 증권을 여러 기관이 신고했으면 단가(금액 ÷ 주식 수)는 거의 같다. 크게 벗어난 줄을 찾는다.
 * @param list [{ guruId, period, positions: [{ cusip, positionType, shares, value, nameOfIssuer }] }]
 */
export function findPriceOutliers(list, { minHolders = 3, band = 0.3, minValue = 1e6 } = {}) {
  const groups = new Map();
  for (const { guruId, period, positions } of list) {
    for (const p of positions || []) {
      if (p.positionType !== 'STOCK' || !(p.shares > 0) || !(p.value > 0)) continue;
      const k = `${period}|${p.cusip}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push({ guruId, period, cusip: p.cusip, name: p.nameOfIssuer, shares: p.shares, value: p.value, price: p.value / p.shares });
    }
  }
  const out = [];
  for (const g of groups.values()) {
    if (g.length < minHolders) continue;
    const s = g.map((x) => x.price).sort((a, b) => a - b);
    const mid = s[Math.floor(s.length / 2)];
    for (const x of g) {
      if (Math.abs(x.price / mid - 1) <= band || Math.max(x.value, x.shares) < minValue) continue;
      out.push({ ...x, median: mid, swapped: Math.abs(x.shares / x.value / mid - 1) < 0.03 });
    }
  }
  return out;
}
