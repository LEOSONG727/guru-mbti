// v11: 광고 자리 설정 (카카오 애드핏 · 구글 애드센스)
//
// 값이 비어 있으면 광고 자리는 화면에 아예 나오지 않는다 (빈 박스도 없음).
// - 애드핏: 매체 등록 → 광고단위 생성 후 받은 "DAN-..." 코드를 adfit 에 붙여 넣는다.
//   애드핏 심사는 광고단위가 사이트에서 실제로 한 번 호출된 뒤에 시작된다.
// - 애드센스: 승인 후 게시자 ID(ca-pub-16자리)와 광고단위 슬롯 번호를 adsense 에 붙여 넣는다.
//   (ads.txt · index.html 의 사이트 연결 메타태그는 별도)
// 같은 자리에 둘 다 채우면 애드센스를 우선한다.

export const AD_CONFIG = {
  adfit: {
    guru: '', // 구루 상세 하단 (예: 'DAN-abc123XYZ')
    stock: '', // 종목 상세 하단
    guide: '', // 13F 가이드 본문 섹션 사이
    'korea-funds': '', // 국민연금·KIC 페이지
    theme: '', // 테마별 월가 픽
    vs: '', // 구루 VS 구루
    consensus: '', // 거장 컨센서스
    ranking: '', // 구루 랭킹
    radar: '', // 주간 레이더
  },
  adsense: {
    client: '', // 'ca-pub-0000000000000000'
    slots: {
      guru: '', // 광고단위 슬롯 번호 (숫자 10자리 안팎)
      stock: '',
      guide: '',
      'korea-funds': '',
      theme: '',
      vs: '',
      consensus: '',
      ranking: '',
      radar: '',
    },
  },
};

// 광고 코드가 아직 없을 때 같은 자리에 X(트위터) 계정 홍보 배너를 띄운다.
// handle 은 @ 없이 영문·숫자·밑줄 15자 이내. 비어 있으면 배너도 나오지 않는다.
// 광고 코드를 넣으면 그 자리는 자동으로 광고로 바뀐다.
export const PROMO_CONFIG = {
  x: {
    handle: '13FArcade',
  },
};

export const AD_PLACEMENTS = ['guru', 'stock', 'guide', 'korea-funds', 'theme', 'vs', 'consensus', 'ranking', 'radar'];

export const ADFIT_SCRIPT_SRC = 'https://t1.daumcdn.net/kas/static/ba.min.js';
export const ADSENSE_SCRIPT_BASE = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js';
/** 애드센스 게시자 번호 (ads.txt · index.html 의 google-adsense-account 와 같은 값) */
export const ADSENSE_ACCOUNT = 'ca-pub-7363278953620379';
/** v30: 본문이 있는 검색 공개 페이지에만 넣는다 (indexing.js adsAllowed). 전에는 모든 화면에 들어 있었다 */
export const ADSENSE_HEAD_TAG = `<script async src="${ADSENSE_SCRIPT_BASE}?client=${ADSENSE_ACCOUNT}" crossorigin="anonymous"></script>`;

/** 화면에서 애드센스 코드를 한 번만 불러온다 */
export function ensureAdsenseScript(client = ADSENSE_ACCOUNT) {
  if (typeof document === 'undefined' || document.querySelector('script[src*="adsbygoogle.js"]')) return;
  const s = document.createElement('script');
  s.async = true;
  s.src = `${ADSENSE_SCRIPT_BASE}?client=${encodeURIComponent(client)}`;
  s.crossOrigin = 'anonymous';
  s.dataset.adLoader = 'adsense';
  document.head.appendChild(s);
}

export function isValidAdfitUnit(id) {
  return typeof id === 'string' && /^DAN-[A-Za-z0-9]{6,40}$/.test(id.trim());
}

export function isValidAdsenseClient(id) {
  return typeof id === 'string' && /^ca-pub-\d{16}$/.test(id.trim());
}

export function isValidAdsenseSlot(id) {
  return typeof id === 'string' && /^\d{6,20}$/.test(id.trim());
}

/**
 * 자리별로 어떤 광고를 띄울지 고른다. 아무것도 없으면 null.
 * @returns {null | {provider:'adsense', client:string, slot:string} | {provider:'adfit', unit:string}}
 */
export function pickAd(placement, config = AD_CONFIG) {
  if (!AD_PLACEMENTS.includes(placement)) return null;
  const client = config?.adsense?.client?.trim?.() || '';
  const slot = config?.adsense?.slots?.[placement]?.trim?.() || '';
  if (isValidAdsenseClient(client) && isValidAdsenseSlot(slot)) {
    return { provider: 'adsense', client, slot };
  }
  const unit = config?.adfit?.[placement]?.trim?.() || '';
  if (isValidAdfitUnit(unit)) return { provider: 'adfit', unit };
  return null;
}

export function isValidXHandle(h) {
  return typeof h === 'string' && /^[A-Za-z0-9_]{1,15}$/.test(h.trim().replace(/^@/, ''));
}

/** 광고가 없을 때 띄울 X 홍보. 쓸 수 없으면 null. */
export function pickPromo(placement, promo = PROMO_CONFIG) {
  if (!AD_PLACEMENTS.includes(placement)) return null;
  const raw = promo?.x?.handle?.trim?.() || '';
  if (!isValidXHandle(raw)) return null;
  const handle = raw.replace(/^@/, '');
  return { kind: 'x', handle, url: `https://x.com/${handle}` };
}
