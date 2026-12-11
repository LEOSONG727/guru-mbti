// 캐릭터 선택창 초상 프레임 (사진 슬롯 + 레트로 픽셀 엠블럼 fallback)
import React, { useState } from 'react';
import { portraitFor, creditLine } from '../data/guruPortraits.js';
import { guruFamily } from '../lib/guruFamily.js';

// 12×12 픽셀 글리프 ('#' = 채움)
const GLYPHS = {
  bust: [
    '....####....',
    '...######...',
    '...######...',
    '...######...',
    '....####....',
    '.....##.....',
    '..########..',
    '.##########.',
    '############',
    '############',
    '############',
    '############',
  ],
  building: [
    '.....##.....',
    '....####....',
    '...######...',
    '..########..',
    '.##########.',
    '############',
    '.#..#..#..#.',
    '.#..#..#..#.',
    '.#..#..#..#.',
    '.#..#..#..#.',
    '############',
    '############',
  ],
  shield: [
    '############',
    '############',
    '##........##',
    '##..####..##',
    '##..####..##',
    '##..####..##',
    '##........##',
    '.##......##.',
    '.###....###.',
    '..###..###..',
    '...######...',
    '....####....',
  ],
  rocket: [
    '.....##.....',
    '....####....',
    '....####....',
    '...######...',
    '...#.##.#...',
    '...######...',
    '...######...',
    '..########..',
    '.##.####.##.',
    '.#..####..#.',
    '....#..#....',
    '...##..##...',
  ],
  mountain: [
    '............',
    '.......#....',
    '......###...',
    '.....#####..',
    '....#######.',
    '...##.######',
    '..##...#####',
    '.##.....####',
    '##.......###',
    '############',
    '............',
    '............',
  ],
};

export function PixelEmblem({ emblem = 'bust', color = '#18181B', title }) {
  const rows = GLYPHS[emblem] || GLYPHS.bust;
  return (
    <svg viewBox="-2 -2 16 16" width="100%" height="100%" shapeRendering="crispEdges" role="img" aria-label={title} data-testid="pixel-emblem">
      {rows.flatMap((row, y) => [...row].map((ch, x) => (ch === '#' ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={color} /> : null)))}
    </svg>
  );
}

// 사진·엠블럼 공통 오버레이: CRT 스캔라인 + 안쪽 하이라이트 (두 종류가 같은 화면 질감을 갖도록)
const SCANLINES = 'repeating-linear-gradient(0deg, rgba(24,24,27,0.10) 0px, rgba(24,24,27,0.10) 1px, transparent 1px, transparent 3px)';
// 사진 톤: 흑백 고대비로 정리한 뒤 성향 컬러를 'color' 블렌드로 입혀 엠블럼과 같은 색 계열로 맞춘다
export const PHOTO_FILTER = 'grayscale(1) contrast(1.18) brightness(1.04)';

/**
 * 정사각 초상 프레임 (캐릭터 선택창 슬롯)
 * 사진이든 엠블럼이든 같은 층 구조로 그린다:
 *   ① 성향 배경색 + 2px 잉크 테두리 → ② 사진(흑백+성향 컬러 틴트) 또는 픽셀 엠블럼
 *   → ③ 스캔라인 + 안쪽 하이라이트 → ④ 이니셜 배지
 * 사진 로드에 실패하면 즉시 ② 가 엠블럼으로 바뀌고 나머지 층은 그대로라 슬롯 모양이 흔들리지 않는다.
 */
export function PortraitFrame({ guru, size = 64, className = '', showInitial = true }) {
  const p = portraitFor(guru);
  const fam = guruFamily(guru);
  const [failed, setFailed] = useState(false);
  const usePhoto = Boolean(p.photoUrl) && !failed;
  const name = guru?.nameKr || guru?.nameEn || '';
  const credit = usePhoto ? creditLine(p.credit) : '';

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-md ${className}`}
      style={{ width: size, height: size, border: '2px solid #18181B', background: fam.frame }}
      data-testid="portrait-frame"
      data-variant={usePhoto ? 'photo' : 'emblem'}
      title={credit || undefined}
    >
      {usePhoto ? (
        <>
          <img
            src={p.photoUrl}
            alt={name}
            loading="lazy"
            referrerPolicy="no-referrer"
            decoding="async"
            onError={() => setFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-top"
            style={{ filter: PHOTO_FILTER }}
          />
          <span className="absolute inset-0 pointer-events-none" style={{ background: fam.color, mixBlendMode: 'color', opacity: 0.42 }} data-testid="portrait-tint" aria-hidden="true" />
        </>
      ) : (
        <div className="absolute inset-0 p-[12%]">
          <PixelEmblem emblem={p.emblem} color={fam.color} title={`${name} 엠블럼`} />
        </div>
      )}
      <span
        className="absolute inset-0 pointer-events-none"
        style={{ backgroundImage: SCANLINES, boxShadow: 'inset 0 0 0 2px rgba(255,255,255,0.55)' }}
        data-testid="portrait-scanlines"
        aria-hidden="true"
      />
      {showInitial && size >= 40 && (
        <span
          className="absolute right-0 bottom-0 bg-[#18181B] text-white font-black leading-none flex items-center justify-center"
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
