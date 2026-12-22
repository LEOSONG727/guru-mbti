// v19: 알림 신청을 "보이는 자리"로
//  - AlertCtaStrip: 구루·종목·홈 첫 화면 안에 넣는 한 줄 안내 + "알림 받기" 버튼 (누르면 신청 칸으로 이동)
//  - AlertStickyBar: 모바일에서 조금 내려 읽기 시작하면 하단에 뜨는 작은 바 (신청 칸이 보이면·닫으면·신청하면 숨김)
// 신청 칸이 페이지 맨 아래에만 있어서, 대부분의 방문자가 칸을 보지 못하고 나가던 문제를 줄인다.
import React, { useEffect, useState } from 'react';
import { Icon } from './ui.jsx';
import {
  SUBSCRIBED_EVENT,
  alertCtaCopy,
  dismissBar,
  hasSubscribed,
  isBarDismissed,
  jumpToSubscribe,
  shouldShowStickyBar,
} from '../lib/alertCta.js';

function useSubscribed() {
  const [subscribed, setSubscribed] = useState(() => hasSubscribed());
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const on = () => setSubscribed(true);
    window.addEventListener(SUBSCRIBED_EVENT, on);
    return () => window.removeEventListener(SUBSCRIBED_EVENT, on);
  }, []);
  return subscribed;
}

export function AlertCtaStrip({ sourcePage = 'home', guruName = '', stockName = '', ticker = '', className = '' }) {
  const subscribed = useSubscribed();
  if (subscribed) return null;
  const copy = alertCtaCopy({ sourcePage, guruName, stockName, ticker });
  return (
    <div
      className={`rounded-lg border-2 border-arcade-ink bg-arcade-gold/60 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 ${className}`}
      data-testid="alert-cta-strip"
    >
      <div className="flex items-start gap-2 min-w-0 flex-1">
        <Icon name="bell" size={16} className="text-zinc-900 shrink-0 mt-0.5" />
        <p className="text-[13px] font-extrabold text-zinc-900 leading-snug break-keep">
          {copy.line}
          <span className="block text-[11.5px] font-semibold text-zinc-700">무료 · 새 공시가 나온 주에만 · 언제든 수신 거부</span>
        </p>
      </div>
      <button
        type="button"
        onClick={() => jumpToSubscribe()}
        className="arcade-btn h-9 px-3.5 bg-arcade-rose text-white text-[13px] shrink-0 self-start sm:self-auto"
      >
        <Icon name="mail" size={14} /> 알림 받기
      </button>
    </div>
  );
}

// 신청 칸이나 첫 화면 안내 줄이 화면에 보이면 하단 바는 겹쳐 띄우지 않는다
function signupOnScreen() {
  if (typeof document === 'undefined') return false;
  const vh = window.innerHeight || 0;
  return [...document.querySelectorAll('[data-testid="alert-signup"], [data-testid="alert-cta-strip"]')].some((el) => {
    const r = el.getBoundingClientRect();
    return r.top < vh && r.bottom > 0;
  });
}

export function AlertStickyBar({ sourcePage = 'home', guruName = '', stockName = '', ticker = '' }) {
  const subscribed = useSubscribed();
  const [dismissed, setDismissed] = useState(() => isBarDismissed());
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || subscribed || dismissed) return undefined;
    let raf = 0;
    const update = () => {
      raf = 0;
      setShow(shouldShowStickyBar({ scrollY: window.scrollY || 0, formVisible: signupOnScreen(), dismissed, subscribed }));
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [subscribed, dismissed]);

  if (subscribed || dismissed || !show) return null;
  const copy = alertCtaCopy({ sourcePage, guruName, stockName, ticker });
  return (
    <div
      className="md:hidden fixed inset-x-3 z-30 arcade-card bg-arcade-ink text-white px-3 py-2.5 flex items-center gap-2.5"
      style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)' }}
      role="region"
      aria-label="알림 신청 바로가기"
      data-testid="alert-sticky-bar"
    >
      <Icon name="bell" size={16} className="text-arcade-gold shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-black leading-tight truncate">{copy.bar}</div>
        <div className="text-[11px] font-semibold text-zinc-300 leading-tight">무료 · 새 공시가 나온 주 월요일 메일</div>
      </div>
      <button
        type="button"
        onClick={() => {
          jumpToSubscribe();
          setShow(false);
        }}
        className="arcade-btn h-9 px-3 bg-arcade-rose text-white text-[13px] shrink-0"
      >
        받기
      </button>
      <button
        type="button"
        onClick={() => {
          dismissBar();
          setDismissed(true);
        }}
        className="h-9 w-8 grid place-items-center text-zinc-300 hover:text-white shrink-0"
        aria-label="알림 바 닫기"
      >
        <Icon name="x" size={16} />
      </button>
    </div>
  );
}
