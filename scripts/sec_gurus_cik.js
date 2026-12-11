// ─────────────────────────────────────────────────────────────
// SEC 13F 수집 대상 구루·기관 목록 (CIK 10자리)
//
// secNameIncludes: SEC submissions 응답의 실제 `name` 에 반드시 포함돼야 하는 키워드.
//   sync 시 (dry_run 포함) 자동 검증하며, 불일치가 하나라도 있으면 DB 쓰기 전에 중단한다.
// 아래 33개 CIK 는 2026-12-11 SEC submissions API 의 name 으로 직접 확인했다.
// category: 'guru'(개인 운용역 중심) | 'institution'(연기금 등, 구루 컨센서스 집계에서 제외)
// ─────────────────────────────────────────────────────────────

export const SEC_GURUS = [
  // ── 한국 투자자 관심 1순위 ──
  { id: 'warren-buffett', cik: '0001067983', secNameIncludes: ['BERKSHIRE HATHAWAY'], nameEn: 'Warren Buffett', nameKr: '워런 버핏', firm: 'Berkshire Hathaway', category: 'guru',
    description: '가치투자의 전설. 경제적 해자를 가진 우량 기업을 적정 가격에 사서 오래 보유하는 집중 투자로 유명합니다.' },
  { id: 'nps', cik: '0001608046', secNameIncludes: ['NATIONAL PENSION SERVICE'], nameEn: 'National Pension Service', nameKr: '국민연금', firm: '국민연금공단 (NPS)', category: 'institution',
    description: '대한민국 국민연금공단의 미국 상장주식 직접 운용분입니다. 지수에 가까운 분산 포트폴리오로 서학개미 포트폴리오와 비교하기 좋은 기준점입니다.' },
  { id: 'cathie-wood', cik: '0001697748', secNameIncludes: ['ARK INVESTMENT'], nameEn: 'Cathie Wood', nameKr: '캐시 우드', firm: 'ARK Investment Management', category: 'guru',
    description: 'AI·로보틱스·유전체·블록체인 등 파괴적 혁신 기업에 장기 투자하는 성장주 투자자입니다.' },
  { id: 'michael-burry', cik: '0001649339', secNameIncludes: ['SCION ASSET'], nameEn: 'Michael Burry', nameKr: '마이클 버리', firm: 'Scion Asset Management', category: 'guru',
    description: '영화 〈빅쇼트〉의 실존 인물. 역발상 가치투자와 풋옵션을 활용한 하락 베팅으로 유명합니다.' },
  { id: 'stanley-druckenmiller', cik: '0001536411', secNameIncludes: ['DUQUESNE FAMILY OFFICE'], nameEn: 'Stanley Druckenmiller', nameKr: '스탠리 드러켄밀러', firm: 'Duquesne Family Office', category: 'guru',
    description: '조지 소로스와 함께 일한 매크로 트레이더. 거시 흐름을 읽고 확신이 서면 크게 베팅합니다.' },
  { id: 'bill-ackman', cik: '0001336528', secNameIncludes: ['PERSHING SQUARE'], nameEn: 'Bill Ackman', nameKr: '빌 애크먼', firm: 'Pershing Square Capital Management', category: 'guru',
    description: '소수 우량 기업에 집중 투자하고 경영 개선을 요구하는 행동주의 투자자입니다.' },
  { id: 'ray-dalio', cik: '0001350694', secNameIncludes: ['BRIDGEWATER'], nameEn: 'Ray Dalio', nameKr: '레이 달리오', firm: 'Bridgewater Associates', category: 'guru',
    description: '세계 최대 헤지펀드 브리지워터 창업자. 올웨더·리스크 패리티 등 거시 자산배분 전략으로 유명합니다.' },

  // ── 가치·집중 투자 ──
  { id: 'li-lu', cik: '0001709323', secNameIncludes: ['HIMALAYA CAPITAL'], nameEn: 'Li Lu', nameKr: '리 루', firm: 'Himalaya Capital Management', category: 'guru',
    description: '찰리 멍거가 자산 운용을 맡긴 가치투자자. 소수 종목 초집중 장기 투자로 유명합니다.' },
  { id: 'terry-smith', cik: '0001569205', secNameIncludes: ['FUNDSMITH'], nameEn: 'Terry Smith', nameKr: '테리 스미스', firm: 'Fundsmith', category: 'guru',
    description: '"좋은 기업을, 비싸지 않게 사서, 아무것도 하지 마라"는 원칙의 영국 퀄리티 투자자입니다.' },
  { id: 'mohnish-pabrai', cik: '0001549575', secNameIncludes: ['DALAL STREET'], nameEn: 'Mohnish Pabrai', nameKr: '모니시 파브라이', firm: 'Dalal Street (Pabrai Funds)', category: 'guru',
    description: '버핏 방식을 충실히 따르는 집중 가치투자자. 손실은 작고 이익은 큰 비대칭 베팅을 추구합니다.' },
  { id: 'chuck-akre', cik: '0001112520', secNameIncludes: ['AKRE CAPITAL'], nameEn: 'Chuck Akre', nameKr: '척 아크레', firm: 'Akre Capital Management', category: 'guru',
    description: '자본수익률이 높고 재투자 기회가 큰 "복리 기계" 기업을 오래 보유하는 집중 투자자입니다.' },
  { id: 'seth-klarman', cik: '0001061768', secNameIncludes: ['BAUPOST'], nameEn: 'Seth Klarman', nameKr: '세스 클라만', firm: 'Baupost Group', category: 'guru',
    description: '《안전마진》의 저자. 소외된 자산을 싸게 사고 현금 비중을 넉넉히 두는 보수적 가치투자자입니다.' },
  { id: 'howard-marks', cik: '0000949509', secNameIncludes: ['OAKTREE'], nameEn: 'Howard Marks', nameKr: '하워드 막스', firm: 'Oaktree Capital Management', category: 'guru',
    description: '부실채권·신용 투자의 대가이자 "메모"로 유명한 시장 사이클 투자자입니다.' },
  { id: 'prem-watsa', cik: '0000915191', secNameIncludes: ['FAIRFAX FINANCIAL'], nameEn: 'Prem Watsa', nameKr: '프렘 왓사', firm: 'Fairfax Financial Holdings', category: 'guru',
    description: '"캐나다의 버핏". 보험 자금을 장기 가치투자로 운용합니다.' },
  { id: 'tom-gayner', cik: '0001096343', secNameIncludes: ['MARKEL'], nameEn: 'Tom Gayner', nameKr: '톰 게이너', firm: 'Markel Group', category: 'guru',
    description: '"작은 버크셔"로 불리는 마켈의 투자 책임자. 우량 기업 장기 보유 전략을 씁니다.' },
  { id: 'glenn-greenberg', cik: '0001553733', secNameIncludes: ['BRAVE WARRIOR'], nameEn: 'Glenn Greenberg', nameKr: '글렌 그린버그', firm: 'Brave Warrior Advisors', category: 'guru',
    description: '10개 안팎의 종목에 집중하는 가치투자자입니다.' },
  { id: 'thomas-russo', cik: '0000860643', secNameIncludes: ['GARDNER RUSSO'], nameEn: 'Thomas Russo', nameKr: '토머스 루소', firm: 'Gardner Russo & Quinn', category: 'guru',
    description: '글로벌 소비재 브랜드 기업을 수십 년 단위로 보유하는 장기 가치투자자입니다.' },
  { id: 'donald-yacktman', cik: '0000905567', secNameIncludes: ['YACKTMAN'], nameEn: 'Donald Yacktman', nameKr: '도널드 잭트먼', firm: 'Yacktman Asset Management', category: 'guru',
    description: '방어적인 우량 소비재 기업을 저평가 구간에서 매수하는 가치투자자입니다.' },
  { id: 'joel-greenblatt', cik: '0001510387', secNameIncludes: ['GOTHAM ASSET'], nameEn: 'Joel Greenblatt', nameKr: '조엘 그린블랫', firm: 'Gotham Asset Management', category: 'guru',
    description: '"마법공식"(자본수익률 높고 싼 기업)으로 유명한 계량 가치투자자입니다.' },

  // ── 행동주의 · 이벤트 ──
  { id: 'christopher-hohn', cik: '0001647251', secNameIncludes: ['TCI FUND'], nameEn: 'Christopher Hohn', nameKr: '크리스토퍼 혼', firm: 'TCI Fund Management', category: 'guru',
    description: '소수 독점적 기업에 대규모로 집중하는 영국 행동주의 투자자입니다.' },
  { id: 'nelson-peltz', cik: '0001345471', secNameIncludes: ['TRIAN FUND'], nameEn: 'Nelson Peltz', nameKr: '넬슨 펠츠', firm: 'Trian Fund Management', category: 'guru',
    description: '대형 소비재·산업재 기업 이사회에 들어가 경영 개선을 이끄는 행동주의 투자자입니다.' },
  { id: 'daniel-loeb', cik: '0001040273', secNameIncludes: ['THIRD POINT'], nameEn: 'Daniel Loeb', nameKr: '대니얼 로브', firm: 'Third Point', category: 'guru',
    description: '날카로운 주주 서한으로 유명한 이벤트 드리븐·행동주의 투자자입니다.' },
  { id: 'carl-icahn', cik: '0000921669', secNameIncludes: ['ICAHN CARL'], nameEn: 'Carl Icahn', nameKr: '칼 아이칸', firm: 'Icahn Capital', category: 'guru',
    description: '월가의 대표적 기업 사냥꾼. 지분을 대량 매집해 경영진에 변화를 요구합니다.' },
  { id: 'paul-singer', cik: '0001791786', secNameIncludes: ['ELLIOTT INVESTMENT'], nameEn: 'Paul Singer', nameKr: '폴 싱어', firm: 'Elliott Investment Management', category: 'guru',
    description: '세계 최대 행동주의 헤지펀드 엘리엇의 창업자입니다.' },

  // ── 성장 · 테크 ──
  { id: 'chase-coleman', cik: '0001167483', secNameIncludes: ['TIGER GLOBAL'], nameEn: 'Chase Coleman', nameKr: '체이스 콜먼', firm: 'Tiger Global Management', category: 'guru',
    description: '글로벌 인터넷·소프트웨어 성장주에 투자하는 "타이거 컵스" 출신 투자자입니다.' },
  { id: 'stephen-mandel', cik: '0001061165', secNameIncludes: ['LONE PINE'], nameEn: 'Stephen Mandel', nameKr: '스티븐 맨델', firm: 'Lone Pine Capital', category: 'guru',
    description: '성장성과 경쟁우위를 갖춘 대형 성장주 중심의 롱숏 투자자입니다.' },
  { id: 'philippe-laffont', cik: '0001135730', secNameIncludes: ['COATUE'], nameEn: 'Philippe Laffont', nameKr: '필리프 라퐁', firm: 'Coatue Management', category: 'guru',
    description: '테크·AI 성장주에 집중하는 타이거 컵스 출신 헤지펀드 매니저입니다.' },
  { id: 'andreas-halvorsen', cik: '0001103804', secNameIncludes: ['VIKING GLOBAL'], nameEn: 'Andreas Halvorsen', nameKr: '안드레아스 할보르센', firm: 'Viking Global Investors', category: 'guru',
    description: '기업 펀더멘털 리서치 기반의 글로벌 롱숏 투자자입니다.' },
  { id: 'brad-gerstner', cik: '0001541617', secNameIncludes: ['ALTIMETER'], nameEn: 'Brad Gerstner', nameKr: '브래드 거스트너', firm: 'Altimeter Capital', category: 'guru',
    description: '클라우드·AI·플랫폼 기업에 집중하는 테크 성장 투자자입니다.' },
  { id: 'ken-fisher', cik: '0000850529', secNameIncludes: ['FISHER ASSET'], nameEn: 'Ken Fisher', nameKr: '켄 피셔', firm: 'Fisher Asset Management', category: 'guru',
    description: '필립 피셔의 아들. 대형 성장주 중심의 글로벌 분산 포트폴리오를 운용합니다.' },

  // ── 매크로 ──
  { id: 'george-soros', cik: '0001029160', secNameIncludes: ['SOROS FUND'], nameEn: 'George Soros', nameKr: '조지 소로스', firm: 'Soros Fund Management', category: 'guru',
    description: '"영란은행을 무너뜨린 사나이". 재귀성 이론에 기반한 매크로 투자자입니다.' },
  { id: 'david-tepper', cik: '0001656456', secNameIncludes: ['APPALOOSA'], nameEn: 'David Tepper', nameKr: '데이비드 테퍼', firm: 'Appaloosa', category: 'guru',
    description: '위기 국면의 부실자산·주식을 과감하게 사들이는 역발상 매크로 투자자입니다.' },
  { id: 'bill-gates', cik: '0001166559', secNameIncludes: ['GATES FOUNDATION'], nameEn: 'Bill Gates', nameKr: '빌 게이츠 재단', firm: 'Gates Foundation Trust', category: 'institution',
    description: '빌 & 멀린다 게이츠 재단 신탁의 미국 주식 보유분입니다.' },
];

export function getSecGuru(id) {
  return SEC_GURUS.find((g) => g.id === id) || null;
}

/** SEC 의 실제 기관명이 기대 키워드를 모두 포함하는지 검사 */
export function verifySecName(actualName, expectedIncludes) {
  const norm = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const actual = norm(actualName);
  const missing = (expectedIncludes || []).filter((kw) => !actual.includes(norm(kw)));
  return { ok: missing.length === 0 && actual.length > 0, actual: actualName, missing };
}
