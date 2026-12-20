// 16비트 거장 초상 겹치기 아바타 스택 (MBTI 시작 배너 · 컨센서스 MBTI 버튼)
import React from 'react';
import { localPortraitUrl } from '../data/guruPortraits.js';

const MBTI_STACK = [
  { id: 'warren-buffett', name: '워런 버핏' },
  { id: 'cathie-wood', name: '캐시 우드' },
  { id: 'michael-burry', name: '마이클 버리' },
  { id: 'nps', name: '국민연금' },
];

export function AvatarStack({ size = 44, ring = '#18181B', className = '' }) {
  return (
    <span className={`inline-flex items-center ${className}`} role="img" aria-label={`${MBTI_STACK.map((g) => g.name).join(' · ')} 초상`} data-testid="avatar-stack">
      {MBTI_STACK.map((g, i) => (
        <img
          key={g.id}
          src={localPortraitUrl(g.id)}
          alt=""
          aria-hidden="true"
          width={size}
          height={size}
          className="rounded-md object-cover object-top bg-arcade-cream"
          style={{ width: size, height: size, border: `2px solid ${ring}`, marginLeft: i ? -Math.round(size * 0.32) : 0, zIndex: MBTI_STACK.length - i, position: 'relative' }}
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
      ))}
    </span>
  );
}
