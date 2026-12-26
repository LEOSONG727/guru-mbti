// ─────────────────────────────────────────────────────────────
// v28 읽을거리: 글 안의 표시를 풀고, 다음에 읽을 글을 고른다 (순수 함수, 화면·검색용 HTML 공용)
// ─────────────────────────────────────────────────────────────
import { ARTICLES } from '../data/articles/index.js';

const MARK = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

/** '버핏은 **9%**, [공시](/guide)' → [{ text }, { bold }, { text }, { label, href }] */
export function parseInline(source) {
  const out = [];
  let last = 0;
  for (const m of String(source).matchAll(MARK)) {
    if (m.index > last) out.push({ text: source.slice(last, m.index) });
    out.push(m[1] ? { bold: m[1] } : { label: m[2], href: m[3] });
    last = m.index + m[0].length;
  }
  if (last < source.length) out.push({ text: source.slice(last) });
  return out;
}

export const isExternal = (href) => /^https?:\/\//.test(href);

export function articleDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${y}년 ${m}월 ${d}일`;
}

/** 다음에 읽을 글: 같은 갈래를 먼저, 모자라면 목록 순서대로 */
export function nextArticles(slug, limit = 3) {
  const cur = ARTICLES.find((a) => a.slug === slug);
  const rest = ARTICLES.filter((a) => a.slug !== slug);
  return [...rest.filter((a) => a.tag === cur?.tag), ...rest.filter((a) => a.tag !== cur?.tag)].slice(0, limit);
}

export const ARTICLE_BYLINE = '13F ARCADE 운영자';
/** 글 아래 안내 (화면·검색용 HTML 공용) */
export const ARTICLE_NOTE = '이 글은 공개된 공시를 설명하는 글이며, 특정 종목을 사거나 팔라고 권하지 않습니다. 숫자는 SEC 13F 원문과 주가 자료를 집계해 대조했고, 초안을 쓸 때 AI 도구의 도움을 받았습니다.';
