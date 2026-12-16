// ─────────────────────────────────────────────────────────────
// v13 투자 MBTI 결과 공유 (순수 모듈 — window·document 를 쓰지 않는다)
//
//   * 유형마다 공유 주소가 따로 있다: https://13farcade.com/mbti/FCVS
//     → 그 주소의 HTML(빌드 때 미리 만듦)에 유형별 제목·설명·카드 이미지(og:image)가 들어 있어
//       X·카카오톡이 "냉철한 가치 스나이퍼 · 롤모델 워런 버핏" 카드를 크게 보여 준다.
//   * 카드 이미지: public/og/mbti/<유형>.png (1200×630, scripts/og/make_mbti_og.py 로 만든다)
//   * 공유 링크에는 utm 을 붙여 어떤 공유가 방문·알림 신청으로 이어졌는지 센다 (attribution.js 와 같은 규칙:
//     소문자·숫자·밑줄만). utm_content 에는 유형 코드(소문자)를 넣어 어떤 유형이 많이 퍼지는지 본다.
// ─────────────────────────────────────────────────────────────
import { TYPES } from '../data/mbtiData.js';
import { ROLE_MODEL, AXES, typeFamily, isValidCode } from './mbtiReport.js';
import { SITE_URL, SITE_HOST } from './site.js';

export const SHARE_CAMPAIGN = 'mbti_share';
export const SHARE_MEDIUM = 'share';
/** 공유 경로별 utm_source: X 버튼 · 휴대폰 공유창 · 링크 복사 */
export const SHARE_SOURCES = { x: 'x', native: 'share_sheet', copy: 'copy_link' };
export const SHARE_HASHTAG = '투자MBTI';

/** 'fcvs' · ' FCVS ' → 'FCVS', 유형이 아니면 null */
export function normalizeTypeCode(raw) {
  const c = String(raw ?? '').trim().toUpperCase();
  return isValidCode(c) && TYPES[c] ? c : null;
}

/** /mbti/FCVS */
export const typeSharePath = (code) => `/mbti/${code}`;

/** 카드 이미지를 다시 만들면 올린다 (X·카카오가 옛 그림을 붙잡고 있지 않게 주소를 바꾼다) */
export const OG_IMAGE_VERSION = 1;
/** 공유 카드 이미지 주소 */
export const typeOgImageUrl = (code, siteUrl = SITE_URL) => `${siteUrl}/og/mbti/${code}.png?v=${OG_IMAGE_VERSION}`;

/** 유형 → 공유에 쓰는 정보 (이름·한 줄 소개·롤모델·4축 성향 글자) */
export function shareTypeInfo(code) {
  const c = normalizeTypeCode(code);
  if (!c) return null;
  const t = TYPES[c];
  const rm = ROLE_MODEL[c];
  const fam = typeFamily(c);
  return {
    code: c,
    name: t.name,
    tagline: t.tagline,
    desc: t.desc,
    strengths: t.strengths || [],
    weakness: t.weakness || '',
    role: { id: rm.id, nameKr: rm.nameKr, firm: rm.firm },
    traits: AXES.map((a, i) => (c[i] === a.left.letter ? a.left : a.right)),
    family: { label: fam.label, color: fam.color, onColor: fam.onColor || '#FFFFFF', frame: fam.frame, soft: fam.soft },
  };
}

/** 이미지 생성 스크립트용: 16유형 전부 */
export function mbtiShareTypes() {
  return Object.keys(ROLE_MODEL).map((code) => {
    const info = shareTypeInfo(code);
    return { ...info, traits: info.traits.map((t) => ({ letter: t.letter, label: t.label })) };
  });
}

/**
 * 공유 링크: https://13farcade.com/mbti/FCVS?utm_source=x&utm_medium=share&utm_campaign=mbti_share&utm_content=fcvs
 * @param source 'x' | 'native' | 'copy'
 */
export function typeShareUrl(code, source = 'copy', siteUrl = SITE_URL) {
  const c = normalizeTypeCode(code);
  if (!c) return siteUrl;
  const qs = new URLSearchParams({
    utm_source: SHARE_SOURCES[source] || SHARE_SOURCES.copy,
    utm_medium: SHARE_MEDIUM,
    utm_campaign: SHARE_CAMPAIGN,
    utm_content: c.toLowerCase(),
  });
  return `${siteUrl}${typeSharePath(c)}?${qs.toString()}`;
}

/** 공유 글 (X·공유창 공용). 주소는 따로 붙는다 */
export function typeShareText(code) {
  const info = shareTypeInfo(code);
  if (!info) return '';
  return `내 투자 DNA는 "${info.name}" (${info.code})\n롤모델은 ${info.role.nameKr}.\n\n너는 어떤 월가 거장이랑 닮았을까? 12문항 테스트 #${SHARE_HASHTAG}`;
}

/** X 글쓰기 창 주소 (글 + 공유 링크). 사용자가 X 에서 직접 올린다 */
export function xIntentUrl(code, siteUrl = SITE_URL) {
  // 공백을 + 대신 %20 으로 (X 글쓰기 창이 어느 쪽이든 공백으로 읽게)
  const enc = encodeURIComponent;
  return `https://x.com/intent/post?text=${enc(typeShareText(code))}&url=${enc(typeShareUrl(code, 'x', siteUrl))}`;
}

/** 공유 페이지(/mbti/FCVS)의 제목·설명·카드 이미지 — 빌드 스크립트와 브라우저가 같은 문구를 쓴다 */
export function typeShareMeta(code, siteUrl = SITE_URL) {
  const info = shareTypeInfo(code);
  if (!info) return null;
  return {
    title: `${info.name} (${info.code}) · 롤모델 ${info.role.nameKr} | 투자 MBTI · 13F ARCADE`,
    description: `"${info.tagline}" 12문항 투자 MBTI로 나와 닮은 월가 거장을 찾아보세요. SEC 공식 13F 기반 · 투자 권유 아님.`,
    path: typeSharePath(info.code),
    index: true,
    image: typeOgImageUrl(info.code, siteUrl),
    imageAlt: `투자 DNA ${info.code} ${info.name} · 롤모델 ${info.role.nameKr} · ${SITE_HOST}`,
  };
}
