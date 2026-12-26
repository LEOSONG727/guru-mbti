// ─────────────────────────────────────────────────────────────
// v31 거장 한글 이름은 여기 한 곳에서 정한다
//   같은 사람이 화면마다 '카를 아이칸·칼 아이칸', '세스 클라르만·클라먼·클라만' 으로 달리 나왔다.
//   DB 의 name_kr 이 무엇이든 화면·검색 페이지·메일·속보 글은 이 표기를 쓴다 (다른 표기는 seo.js 의 별칭으로만 남긴다).
// ─────────────────────────────────────────────────────────────
export const GURU_NAMES_KR = {
  'warren-buffett': '워런 버핏',
  'carl-icahn': '칼 아이칸',
  'seth-klarman': '세스 클라만',
  'joel-greenblatt': '조엘 그린블라트',
};

export const guruNameKr = (id, fallback) => GURU_NAMES_KR[id] || fallback;
