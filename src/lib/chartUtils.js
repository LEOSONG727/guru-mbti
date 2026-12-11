// 차트 보조 함수 (순수)
/** '2026-Q3' → "'26 Q3" */
export const shortQ = (q) => String(q || '').replace(/^20(\d\d)-Q(\d)$/, "'$1 Q$2");

/** 0 부터 시작하는 보기 좋은 최대 눈금 (1·2·2.5·5·10 단위) */
export function niceMax(v) {
  const x = Math.max(v, 1);
  const p = 10 ** Math.floor(Math.log10(x));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= x) return m * p;
  return 10 * p;
}
