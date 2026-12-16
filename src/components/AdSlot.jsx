// v11: 광고 자리. src/lib/ads.js 의 AD_CONFIG 가 비어 있으면 아무것도 그리지 않는다.
// SPA 라서 페이지를 옮길 때마다 광고 요소를 새로 만들고 스크립트를 다시 불러 광고를 채운다.
import React, { useEffect, useRef } from 'react';
import { AD_CONFIG, ADFIT_SCRIPT_SRC, ADSENSE_SCRIPT_BASE, pickAd } from '../lib/ads.js';

function ensureAdsenseScript(client) {
  if (typeof document === 'undefined') return;
  if (document.querySelector('script[data-ad-loader="adsense"]')) return;
  const s = document.createElement('script');
  s.async = true;
  s.src = `${ADSENSE_SCRIPT_BASE}?client=${encodeURIComponent(client)}`;
  s.crossOrigin = 'anonymous';
  s.dataset.adLoader = 'adsense';
  document.head.appendChild(s);
}

export function AdSlot({ placement, pageKey = '', config = AD_CONFIG }) {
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
      ins.setAttribute('data-ad-client', ad.client);
      ins.setAttribute('data-ad-slot', ad.slot);
      ins.setAttribute('data-ad-format', 'auto');
      ins.setAttribute('data-full-width-responsive', 'true');
      box.appendChild(ins);
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } catch {
        // 광고 차단기 등으로 실패해도 페이지는 그대로 둔다
      }
    }
    return () => {
      box.innerHTML = '';
    };
    // ad 객체는 렌더마다 새로 만들어지므로 식별값(provider·id)과 페이지 키로만 다시 그린다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, id, pageKey]);

  if (!ad) return null;
  return (
    <aside className="arcade-card px-4 pt-2 pb-3 overflow-hidden" aria-label="광고" data-testid={`ad-slot-${placement}`} data-ad-provider={ad.provider}>
      <div className="text-[10.5px] font-bold text-zinc-400 mb-1">광고</div>
      <div ref={boxRef} className="flex justify-center min-h-[100px]" />
    </aside>
  );
}
