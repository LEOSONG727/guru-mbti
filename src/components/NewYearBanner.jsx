// v24 새해 카드 띠 (홈 · MBTI 결과). 카드 화면 전체를 홈 묶음에 싣지 않으려고 따로 둔다
import React from 'react';
import { Icon } from './ui.jsx';
import { SHEEP_H, SHEEP_W, sheepCells } from '../data/sheepSprite.js';
import { NEWYEAR, newYearPhase } from '../lib/newYear.js';
import { todayKst } from '../lib/season.js';

export function Sheep({ width = 90, className = '' }) {
  return (
    <svg width={width} height={(width * SHEEP_H) / SHEEP_W} viewBox={`0 0 ${SHEEP_W} ${SHEEP_H}`} shapeRendering="crispEdges" aria-hidden="true" className={className}>
      {sheepCells().map((c) => (
        <rect key={`${c.x}-${c.y}`} x={c.x} y={c.y} width="1.02" height="1.02" fill={c.fill} />
      ))}
    </svg>
  );
}

/** 홈 첫 화면 띠 (설 다음 주까지만) */
export function NewYearBanner({ now = null }) {
  if (newYearPhase(todayKst(now || new Date())) !== 'on') return null;
  return (
    <a href="/newyear" className="arcade-card group flex items-center gap-3 sm:gap-5 px-4 sm:px-6 py-3 bg-[#FFE4E6] hover:-translate-y-0.5 transition-transform" data-testid="newyear-banner">
      <Sheep width={66} className="shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] sm:text-[19px] font-black text-zinc-900 leading-snug break-keep">{NEWYEAR.year} 새해 투자 카드 뽑기</span>
        <span className="block text-[12.5px] sm:text-[13.5px] font-bold text-zinc-700 leading-snug break-keep">올해의 미션과 나를 도와줄 거장 한 명</span>
      </span>
      <span className="shrink-0 w-9 h-9 rounded-md border-2 border-arcade-ink bg-arcade-gold grid place-items-center">
        <Icon name="arrow-right" size={17} />
      </span>
    </a>
  );
}
