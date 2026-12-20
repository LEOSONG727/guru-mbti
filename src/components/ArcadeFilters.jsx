// v6 성향(11종) × 액션(6종) 중첩 필터 UI · 최신 13F 타임라인 · 이번 분기 액션 피드
import React, { useMemo, useState } from 'react';
import { Icon, ActivityBadge, TickerBox } from './ui.jsx';
import { PortraitFrame } from './Portrait.jsx';
import { STYLE_FILTERS, ACTION_FILTERS } from '../data/guruStyles.js';
import { buildActionFeed, latestFilings, styleDef, actionLabel } from '../lib/filters.js';
import { formatUsdKr, isUnmappedCusip, shortDateKr } from '../lib/krFormat.js';
import { quarterLabelKr, periodQuarter } from '../lib/consensus.js';
import { liveLabel } from '../lib/dex.js';
import { navigate } from '../lib/router.js';

const tickerText = (t) => (isUnmappedCusip(t) ? 'N/A' : t);
const ON = 'bg-arcade-ink text-white';
const OFF = 'bg-white text-zinc-800';

export function StyleChips({ value, onChange, showDesc = true }) {
  const def = styleDef(value);
  return (
    <div className="space-y-2.5">
      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1 pb-1.5 pr-2" role="group" aria-label="성향·유형 필터">
        {STYLE_FILTERS.map((s) => (
          <button key={s.key} onClick={() => onChange(s.key)} aria-pressed={value === s.key} className={`arcade-btn shrink-0 h-9 px-3 text-[12.5px] ${value === s.key ? ON : OFF}`}>
            {s.label}
          </button>
        ))}
      </div>
      {showDesc && value !== 'all' && (
        <p className="arcade-inset px-3.5 py-2 text-[12.5px] font-semibold text-zinc-700" data-testid="style-desc">
          <span className="font-arcade text-[10px] text-zinc-500 mr-2">STYLE</span>
          <b className="text-zinc-900">{def.label}</b> — {def.desc}
        </p>
      )}
    </div>
  );
}

export function ActionChips({ value, onChange }) {
  return (
    <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1 pb-1.5 pr-2" role="group" aria-label="이번 분기 액션 필터">
      {ACTION_FILTERS.map((a) => {
        const on = value === a.key;
        const tone = a.key === 'buy' || a.key === 'new' ? 'bg-[#FFE4E6] text-rose-800' : a.key === 'sell' || a.key === 'sold' ? 'bg-[#E0F2FE] text-sky-900' : 'bg-arcade-gold text-zinc-900';
        return (
          <button key={a.key} onClick={() => onChange(a.key)} aria-pressed={on} className={`arcade-btn shrink-0 h-9 px-3 text-[12.5px] ${on ? tone : OFF}`}>
            {a.label}
          </button>
        );
      })}
    </div>
  );
}

/** 상단 조합 배지 + 필터 초기화 */
export function ComboBar({ style, action, count, unit = '곳', onReset }) {
  const active = style !== 'all' || action !== 'all';
  return (
    <div className="flex flex-wrap items-center gap-2" aria-live="polite">
      <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border-2 border-arcade-ink bg-white text-[12.5px] font-extrabold text-zinc-900" data-testid="combo-badge">
        {styleDef(style).label} × {action === 'all' ? '전체 액션' : actionLabel(action).replace(/\(.*\)/, '')} · <span className="font-stat">{count}</span>
        {unit}
      </span>
      {active && (
        <button onClick={onReset} className="arcade-btn h-8 px-3 bg-white text-[12px] text-zinc-800">
          <Icon name="rotate-ccw" size={13} /> 필터 초기화
        </button>
      )}
    </div>
  );
}

/** 홈 상단: 최신 13F 업데이트 타임라인 */
export function LatestTimeline({ data, n = 5 }) {
  const items = useMemo(() => latestFilings(data.gurus, n), [data, n]);
  if (!items.length) return null;
  return (
    <section className="arcade-card overflow-hidden" aria-label="최신 13F 업데이트">
      <div className="flex items-center justify-between px-4 py-2.5 bg-arcade-ink text-white">
        <span className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#F43F5E] arcade-blink" aria-hidden="true" />
          <span className="font-arcade text-[12px]">NEW 13F</span>
          <span className="text-[12.5px] font-bold">최신 13F 업데이트</span>
        </span>
        <button onClick={() => navigate('ranking', [], { tab: 'latest' })} className="text-[12px] font-bold text-arcade-gold hover:underline">
          전체 타임라인 →
        </button>
      </div>
      <ol className="flex overflow-x-auto no-scrollbar divide-x-2 divide-dashed divide-zinc-300">
        {items.map((g) => (
          <li key={g.id} className="shrink-0 min-w-[210px] flex-1">
            <button onClick={() => navigate('guru', [g.id])} className="group w-full flex items-center gap-2.5 px-4 py-3 text-left hover:bg-arcade-paper">
              <PortraitFrame guru={g} size={40} />
              <span className="min-w-0">
                <span className="block text-[13.5px] font-extrabold text-zinc-900 truncate">{g.nameKr}</span>
                <span className="flex items-center gap-1.5 text-[11.5px] font-bold text-zinc-600 whitespace-nowrap">
                  <span className="font-stat">{shortDateKr(g.filingDate)} 제출</span>
                  <span className="font-stat px-1 rounded border border-zinc-400 text-[10.5px]" title={quarterLabelKr(periodQuarter(g.periodOfReport))}>
                    {liveLabel(g.periodOfReport).replace(' LIVE', '')}
                  </span>
                </span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

function deltaText(d) {
  if (d === null || d === undefined) return '-';
  if (Math.abs(d) < 0.005) return '0.00%p';
  return `${d > 0 ? '+' : ''}${d.toFixed(2)}%p`;
}

/** 이번 분기 액션 피드 (액션 모아보기) */
export function ActionFeed({ data, style, action, pageSize = 30 }) {
  const [sort, setSort] = useState('latest');
  const [shown, setShown] = useState(pageSize);
  const items = useMemo(() => buildActionFeed(data, { style, action, sort }), [data, style, action, sort]);
  return (
    <section className="arcade-card overflow-hidden" data-testid="action-feed">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 md:px-5 py-3 border-b-2 border-arcade-ink">
        <h3 className="text-[16px] font-black text-zinc-900">
          <span className="font-arcade text-[12px] mr-1.5">FEED</span>이번 분기 액션 모아보기 <span className="font-stat text-zinc-500 text-[13px]">{items.length}건</span>
        </h3>
        <div className="flex gap-2">
          {[
            ['latest', '최신 제출 순'],
            ['delta', '비중 변화 큰 순'],
          ].map(([k, label]) => (
            <button key={k} onClick={() => setSort(k)} aria-pressed={sort === k} className={`arcade-btn h-8 px-3 text-[12px] ${sort === k ? ON : OFF}`}>
              {label}
            </button>
          ))}
        </div>
      </header>
      {items.length === 0 ? (
        <p className="px-5 py-10 text-center text-[13.5px] font-semibold text-zinc-600" data-testid="feed-empty">
          이 조합에 해당하는 이번 분기 매매가 없어요. 성향이나 액션 필터를 넓혀 보세요.
        </p>
      ) : (
        <ul>
          <li className="hidden md:grid grid-cols-12 gap-3 px-5 py-2 text-[11px] font-extrabold text-zinc-500 border-b border-dashed border-zinc-300">
            <span className="col-span-3">기관</span>
            <span className="col-span-3">종목</span>
            <span className="col-span-2">액션</span>
            <span className="col-span-1 text-right">비중 변화</span>
            <span className="col-span-2 text-right">평가액</span>
            <span className="col-span-1 text-right">제출일</span>
          </li>
          {items.slice(0, shown).map((it) => (
            <li key={it.id} className="border-b border-dashed border-zinc-300 last:border-0">
              <button
                onClick={() => (isUnmappedCusip(it.ticker) ? navigate('guru', [it.guru.id]) : navigate('guru', [it.guru.id, 'stock', it.ticker]))}
                className="group w-full grid grid-cols-6 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center px-4 md:px-5 py-3 text-left hover:bg-arcade-paper"
              >
                <span className="col-span-6 md:col-span-3 flex items-center gap-2 min-w-0">
                  <PortraitFrame guru={it.guru} size={28} />
                  <span className="block min-w-0 text-[13px] font-extrabold text-zinc-900 truncate">{it.guru.nameKr}</span>
                </span>
                <span className="col-span-4 md:col-span-3 flex items-center gap-2 min-w-0">
                  <TickerBox ticker={tickerText(it.ticker)} size={30} />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-bold text-zinc-900 truncate">{it.name}</span>
                    <span className="block font-stat text-[11px] text-zinc-600">{tickerText(it.ticker)}</span>
                  </span>
                </span>
                <span className="col-span-2 md:col-span-2 justify-self-end md:justify-self-start">
                  <ActivityBadge kind={it.kind} pct={it.holding.pct} />
                </span>
                <span className={`col-span-2 md:col-span-1 md:text-right font-stat text-[12.5px] font-bold ${it.weightDelta > 0 ? 'text-rose-700' : it.weightDelta < 0 ? 'text-sky-800' : 'text-zinc-600'}`}>
                  {deltaText(it.weightDelta)}
                </span>
                <span className="col-span-2 md:col-span-2 text-right font-stat text-[12.5px] font-bold text-zinc-800">{it.valueUsd ? formatUsdKr(it.valueUsd) : '-'}</span>
                <span className="col-span-2 md:col-span-1 text-right font-stat text-[11.5px] text-zinc-600">{shortDateKr(it.filingDate)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {items.length > shown && (
        <button onClick={() => setShown((v) => v + pageSize)} className="w-full h-12 border-t-2 border-arcade-ink bg-arcade-gold text-[13px] font-extrabold text-zinc-900">
          {items.length - shown}건 더 보기
        </button>
      )}
    </section>
  );
}
