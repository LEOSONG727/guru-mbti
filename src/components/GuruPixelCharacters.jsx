// 24×24 픽셀 캐릭터 초상 렌더러 (shape-rendering="crispEdges")
import React, { useMemo } from 'react';
import { characterGrid, gridToRuns, SIZE } from '../data/pixelCharacters.js';

export function GuruPixelCharacter({ id, color = '#2563EB', title, className = '' }) {
  const runs = useMemo(() => gridToRuns(characterGrid(id, color)), [id, color]);
  return (
    <svg
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      width="100%"
      height="100%"
      shapeRendering="crispEdges"
      role="img"
      aria-label={title}
      className={className}
      data-testid="pixel-character"
      data-character={id}
    >
      {runs.map((r) => (
        <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={r.w} height={1} fill={r.c} />
      ))}
    </svg>
  );
}
