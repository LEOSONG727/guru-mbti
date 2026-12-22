// 서비스 대표 주소 (공유 링크 · 공유 이미지 워터마크 · OG 메타태그 기준)
// Vercel 기본 주소(*.vercel.app) 등 다른 주소로 접속해도 공유는 항상 대표 도메인으로 나간다.
export const SITE_URL = 'https://13farcade.com';
export const SITE_HOST = '13farcade.com';
export const OG_IMAGE_URL = `${SITE_URL}/og-image.png`;

// v8: 개인정보 보호책임자·광고 문의 연락처. 채우면 개인정보처리방침·서비스 소개에 자동 표시된다 (비우면 숨김).
export const CONTACT_EMAIL = '13farcade@gmail.com';
// 개인정보처리방침 시행일
export const PRIVACY_EFFECTIVE_DATE = '2026년 12월 15일';
// v21.1: 방침 변경 예고 (시행 7일 전 게시). 화면(InfoPages)과 검색용 정적 HTML(render.js)이 같은 내용을 쓴다.
// 게시가 늦어지면 effectiveOn 을 게시일 + 7일 이후로 옮긴다.
export const PRIVACY_NOTICE = {
  effectiveOn: '2026년 12월 31일',
  items: [
    '알림 신청 때 저장하는 항목에 "신청할 때 고른 종목(티커)"과 "신청한 화면(종목 상세·관심 목록)"을 더 분명히 적습니다. 고른 구루·종목의 매매를 알림 메일에 먼저 싣는 데만 씁니다.',
    '알림 메일의 발송 기록(보낸 시각, 성공 여부, 시도 횟수)을 중복 발송과 오류를 막기 위해 보관합니다. 수신 거부하면 이메일 주소와 함께 삭제합니다. 짧은 시간에 신청이 몰리는 것을 막기 위한 요청 시각 기록은 이메일 주소 없이 2일 안에 지웁니다.',
    '이용자 기기의 브라우저 저장소에는 투자성향 결과 외에 관심 종목·구루 목록, 알림 신청 여부, 안내 바를 닫았는지도 저장됩니다. 서버로 보내지 않으며 브라우저 설정에서 지울 수 있습니다.',
  ],
};
