// v10: 화면이 바뀔 때마다 <title>·설명·대표 주소(canonical)·공유 카드 문구를 그 화면에 맞게 바꾼다.
import { useEffect } from 'react';
import { routeMeta } from './seo.js';
import { SITE_URL, OG_IMAGE_URL } from './site.js';

function setMeta(attr, key, content) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function applyDocumentMeta(meta, doc = document) {
  doc.title = meta.title;
  setMeta('name', 'description', meta.description);
  setMeta('property', 'og:title', meta.title);
  setMeta('property', 'og:description', meta.description);
  setMeta('name', 'twitter:title', meta.title);
  setMeta('name', 'twitter:description', meta.description);
  setMeta('name', 'robots', meta.index ? 'index,follow' : 'noindex,follow');
  // v13: 투자 MBTI 유형 페이지는 유형 카드 이미지, 나머지는 사이트 기본 이미지
  const image = meta.image || OG_IMAGE_URL;
  setMeta('property', 'og:image', image);
  setMeta('property', 'og:image:secure_url', image);
  setMeta('name', 'twitter:image', image);
  const url = meta.path ? `${SITE_URL}${meta.path === '/' ? '/' : meta.path}` : null;
  let canonical = doc.head.querySelector('link[rel="canonical"]');
  if (url) {
    if (!canonical) {
      canonical = doc.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      doc.head.appendChild(canonical);
    }
    canonical.setAttribute('href', url);
    setMeta('property', 'og:url', url);
    setMeta('name', 'twitter:url', url);
  } else if (canonical) {
    canonical.remove();
  }
}

export function useDocumentMeta(route, data) {
  const meta = routeMeta(route, data);
  const key = `${meta.title}|${meta.description}|${meta.path}|${meta.index}|${meta.image || ''}`;
  useEffect(() => {
    // v14: 구루·종목 화면에서 데이터를 받기 전에는 미리 만든 HTML 머리말을 건드리지 않는다
    // (검색 로봇이 JS 를 돌려도 기본 제목으로 덮이지 않게)
    if (meta.pending) return;
    applyDocumentMeta(meta);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
