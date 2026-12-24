// v23 기능 이용·공유 횟수 세기 (익명 합계)
//   Vercel 무료 요금제는 utm·이벤트 집계를 보여 주지 않아 Supabase 에 날짜별 합계만 더한다.
//   보내는 값: 이벤트 이름 · 공유 경로 · 첫 방문의 utm_source/campaign. 누가 했는지 알 수 있는 값은 보내지 않는다.
//   대표 도메인에서만 센다 (미리보기 배포·로컬 점검은 제외).
import { supabase } from '../utils/supabase.js';
import { readAttributionInBrowser } from './attribution.js';
import { SITE_HOST } from './site.js';

export const EVENTS = new Set([
  'mbti_start', 'mbti_complete', 'mbti_share',
  'duo_invite', 'duo_open', 'duo_result', 'duo_share',
  'predict_open', 'predict_submit', 'predict_share', 'predict_challenge',
  'tm_open', 'tm_share', 'roast_share',
  'newyear_open', 'newyear_draw', 'newyear_share',
]);
export const CHANNELS = new Set(['kakao', 'x', 'share_sheet', 'copy_link', 'story']);
const ONCE_KEY = 'arcade.counted.v1';

const isLiveHost = (h) => h === SITE_HOST || h === `www.${SITE_HOST}`;

/** 같은 방문에서 한 번만 셀 이벤트 (화면을 여러 번 그려도 한 번) */
function firstTime(key, storage) {
  try {
    const seen = JSON.parse(storage?.getItem(ONCE_KEY) || '[]');
    if (seen.includes(key)) return false;
    storage?.setItem(ONCE_KEY, JSON.stringify([...seen, key].slice(-50)));
  } catch {
    /* 저장소를 못 쓰면 그냥 센다 */
  }
  return true;
}

export function buildEventArgs(event, { channel = null, attribution = {} } = {}) {
  if (!EVENTS.has(event)) return null;
  return {
    p_event: event,
    p_channel: CHANNELS.has(channel) ? channel : '-',
    p_source: attribution.utm_source || attribution.referrer_host || '-',
    p_campaign: attribution.utm_campaign || '-',
  };
}

/** 실패해도 화면에는 영향이 없다. @returns {boolean} 보냈는지 */
export function track(event, { channel = null, once = false, client = supabase, host = typeof window === 'undefined' ? '' : window.location.hostname, attribution = null, session = null } = {}) {
  const args = buildEventArgs(event, { channel, attribution: attribution || readAttributionInBrowser() });
  if (!args || !client || !isLiveHost(host)) return false;
  if (once) {
    let store = session;
    try {
      store = store || window.sessionStorage;
    } catch {
      store = null;
    }
    if (!firstTime(event, store)) return false;
  }
  try {
    Promise.resolve(client.rpc('arcade_count', args)).catch(() => {});
    return true;
  } catch {
    return false;
  }
}
