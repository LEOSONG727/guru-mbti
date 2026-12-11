// 해시 기반 초경량 라우터 (딥링크·뒤로가기 지원, 서버 설정 불필요)
//   #/                → home (히어로 검색 · 인기 종목 · 구루 도감)
//   #/consensus       → 컨센서스 전체 (동시 매수/매도/의견 대립 · 국민연금 비교)
//   #/guru/:id/stock/:ticker → 구루 × 종목 분기별 히스토리
//   #/search?q=NVDA   → 종목 역검색
//   #/stock/NVDA      → 종목 상세(보유 구루)
//   #/gurus           → 구루 목록
//   #/guru/:id        → 구루 상세 포트폴리오
//   #/mbti, #/mbti/test, #/mbti/result, #/mbti/auth, #/mbti/report
//   #/styles, #/about, #/feed
import { useEffect, useState } from 'react';

export function parseHash(hash) {
  const raw = String(hash || '').replace(/^#/, '') || '/';
  const [pathPart, queryPart = ''] = raw.split('?');
  const segments = pathPart.split('/').filter(Boolean).map(decodeURIComponent);
  const query = Object.fromEntries(new URLSearchParams(queryPart));
  const [head = 'home', ...rest] = segments;
  return { name: head, params: rest, query, path: pathPart || '/' };
}

export function buildHash(name, params = [], query = null) {
  const path = ['', name, ...params.map((p) => encodeURIComponent(p))].join('/');
  const qs = query ? new URLSearchParams(Object.entries(query).filter(([, v]) => v !== '' && v != null)).toString() : '';
  return `#${path}${qs ? `?${qs}` : ''}`;
}

export function navigate(name, params = [], query = null, { replace = false } = {}) {
  const next = buildHash(name, params, query);
  if (replace) {
    window.history.replaceState(null, '', next);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else if (window.location.hash !== next) {
    window.location.hash = next;
  }
}

export function useHashRoute() {
  const [route, setRoute] = useState(() => parseHash(window.location.hash));
  useEffect(() => {
    let lastPath = parseHash(window.location.hash).path;
    const onChange = () => {
      const next = parseHash(window.location.hash);
      if (next.path !== lastPath) window.scrollTo({ top: 0 }); // 쿼리만 바뀌면(검색 입력) 스크롤 유지
      lastPath = next.path;
      setRoute(next);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
