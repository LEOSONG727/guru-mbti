// 캐릭터 선택창 초상 프레임 (일러스트 초상 PNG 우선 → 구루 전용 24×24 SVG 픽셀 캐릭터 fallback)
import React, { useState } from 'react';
import { GuruPixelCharacter } from './GuruPixelCharacters.jsx';
import { characterTitle } from '../data/pixelCharacters.js';
import { portraitFor, creditLine } from '../data/guruPortraits.js';
import { guruFamily } from '../lib/guruFamily.js';

// 사진·캐릭터 공통 오버레이: CRT 스캔라인 + 안쪽 하이라이트 (두 종류가 같은 화면 질감을 갖도록)
const SCANLINES = 'repeating-linear-gradient(0deg, rgba(24,24,27,0.10) 0px, rgba(24,24,27,0.10) 1px, transparent 1px, transparent 3px)';
// 일러스트 초상 위에는 은은하게만 (원본 컬러·선명도 유지)
const SCANLINES_SOFT = 'repeating-linear-gradient(0deg, rgba(24,24,27,0.05) 0px, rgba(24,24,27,0.05) 1px, transparent 1px, transparent 3px)';
// 사진 톤: 흑백 고대비로 정리한 뒤 성향 컬러를 'color' 블렌드로 입혀 픽셀 캐릭터와 같은 색 계열로 맞춘다
export const PHOTO_FILTER = 'grayscale(1) contrast(1.18) brightness(1.04)';

/**
 * 정사각 초상 프레임 (캐릭터 선택창 슬롯)
 * 같은 층 구조로 그린다:
 *   ① 성향 배경색 + 2px 잉크 테두리
 *   → ② /portraits/<id>.png 일러스트(원본 컬러) · Commons 실사(흑백+성향 컬러 틴트) · 또는 구루 전용 24×24 픽셀 캐릭터
 *   → ③ 스캔라인 + 안쪽 하이라이트 → ④ 이니셜 배지
 * 이미지 로드에 실패할 때만 ② 가 그 구루의 SVG 픽셀 캐릭터로 바뀌고 나머지 층은 그대로라 슬롯 모양이 흔들리지 않는다.
 */
export function PortraitFrame({ guru, size = 64, className = '', showInitial = false, bounce = true }) {
  const p = portraitFor(guru);
  const fam = guruFamily(guru);
  // 실패한 src 를 기억한다 (같은 컴포넌트가 다른 구루로 바뀌어도 새 이미지는 다시 시도)
  const [failedSrc, setFailedSrc] = useState(null);
  const useImage = Boolean(p.src) && failedSrc !== p.src;
  const isLocal = useImage && p.kind === 'local';
  const isPhoto = useImage && p.kind === 'photo';
  const name = guru?.nameKr || guru?.nameEn || '';
  const credit = isPhoto ? creditLine(p.credit) : '';

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-md ${className}`}
      style={{ width: size, height: size, border: '2px solid #18181B', background: fam.frame }}
      data-testid="portrait-frame"
      data-variant={isLocal ? 'portrait' : isPhoto ? 'photo' : 'character'}
      title={credit || undefined}
    >
      {useImage ? (() => {
        const imgEl = (
          <img
            src={p.src}
            alt={name}
            loading="lazy"
            referrerPolicy="no-referrer"
            decoding="async"
            onError={() => setFailedSrc(p.src)}
            className={`absolute inset-0 w-full h-full object-cover object-top ${isLocal && bounce ? 'pixel-bounce' : ''}`}
            // 일러스트 초상은 원본 컬러 그대로, Commons 실사만 듀오톤
            style={isPhoto ? { filter: PHOTO_FILTER } : undefined}
            width={size}
            height={size}
          />
        );
        return (
          <>
            {isLocal && p.src.endsWith('.png') ? (
              <picture>
                <source srcSet={p.src.replace(/\.png$/, '.webp')} type="image/webp" />
                {imgEl}
              </picture>
            ) : (
              imgEl
            )}
            {isPhoto && <span className="absolute inset-0 pointer-events-none" style={{ background: fam.color, mixBlendMode: 'color', opacity: 0.42 }} data-testid="portrait-tint" aria-hidden="true" />}
          </>
        );
      })() : (
        <div className={`absolute inset-0 ${bounce ? 'pixel-bounce' : ''}`}>
          <GuruPixelCharacter id={guru?.id} color={fam.color} title={`${name} 픽셀 캐릭터${characterTitle(guru?.id) ? ` · ${characterTitle(guru?.id)}` : ''}`} />
        </div>
      )}
      <span
        className="absolute inset-0 pointer-events-none"
        style={{ backgroundImage: isLocal ? SCANLINES_SOFT : SCANLINES, boxShadow: `inset 0 0 0 2px rgba(255,255,255,${isLocal ? 0.35 : 0.55})` }}
        data-testid="portrait-scanlines"
        aria-hidden="true"
      />
      {showInitial && size >= 40 && (
        <span
          className="absolute right-0 bottom-0 bg-arcade-ink text-white font-black leading-none flex items-center justify-center"
          style={{ fontSize: Math.max(10, Math.round(size * 0.2)), width: '34%', height: '34%' }}
          aria-hidden="true"
          data-testid="portrait-initial"
        >
          {p.initial}
        </span>
      )}
    </div>
  );
}

/** 상세 화면용 사진 출처 표기 (CC BY / BY-SA 의무) */
export function PortraitCredit({ guru, className = '' }) {
  const p = portraitFor(guru);
  if (!p.credit) return null;
  return (
    <a href={p.credit.source} target="_blank" rel="noopener noreferrer" className={`block text-[10.5px] leading-snug text-zinc-600 hover:text-zinc-900 underline-offset-2 hover:underline ${className}`}>
      {creditLine(p.credit)}
    </a>
  );
}
