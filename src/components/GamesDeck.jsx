// v23 홈 첫 화면 아래 게임 네 가지 (모바일에서 MBTI 가 인기 종목 목록 뒤에 묻히던 것을 맨 위로)
import React, { useEffect, useState } from 'react';
import { Icon } from './ui.jsx';
import { TYPES } from '../data/mbtiData.js';
import { localPortraitUrl } from '../data/guruPortraits.js';
import { predictBadge, seasonPhase } from '../lib/predict.js';
import { fallbackSeason, loadStaticSeasons } from '../lib/predictApi.js';
import { duoPath } from '../lib/duo.js';
import { ROLE_MODEL } from '../lib/mbtiReport.js';

function Faces({ ids }) {
  return (
    <span className="flex -space-x-3" aria-hidden="true">
      {ids.map((id) => (
        <img key={id} src={localPortraitUrl(id)} alt="" width={44} height={44} className="w-10 h-10 sm:w-11 sm:h-11 rounded-md object-cover object-top border-2 border-arcade-ink bg-arcade-cream" />
      ))}
    </span>
  );
}

export function GamesDeck({ savedMbti = null, now = null }) {
  // v25: 첫 시즌에 고정돼 있어 2월 5일 뒤로는 D-day 가 다시 나오지 않았다 → 배포 때 저장한 지금 시즌을 읽는다
  const [season, setSeason] = useState(null);
  useEffect(() => {
    let alive = true;
    loadStaticSeasons().then((list) => alive && setSeason(list.find((s) => seasonPhase(s) === 'open') || list[0] || fallbackSeason()));
    return () => {
      alive = false;
    };
  }, []);
  const has = savedMbti && TYPES[savedMbti];
  const clock = now || new Date();
  const cards = [
    has
      ? { key: 'duo', href: duoPath(savedMbti), en: 'DUO', title: '친구와 투자 궁합 보기', desc: `나는 ${ROLE_MODEL[savedMbti].nameKr}형. 친구는?`, faces: [ROLE_MODEL[savedMbti].id, 'cathie-wood'], bg: '#FFE4E6' }
      : { key: 'mbti', href: '/mbti/test', en: 'MBTI', title: '나는 어떤 거장형일까?', desc: '12문항 투자 MBTI · 친구와 궁합까지', faces: ['warren-buffett', 'cathie-wood'], bg: '#FFE4E6' },
    { key: 'predict', href: '/predict', en: season ? predictBadge(season, clock) : 'PREDICT', title: '거장의 다음 매매 맞히기', desc: '5문제 예측 · 공시 뜨면 자동 채점', faces: ['nps', 'bill-ackman'], bg: '#FDE68A' },
    { key: 'timemachine', href: '/timemachine', en: '1 YEAR', title: '1년 전부터 버핏을 따라 샀다면?', desc: '내 1,000만 원은 지금 얼마일까', faces: ['warren-buffett', 'stanley-druckenmiller'], bg: '#DBEAFE' },
    { key: 'roast', href: '/match', en: 'CHECK', title: '내 종목 팩폭 심사', desc: '거장 4곳의 공시로 통과·탈락', faces: ['cathie-wood', 'nps'], bg: '#DCFCE7' },
  ];
  // 이미 유형이 있으면 초대장이 아니라 궁합 화면으로 (초대장은 친구가 여는 주소)
  if (has) cards[0].href = '/duo';
  return (
    <section aria-label="13F 게임" data-testid="games-deck">
      <ul className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {cards.map((c) => (
          <li key={c.key} className="min-w-0">
            <a href={c.href} className="arcade-card group flex flex-col h-full p-3.5 sm:p-4 gap-2.5 hover:-translate-y-0.5 transition-transform" style={{ background: c.bg }} data-testid={`game-${c.key}`}>
              <span className="flex items-start justify-between gap-1">
                <Faces ids={c.faces} />
                <span className="font-arcade text-[10px] sm:text-[11px] px-1.5 py-0.5 rounded bg-arcade-ink text-arcade-gold whitespace-nowrap">{c.en}</span>
              </span>
              <span className="flex-1 space-y-1">
                <span className="block text-[15.5px] sm:text-[17px] font-black text-zinc-900 leading-snug break-keep">{c.title}</span>
                <span className="block text-[12px] sm:text-[12.5px] font-bold text-zinc-700 leading-snug break-keep">{c.desc}</span>
              </span>
              <span className="inline-flex items-center gap-1 text-[12.5px] font-black text-zinc-900">
                시작 <Icon name="arrow-right" size={14} />
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default GamesDeck;
