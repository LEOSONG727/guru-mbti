// 경로 기반 라우터 (v10: 구글이 페이지마다 따로 색인할 수 있게 해시(#/) 대신 실제 주소를 쓴다)
//   /                     → home (히어로 검색 · 인기 종목 · 구루 도감)
//   /consensus            → 컨센서스 전체 (동시 매수/매도/의견 대립 · 국민연금 비교)
//   /guru/:id/stock/:ticker → 구루 × 종목 분기별 히스토리
//   /guru/:id/2026q2      → 지난 분기 기록 (v27), /quarters, /quarters/2026q2
//   /read, /read/<slug>  → 읽을거리 (v28)
//   /search?q=NVDA        → 종목 역검색
//   /stock/NVDA           → 종목 상세(보유 구루)
//   /gurus                → 구루 목록
//   /guru/:id             → 구루 상세 포트폴리오
//   /mbti, /mbti/test, /mbti/result, /mbti/auth, /mbti/report
//   /match                → 내 종목으로 닮은 구루 찾기, /match/:id → 공유된 결과
//   /styles, /about, /feed, /guide, /privacy, /unsubscribe?t=
//
// 예전 해시 주소(#/guru/warren-buffett)로 들어오면 같은 실제 주소로 바꿔 준다 (공유된 옛 링크 유지).
// 단, 로그인 콜백(#access_token=...)처럼 '#/' 로 시작하지 않는 해시는 건드리지 않는다.
import { useEffect, useState } from 'react';

const ROUTE_EVENT = 'arcade:routechange';

function splitSegments(pathPart) {
  return String(pathPart || '')
    .split('/')
    .filter(Boolean)
    .map((s) => {
      try {
        return decodeURIComponent(s);
      } catch {
        return s;
      }
    });
}

/** 경로 + 쿼리 → { name, params, query, path } */
export function parseRoute(pathname = '/', search = '') {
  const segments = splitSegments(pathname);
  const query = Object.fromEntries(new URLSearchParams(String(search || '').replace(/^\?/, '')));
  const [head = 'home', ...rest] = segments;
  const path = segments.length ? `/${segments.map((s) => encodeURIComponent(s)).join('/')}` : '/';
  return { name: head, params: rest, query, path };
}

/** 옛 해시 주소 해석 (#/guru/a?tab=1) — 옛 링크 변환·테스트용 */
export function parseHash(hash) {
  const raw = String(hash || '').replace(/^#/, '') || '/';
  const [pathPart, queryPart = ''] = raw.split('?');
  return parseRoute(pathPart, queryPart);
}

/** '#/guru/a?x=1' → '/guru/a?x=1'. 해시 라우트가 아니면 null (로그인 콜백 해시 등) */
export function legacyHashToPath(hash) {
  const h = String(hash || '');
  if (!h.startsWith('#/')) return null;
  const r = parseHash(h);
  const qs = new URLSearchParams(r.query).toString();
  return `${r.path}${qs ? `?${qs}` : ''}`;
}

/** ('guru', ['warren-buffett']) → '/guru/warren-buffett' */
export function buildPath(name, params = [], query = null) {
  const segs = name && name !== 'home' ? [name, ...params] : [];
  const path = `/${segs.map((p) => encodeURIComponent(p)).join('/')}`;
  const qs = query ? new URLSearchParams(Object.entries(query).filter(([, v]) => v !== '' && v != null)).toString() : '';
  return `${path}${qs ? `?${qs}` : ''}`;
}

function currentRoute() {
  return parseRoute(window.location.pathname, window.location.search);
}

function goTo(url, { replace = false } = {}) {
  const cur = `${window.location.pathname}${window.location.search}`;
  if (replace) window.history.replaceState(null, '', url);
  else if (cur !== url) window.history.pushState(null, '', url);
  else return;
  window.dispatchEvent(new Event(ROUTE_EVENT));
}

export function navigate(name, params = [], query = null, opts = {}) {
  goTo(buildPath(name, params, query), opts);
}

/** 같은 사이트 안 링크(<a href="/guru/x">)를 새로고침 없이 처리할지 */
export function isInternalNavClick(event, anchor, origin) {
  if (!anchor || event.defaultPrevented || event.button !== 0) return false;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  if (anchor.target && anchor.target !== '_self') return false;
  if (anchor.hasAttribute('download')) return false;
  const href = anchor.getAttribute('href') || '';
  if (!href.startsWith('/') || href.startsWith('//')) return false;
  try {
    return new URL(anchor.href, origin).origin === origin;
  } catch {
    return false;
  }
}

export function useRoute() {
  const [route, setRoute] = useState(() => {
    const legacy = legacyHashToPath(window.location.hash);
    if (legacy) window.history.replaceState(null, '', legacy);
    return currentRoute();
  });
  useEffect(() => {
    let lastPath = currentRoute().path;
    const onChange = () => {
      const legacy = legacyHashToPath(window.location.hash);
      if (legacy) window.history.replaceState(null, '', legacy);
      const next = currentRoute();
      if (next.path !== lastPath) window.scrollTo({ top: 0 }); // 쿼리만 바뀌면(검색 입력) 스크롤 유지
      lastPath = next.path;
      setRoute(next);
    };
    const onClick = (e) => {
      const a = e.target?.closest?.('a[href]');
      if (!isInternalNavClick(e, a, window.location.origin)) return;
      e.preventDefault();
      const u = new URL(a.href, window.location.origin);
      goTo(`${u.pathname}${u.search}`);
    };
    window.addEventListener('popstate', onChange);
    window.addEventListener('hashchange', onChange);
    window.addEventListener(ROUTE_EVENT, onChange);
    document.addEventListener('click', onClick);
    return () => {
      window.removeEventListener('popstate', onChange);
      window.removeEventListener('hashchange', onChange);
      window.removeEventListener(ROUTE_EVENT, onChange);
      document.removeEventListener('click', onClick);
    };
  }, []);
  return route;
}
