// ─────────────────────────────────────────────────────────────
// CUSIP 변경(회사 재편·지주사 전환 등) 보정 — 순수 함수
//
// 같은 종목이 분기 사이에 CUSIP 만 바뀌면(예: 엑슨모빌 30231G102 → 30233Q108)
// CUSIP 기준 비교에서는 옛 CUSIP 은 '전량 매도', 새 CUSIP 은 '신규 매수'로 잡힌다.
// 티커가 같고(같은 positionType) 같은 분기에 함께 나온 적이 없는 CUSIP 들은
// 한 종목의 이름 변경으로 보고, 가장 최근 분기의 CUSIP 으로 묶는다.
// 같은 분기에 둘 다 있으면 서로 다른 증권일 수 있으므로 건드리지 않는다.
// ─────────────────────────────────────────────────────────────

/**
 * @param loaded    최신→과거 순 [{ period, positions:[{ key, cusip, positionType, ... }] }]
 * @param tickerOf  (cusip) => ticker | null
 * @returns Map<oldCusip, canonicalCusip>  (바꿀 것이 없으면 빈 Map)
 */
export function findCusipRenames(loaded, tickerOf) {
  // (ticker|type) → Map<cusip, Set<periodIndex>>
  const groups = new Map();
  loaded.forEach((l, idx) => {
    for (const p of l.positions || []) {
      const ticker = tickerOf(p.cusip);
      if (!ticker) continue;
      const gk = `${ticker}|${p.positionType}`;
      if (!groups.has(gk)) groups.set(gk, new Map());
      const byCusip = groups.get(gk);
      if (!byCusip.has(p.cusip)) byCusip.set(p.cusip, new Set());
      byCusip.get(p.cusip).add(idx);
    }
  });

  const renames = new Map();
  for (const byCusip of groups.values()) {
    if (byCusip.size < 2) continue;
    // 같은 분기에 두 CUSIP 이 함께 나오면 별개 증권일 수 있으니 묶지 않는다
    const seen = new Set();
    let overlap = false;
    for (const periods of byCusip.values()) {
      for (const i of periods) {
        if (seen.has(i)) overlap = true;
        seen.add(i);
      }
    }
    if (overlap) continue;
    // 가장 최근 분기(인덱스가 가장 작은)에 나온 CUSIP 을 대표로
    const canonical = [...byCusip.entries()].sort((a, b) => Math.min(...a[1]) - Math.min(...b[1]))[0][0];
    for (const cusip of byCusip.keys()) if (cusip !== canonical) renames.set(cusip, canonical);
  }
  return renames;
}

/** loaded 의 포지션 CUSIP·key 를 대표 CUSIP 으로 바꾼 새 배열 (원본은 그대로) */
export function applyCusipRenames(loaded, renames) {
  if (!renames.size) return loaded;
  return loaded.map((l) => ({
    ...l,
    positions: (l.positions || []).map((p) => {
      const to = renames.get(p.cusip);
      return to ? { ...p, cusip: to, key: `${to}|${p.positionType}` } : p;
    }),
  }));
}
