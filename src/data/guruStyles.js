// ─────────────────────────────────────────────────────────────
// v6 성향·유형 태그 (1차 필터 11종 칩의 근거)
//   master   거장 투자자      value    가치 투자자     tech     기술·AI 투자자
//   activist 행동주의         sovereign 연기금·국부펀드  hedge    퀀트·헤지펀드
//   family   패밀리 오피스    popular  인기 기관(서학개미 관심)
// '초집중 투자자'(Top5 ≥ 55%)와 '최신 제출'은 데이터로 계산한다.
// broad: 초대형 퀀트·인덱스형 → 기본 컨센서스 제외 (scripts/sec_gurus_cik.js 의 isBroadQuantOrIndex 와 일치, 테스트로 검증)
// ─────────────────────────────────────────────────────────────

export const GURU_STYLES = {
  'warren-buffett': { tags: ['master', 'value', 'popular'] },
  nps: { tags: ['sovereign', 'popular'] },
  'cathie-wood': { tags: ['master', 'tech', 'popular'] },
  'michael-burry': { tags: ['master', 'value', 'hedge', 'popular'] },
  'stanley-druckenmiller': { tags: ['master', 'hedge', 'family', 'popular'] },
  'bill-ackman': { tags: ['master', 'activist', 'popular'] },
  'ray-dalio': { tags: ['master', 'hedge', 'popular'] },
  'li-lu': { tags: ['master', 'value'] },
  'terry-smith': { tags: ['master', 'value'] },
  'mohnish-pabrai': { tags: ['master', 'value'] },
  'chuck-akre': { tags: ['value'] },
  'seth-klarman': { tags: ['master', 'value'] },
  'howard-marks': { tags: ['master', 'value'] },
  'prem-watsa': { tags: ['value'] },
  'tom-gayner': { tags: ['value'] },
  'glenn-greenberg': { tags: ['value'] },
  'thomas-russo': { tags: ['value'] },
  'donald-yacktman': { tags: ['value'] },
  'joel-greenblatt': { tags: ['master', 'value', 'hedge'] },
  'christopher-hohn': { tags: ['activist', 'hedge'] },
  'nelson-peltz': { tags: ['activist'] },
  'daniel-loeb': { tags: ['activist', 'hedge'] },
  'carl-icahn': { tags: ['master', 'activist'] },
  'paul-singer': { tags: ['activist', 'hedge'] },
  'chase-coleman': { tags: ['tech', 'hedge'] },
  'stephen-mandel': { tags: ['tech', 'hedge'] },
  'philippe-laffont': { tags: ['tech', 'hedge'] },
  'andreas-halvorsen': { tags: ['hedge'] },
  'brad-gerstner': { tags: ['tech', 'hedge'] },
  'ken-fisher': { tags: ['master'] },
  'george-soros': { tags: ['master', 'hedge', 'family', 'popular'] },
  'david-tepper': { tags: ['master', 'hedge'] },
  'bill-gates': { tags: ['family', 'popular'] },
  // v6 신규
  'saudi-pif': { tags: ['sovereign', 'popular'] },
  temasek: { tags: ['sovereign', 'popular'] },
  kic: { tags: ['sovereign', 'popular'] },
  'harvard-management': { tags: ['sovereign'] },
  'swiss-national-bank': { tags: ['sovereign'], broad: true },
  renaissance: { tags: ['hedge', 'popular'], broad: true },
  citadel: { tags: ['hedge', 'popular'], broad: true },
  point72: { tags: ['hedge', 'popular'], broad: true },
  'two-sigma': { tags: ['hedge'], broad: true },
  millennium: { tags: ['hedge'], broad: true },
  'baillie-gifford': { tags: ['tech', 'popular'] },
  'situational-awareness': { tags: ['tech', 'hedge', 'popular'] },
  dragoneer: { tags: ['tech'] },
  'dell-foundation': { tags: ['family', 'popular'] },
};

export const CONCENTRATED_TOP5 = 55;

/** 1차 필터: 성향·유형 11종 */
export const STYLE_FILTERS = [
  { key: 'all', label: '전체', desc: '도감에 등록된 모든 구루·기관을 보여줍니다.' },
  { key: 'latest', label: '최신 제출', desc: '가장 최근 분기 13F를 낸 곳만, 제출일이 최신인 순서로 보여줍니다.' },
  { key: 'popular', label: '인기 기관', desc: '서학개미가 많이 찾는 구루·국부펀드·헤지펀드입니다.' },
  { key: 'master', label: '거장 투자자', desc: '이름만으로 시장이 주목하는 전설적 투자자들입니다.' },
  { key: 'value', label: '가치 투자자', desc: '내재가치보다 싸게 사서 오래 보유하는 투자자입니다.' },
  { key: 'concentrated', label: '초집중 투자자', desc: `상위 5종목 비중이 ${CONCENTRATED_TOP5}% 이상인 몰빵형 포트폴리오입니다.` },
  { key: 'tech', label: '기술·AI 투자자', desc: 'AI·반도체·클라우드 등 성장 기술주 중심으로 담습니다.' },
  { key: 'activist', label: '행동주의', desc: '지분을 사들인 뒤 경영 개선을 요구하는 투자자입니다.' },
  { key: 'sovereign', label: '연기금·국부펀드', desc: '국가·중앙은행·대학 기금처럼 초장기 자금을 굴리는 기관입니다.' },
  { key: 'hedge', label: '퀀트·헤지펀드', desc: '계량 모델·멀티전략·매크로로 운용하는 헤지펀드입니다.' },
  { key: 'family', label: '패밀리 오피스', desc: '억만장자 가문·재단의 자산을 운용하는 곳입니다.' },
];

/** 2차 필터: 이번 분기 액션 6종 (현물 기준) */
export const ACTION_FILTERS = [
  { key: 'all', label: '전체(유지 포함)', kinds: null },
  { key: 'action', label: '액션만(매수+매도)', kinds: ['new', 'add', 'reduce', 'sell'] },
  { key: 'buy', label: '매수만(신규+추가)', kinds: ['new', 'add'] },
  { key: 'new', label: '신규 매수(NEW)', kinds: ['new'] },
  { key: 'sell', label: '매도만(축소+청산)', kinds: ['reduce', 'sell'] },
  { key: 'sold', label: '전량 매도(SOLD)', kinds: ['sell'] },
];

export const styleTags = (guru) => GURU_STYLES[guru?.id]?.tags || [];
export const isBroadQuantOrIndex = (guru) => Boolean(GURU_STYLES[guru?.id]?.broad);
