// ─────────────────────────────────────────────────────────────
// v17: 통합 공유 유틸 (UTM 통일 빌더 · 네이티브 공유 · X 공유 · 클립보드 복사)
// ─────────────────────────────────────────────────────────────
import { SITE_URL } from './site.js';

/**
 * 대표 도메인 기준 UTM 파라미터가 통일된 공유 URL을 생성한다.
 * @param {string} path 예: '/quiz', '/vs/warren-buffett-vs-cathie-wood', 'themes/m7'
 * @param {{ source?: string, medium?: string, campaign?: string, content?: string }} opts
 */
export function buildShareUrl(path = '/', { source = '', medium = 'share', campaign = '', content = '' } = {}) {
  const raw = String(path || '/').trim();
  const normalized = raw.startsWith('http://') || raw.startsWith('https://')
    ? raw
    : `${SITE_URL}${raw.startsWith('/') ? raw : `/${raw}`}`;

  let url;
  try {
    url = new URL(normalized);
  } catch {
    url = new URL(`${SITE_URL}/`);
  }

  const params = [
    ['utm_source', source],
    ['utm_medium', medium],
    ['utm_campaign', campaign],
    ['utm_content', content],
  ];
  for (const [key, value] of params) {
    const v = String(value || '').trim();
    if (v) url.searchParams.set(key, v);
  }
  return url.toString();
}

/**
 * 모바일/카카오톡 등 OS 네이티브 공유 시트 호출.
 * 미지원 또는 사용자 취소·실패 시 false 를 반환한다.
 * @returns {Promise<boolean>}
 */
export async function shareNative({ title = '', text = '', url = '' } = {}) {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return false;
  }
  const payload = {};
  if (title) payload.title = title;
  if (text) payload.text = text;
  if (url) payload.url = url;
  try {
    await navigator.share(payload);
    return true;
  } catch {
    return false;
  }
}

/**
 * X(트위터) 공유 인텐트 URL을 만들고 새 창으로 연다.
 * @returns {string} 생성된 인텐트 URL
 */
export function openXShare({ text = '', url = '' } = {}) {
  const qs = new URLSearchParams();
  if (text) qs.set('text', text);
  if (url) qs.set('url', url);
  const intentUrl = `https://x.com/intent/post?${qs.toString()}`;
  if (typeof window !== 'undefined' && typeof window.open === 'function') {
    window.open(intentUrl, '_blank', 'noopener,noreferrer');
  }
  return intentUrl;
}

/**
 * 텍스트 또는 링크를 클립보드에 복사한다.
 * @returns {Promise<boolean>}
 */
export async function copyShareText(text) {
  if (!text) return false;
  if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
    return false;
  }
  try {
    await navigator.clipboard.writeText(String(text));
    return true;
  } catch {
    return false;
  }
}
