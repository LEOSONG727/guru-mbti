// v10: 화면이 바뀔 때마다 <title>·설명·대표 주소(canonical)·공유 카드 문구를 그 화면에 맞게 바꾼다.
import { useEffect } from 'react';
import { robotsContent, routeMeta } from './seo.js';
import { adsAllowed, isSearchable } from './indexing.js';
import { ensureAdsenseScript } from './ads.js';
import { SITE_URL, OG_IMAGE_URL } from './site.js';

/** 처음 받은 HTML 의 대표 주소와 공유 이미지 */
function readFirstPage() {
  if (typeof document === 'undefined') return {};
  const url = document.head.querySelector('link[rel="canonical"]')?.getAttribute('href') || '';
  const image = document.head.querySelector('meta[property="og:image"]')?.getAttribute('content') || null;
  return { path: url.startsWith(SITE_URL) ? url.slice(SITE_URL.length) || '/' : null, image };
}
const firstPage = readFirstPage();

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
  setMeta('name', 'robots', robotsContent(isSearchable(meta)));
  // v13: 투자 MBTI 유형 페이지는 유형 카드 이미지, 나머지는 사이트 기본 이미지
  // v27: 처음 연 페이지에는 배포 때 그 페이지 숫자로 그린 카드가 이미 들어 있다 → 덮어쓰지 않는다
  const image = meta.image || (meta.path && meta.path === firstPage.path && firstPage.image) || OG_IMAGE_URL;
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
    if (adsAllowed(meta)) ensureAdsenseScript(); // v30: 광고 코드가 없는 화면에서 본문 페이지로 넘어온 경우
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
