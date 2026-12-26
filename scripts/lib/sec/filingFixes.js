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
  // 분기 말과 제출일 사이에 분할·병합한 종목을, 주식 수는 옛 단위로 적고 금액은 새 주가로 곱한 신고. 금액을 바로잡는다
  // 아크 2026년 2분기 크라우드스트라이크 (2026-07-02 4:1 분할): 주당 190.78달러로 적었지만 6월 30일 다른 기관의 단가는 네 배
  '0001104659-26-096910|22788C105': { value: 4 },
  // 국민연금 2025년 4분기 앰코어 (2026-01-15 5:1 병합): 주당 41.70달러로 적었지만 12월 31일 다른 기관의 단가는 5분의 1
  '0001608046-26-000001|G0250X107': { value: 1 / 5 },
  '0001608046-26-000001|G0250X149': { value: 1 / 5 },
});

export function applyFilingFix(accession, row, fixes = KNOWN_FILING_FIXES) {
  const fix = fixes[`${accession}|${row.cusip}`];
  if (fix === 'swap') return { ...row, shares: row.value, value: row.shares };
  return fix?.value ? { ...row, value: Math.round(row.value * fix.value) } : row;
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
