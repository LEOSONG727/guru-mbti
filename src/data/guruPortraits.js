// ─────────────────────────────────────────────────────────────
// 구루 초상 (캐릭터 선택창 로스터)
//
// v6.1 우선순위:
//   ① public/portraits/<guru_id>.png — 47곳 전원 초상 (한국투자공사는 픽셀 캐릭터를 키운 PNG) (선명한 원본 컬러, 필터 없음)
//   ② (로컬 초상이 없는 구루만) 아래 Wikimedia Commons 실사 — 듀오톤
//   ③ 이미지가 없거나 로드에 실패하면 그 구루 전용 24×24 SVG 픽셀 캐릭터
//
// 실사 초상은 운영자가 Wikimedia Commons 파일 페이지에서 라이선스(퍼블릭 도메인 / CC)를
// 확인한 항목만 upload.wikimedia.org/wikipedia/commons/ 경로와 credit(작가·라이선스·출처)으로 등록한다.
// (아래 9명: 운영자 확인 목록, 2026-12-12 등록)
// CC BY / BY-SA 는 출처 표기가 의무이므로 credit 이 없으면 사진을 쓰지 않는다(validatePortraitEntry).
// 사진이 없거나 로드에 실패하면 그 구루 전용 24×24 픽셀 캐릭터(src/data/pixelCharacters.js)로 자동 전환된다.
// (emblem 필드는 v5 호환용으로만 남아 있다)
// ─────────────────────────────────────────────────────────────

/** 엠블럼 종류: bust(인물 실루엣) · building(연기금·재단) · shield(수비형 펀드) · rocket(성장 펀드) · mountain(고도계) */
export const GURU_PORTRAITS = {
  // 기관이 메인인 곳 → 엠블럼
  nps: { emblem: 'building', photoUrl: null, credit: null },
  'bill-gates': { emblem: 'building', photoUrl: null, credit: null },
  'andreas-halvorsen': { emblem: 'shield', photoUrl: null, credit: null },
  'philippe-laffont': { emblem: 'rocket', photoUrl: null, credit: null },
  'brad-gerstner': { emblem: 'mountain', photoUrl: null, credit: null },

  // 실사 초상 (Wikimedia Commons, 운영자 확인)
  'warren-buffett': {
    emblem: 'bust',
    photoUrl: 'https://upload.wikimedia.org/wikipedia/commons/d/d4/Warren_Buffett_at_the_2015_SelectUSA_Investment_Summit_%28cropped%29.jpg',
    credit: {
      author: 'USA International Trade Administration',
      license: 'Public Domain',
      source: 'https://commons.wikimedia.org/wiki/File:Warren_Buffett_at_the_2015_SelectUSA_Investment_Summit_(cropped).jpg',
    },
  },
  'cathie-wood': {
    emblem: 'bust',
    photoUrl: 'https://upload.wikimedia.org/wikipedia/commons/3/33/Cathie_Wood.jpg',
    credit: {
      author: 'Steve Jurvetson',
      license: 'CC BY 2.0',
      source: 'https://commons.wikimedia.org/wiki/File:Cathie_Wood.jpg',
    },
  },
  'ray-dalio': {
    emblem: 'bust',
    photoUrl: 'https://upload.wikimedia.org/wikipedia/commons/9/95/Ray_Dalio%2C_Bridgewater_Associates.jpg',
    credit: {
      author: 'Hedge Funds',
      license: 'CC BY 3.0',
      source: 'https://commons.wikimedia.org/wiki/File:Ray_Dalio,_Bridgewater_Associates.jpg',
    },
  },
  'bill-ackman': {
    emblem: 'bust',
    photoUrl: 'https://upload.wikimedia.org/wikipedia/commons/d/d8/Bill_Ackman_%2826410186110%29_%28cropped%29.jpg',
    credit: {
      author: 'Senate Democrats',
      license: 'CC BY 2.0',
      source: 'https://commons.wikimedia.org/wiki/File:Bill_Ackman_(26410186110)_(cropped).jpg',
    },
  },
  'george-soros': {
    emblem: 'bust',
    photoUrl: 'https://upload.wikimedia.org/wikipedia/commons/9/97/George_Soros%2C_Founder_and_Chairman_of_the_Open_Society_Foundations%2C_visits_the_EC_%283x4_cropped%29.jpg',
    credit: {
      author: 'Aris Oikonomou / European Commission',
      license: 'CC BY 4.0',
      source: 'https://commons.wikimedia.org/wiki/File:George_Soros,_Founder_and_Chairman_of_the_Open_Society_Foundations,_visits_the_EC_(3x4_cropped).jpg',
    },
  },
  'carl-icahn': {
    emblem: 'bust',
    photoUrl: 'https://upload.wikimedia.org/wikipedia/commons/a/ad/Carl_Icahn%2C_1980s.jpg',
    credit: {
      author: 'AviateHistory',
      license: 'CC0 1.0',
      source: 'https://commons.wikimedia.org/wiki/File:Carl_Icahn,_1980s.jpg',
    },
  },
  'seth-klarman': {
    emblem: 'bust',
    photoUrl: 'https://upload.wikimedia.org/wikipedia/commons/d/dc/Seth_Klarman%2C_Baupost_Group.jpg',
    credit: {
      author: 'Hedge Funds',
      license: 'CC BY 3.0',
      source: 'https://commons.wikimedia.org/wiki/File:Seth_Klarman,_Baupost_Group.jpg',
    },
  },
  'david-tepper': {
    emblem: 'bust',
    photoUrl: 'https://upload.wikimedia.org/wikipedia/commons/3/3d/David_Tepper_01.jpg',
    credit: {
      author: 'Appaloosa Management',
      license: 'CC BY-SA 3.0',
      source: 'https://commons.wikimedia.org/wiki/File:David_Tepper_01.jpg',
    },
  },
  'mohnish-pabrai': {
    emblem: 'bust',
    photoUrl: 'https://upload.wikimedia.org/wikipedia/commons/0/0d/Mohnish_Pabrai.jpg',
    credit: {
      author: 'Fabarsi',
      license: 'CC BY-SA 3.0',
      source: 'https://commons.wikimedia.org/wiki/File:Mohnish_Pabrai.jpg',
    },
  },
};

/** 사진 출처 표기 한 줄 (CC BY / BY-SA 의무 표기) */
export function creditLine(credit) {
  if (!credit) return '';
  return `사진: ${credit.author} · ${credit.license} · Wikimedia Commons`;
}

/** Commons 파일 경로가 출처 페이지의 파일명과 같은 파일을 가리키는지 (오타·뒤바뀐 경로 방지) */
export function photoMatchesSource(entry) {
  if (!entry?.photoUrl || !entry?.credit?.source) return false;
  const fromUrl = decodeURIComponent(entry.photoUrl.split('/').pop());
  const fromSource = decodeURIComponent(entry.credit.source.split('File:').pop());
  return fromUrl === fromSource;
}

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
/** public/portraits/<id>.png 가 있는 47곳 (scripts/sec_gurus_cik.js 와 1:1, 테스트로 검증) */
export const LOCAL_PORTRAIT_IDS = [
  'warren-buffett', 'nps', 'cathie-wood', 'michael-burry', 'stanley-druckenmiller', 'bill-ackman', 'ray-dalio',
  'li-lu', 'terry-smith', 'mohnish-pabrai', 'chuck-akre', 'seth-klarman', 'howard-marks', 'prem-watsa', 'tom-gayner',
  'glenn-greenberg', 'thomas-russo', 'donald-yacktman', 'joel-greenblatt', 'christopher-hohn', 'nelson-peltz',
  'daniel-loeb', 'carl-icahn', 'paul-singer', 'chase-coleman', 'stephen-mandel', 'philippe-laffont', 'andreas-halvorsen',
  'brad-gerstner', 'ken-fisher', 'george-soros', 'david-tepper', 'bill-gates', 'saudi-pif', 'temasek',
  'harvard-management', 'swiss-national-bank', 'renaissance', 'citadel', 'point72', 'two-sigma', 'millennium',
  'baillie-gifford', 'situational-awareness', 'dragoneer', 'dell-foundation', 'kic',
];
const LOCAL_SET = new Set(LOCAL_PORTRAIT_IDS);
const BASE = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/';
export const localPortraitUrl = (id) => `${BASE}portraits/${id}.png`;
/** 보너스 아이콘 (RANKING 트로피) — MBTI 배너는 v7 부터 거장 초상 아바타 스택(components/AvatarStack.jsx) */
export const BONUS_ART = { trophy: `${BASE}portraits/bonus-ranking-trophy.png` };

/**
 * 구루 → 초상 렌더 정보
 * kind: 'local'(일러스트 PNG, 원본 컬러) | 'photo'(Commons 실사, 듀오톤) | null(픽셀 캐릭터)
 */
export function portraitFor(guru) {
  const id = guru?.id;
  const entry = GURU_PORTRAITS[id] || {};
  const v = validatePortraitEntry(entry);
  const initial = String(guru?.nameKr || guru?.nameEn || '?').trim()[0] || '?';
  const emblem = entry.emblem || (guru?.category === 'institution' ? 'building' : 'bust');
  if (LOCAL_SET.has(id)) return { kind: 'local', src: localPortraitUrl(id), photoUrl: null, credit: null, emblem, initial };
  if (v.usePhoto) return { kind: 'photo', src: entry.photoUrl, photoUrl: entry.photoUrl, credit: entry.credit, emblem, initial };
  return { kind: null, src: null, photoUrl: null, credit: null, emblem, initial };
}
