// v8: "새 13F 공시, 매주 월요일 아침 요약 받기" 이메일 신청 폼 (v9: 주 1회 동기화에 맞춰 문구 수정)
// v12: 주소 끝이 #subscribe 이면 이 칸으로 바로 스크롤하고 이메일 칸에 커서를 둔다 (X 글 링크용).
//      신청할 때 첫 방문의 유입 경로(utm 등)를 함께 저장한다.
// v16: 종목(/stock/:ticker) · 관심 리스트(watchlist) 맞춤 알림 지원 (tickers 배열 + 전용 안내 문구)
// v21.1: 매주 오는 것처럼 읽히던 문구를 실제 발송(새 공시가 나온 주에만)에 맞춤 · 개인정보처리방침은 새 탭(입력한 주소가 지워지지 않게)
// v19: 구루 맞춤 제목 · 무료/발송 시점/수신 거부 안내 칩 · 미동의 시 동의 칸 강조 · 신청하면 상단 안내 줄·하단 바 숨김
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Icon } from './ui.jsx';
import { subscribeAlert, validateEmail, sanitizeAlertTickers, SUBSCRIBE_ANCHOR, isSubscribeHash } from '../lib/alerts.js';
import { supabase } from '../utils/supabase.js';
import { readAttributionInBrowser } from '../lib/attribution.js';
import { markSubscribed } from '../lib/alertCta.js';

const VALUE_CHIPS = ['무료', '새 공시가 나온 주 월요일 아침', '언제든 수신 거부'];

const TONE = {
  success: 'bg-arcade-green-soft text-arcade-green',
  duplicate: 'bg-arcade-gold text-zinc-900',
  invalid: 'bg-arcade-rose-soft text-arcade-rose',
  consent: 'bg-arcade-rose-soft text-arcade-rose',
  unavailable: 'bg-arcade-rose-soft text-arcade-rose',
};

export function AlertSignup({
  sourcePage = 'home',
  guruId = null,
  guruName = '',
  ticker = null,
  tickers = null,
  stockName = '',
  anchor = true, // 한 화면에 신청 칸이 둘일 때 #subscribe 는 하나만 갖는다
  client = supabase,
  readAttribution = readAttributionInBrowser,
}) {
  const uid = useId();
  const sectionRef = useRef(null);
  const inputRef = useRef(null);

  const cleanTickers = useMemo(() => {
    const raw = ticker ? [ticker, ...(Array.isArray(tickers) ? tickers : tickers ? [tickers] : [])] : tickers;
    return sanitizeAlertTickers(raw);
  }, [ticker, tickers]);

  // #subscribe 로 들어오면 이 칸을 화면 가운데로. 위쪽 이미지가 늦게 떠 밀릴 수 있어 잠깐 뒤 한 번 더 맞춘다.
  useEffect(() => {
    if (!anchor || typeof window === 'undefined') return undefined;
    const timers = [];
    const jump = () => {
      if (!isSubscribeHash(window.location.hash)) return;
      const go = () => {
        sectionRef.current?.scrollIntoView?.({ block: 'center' });
        try {
          inputRef.current?.focus({ preventScroll: true });
        } catch {
          inputRef.current?.focus();
        }
      };
      go();
      timers.push(setTimeout(go, 700));
    };
    jump();
    window.addEventListener('hashchange', jump);
    return () => {
      window.removeEventListener('hashchange', jump);
      timers.forEach(clearTimeout);
    };
  }, [anchor]);
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  async function onSubmit(e) {
    e.preventDefault();
    if (busy) return;
    const v = validateEmail(email);
    if (!v.ok) {
      setResult({ status: 'invalid', message: v.message });
      return;
    }
    setBusy(true);
    let attribution = null;
    try {
      attribution = readAttribution ? readAttribution() : null;
    } catch {
      attribution = null;
    }
    const r = await subscribeAlert({
      client,
      email,
      consent,
      sourcePage,
      guruId,
      tickers: cleanTickers.length > 0 ? cleanTickers : null,
      attribution,
    });
    setBusy(false);
    setResult(r);
    if (r.status === 'success') setEmail('');
    if (r.status === 'success' || r.status === 'duplicate') markSubscribed();
  }

  const primaryTicker = cleanTickers[0] || '';
  let heading = '구루들의 새 매매, 월요일 아침 메일로 받기';
  let desc = '주요 기관 40여 곳 가운데 새 13F 공시가 올라온 주에만 월요일 아침, 누가 무엇을 사고팔았는지 핵심만 정리해 보내 드려요.';

  if (sourcePage === 'guru' && guruName) {
    heading = `${guruName}의 다음 매매, 메일로 받기`;
    desc = `새 13F 공시가 올라온 주에만 월요일 아침에 보내 드려요. ${guruName}의 매매를 맨 위에, 다른 기관의 핵심 움직임을 그 아래에 정리해요.`;
  }

  if (sourcePage === 'stock') {
    if (stockName && primaryTicker) {
      heading = `${stockName}(${primaryTicker}) 거장 매매 변동 시 메일 받기`;
    } else if (primaryTicker) {
      heading = `${primaryTicker} 거장 매매 변동 시 메일 받기`;
    } else {
      heading = '관심 종목 거장 매매 변동 시 메일 받기';
    }
    desc = `새 13F 공시가 올라온 주에만 월요일 아침, ${stockName || primaryTicker || '이 종목'}의 신규 매수·비중 변동 소식을 핵심 요약과 함께 보내 드려요.`;
  } else if (sourcePage === 'watchlist') {
    heading = cleanTickers.length > 0 ? `내 관심 종목(${cleanTickers.length}개) 13F 변동 알림 받기` : '내 관심 리스트 13F 변동 알림 받기';
    desc = `새 13F 공시가 올라온 주에만 월요일 아침, ${guruName ? `${guruName} 및 ` : ''}내가 담은 관심 종목의 매수·매도 변동을 우선 요약해 보내 드려요.`;
  }

  const done = result?.status === 'success';
  const errorId = `${uid}-msg`;
  return (
    <section ref={sectionRef} id={anchor ? SUBSCRIBE_ANCHOR : undefined} className="arcade-card overflow-hidden scroll-mt-24" aria-labelledby={`${uid}-title`} data-testid="alert-signup">
      <div className="bg-arcade-ink text-white px-5 py-2.5 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 min-w-0">
          <Icon name="bell" size={15} className="text-arcade-gold shrink-0" />
          <span className="font-arcade text-[11px] text-arcade-gold">
            {sourcePage === 'stock' ? 'TICKER ALERT' : sourcePage === 'watchlist' ? 'WATCHLIST ALERT' : 'NEXT STAGE ALERT'}
          </span>
        </span>
        <span className="font-arcade text-[10px] text-zinc-300 shrink-0">FREE</span>
      </div>
      <div className="p-5 space-y-3">
        <h2 id={`${uid}-title`} className="text-[17px] md:text-[19px] font-black text-zinc-900 leading-snug break-keep">
          {heading}
        </h2>
        {cleanTickers.length > 0 && (
          <div className="flex flex-wrap gap-1.5" data-testid="alert-ticker-chips">
            {cleanTickers.map((t) => (
              <span
                key={t}
                className="inline-flex items-center px-2 py-0.5 rounded border-2 border-arcade-ink bg-arcade-gold text-zinc-900 font-stat text-[11.5px] font-black"
              >
                {t}
              </span>
            ))}
          </div>
        )}
        <p className="text-[13px] text-zinc-600 leading-relaxed break-keep">
          {desc}
        </p>
        <ul className="flex flex-wrap gap-x-3 gap-y-1" data-testid="alert-value-chips">
          {VALUE_CHIPS.map((v) => (
            <li key={v} className="inline-flex items-center gap-1 text-[12px] font-extrabold text-zinc-800">
              <Icon name="check" size={13} className="text-arcade-green" strokeWidth={3} />
              {v}
            </li>
          ))}
        </ul>
        <form onSubmit={onSubmit} noValidate className="space-y-2.5">
          <div className="flex flex-col sm:flex-row gap-2">
            <label htmlFor={`${uid}-email`} className="sr-only">이메일 주소</label>
            <input
              id={`${uid}-email`}
              ref={inputRef}
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (result && result.status !== 'success') setResult(null);
              }}
              aria-invalid={result?.status === 'invalid' ? true : undefined}
              aria-describedby={result ? errorId : undefined}
              maxLength={254}
              className="w-full min-w-0 shrink-0 sm:shrink sm:flex-1 h-11 px-3 rounded-lg border-2 border-arcade-ink bg-arcade-cream text-[14px] text-zinc-900 placeholder:text-zinc-500 focus:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
            />
            <button type="submit" disabled={busy} className="arcade-btn h-11 px-4 bg-arcade-rose text-white text-[13.5px] shrink-0 disabled:opacity-70">
              <span className="font-arcade text-[11px]">{busy ? 'WAIT' : 'GO'}</span>
              {busy ? '신청 중…' : '무료 알림 신청'}
            </button>
          </div>
          <label
            className={`flex items-start gap-2 text-[12px] text-zinc-700 leading-snug cursor-pointer rounded-md ${
              result?.status === 'consent' ? 'ring-2 ring-arcade-rose ring-offset-2 ring-offset-white' : ''
            }`}
          >
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => {
                setConsent(e.target.checked);
                if (result?.status === 'consent') setResult(null);
              }}
              className="mt-0.5 h-4 w-4 shrink-0 accent-arcade-rose"
            />
            <span className="break-keep">
              (필수) 이메일과 신청한 구루·종목을 13F 공시 알림 발송 목적으로 수신 거부 시까지 보관하는 데 동의해요.{' '}
              <a href="/privacy" target="_blank" rel="noopener" className="underline font-bold text-zinc-900">
                개인정보처리방침
              </a>
            </span>
          </label>
          <div aria-live="polite" id={errorId}>
            {result && (
              <p role={done ? 'status' : 'alert'} className={`rounded-lg border-2 border-arcade-ink px-3 py-2 text-[12.5px] font-bold break-keep ${TONE[result.status] || TONE.unavailable}`}>
                {result.message}
              </p>
            )}
          </div>
        </form>
      </div>
    </section>
  );
}
