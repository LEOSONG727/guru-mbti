// v11: 광고 자리. src/lib/ads.js 의 AD_CONFIG 가 비어 있으면 PROMO_CONFIG 의 X 계정 홍보 배너를,
// 그것도 비어 있으면 아무것도 그리지 않는다.
// SPA 라서 페이지를 옮길 때마다 광고 요소를 새로 만들고 스크립트를 다시 불러 광고를 채운다.
import React, { useEffect, useRef } from 'react';
import { AD_CONFIG, ADFIT_SCRIPT_SRC, ADSENSE_SCRIPT_BASE, PROMO_CONFIG, pickAd, pickPromo } from '../lib/ads.js';

function ensureAdsenseScript(client) {
  if (typeof document === 'undefined') return;
  // index.html 머리에 애드센스 코드가 이미 있으면 다시 불러오지 않는다 (자동 광고용)
  if (document.querySelector('script[data-ad-loader="adsense"], script[src*="adsbygoogle.js"]')) return;
  const s = document.createElement('script');
  s.async = true;
  s.src = `${ADSENSE_SCRIPT_BASE}?client=${encodeURIComponent(client)}`;
  s.crossOrigin = 'anonymous';
  s.dataset.adLoader = 'adsense';
  document.head.appendChild(s);
}

export function AdSlot({ placement, pageKey = '', config = AD_CONFIG, promo = PROMO_CONFIG }) {
  const ad = pickAd(placement, config);
  const boxRef = useRef(null);
  const provider = ad?.provider || null;
  const id = ad ? (ad.provider === 'adfit' ? ad.unit : `${ad.client}/${ad.slot}`) : '';

  useEffect(() => {
    const box = boxRef.current;
    if (!box || !ad) return undefined;
    box.innerHTML = '';
    if (ad.provider === 'adfit') {
      const ins = document.createElement('ins');
      ins.className = 'kakao_ad_area';
      ins.style.display = 'none';
      ins.setAttribute('data-ad-unit', ad.unit);
      ins.setAttribute('data-ad-width', '320');
      ins.setAttribute('data-ad-height', '100');
      box.appendChild(ins);
      const s = document.createElement('script');
      s.async = true;
      s.src = ADFIT_SCRIPT_SRC;
      s.dataset.adLoader = 'adfit';
      box.appendChild(s);
    } else {
      ensureAdsenseScript(ad.client);
      const ins = document.createElement('ins');
      ins.className = 'adsbygoogle';
      ins.style.display = 'block';
      ins.style.width = '100%';
      ins.setAttribute('data-ad-client', ad.client);
      ins.setAttribute('data-ad-slot', ad.slot);
      ins.setAttribute('data-ad-format', 'auto');
      ins.setAttribute('data-full-width-responsive', 'true');
      box.appendChild(ins);

      let pushed = false;
      const pushAd = () => {
        if (pushed) return;
        pushed = true;
        try {
          (window.adsbygoogle = window.adsbygoogle || []).push({});
        } catch {
          // 광고 차단기 등으로 실패해도 페이지는 그대로 둔다
        }
      };

      if (typeof IntersectionObserver === 'function') {
        const observer = new IntersectionObserver(
          (entries) => {
            if (entries.some((entry) => entry.isIntersecting)) {
              observer.disconnect();
              pushAd();
            }
          },
          { rootMargin: '200px' },
        );
        observer.observe(box);
        return () => {
          observer.disconnect();
          box.innerHTML = '';
        };
      }
      // jsdom 등 IntersectionObserver 미지원 환경 fallback
      pushAd();
    }
    return () => {
      box.innerHTML = '';
    };
    // ad 객체는 렌더마다 새로 만들어지므로 식별값(provider·id)과 페이지 키로만 다시 그린다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, id, pageKey]);

  if (!ad) {
    const p = pickPromo(placement, promo);
    if (!p) return null;
    return <XPromo placement={placement} promo={p} />;
  }
  const slotMinHeightCls = ad.provider === 'adfit' ? 'min-h-[100px]' : 'min-h-[250px] md:min-h-[120px]';
  return (
    <aside
      className="rounded-xl border border-zinc-300 bg-arcade-cream/80 px-4 pt-2.5 pb-3.5 overflow-hidden"
      aria-label="광고"
      data-testid={`ad-slot-${placement}`}
      data-ad-provider={ad.provider}
    >
      <div className="text-[11px] font-bold text-zinc-600 mb-1.5">광고</div>
      <div ref={boxRef} className={`w-full block ${slotMinHeightCls}`} />
    </aside>
  );
}

function XPromo({ placement, promo }) {
  return (
    <aside
      className="arcade-card px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3"
      aria-label="13F ARCADE X 계정"
      data-testid={`promo-slot-${placement}`}
      data-promo="x"
    >
      <div className="flex-1 min-w-0">
        <p className="text-[14px] font-black text-zinc-900 break-keep">거장들의 새 13F 공시, X에서 먼저 받아보세요</p>
        <p className="text-[12.5px] text-zinc-600 break-keep">분기마다 누가 무엇을 사고팔았는지 바로 알려 드려요.</p>
      </div>
      <a
        href={promo.url}
        target="_blank"
        rel="noopener noreferrer"
        className="arcade-btn self-start sm:self-auto h-9 px-3 bg-zinc-900 text-white text-[12.5px] whitespace-nowrap"
        data-testid="promo-x-follow"
      >
        @{promo.handle} 팔로우
      </a>
    </aside>
  );
}
