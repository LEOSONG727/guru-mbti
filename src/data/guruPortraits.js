// ─────────────────────────────────────────────────────────────
// 구루 초상 · 기관 엠블럼 (캐릭터 선택창 로스터)
//
// photoUrl 은 기본적으로 비워 둔다. 실존 인물 사진을 쓰려면 운영자가 직접
// Wikimedia Commons 의 파일 페이지에서 라이선스(퍼블릭 도메인 / CC)를 확인한 뒤
// upload.wikimedia.org/wikipedia/commons/ 경로와 credit(작가·라이선스·출처)을 함께 채운다.
// CC BY / BY-SA 는 출처 표기가 의무이므로 credit 이 없으면 사진을 쓰지 않는다(validatePortraitEntry).
// 사진이 없거나 로드에 실패하면 성향 컬러의 레트로 픽셀 엠블럼으로 자동 전환된다.
// ─────────────────────────────────────────────────────────────

/** 엠블럼 종류: bust(인물 실루엣) · building(연기금·재단) · shield(수비형 펀드) · rocket(성장 펀드) · mountain(고도계) */
export const GURU_PORTRAITS = {
  // 기관이 메인인 곳 → 엠블럼
  nps: { emblem: 'building', photoUrl: null, credit: null },
  'bill-gates': { emblem: 'building', photoUrl: null, credit: null },
  'andreas-halvorsen': { emblem: 'shield', photoUrl: null, credit: null },
  'philippe-laffont': { emblem: 'rocket', photoUrl: null, credit: null },
  'brad-gerstner': { emblem: 'mountain', photoUrl: null, credit: null },
};

export const ALLOWED_LICENSES = [/^public domain$/i, /^pd/i, /^cc0/i, /^cc by(-sa)? \d(\.\d)?/i];
const COMMONS_PATH = /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\//;

/** 사진 항목 검증: Commons 경로 + 허용 라이선스 + 출처 표기 */
export function validatePortraitEntry(entry) {
  if (!entry?.photoUrl) return { ok: true, usePhoto: false };
  const errors = [];
  if (!COMMONS_PATH.test(entry.photoUrl)) errors.push('photoUrl 은 upload.wikimedia.org/wikipedia/commons/ 경로여야 합니다');
  const c = entry.credit || {};
  if (!c.author) errors.push('credit.author 누락');
  if (!c.source || !/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(c.source)) errors.push('credit.source 는 Commons 파일 페이지여야 합니다');
  if (!c.license || !ALLOWED_LICENSES.some((re) => re.test(c.license))) errors.push(`허용되지 않은 라이선스: ${c.license || '없음'}`);
  return { ok: errors.length === 0, usePhoto: errors.length === 0, errors };
}

/** 구루 → 초상 렌더 정보 */
export function portraitFor(guru) {
  const entry = GURU_PORTRAITS[guru?.id] || {};
  const v = validatePortraitEntry(entry);
  const emblem = entry.emblem || (guru?.category === 'institution' ? 'building' : 'bust');
  return {
    photoUrl: v.usePhoto ? entry.photoUrl : null,
    credit: v.usePhoto ? entry.credit : null,
    emblem,
    initial: String(guru?.nameKr || guru?.nameEn || '?').trim()[0] || '?',
  };
}
