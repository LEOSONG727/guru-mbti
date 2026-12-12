// v6 아케이드 RANKING (전체 순위) — SEC 13F 공식 데이터만으로 산출
import React, { useMemo, useState } from 'react';
import { Icon } from './ui.jsx';
import { PortraitFrame } from './Portrait.jsx';
import { LoadingBlock } from './DataromaViews.jsx';
import { SegmentGauge } from './GuruDex.jsx';
import { StyleChips } from './ArcadeFilters.jsx';
import { RANKING_TABS, buildRanking } from '../lib/rankings.js';
import { styleDef } from '../lib/filters.js';
import { guruFamily } from '../lib/guruFamily.js';
import { formatUsdKr, shortDateKr } from '../lib/krFormat.js';
import { quarterLabelKr, periodQuarter } from '../lib/consensus.js';
import { navigate } from '../lib/router.js';
import { BONUS_ART } from '../data/guruPortraits.js';

const MEDAL = {
  1: { bg: '#FACC15', fg: '#18181B', label: 'GOLD' },
  2: { bg: '#D4D4D8', fg: '#18181B', label: 'SILVER' },
  3: { bg: '#D97706', fg: '#18181B', label: 'BRONZE' },
};

function RankBadge({ rank }) {
  const m = MEDAL[rank];
  return m ? (
    <span className="w-10 h-10 shrink-0 rounded-full border-2 border-[#18181B] flex flex-col items-center justify-center leading-none" style={{ background: m.bg, color: m.fg, boxShadow: '2px 2px 0 #18181B' }} aria-label={`${rank}위 ${m.label} 메달`}>
      <span className="font-stat text-[15px] font-black">{rank}</span>
      <span className="font-arcade text-[6.5px]">{m.label}</span>
    </span>
  ) : (
    <span className="w-10 h-10 shrink-0 flex items-center justify-center font-stat text-[15px] font-black text-zinc-600">{rank}</span>
  );
}

const pct = (v) => (v === null || v === undefined ? '-' : `${v > 0 ? '+' : ''}${v.toFixed(1)}%`);
const pctCls = (v) => (v > 0 ? 'text-rose-700' : v < 0 ? 'text-sky-800' : 'text-zinc-600');

function Metric({ tab, row }) {
  const g = row.guru;
  switch (tab) {
    case 'aum':
      return (
        <span className="text-right">
          <span className="block font-stat text-[15px] font-black text-zinc-900">{formatUsdKr(g.portfolioValueUsd)}</span>
          <span className={`block font-stat text-[11.5px] font-bold ${pctCls(row.qoq)}`}>QoQ {pct(row.qoq)}</span>
        </span>
      );
    case 'growth':
      return (
        <span className="text-right">
          <span className={`block font-stat text-[15px] font-black ${pctCls(row.value)}`}>{pct(row.value)}</span>
          <span className="block font-stat text-[11.5px] font-bold text-zinc-600">{formatUsdKr(g.portfolioValueUsd)}</span>
        </span>
      );
    case 'concentration':
      return (
        <span className="w-[150px] sm:w-[220px]">
          <SegmentGauge value={row.value} color={guruFamily(g).color} showLabel={false} />
        </span>
      );
    case 'newbuys':
      return (
        <span className="text-right">
          <span className="block font-stat text-[15px] font-black text-rose-700">신규 {row.value}종목</span>
          <span className="block font-stat text-[11.5px] font-bold text-zinc-700">{row.newBuys.tickers.join(' · ')}</span>
        </span>
      );
    case 'latest':
    default:
      return (
        <span className="flex items-center gap-2 text-right">
          <span>
            <span className="block font-stat text-[13.5px] font-black text-zinc-900">{shortDateKr(g.filingDate)} 제출</span>
            <span className="block text-[11.5px] font-bold text-zinc-600">{quarterLabelKr(periodQuarter(g.periodOfReport))} 기준</span>
          </span>
          {g.filingUrl && (
            <a
              href={g.filingUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="arcade-btn hidden sm:inline-flex h-8 px-2.5 bg-[#FDE68A] text-zinc-900 text-[11.5px] whitespace-nowrap"
            >
              SEC 원문 ↗
            </a>
          )}
        </span>
      );
  }
}

export function RankingView({ data, initialTab = 'latest', initialStyle = 'all' }) {
  const [tab, setTab] = useState(RANKING_TABS.some((t) => t.key === initialTab) ? initialTab : 'latest');
  const [style, setStyle] = useState(initialStyle);
  const rows = useMemo(() => (data.status === 'ready' ? buildRanking(data, tab, { style, limit: 50 }) : []), [data, tab, style]);
  if (data.status !== 'ready') return <LoadingBlock />;
  const tabDef = RANKING_TABS.find((t) => t.key === tab);

  return (
    <div className="w-full max-w-[1150px] mx-auto px-4 py-8 md:py-10 space-y-5">
      <header className="text-center space-y-2">
        <img
          src={BONUS_ART.trophy}
          alt=""
          aria-hidden="true"
          width={88}
          height={88}
          className="mx-auto w-[72px] h-[72px] md:w-[88px] md:h-[88px] rounded-xl border-2 border-[#18181B] shadow-[3px_3px_0_#18181B] object-cover"
          data-testid="ranking-trophy"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-[#18181B] text-white">
          <Icon name="trophy" size={13} />
          <span className="font-arcade text-[11px]">HIGH SCORE</span>
        </div>
        <h1 className="font-arcade text-[30px] md:text-[44px] leading-none text-zinc-900">RANKING</h1>
        <p className="text-[14px] font-bold text-zinc-700">SEC 13F 공식 공시만으로 매긴 전체 순위 · 외부 주가 데이터 없음</p>
      </header>

      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1 pb-1.5 pr-2" role="tablist" aria-label="랭킹 종류">
        {RANKING_TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)} className={`arcade-btn shrink-0 h-10 px-3.5 text-[13px] ${tab === t.key ? 'bg-[#E11D48] text-white' : 'bg-white text-zinc-800'}`}>
            <span className="font-arcade text-[10px]">{t.en}</span> {t.label}
          </button>
        ))}
      </div>

      <div className="arcade-card p-3.5 md:p-4">
        <StyleChips value={style} onChange={setStyle} />
      </div>

      <section className="arcade-card overflow-hidden" data-testid="ranking-list">
        <div className="flex items-center justify-between px-4 md:px-5 py-3 border-b-2 border-[#18181B] bg-[#FBF8F1]">
          <h2 className="text-[16px] font-black text-zinc-900">
            {tabDef.label} <span className="text-zinc-500 text-[13px] font-bold">· {styleDef(style).label}</span>
          </h2>
          <span className="font-stat text-[12.5px] font-bold text-zinc-600">{rows.length}곳</span>
        </div>
        {rows.length === 0 && <p className="px-5 py-10 text-center text-[13.5px] font-semibold text-zinc-600">이 성향에는 순위를 매길 데이터가 없어요.</p>}
        <ol>
          {rows.map((r) => (
            <li key={r.guru.id} className="border-b border-dashed border-zinc-300 last:border-0">
              <button onClick={() => navigate('guru', [r.guru.id])} className="group w-full flex items-center gap-3 px-3 md:px-5 py-3 text-left hover:bg-[#FBF3E4]" data-testid="ranking-row">
                <RankBadge rank={r.rank} />
                <PortraitFrame guru={r.guru} size={44} />
                <span className="flex-1 min-w-0">
                  <span className="block text-[14.5px] font-extrabold text-zinc-900 truncate">{r.guru.nameKr}</span>
                  <span className="block text-[11.5px] text-zinc-600 truncate">{r.guru.firmName}</span>
                </span>
                <Metric tab={tab} row={r} />
              </button>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
