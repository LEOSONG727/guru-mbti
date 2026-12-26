// 서비스 대표 주소 (공유 링크 · 공유 이미지 워터마크 · OG 메타태그 기준)
// Vercel 기본 주소(*.vercel.app) 등 다른 주소로 접속해도 공유는 항상 대표 도메인으로 나간다.
export const SITE_URL = 'https://13farcade.com';
export const SITE_HOST = '13farcade.com';
export const OG_IMAGE_URL = `${SITE_URL}/og-image.png`;

// v8: 개인정보 보호책임자·광고 문의 연락처. 채우면 개인정보처리방침·서비스 소개에 자동 표시된다 (비우면 숨김).
export const CONTACT_EMAIL = '13farcade@gmail.com';
// 개인정보처리방침 시행일 (첫 방침). 화면에 보이는 시행일은 privacyTimeline() 이 아래 변경 내역으로 계산한다
export const PRIVACY_FIRST_DATE = '2026-12-15';
/**
 * 방침 변경 내역. 화면(InfoPages)과 검색용 정적 HTML(render.js)이 같은 내용을 쓴다.
 * 시행 7일 전에 알린다고 약속했으므로 effectiveOn 은 postedOn + 7일 이후로 잡는다 (테스트로 확인).
 * v25: 날짜가 지나면 '변경 예고'가 스스로 '적용된 변경'으로 바뀐다 (전에는 시행 뒤에도 예고로 남았다).
 */
export const PRIVACY_NOTICES = [
  {
    postedOn: '2026-12-22',
    effectiveOn: '2026-12-31',
    items: [
      '알림 신청 때 저장하는 항목에 "신청할 때 고른 종목(티커)"과 "신청한 화면(종목 상세·관심 목록)"을 더 분명히 적습니다. 고른 구루·종목의 매매를 알림 메일에 먼저 싣는 데만 씁니다.',
      '알림 메일의 발송 기록(보낸 시각, 성공 여부, 시도 횟수)을 중복 발송과 오류를 막기 위해 보관합니다. 수신 거부하면 이메일 주소와 함께 삭제합니다. 짧은 시간에 신청이 몰리는 것을 막기 위한 요청 시각 기록은 이메일 주소 없이 2일 안에 지웁니다.',
      '이용자 기기의 브라우저 저장소에는 투자성향 결과 외에 관심 종목·구루 목록, 알림 신청 여부, 안내 바를 닫았는지도 저장됩니다. 서버로 보내지 않으며 브라우저 설정에서 지울 수 있습니다.',
    ],
  },
  {
    postedOn: '2026-12-24',
    effectiveOn: '2027-01-02',
    items: [
      '12월 24일에 시작한 13F 예측 게임의 참가 기록(고른 답, 정해진 낱말로 만든 별명, 무작위 번호, 참가 일시)을 수집 항목에 적습니다. 이름·이메일·IP 주소는 저장하지 않으며, 해당 분기가 끝난 뒤 400일이 지나면 삭제합니다.',
      '테스트 시작·공유 같은 기능 이용 횟수를 날짜별 합계로만 센다는 점과, 카카오톡 공유 버튼을 누르면 카카오의 공유 창이 열린다는 점을 적습니다.',
    ],
  },
];

// v28: 누가 어떻게 만드는지 (서비스 소개 화면·검색용 정적 HTML 공용)
export const ABOUT_OPERATOR = [
  {
    id: 'operator',
    stage: 'WHO',
    title: '누가 만드나요',
    paras: [
      '13F ARCADE는 회사가 아니라 개인이 만들고 관리하는 서비스입니다. 증권사나 자산운용사와 이어져 있지 않고, 여기에 나오는 거장·기관과 아무 관계가 없습니다.',
      '운영비는 화면의 광고와 일부 제휴 링크로 마련합니다. 광고나 제휴가 순위, 집계, 글의 내용을 바꾸는 일은 없습니다.',
    ],
  },
  {
    id: 'editorial',
    stage: 'CHECK',
    title: '글과 숫자를 확인하는 방법',
    items: [
      '[읽을거리](/read)는 SEC 13F 원문의 보유 내역과 주가 자료를 직접 집계해서 씁니다. 글마다 무엇을 세고 무엇을 뺐는지 맨 아래에 적습니다.',
      '글에 실은 표와 그래프는 집계 결과와 한 칸씩 대조하는 검사를 거칩니다.',
      '공시에 나오지 않는 사실(매도한 이유, 경영자 교체 등)은 출처를 링크로 답니다. 확인된 사실이 아니라 언론의 해석이면 해석이라고 씁니다.',
      '프로그램과 글 초안을 만들 때, 해외 뉴스를 번역하고 요약할 때 AI 도구의 도움을 받습니다. AI가 쓴 숫자도 공시 원문의 집계와 대조하고, 근거를 찾지 못한 내용은 싣지 않습니다.',
      '틀린 곳을 알려 주시면 확인해 고치고, 고친 날짜와 내용을 글 아래에 남깁니다.',
    ],
  },
];

const krDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${y}년 ${m}월 ${d}일`;
};

/** 오늘 기준 방침 상태. @returns {{ effectiveDate: '2026년 12월 15일', notices: [{ title, items, upcoming }] }} 새 변경이 위 */
export function privacyTimeline(now = new Date()) {
  const today = new Date(now.getTime() + 9 * 3600000).toISOString().slice(0, 10); // 한국 날짜
  const active = PRIVACY_NOTICES.filter((n) => n.effectiveOn <= today);
  return {
    effectiveDate: krDate(active.map((n) => n.effectiveOn).sort().pop() || PRIVACY_FIRST_DATE),
    notices: [...PRIVACY_NOTICES]
      .sort((a, b) => b.effectiveOn.localeCompare(a.effectiveOn))
      .map((n) => {
        const upcoming = n.effectiveOn > today;
        return { upcoming, items: n.items, title: upcoming ? `변경 예고: ${krDate(n.effectiveOn)}부터` : `${krDate(n.effectiveOn)}부터 적용된 변경` };
      }),
  };
}

// v23: 게임 기능과 함께 추가된 항목 (화면·검색용 정적 HTML 공용)
export const PRIVACY_GAMES = {
  predict: '이용자가 고른 답, 정해진 낱말로 만든 별명, 브라우저가 만든 무작위 번호, 참가 일시만 저장합니다. 이름·이메일·IP 주소는 저장하지 않으며, 순위표에는 별명과 점수만 보입니다. 참가 기록은 해당 분기가 끝난 뒤 400일이 지나면 삭제합니다.',
  counts: '테스트 시작, 공유 버튼 누름 같은 이용 횟수를 날짜별 합계로만 셉니다. 공유한 경로와 처음 들어온 링크의 utm_source·utm_campaign(없으면 이전 사이트 도메인)별로 더하며, 누가 이용했는지 구분하는 값은 저장하지 않습니다.',
  kakao: '카카오톡 공유 버튼을 누르면 (주)카카오의 공유 창이 열리고, 그 과정에는 카카오의 개인정보처리방침이 적용됩니다.',
};
