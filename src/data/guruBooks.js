// ─────────────────────────────────────────────────────────────
// v8/v17: 구루 상세 하단 "이 거장의 필독서" 제휴 슬롯 데이터
//
// - 키는 scripts/sec_gurus_cik.js 의 구루 id 와 같다.
// - affiliateUrl 이 빈 문자열인 책은 화면에 나오지 않는다. 허용된 쇼핑몰 제휴 링크
//   (쿠팡 파트너스 · 교보문고 · 예스24 · 링크프라이스 등 HTTPS)를 붙여 넣으면 그 책만
//   자동으로 노출되고, 공정위 필수 문구도 함께 표시된다 (src/components/GuruBooks.jsx).
// - title: 국내 번역서 제목(번역서가 없거나 확인이 어려우면 원서 제목), originalTitle: 원서 제목.
// - reason: 왜 이 거장을 이해하는 데 도움이 되는지 한 줄 (직접 작성).
// ─────────────────────────────────────────────────────────────

export const COUPANG_DISCLOSURE =
  '이 링크는 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받을 수 있습니다.';

export const GENERIC_AFFILIATE_DISCLOSURE =
  '이 링크는 제휴 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받을 수 있습니다.';

/** 제휴 링크로 허용하는 호스트 (https 만). 다른 쇼핑몰을 붙일 땐 여기에 추가 */
export const AFFILIATE_HOSTS = [
  'link.coupang.com',
  'coupang.com',
  'www.coupang.com',
  'm.coupang.com',
  'kyobobook.co.kr',
  'www.kyobobook.co.kr',
  'product.kyobobook.co.kr',
  'yes24.com',
  'www.yes24.com',
  'm.yes24.com',
  'linkprice.com',
  'www.linkprice.com',
  'ac.linkprice.com',
];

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
      author: '조엘 그린블라트',
      reason: '자본수익률과 이익수익률 두 가지로 종목을 고르는 "마법 공식". 고담의 수백 종목 분산 포트폴리오가 이해돼요.',
      affiliateUrl: '',
    },
    {
      title: 'You Can Be a Stock Market Genius',
      originalTitle: 'You Can Be a Stock Market Genius',
      author: '조엘 그린블라트',
      reason: '분사·구조조정·합병 같은 특수 상황 투자 교과서. 그린블라트 초기 고수익의 비밀이에요.',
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
  'li-lu': [
    {
      title: '문명, 현대화, 가치투자 그리고 중국',
      originalTitle: 'Civilization, Modernization, Value Investing and China',
      author: '리 루',
      reason: '찰리 멍거가 자금을 맡긴 리 루가 직접 정리한 문명사와 가치투자 철학. 초집중 장기 투자의 배경이 담겨 있어요.',
      affiliateUrl: '',
    },
  ],
  'chuck-akre': [
    {
      title: '100배 주식',
      originalTitle: '100 Baggers',
      author: '크리스토퍼 메이어',
      reason: '높은 자본수익률과 재투자 여력을 가진 복리 기업을 오래 보유하는 전략. 아크레의 "복리 기계" 철학과 맞닿아 있어요.',
      affiliateUrl: '',
    },
  ],
  'cathie-wood': [
    {
      title: '제로 투 원',
      originalTitle: 'Zero to One',
      author: '피터 틸',
      reason: '경쟁이 아닌 독점적 혁신을 만드는 기술 기업을 바라보는 관점. 파괴적 혁신 성장주를 읽는 출발점이에요.',
      affiliateUrl: '',
    },
  ],
  'michael-burry': [
    {
      title: '빅쇼트',
      originalTitle: 'The Big Short',
      author: '마이클 루이스',
      reason: '2008년 금융위기 직전 마이클 버리가 어떻게 역발상 베팅을 준비했는지 생생하게 기록한 논픽션이에요.',
      affiliateUrl: '',
    },
  ],
  'stanley-druckenmiller': [
    {
      title: '시장의 마법사들',
      originalTitle: 'Market Wizards',
      author: '잭 슈웨거',
      reason: '드러켄밀러가 직접 들려주는 거시 판단과 손절·베팅 크기 조절 원칙이 인터뷰로 실려 있어요.',
      affiliateUrl: '',
    },
  ],
  'bill-ackman': [
    {
      title: 'Confidence Game',
      originalTitle: 'Confidence Game',
      author: '크리스틴 리처드',
      reason: '빌 애크먼이 보증보험사 MBIA에 맞선 공매도 리서치 과정을 다룬 책. 그의 집요한 행동주의 스타일이 잘 보여요.',
      affiliateUrl: '',
    },
  ],
  'carl-icahn': [
    {
      title: 'King Icahn',
      originalTitle: 'King Icahn',
      author: '마크 스티븐스',
      reason: '기업 사냥꾼 칼 아이칸의 대표적 인수합병·행동주의 캠페인을 다룬 평전이에요.',
      affiliateUrl: '',
    },
  ],
  'daniel-loeb': [
    {
      title: 'Dear Chairman',
      originalTitle: 'Dear Chairman',
      author: '제프 그램',
      reason: '월가 행동주의 투자자들이 이사회에 보낸 주주 서한 모음집. 로브 같은 이벤트 드리븐 투자자의 무기를 알 수 있어요.',
      affiliateUrl: '',
    },
  ],
  'david-tepper': [
    {
      title: 'More Money Than God',
      originalTitle: 'More Money Than God',
      author: '세바스찬 말라비',
      reason: '소로스·드러켄밀러·테퍼 등 현대 헤지펀드 거장들이 위기 국면에서 수익을 만든 역사를 짚어 줘요.',
      affiliateUrl: '',
    },
  ],
  'paul-singer': [
    {
      title: 'The Vulture Investors',
      originalTitle: 'The Vulture Investors',
      author: '힐러리 로젠버그',
      reason: '부실채권·구조조정·행동주의 펀드의 작동 방식을 다룬 책. 엘리엇의 협상력을 이해하는 배경이 돼요.',
      affiliateUrl: '',
    },
  ],
  'tom-gayner': [
    {
      title: '아웃사이더',
      originalTitle: 'The Outsiders',
      author: '윌리엄 손다이크',
      reason: '자본 배분을 탁월하게 해낸 CEO 8인의 사례집. "작은 버크셔" 마켈의 장기 복리 시각과 잘 어울려요.',
      affiliateUrl: '',
    },
  ],
  'prem-watsa': [
    {
      title: '눈덩이',
      originalTitle: 'The Snowball',
      author: '앨리스 슈뢰더',
      reason: '보험 자금을 장기 투자에 활용하는 버핏식 모델을 이해할 수 있는 전기. "캐나다의 버핏" 왓사의 원형이에요.',
      affiliateUrl: '',
    },
  ],
  'thomas-russo': [
    {
      title: '위대한 기업에 투자하라',
      originalTitle: 'Common Stocks and Uncommon Profits',
      author: '필립 피셔',
      reason: '강한 브랜드와 장기 성장력을 가진 기업을 수십 년 보유하는 정성적 분석 고전이에요.',
      affiliateUrl: '',
    },
  ],
  'donald-yacktman': [
    {
      title: '증권분석',
      originalTitle: 'Security Analysis',
      author: '벤저민 그레이엄 · 데이비드 도드',
      reason: '현금흐름과 내재가치를 보수적으로 계산해 싼 가격에 사는 정통 가치투자의 교과서예요.',
      affiliateUrl: '',
    },
  ],
  'glenn-greenberg': [
    {
      title: 'Competition Demystified',
      originalTitle: 'Competition Demystified',
      author: '브루스 그린월드',
      reason: '컬럼비아대 가치투자 학파의 진입장벽·경쟁우위 분석서. 소수 종목에 집중하는 투자 기준이 정리돼 있어요.',
      affiliateUrl: '',
    },
  ],
  'christopher-hohn': [
    {
      title: 'Quality Investing',
      originalTitle: 'Quality Investing',
      author: '로렌스 커닝햄 · 토르켈 아이데 · 패트릭 하그리브스',
      reason: '독점적 지위와 높은 자본수익률을 갖춘 우량 기업을 고르는 원칙. TCI의 초집중 포트폴리오와 닮아 있어요.',
      affiliateUrl: '',
    },
  ],
  point72: [
    {
      title: '블랙 엣지',
      originalTitle: 'Black Edge',
      author: '실라 콜하트카',
      reason: '스티브 코헨과 SAC 캐피탈, 그리고 이후 포인트72로 이어진 월가 멀티매니저 생태계를 다룬 논픽션이에요.',
      affiliateUrl: '',
    },
  ],
  'two-sigma': [
    {
      title: 'A Man for All Markets',
      originalTitle: 'A Man for All Markets',
      author: '에드워드 소프',
      reason: '수학과 확률 모델로 시장의 비효율을 공략한 퀀트 투자의 선구자 회고록이에요.',
      affiliateUrl: '',
    },
  ],
  'situational-awareness': [
    {
      title: '칩 워',
      originalTitle: 'Chip War',
      author: '크리스 밀러',
      reason: 'AI와 반도체를 둘러싼 글로벌 공급망과 지정학을 한눈에 정리한 책. AI 인프라 투자 맥락을 읽는 데 유용해요.',
      affiliateUrl: '',
    },
  ],
  'philippe-laffont': [
    {
      title: '혁신 기업의 딜레마',
      originalTitle: "The Innovator's Dilemma",
      author: '클레이튼 크리스텐슨',
      reason: '왜 거대 기술 기업도 새 플랫폼 전환기에 흔들리는지 설명하는 전략 고전. 테크 성장주 교체 흐름이 이해돼요.',
      affiliateUrl: '',
    },
  ],
  nps: [
    {
      title: '모든 주식을 소유하라',
      originalTitle: 'The Little Book of Common Sense Investing',
      author: '존 보글',
      reason: '광범위한 지수 분산 투자의 힘과 비용 절감의 중요성을 설명하는 고전. 국민연금의 분산 포트폴리오를 이해하기 좋아요.',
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

/** 호스트명으로 제휴처 종류와 버튼 문구를 반환 */
export function affiliateProvider(url) {
  let host = '';
  try {
    host = new URL(String(url || '').trim()).hostname;
  } catch {
    return { key: 'other', label: '도서 보러 가기' };
  }
  if (host === 'coupang.com' || host.endsWith('.coupang.com')) {
    return { key: 'coupang', label: '쿠팡에서 보기' };
  }
  if (host === 'kyobobook.co.kr' || host.endsWith('.kyobobook.co.kr')) {
    return { key: 'kyobobook', label: '교보문고에서 보기' };
  }
  if (host === 'yes24.com' || host.endsWith('.yes24.com')) {
    return { key: 'yes24', label: '예스24에서 보기' };
  }
  if (host === 'linkprice.com' || host.endsWith('.linkprice.com')) {
    return { key: 'linkprice', label: '도서 보러 가기' };
  }
  return { key: 'other', label: '도서 보러 가기' };
}

/** 화면에 노출할 책: affiliateUrl 이 채워져 있고 유효한 것만 */
export function visibleGuruBooks(guruId, books = GURU_BOOKS) {
  const list = (guruId && Object.prototype.hasOwnProperty.call(books, guruId) && books[guruId]) || [];
  return list.filter((b) => b && b.title && isValidAffiliateUrl(b.affiliateUrl));
}
