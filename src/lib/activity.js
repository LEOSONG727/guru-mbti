// ─────────────────────────────────────────────────────────────
// 13F 분기 변동(Activity) 정규화 — 스크래퍼와 프론트엔드 공용
// DB의 change_type 은 한글('신규','추가','축소','청산','유지')로 저장된다.
// 과거 정적 데이터에는 '추가 (+204%)', '축소 (-35%)', 'Add 12%' 등 다양한 표기가 섞여 있어
// 모든 표기를 하나의 kind 로 정규화한다.
// ─────────────────────────────────────────────────────────────

export const KIND = {
  NEW: 'new',
  ADD: 'add',
  REDUCE: 'reduce',
  SELL: 'sell', // 전량 매도(청산)
  HOLD: 'hold',
  // v33: 매매가 아닌 변화 (src/lib/corporateEvents.js). 매수·매도 어느 쪽으로도 세지 않는다
  MERGED: 'merged', // 인수·합병으로 주식이 현금이나 다른 주식으로 바뀜
  SPUNOFF: 'spunoff', // 분사로 받은 주식
};

export const KIND_LABEL_KR = {
  new: '신규',
  add: '추가',
  reduce: '축소',
  sell: '청산',
  hold: '유지',
  merged: '인수·합병',
  spunoff: '분사로 받음',
};

const firstNumber = (s) => {
  const m = String(s ?? '').match(/(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : null;
};

/**
 * Dataroma "Recent Activity" 셀 텍스트 → { kind, pct }
 *   "Buy" | "New"           → new
 *   "Add 12.34%"            → add 12.34
 *   "Reduce 5.6%"           → reduce 5.6  (Reduce 100% → sell)
 *   "Sell 100.00%" | "Sell" → sell
 *   ""                      → hold
 */
export function parseDataromaActivity(text) {
  const t = String(text ?? '').trim().toLowerCase();
  if (!t) return { kind: KIND.HOLD, pct: null };
  const pct = firstNumber(t);
  if (t.startsWith('buy') || t.startsWith('new')) return { kind: KIND.NEW, pct: null };
  if (t.startsWith('add')) return { kind: KIND.ADD, pct };
  if (t.startsWith('reduce')) {
    if (pct !== null && pct >= 100) return { kind: KIND.SELL, pct: 100 };
    return { kind: KIND.REDUCE, pct };
  }
  if (t.startsWith('sell')) return { kind: KIND.SELL, pct: pct ?? 100 };
  return { kind: KIND.HOLD, pct: null };
}

/**
 * DB/정적데이터의 change_type (+ change_percent) → { kind, pct }
 */
export function normalizeChange(changeType, changePercent) {
  const raw = String(changeType ?? '').trim();
  const pctFromCol = changePercent === null || changePercent === undefined || changePercent === '' ? null : Number(changePercent);
  const pctInline = firstNumber(raw);
  const pct = Number.isFinite(pctFromCol) && pctFromCol > 0 ? pctFromCol : pctInline;
  const lower = raw.toLowerCase();

  if (!raw || raw === '유지' || lower === 'hold') return { kind: KIND.HOLD, pct: null };
  if (raw.includes('청산') || lower.startsWith('sell')) return { kind: KIND.SELL, pct: 100 };
  if (raw.includes('신규') || lower === 'new' || lower.startsWith('buy')) return { kind: KIND.NEW, pct: null };
  if (raw.includes('축소') || lower.startsWith('reduce') || /^-\s*\d/.test(raw)) {
    if (pct !== null && pct >= 100) return { kind: KIND.SELL, pct: 100 };
    return { kind: KIND.REDUCE, pct };
  }
  if (raw.includes('추가') || raw.includes('확대') || lower.startsWith('add') || /^\+\s*\d/.test(raw)) {
    return { kind: KIND.ADD, pct };
  }
  return { kind: KIND.HOLD, pct: null };
}

export const isBuyKind = (k) => k === KIND.NEW || k === KIND.ADD;
export const isSellKind = (k) => k === KIND.REDUCE || k === KIND.SELL;
/** 분기 말에 남아 있지 않은 종목 (팔았거나, 인수·합병으로 사라졌거나) */
export const isGoneKind = (k) => k === KIND.SELL || k === KIND.MERGED;

/** 배지 표시용 한글 라벨: "추가 +12.3%" */
export function activityLabel(kind, pct) {
  const base = KIND_LABEL_KR[kind] || '유지';
  if ((kind === KIND.ADD || kind === KIND.REDUCE) && pct) {
    const sign = kind === KIND.ADD ? '+' : '-';
    return `${base} ${sign}${Number(pct).toFixed(pct >= 100 ? 0 : 1)}%`;
  }
  return base;
}
