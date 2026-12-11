// ─────────────────────────────────────────────────────────────
// 구루 도감 성향 계열(컬러 띠) + 한국식 매매 시맨틱 컬러
// 팔레트는 dataviz validate_palette.js 로 검증 (light, 4색 모두 PASS / 매수·매도 2색 PASS)
// 색만으로 구분하지 않도록 항상 텍스트 라벨과 함께 쓴다.
// ─────────────────────────────────────────────────────────────

export const FAMILIES = {
  value: { key: 'value', label: '가치 투자', title: '가치 거장', color: '#15803D', soft: '#F0FDF4', ring: '#BBF7D0', frame: '#D9F5E1' },
  growth: { key: 'growth', label: '기술·성장', title: '성장 개척자', color: '#2563EB', soft: '#EFF6FF', ring: '#BFDBFE', frame: '#DCE8FD' },
  macro: { key: 'macro', label: '연기금·매크로', title: '매크로 보스', color: '#D97706', soft: '#FFFBEB', ring: '#FDE68A', frame: '#FCEBC8', onColor: '#18181B' },
  activist: { key: 'activist', label: '행동주의·초집중', title: '초집중 스나이퍼', color: '#E11D48', soft: '#FFF1F2', ring: '#FECDD3', frame: '#FDDDE3' },
};
export const FAMILY_ORDER = ['value', 'growth', 'macro', 'activist'];

// 경영 참여형 행동주의 투자자 (지분 대량 매집 후 경영 개선 요구)
export const ACTIVISTS = new Set(['bill-ackman', 'carl-icahn', 'nelson-peltz', 'daniel-loeb', 'paul-singer', 'christopher-hohn', 'jeffrey-ubben']);

/**
 * 성향 계열 결정 (우선순위)
 *   기관(연기금) → 연기금·매크로 / 행동주의 명단 → 행동주의 / MBTI 첫 글자 M → 매크로
 *   MBTI 세 번째 G → 기술·성장 / 그 외 → 가치
 */
export function guruFamily(guru) {
  if (!guru) return FAMILIES.value;
  if (guru.category === 'institution') return FAMILIES.macro;
  if (ACTIVISTS.has(guru.id)) return FAMILIES.activist;
  const code = String(guru.mbtiType || '');
  if (code[0] === 'M') return FAMILIES.macro;
  if (code[2] === 'G') return FAMILIES.growth;
  return FAMILIES.value;
}

/** 도감 클래스 칭호: 기관(연기금 등)은 '연기금 보스', 그 외는 계열 칭호 */
export function guruClassTitle(guru) {
  if (guru?.category === 'institution') return '연기금 보스';
  return guruFamily(guru).title;
}

/** Top5 집중도 → HP 바 세그먼트 (10칸) */
export function concentrationSegments(top5, total = 10) {
  const v = Number(top5);
  if (!Number.isFinite(v) || v <= 0) return 0;
  return Math.max(1, Math.min(total, Math.round((v / 100) * total)));
}

// 한국식 매매 컬러: 매수(신규·추가·콜) = 코랄 레드, 매도(축소·전량·풋) = 스카이 블루
export const TRADE = {
  up: '#E11D48',
  down: '#0284C7',
  neutral: '#94A3B8',
};
