// ─────────────────────────────────────────────────────────────
// v31 분기 말 뒤에 분할·병합한 종목: 보고가를 지금 주식 단위로 바꾼다
//   13F 단가는 분기 말 단위, 주가는 오늘 단위다. 샌디스크가 2026-11-19 에 1주를 8주로 나누자
//   1,740달러(보고가)와 87달러(주가)를 그대로 견주어 '95% 하락'이 됐다. 2:1 분할이면 '반값'으로 보여 더 위험하다.
//   prices.json 의 s = [[분할일, 비율], …] (비율 8 = 1주 → 8주, 0.333… = 3주 → 1주)
// ─────────────────────────────────────────────────────────────
export function splitFactor(quote, latestPeriod) {
  if (!latestPeriod || !Array.isArray(quote?.s)) return 1;
  return quote.s.reduce((f, [date, ratio]) => (date > latestPeriod && Number(ratio) > 0 ? f * Number(ratio) : f), 1);
}
