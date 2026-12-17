// ─────────────────────────────────────────────────────────────
// v14 닮은 구루 찾기 공유 (순수 모듈)
//
//   * 공유 주소는 결과로 나온 거장의 페이지: https://13farcade.com/match/warren-buffett
//     → 빌드 때 미리 만든 HTML 에 그 거장 전용 카드 이미지(public/og/match/<id>.png)가 들어 있다.
//   * 내가 넣은 종목은 주소에도, 공유 글에도 넣지 않는다. 겹침 % 와 거장 이름만 나간다.
//   * utm 은 mbtiShare 와 같은 규칙 (utm_campaign=guru_match, utm_content=<거장 id>)
// ─────────────────────────────────────────────────────────────
import { SITE_URL, SITE_HOST } from './site.js';
import { SHARE_MEDIUM, SHARE_SOURCES } from './mbtiShare.js';
import { matchLevelLabel } from './guruMatch.js';
import { josa } from './krFormat.js';
import { MATCH_OG_IDS } from './matchOgIds.js';

export const MATCH_CAMPAIGN = 'guru_match';
export const MATCH_HASHTAG = '13F';
export const MATCH_OG_VERSION = 1;
const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** /match, /match/warren-buffett (router 를 import 하지 않아 빌드 스크립트·테스트에서 React 없이 쓸 수 있다) */
export const matchPath = (guruId = null) => (guruId ? `/match/${encodeURIComponent(guruId)}` : '/match');

export function isMatchGuruId(id) {
  return ID_RE.test(String(id || ''));
}

/** 거장별 공유 카드 이미지 (없는 거장은 사이트 기본 이미지) */
export const hasMatchOgImage = (guruId) => MATCH_OG_IDS.includes(guruId);

export function matchOgImageUrl(guruId, { hasImage = hasMatchOgImage(guruId), siteUrl = SITE_URL } = {}) {
  return hasImage && isMatchGuruId(guruId) ? `${siteUrl}/og/match/${guruId}.png?v=${MATCH_OG_VERSION}` : `${siteUrl}/og-image.png`;
}

export function matchShareUrl(guruId, source = 'copy', siteUrl = SITE_URL) {
  if (!isMatchGuruId(guruId)) return `${siteUrl}${matchPath()}`;
  const qs = new URLSearchParams({
    utm_source: SHARE_SOURCES[source] || SHARE_SOURCES.copy,
    utm_medium: SHARE_MEDIUM,
    utm_campaign: MATCH_CAMPAIGN,
    utm_content: guruId,
  });
  return `${siteUrl}${matchPath(guruId)}?${qs.toString()}`;
}

/** 공유 글 — 거장 이름과 겹침 % 만 (내 종목은 넣지 않는다) */
export function matchShareText(guruName, score) {
  const s = Number(score);
  const pct = Number.isFinite(s) ? ` (겹침 ${Math.round(s)}% · ${matchLevelLabel(s)})` : '';
  return `내 미국주식 포트폴리오와 가장 닮은 월가 거장은 ${guruName}${pct}\n\n너는 누구랑 닮았을까? 보유 종목만 넣으면 SEC 13F로 바로 비교 #${MATCH_HASHTAG}`;
}

export function matchXIntentUrl(guruId, guruName, score, siteUrl = SITE_URL) {
  const enc = encodeURIComponent;
  return `https://x.com/intent/post?text=${enc(matchShareText(guruName, score))}&url=${enc(matchShareUrl(guruId, 'x', siteUrl))}`;
}

export const MATCH_PAGE_META = {
  path: '/match',
  title: '닮은 구루 찾기 · 내 미국주식 포트폴리오와 닮은 월가 거장은? | 13F ARCADE',
  description: '보유한 미국 주식 몇 개만 넣으면 워런 버핏·캐시 우드 등 거장들의 SEC 13F 포트폴리오와 겹치는 비중을 계산해 가장 닮은 거장을 찾아 줍니다. 입력한 종목은 저장하지 않아요.',
  index: true,
};

/** /match/<id> 공유 페이지 메타 */
export function matchGuruMeta(guru, { name = guru?.nameKr || guru?.nameEn || guru?.id, hasImage = hasMatchOgImage(guru?.id), siteUrl = SITE_URL } = {}) {
  return {
    title: `내 포트폴리오와 닮은 거장: ${name} | 닮은 구루 찾기 · 13F ARCADE`,
    description: `${name}${guru?.firmName ? `(${guru.firmName})` : ''}${josa(name, '과', '와').slice(name.length)} 포트폴리오가 겹치는 사람은? 보유 미국 주식을 넣으면 SEC 13F 기준으로 가장 닮은 월가 거장을 찾아 줍니다. 투자 권유 아님.`,
    path: matchPath(guru?.id),
    index: false, // 공유용 페이지 — 거장 페이지(/guru/<id>)가 검색 대표
    image: matchOgImageUrl(guru?.id, { hasImage, siteUrl }),
    imageAlt: `내 포트폴리오와 닮은 거장 ${name} · ${SITE_HOST}`,
  };
}
