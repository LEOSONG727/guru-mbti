// ─────────────────────────────────────────────────────────────
// v8: 구루 상세 하단 "이 거장의 필독서" 제휴 슬롯 데이터
//
// - 키는 scripts/sec_gurus_cik.js 의 구루 id 와 같다.
// - affiliateUrl 이 빈 문자열인 책은 화면에 나오지 않는다. 쿠팡 파트너스에서 만든 링크
//   (https://link.coupang.com/... 형태)를 붙여 넣으면 그 책만 자동으로 노출되고,
//   공정위 필수 문구도 함께 표시된다 (src/components/GuruBooks.jsx).
// - title: 국내 번역서 제목(번역서가 없거나 확인이 어려우면 원서 제목), originalTitle: 원서 제목.
// - reason: 왜 이 거장을 이해하는 데 도움이 되는지 한 줄 (직접 작성).
// ─────────────────────────────────────────────────────────────

export const COUPANG_DISCLOSURE =
  '이 링크는 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받을 수 있습니다.';

/** 제휴 링크로 허용하는 호스트 (https 만). 다른 쇼핑몰을 붙일 땐 여기에 추가 */
export const AFFILIATE_HOSTS = ['link.coupang.com', 'coupang.com', 'www.coupang.com', 'm.coupang.com'];

export const GURU_BOOKS = {
  'warren-buffett': [
    {
      title: '워런 버핏의 주주 서한',
      originalTitle: 'The Essays of Warren Buffett',
      author: '워런 버핏 (로렌스 커닝햄 엮음)',
      reason: '버크셔 해서웨이 주주 서한을 주제별로 묶은 책. 버핏이 왜 그 종목을 오래 들고 있는지 본인 말로 읽을 수 있어요.',
      affiliateUrl: '',
    },
    {
      title: '현명한 투자자',
      originalTitle: 'The Intelligent Investor',
      author: '벤저민 그레이엄',
      reason: '버핏이 "투자에 관해 쓰인 최고의 책"으로 꼽은 스승의 책. 안전마진과 미스터 마켓 개념의 출발점이에요.',
      affiliateUrl: '',
    },
  ],
  'howard-marks': [
    {
      title: '투자에 대한 생각',
      originalTitle: 'The Most Important Thing',
      author: '하워드 막스',
      reason: '오크트리 고객 메모를 엮은 책. 2차적 사고와 리스크를 대하는 태도가 막스 포트폴리오를 읽는 열쇠예요.',
      affiliateUrl: '',
    },
    {
      title: '투자와 마켓 사이클의 법칙',
      originalTitle: 'Mastering the Market Cycle',
      author: '하워드 막스',
      reason: '지금이 사이클의 어디쯤인지 가늠하는 법. 막스가 부실채권·역발상 매수에 나서는 타이밍을 이해할 수 있어요.',
      affiliateUrl: '',
    },
  ],
  'ray-dalio': [
    {
      title: '원칙',
      originalTitle: 'Principles',
      author: '레이 달리오',
      reason: '브리지워터를 세계 최대 헤지펀드로 키운 의사결정 원칙. 분산·리스크 패리티 사고의 바탕이에요.',
      affiliateUrl: '',
    },
    {
      title: '변화하는 세계 질서',
      originalTitle: 'Principles for Dealing with the Changing World Order',
      author: '레이 달리오',
      reason: '부채·통화·패권 사이클로 본 거시 전망. 달리오가 금·신흥국 비중을 조정하는 배경을 읽을 수 있어요.',
      affiliateUrl: '',
    },
  ],
  'joel-greenblatt': [
    {
      title: '주식시장을 이기는 작은 책',
      originalTitle: 'The Little Book That Beats the Market',
      author: '조엘 그린블랫',
      reason: '자본수익률과 이익수익률 두 가지로 종목을 고르는 "마법 공식". 고담의 수백 종목 분산 포트폴리오가 이해돼요.',
      affiliateUrl: '',
    },
    {
      title: 'You Can Be a Stock Market Genius',
      originalTitle: 'You Can Be a Stock Market Genius',
      author: '조엘 그린블랫',
      reason: '분사·구조조정·합병 같은 특수 상황 투자 교과서. 그린블랫 초기 고수익의 비밀이에요.',
      affiliateUrl: '',
    },
  ],
  'seth-klarman': [
    {
      title: 'Margin of Safety',
      originalTitle: 'Margin of Safety',
      author: '세스 클라만',
      reason: '절판 후 중고가가 치솟은 가치투자 고전. 현금을 넉넉히 들고 기다리는 바우포스트 스타일의 원전이에요.',
      affiliateUrl: '',
    },
  ],
  'ken-fisher': [
    {
      title: '3개의 질문으로 주식시장을 이기다',
      originalTitle: 'The Only Three Questions That Count',
      author: '켄 피셔',
      reason: '남들이 모르는 것을 아는지 스스로 묻는 세 가지 질문. 피셔의 대형주·글로벌 분산 운용 철학이 담겨 있어요.',
      affiliateUrl: '',
    },
    {
      title: '슈퍼 스톡스',
      originalTitle: 'Super Stocks',
      author: '켄 피셔',
      reason: '주가매출비율(PSR)을 대중화한 데뷔작. 성장주를 매출 기준으로 싸게 사는 관점을 배울 수 있어요.',
      affiliateUrl: '',
    },
  ],
  'george-soros': [
    {
      title: '금융의 연금술',
      originalTitle: 'The Alchemy of Finance',
      author: '조지 소로스',
      reason: '시장 참여자의 믿음이 가격을 바꾸고 다시 믿음을 바꾼다는 재귀성 이론. 소로스 매크로 베팅의 뼈대예요.',
      affiliateUrl: '',
    },
  ],
  'mohnish-pabrai': [
    {
      title: 'The Dhandho Investor',
      originalTitle: 'The Dhandho Investor',
      author: '모니시 파브라이',
      reason: '"앞면이면 크게 이기고 뒷면이면 조금 잃는" 베팅만 고르는 법. 파브라이의 극단적 집중 투자가 이해돼요.',
      affiliateUrl: '',
    },
  ],
  'terry-smith': [
    {
      title: 'Investing for Growth',
      originalTitle: 'Investing for Growth',
      author: '테리 스미스',
      reason: '"좋은 기업을 사서, 비싸게 사지 말고, 아무것도 하지 마라". 펀드스미스가 매매를 거의 하지 않는 이유예요.',
      affiliateUrl: '',
    },
  ],
  renaissance: [
    {
      title: '시장을 풀어낸 수학자',
      originalTitle: 'The Man Who Solved the Market',
      author: '그레고리 주커만',
      reason: '짐 사이먼스와 메달리온 펀드 이야기. 르네상스가 수천 종목을 기계적으로 담는 이유를 알 수 있어요.',
      affiliateUrl: '',
    },
  ],
};

/** https 이고 허용 호스트인 제휴 링크만 true */
export function isValidAffiliateUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return false;
  let u;
  try {
    u = new URL(url.trim());
  } catch {
    return false;
  }
  return u.protocol === 'https:' && AFFILIATE_HOSTS.includes(u.hostname);
}

/** 화면에 노출할 책: affiliateUrl 이 채워져 있고 유효한 것만 */
export function visibleGuruBooks(guruId, books = GURU_BOOKS) {
  const list = (guruId && Object.prototype.hasOwnProperty.call(books, guruId) && books[guruId]) || [];
  return list.filter((b) => b && b.title && isValidAffiliateUrl(b.affiliateUrl));
}
