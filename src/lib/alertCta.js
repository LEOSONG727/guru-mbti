// v19: 알림 신청을 "보이는 자리"로 — 상단 안내 줄 · 모바일 하단 고정 바 · 신청 칸 바로가기
// 순수 함수 + 브라우저 저장소 헬퍼 (저장소·document 는 주입 가능, 테스트용)
import { SUBSCRIBE_ANCHOR } from './alerts.js';
import { eulReul } from './krFormat.js';

export const SUBSCRIBED_KEY = '13farcade:alert-subscribed';
export const BAR_DISMISS_KEY = '13farcade:alert-bar-dismissed';
export const SUBSCRIBED_EVENT = 'arcade:alert-subscribed';

function browserStorage(kind) {
  try {
    if (typeof window === 'undefined') return null;
    return kind === 'session' ? window.sessionStorage : window.localStorage;
  } catch {
    return null;
  }
}

/** 이 브라우저에서 이미 신청(또는 중복 안내)을 받았는지 */
export function hasSubscribed(storage = browserStorage('local')) {
  try {
    return storage?.getItem(SUBSCRIBED_KEY) === '1';
  } catch {
    return false;
  }
}

/** 신청 완료 표시 → 상단 안내 줄·하단 바를 바로 숨긴다 */
export function markSubscribed(storage = browserStorage('local'), target = typeof window !== 'undefined' ? window : null) {
  try {
    storage?.setItem(SUBSCRIBED_KEY, '1');
  } catch {
    /* 저장소를 못 쓰면 이번 화면에서만 숨긴다 */
  }
  try {
    target?.dispatchEvent(new Event(SUBSCRIBED_EVENT));
  } catch {
    /* noop */
  }
}

/** v21.1: 수신 거부하면 신청 표시를 지워, 다시 신청할 수 있게 안내 줄·하단 바가 돌아오게 한다 */
export function clearSubscribed(storage = browserStorage('local')) {
  try {
    storage?.removeItem(SUBSCRIBED_KEY);
  } catch {
    /* noop */
  }
}

/** 하단 바를 닫았는지 (이번 방문 동안만 기억) */
export function isBarDismissed(storage = browserStorage('session')) {
  try {
    return storage?.getItem(BAR_DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissBar(storage = browserStorage('session')) {
  try {
    storage?.setItem(BAR_DISMISS_KEY, '1');
  } catch {
    /* noop */
  }
}

/** 화면의 첫 신청 칸으로 부드럽게 내려가고 이메일 칸에 커서를 둔다. 칸이 없으면 false */
export function jumpToSubscribe(doc = typeof document !== 'undefined' ? document : null) {
  const el = doc?.getElementById?.(SUBSCRIBE_ANCHOR);
  if (!el) return false;
  el.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  const input = el.querySelector?.('input[type="email"]');
  if (input) {
    try {
      input.focus({ preventScroll: true });
    } catch {
      input.focus?.();
    }
  }
  return true;
}

/** 하단 고정 바를 보여 줄지: 조금 내려 읽기 시작했고, 신청 칸이 화면에 없고, 닫지 않았고, 신청 전일 때 */
export function shouldShowStickyBar({ scrollY = 0, formVisible = false, dismissed = false, subscribed = false, minScroll = 320 } = {}) {
  return !subscribed && !dismissed && !formVisible && scrollY >= minScroll;
}

/** 페이지별 안내 문구. line: 상단 안내 줄, bar: 하단 바 한 줄 */
export function alertCtaCopy({ sourcePage = 'home', guruName = '', stockName = '', ticker = '' } = {}) {
  if (sourcePage === 'guru' && guruName) {
    return {
      line: `${guruName}의 다음 매매, 월요일 아침 메일로 받아 보세요`,
      bar: `${guruName} 새 매매 알림`,
    };
  }
  if (sourcePage === 'stock' && (stockName || ticker)) {
    const name = stockName || ticker;
    return {
      line: `구루가 ${eulReul(name)} 사고팔면 월요일 아침 메일로 알려 드려요`,
      bar: `${name} 거장 매매 알림`,
    };
  }
  return {
    line: '주요 기관 40여 곳이 사고판 종목, 월요일 아침 메일 한 통으로 받아 보세요',
    bar: '13F 새 공시 알림',
  };
}
