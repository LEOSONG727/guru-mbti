// 캐릭터 선택창 초상 프레임 (사진 슬롯 + 레트로 픽셀 엠블럼 fallback)
import React, { useState } from 'react';
import { portraitFor } from '../data/guruPortraits.js';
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

/**
 * 정사각 초상 프레임: 2px 잉크 테두리 · 성향 배경색 · 은은한 레트로 필터
 * 사진이 없거나 로드 실패 시 즉시 픽셀 엠블럼 + 이니셜 배지로 전환 (깨진 이미지 아이콘 없음)
 */
export function PortraitFrame({ guru, size = 64, className = '', showInitial = true }) {
  const p = portraitFor(guru);
  const fam = guruFamily(guru);
  const [failed, setFailed] = useState(false);
  const usePhoto = Boolean(p.photoUrl) && !failed;
  const name = guru?.nameKr || guru?.nameEn || '';

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-md ${className}`}
      style={{ width: size, height: size, border: '2px solid #18181B', background: fam.frame }}
      data-testid="portrait-frame"
    >
      {usePhoto ? (
        <img
          src={p.photoUrl}
          alt={name}
          loading="lazy"
          referrerPolicy="no-referrer"
          decoding="async"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover object-top"
          style={{ filter: 'contrast(1.08) saturate(0.85) sepia(0.08)' }}
        />
      ) : (
        <div className="w-full h-full p-[12%]">
          <PixelEmblem emblem={p.emblem} color={fam.color} title={`${name} 엠블럼`} />
        </div>
      )}
      {showInitial && !usePhoto && size >= 40 && (
        <span
          className="absolute right-0 bottom-0 bg-[#18181B] text-white font-black leading-none flex items-center justify-center"
          style={{ fontSize: Math.max(10, Math.round(size * 0.2)), width: '34%', height: '34%' }}
          aria-hidden="true"
        >
          {p.initial}
        </span>
      )}
    </div>
  );
}
