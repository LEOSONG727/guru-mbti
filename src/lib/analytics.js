// v8: Vercel Web Analytics 용 경로 정리 (순수 함수 — DOM·import.meta.env 사용 안 함)
//
// v10 부터 실제 경로(/guru/warren-buffett)를 쓴다. 예전 해시 링크(#/guru/...)로 들어온 첫 요청도
// 실제 경로처럼 바꿔서 보내 "인기 페이지" 집계가 페이지별로 나뉘게 한다.
// → route(템플릿)를 함께 보내 구루·종목 상세는 "/guru/[id]" 처럼 묶어서도 볼 수 있게 한다.
// 검색어 등 해시 쿼리는 보내지 않는다. 실제 URL 의 ?utm_source=x 같은 쿼리는 유지한다(유입 채널 집계용).

/** parseRoute() 결과 → 집계용 실제 경로 (예: /guru/warren-buffett) */
export function analyticsPath(route) {
  const path = String(route?.path || '/');
  if (path === '/' || path === '') return '/';
  return path.startsWith('/') ? path : `/${path}`;
}

/** parseRoute() 결과 → 묶음 집계용 라우트 템플릿 (예: /guru/[id]) */
export function analyticsRoute(route) {
  const name = route?.name || 'home';
  const params = route?.params || [];
  if (name === 'home') return '/';
  if (name === 'guru') {
    if (params[1] === 'stock' && params[2]) return '/guru/[id]/stock/[ticker]';
    if (/^\d{4}q[1-4]$/i.test(params[1] || '')) return '/guru/[id]/[quarter]';
    return params[0] ? '/guru/[id]' : '/guru';
  }
  if (name === 'stock') return params[0] ? '/stock/[ticker]' : '/stock';
  if (name === 'mbti') {
    if (!params[0]) return '/mbti';
    // v13: 공유된 유형 페이지(/mbti/FCVS)는 한데 묶어서도 본다
    return /^[MF][TC][GV][SA]$/i.test(params[0]) ? '/mbti/[type]' : `/mbti/${params[0]}`;
  }
  // v14: 공유된 닮은 구루 결과(/match/warren-buffett)도 한데 묶어서 본다
  if (name === 'match') return params[0] ? '/match/[id]' : '/match';
  // v23: 궁합 초대장·결과 주소는 묶어서 본다
  if (name === 'duo') return !params[0] ? '/duo' : params[0].includes('-') ? '/duo/[pair]' : '/duo/[type]';
  if (name === 'read') return params[0] ? '/read/[slug]' : '/read';
  if (name === 'quarters') return params[0] ? '/quarters/[quarter]' : '/quarters';
  if (name === 'vs') return params[0] ? '/vs/[pair]' : '/vs';
  if (name === 'themes') return params[0] ? '/themes/[slug]' : '/themes';
  return `/${name}`;
}

/**
 * 전송 직전 URL 정리: https://13farcade.com/?utm_source=x#/guru/a?tab=1
 *   → https://13farcade.com/guru/a?utm_source=x
 * 해시 라우트가 아니면 그대로 둔다. 파싱할 수 없는 값도 그대로 둔다.
 */
export function toAnalyticsUrl(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return url;
  }
  if (!u.hash.startsWith('#/')) return url;
  const hashPath = u.hash.slice(1).split('?')[0] || '/';
  const base = u.pathname.replace(/\/+$/, '');
  return `${u.origin}${base}${hashPath === '/' ? '/' : hashPath}${u.search}`;
}

/** <Analytics beforeSend> 미들웨어 */
export function beforeSendAnalytics(event) {
  if (!event || typeof event.url !== 'string') return event;
  return { ...event, url: toAnalyticsUrl(event.url) };
}
