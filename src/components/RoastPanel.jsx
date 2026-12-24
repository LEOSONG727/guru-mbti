// v23 13F 팩폭 심사 (/match 결과 안) — 거장 4곳의 실제 공시와 내 종목을 견준 판정
import React, { useMemo } from 'react';
import { PortraitFrame } from './Portrait.jsx';
import { ShareBar } from './ShareBar.jsx';
import { roastPortfolio, roastShareText } from '../lib/roast.js';
import { buildShareUrl } from '../lib/share.js';
import { localPortraitUrl } from '../data/guruPortraits.js';
import { MATCH_PAGE_META } from '../lib/matchShare.js';
import { OG_IMAGE_URL, SITE_HOST } from '../lib/site.js';
import { track } from '../lib/events.js';

export function RoastPanel({ data, picks }) {
  const r = useMemo(() => roastPortfolio(data, picks), [data, picks]);
  if (!r) return null;
  const story = () => ({
    accent: '#18181B',
    onAccent: '#FDE68A',
    kicker: '13F FACT CHECK',
    code: `${r.passCount}/${r.judges.length} PASS`,
    blocks: [
      { type: 'text', text: '내 포트폴리오 13F 팩폭 심사', size: 44, weight: 800, color: '#52525B' },
      { type: 'text', text: `"${r.title}"`, size: 66, weight: 900 },
      { type: 'portraits', items: r.judges.slice(0, 4).map((j) => ({ src: localPortraitUrl(j.guru.id), label: j.verdict.label, bg: j.verdict.soft })) },
      { type: 'rows', items: r.judges.map((j) => ({ label: j.guru.nameKr, value: `${j.score}점`, swatch: j.verdict.color })) },
    ],
    cta: '네 종목도 심사받아 볼래?',
    url: `${SITE_HOST}/match`,
  });
  return (
    <section className="arcade-card overflow-hidden" data-testid="roast-panel">
      <div className="arcade-bar">
        <span className="font-arcade text-[11px] text-arcade-gold">13F FACT CHECK</span>
        <span className="text-[13px] font-black">
          {r.judges.length}곳 중 {r.passCount}곳 통과
        </span>
      </div>
      <div className="px-5 pt-5 pb-4 text-center space-y-1 border-b-2 border-arcade-ink bg-arcade-cream">
        <div className="text-[13px] font-extrabold text-zinc-700">내 포트폴리오 팩폭 심사</div>
        <h2 className="text-[24px] sm:text-[28px] font-black text-zinc-900 break-keep" data-testid="roast-title">{r.title}</h2>
        <p className="text-[13.5px] font-semibold text-zinc-700 break-keep">{r.summary}</p>
      </div>
      <ul>
        {r.judges.map((j) => (
          <li key={j.guru.id} className="flex items-start gap-3 sm:gap-4 px-4 sm:px-5 py-4 border-b border-dashed border-zinc-300" data-testid="roast-judge">
            <PortraitFrame guru={j.guru} size={60} bounce={false} />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <a href={`/guru/${j.guru.id}`} className="text-[14px] font-black text-zinc-900 hover:underline truncate">
                  {j.guru.nameKr}
                </a>
                <span className="shrink-0 text-[12px] font-black px-2 py-0.5 rounded border-2" style={{ color: j.verdict.color, borderColor: j.verdict.color, background: j.verdict.soft }}>
                  {j.verdict.label} {j.score}점
                </span>
              </div>
              <p className="text-[14.5px] font-extrabold text-zinc-900 leading-snug break-keep">{j.line}</p>
              <p className="text-[12.5px] font-semibold text-zinc-700 leading-relaxed break-keep">{j.sub}</p>
            </div>
          </li>
        ))}
      </ul>
      <div className="p-5 space-y-3">
        <ShareBar
          testId="roast-share"
          primary="심사 결과 보내기"
          title="13F 팩폭 심사"
          text={roastShareText(r)}
          url={(source) => buildShareUrl('/match', { source, medium: 'share', campaign: 'roast', content: `pass_${r.passCount}` })}
          kakao={{ title: `팩폭 심사 결과: ${r.title}`, description: r.judges.map((j) => `${j.guru.nameKr} ${j.verdict.label}`).join(' · '), imageUrl: MATCH_PAGE_META.image || OG_IMAGE_URL, buttonTitle: '나도 심사받기' }}
          story={{ filename: '13f-factcheck.png', spec: story }}
          onShare={(channel) => track('roast_share', { channel })}
        />
        <p className="text-[12px] font-semibold text-zinc-600 text-center break-keep">거장이 직접 한 말이 아니라 공시 숫자로 만든 문장이에요. 공유 글에 종목 이름은 들어가지 않아요. 투자 권유가 아니에요.</p>
      </div>
    </section>
  );
}

export default RoastPanel;
