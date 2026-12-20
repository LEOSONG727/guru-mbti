// ─────────────────────────────────────────────────────────────
// 숫자 반올림·퍼센트 표시 공용 함수 (화면·계산·빌드 스크립트 공용)
// 예전에는 파일마다 같은 한 줄 함수를 따로 두었다. 동작은 그대로 옮겼다.
// ─────────────────────────────────────────────────────────────

/** 소수 첫째 자리 반올림 (값이 없으면 NaN 그대로) */
export const round1 = (n) => Math.round(n * 10) / 10;
/** 소수 둘째 자리 반올림 (값이 없으면 NaN 그대로) */
export const round2 = (n) => Math.round(n * 100) / 100;
/** 소수 셋째 자리 반올림 */
export const round3 = (n) => Math.round(n * 1000) / 1000;

/** 값이 없거나 0 이면 0 으로 보고 반올림 */
export const round1OrZero = (n) => round1(Number(n || 0));
export const round2OrZero = (n) => round2(Number(n || 0));

/** 12.3% 같은 표시 (값이 없으면 0.0%) */
export const pctText = (v, digits = 1) => `${Number(v || 0).toFixed(digits)}%`;
