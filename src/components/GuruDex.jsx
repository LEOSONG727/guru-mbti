// ─────────────────────────────────────────────────────────────
// v5 홈 "SELECT YOUR GURU" · 구루 도감 (레트로 트레이딩 카드 / 아케이드)
// ─────────────────────────────────────────────────────────────
import React, { useMemo, useState } from 'react';
import { Icon, ActivityBadge, SectorBadge, MbtiBadge, TickerBox, PositionTypeBadge, SecTrustBadge, StaleBadge } from './ui.jsx';
import { PortraitFrame } from './Portrait.jsx';
import { AvatarStack } from './AvatarStack.jsx';
import { LoadingBlock } from './SharedViews.jsx';
import { WatchlistStrip } from './WatchlistStrip.jsx';
import { buildDiscountPicks, buildStreakRadar, buildOptionRadar } from '../lib/radar.js';
import { searchStocks, rankTopNew, rankTopAdd, rankDisputed, quarterLabelKr } from '../lib/consensus.js';
import { topMoves, dexOneLiner, searchGurus, liveLabel } from '../lib/dex.js';
import { guruFamily, guruClassTitle, concentrationSegments } from '../lib/guruFamily.js';
import { filterDex, buildActionFeed, styleDef, actionLabel } from '../lib/filters.js';
import { StyleChips, ActionChips, ComboBar, ActionFeed, LatestTimeline } from './ArcadeFilters.jsx';
import { formatUsdKr, isUnmappedCusip } from '../lib/krFormat.js';
import { priceAsOf } from '../lib/priceDate.js';
import { getStockMeta } from '../data/koreanStockMeta.js';
import { buildPath, navigate } from '../lib/router.js';
import { GamesDeck } from './GamesDeck.jsx';
import { HomeReads } from './ReadCards.jsx';
import { NewYearBanner } from './NewYearBanner.jsx';
import { AlertSignup } from './AlertSignup.jsx';
import { AlertStickyBar } from './AlertCta.jsx';
import { SignalCard } from './SignalCard.jsx';
import { freshSignals } from '../lib/signalSource.js';

const nameOf = (h) => getStockMeta(h.ticker)?.nameKr || h.companyName || h.ticker;
const tickerText = (t) => (isUnmappedCusip(t) ? 'N/A' : t);
const QUICK_GURUS = ['warren-buffett', 'nps', 'cathie-wood', 'michael-burry', 'stanley-druckenmiller', 'ray-dalio', 'bill-ackman'];

// ── HP 바 스타일 세그먼트 게이지 (Top5 집중도) ──────────────────
export const CONCENTRATION_HELP = '전체 포트폴리오 중 가장 큰 5개 종목이 차지하는 비율';

/** ⓘ 짧은 설명 툴팁 — 마우스 hover·키보드 focus·모바일 탭 모두 지원 */
export function HelpTip({ text, label = '설명 보기' }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="w-4 h-4 rounded-full border-[1.5px] border-zinc-500 text-zinc-600 text-[9.5px] font-black leading-none flex items-center justify-center hover:border-zinc-900 hover:text-zinc-900"
      >
        i
      </button>
      {open && (
        <span role="tooltip" className="absolute left-1/2 -translate-x-1/2 top-6 z-30 w-[200px] rounded-md border-2 border-arcade-ink bg-arcade-ink text-white text-[11.5px] font-semibold leading-snug px-2.5 py-1.5" data-testid="help-tip">
          {text}
        </span>
      )}
    </span>
  );
}

// ── HP 바 스타일 세그먼트 게이지 (상위 5종목 집중도) ─────────────
export function SegmentGauge({ value, color, showLabel = true }) {
  const filled = concentrationSegments(value);
  const shown = value === null || value === undefined ? '-' : `${Number(value).toFixed(1)}%`;
  const bar = (
    <span className="flex-1 flex gap-[3px] p-[3px] rounded bg-arcade-ink" aria-hidden="true">
      {Array.from({ length: 10 }, (_, i) => (
        <span key={i} className="flex-1 h-2.5 rounded-[1px]" style={{ background: i < filled ? color : '#3F3F46' }} />
      ))}
    </span>
  );
  const meter = { role: 'meter', 'aria-label': '상위 5종목 집중도', 'aria-valuenow': Number(value) || 0, 'aria-valuemin': 0, 'aria-valuemax': 100, title: CONCENTRATION_HELP };
  if (!showLabel) {
    return (
      <div className="flex items-center gap-2" {...meter}>
        {bar}
        <span className="font-stat text-[12px] font-bold text-zinc-900 w-[52px] text-right">{shown}</span>
      </div>
    );
  }
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[12px] font-extrabold text-zinc-700">
          <span className="hidden sm:inline" data-testid="gauge-label">상위 5종목 집중도</span>
          <span className="sm:hidden">상위5 집중도</span>
          <HelpTip text={CONCENTRATION_HELP} label="상위 5종목 집중도 설명" />
        </span>
        <span className="font-stat text-[12.5px] font-black text-zinc-900">{shown}</span>
      </div>
      <div className="flex" {...meter}>
        {bar}
      </div>
    </div>
  );
}

// ── 1. 히어로: SELECT YOUR GURU + 통합 검색 ─────────────────────
function HeroSearch({ data }) {
  const [q, setQ] = useState('');
  const gurus = useMemo(() => searchGurus(q, data.gurus, 4), [q, data.gurus]);
  const stocks = useMemo(() => (q.trim() ? searchStocks(q, data.stocks, 6) : []), [q, data.stocks]);
  const first = gurus[0] ? ['guru', gurus[0].id] : stocks[0] ? ['stock', stocks[0].ticker] : null;
  const quick = QUICK_GURUS.map((id) => data.gurusById[id]).filter((g) => g && data.holdingsByGuru[g.id]?.length);

  return (
    <section className="text-center space-y-5 pt-1">
      <div className="space-y-3">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-arcade-ink text-white">
          <span className="w-2 h-2 rounded-full bg-[#F43F5E] arcade-blink" aria-hidden="true" />
          <span className="font-arcade text-[11px]">{liveLabel(data.latestPeriod)}</span>
        </div>
        <h1 className="font-arcade text-[30px] md:text-[48px] leading-none text-zinc-900">SELECT YOUR GURU</h1>
        <p className="text-[15px] md:text-[17px] font-bold text-zinc-700">월가 구루와 국민연금, 이번 분기에 뭐 샀을까? SEC 공식 13F로 넘겨보세요.</p>
      </div>
      <div className="relative max-w-[700px] mx-auto text-left">
        <Icon name="search" size={20} className="absolute left-5 top-[30px] -translate-y-1/2 text-zinc-500 pointer-events-none" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && first) navigate(first[0], [first[1]]);
          }}
          placeholder="구루·종목·티커 검색 (예: 국민연금, NVDA)"
          aria-label="기관·종목 통합 검색"
          className="arcade-card w-full h-[60px] pl-14 pr-5 text-[16px] font-bold text-zinc-900 placeholder-zinc-400 outline-none focus:shadow-[4px_4px_0_#E11D48]"
        />
        {q.trim() && (
          <div className="arcade-card absolute left-0 right-0 top-[70px] z-30 overflow-hidden">
            {gurus.length > 0 && <div className="px-4 pt-3 pb-1 font-arcade text-[10.5px] tracking-wider text-zinc-500">GURU</div>}
            {gurus.map((g) => (
              <a key={g.id} href={buildPath('guru', [g.id])} className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-arcade-cream text-left">
                <PortraitFrame guru={g} size={32} showInitial={false} />
                <span className="font-extrabold text-[14px] text-zinc-900 shrink-0">{g.nameKr}</span>
                <span className="block flex-1 min-w-0 text-[12px] text-zinc-500 truncate">{g.firmName}</span>
                <span className="ml-auto text-[11px] font-extrabold shrink-0" style={{ color: guruFamily(g).color }}>
                  {guruClassTitle(g)}
                </span>
              </a>
            ))}
            {stocks.length > 0 && <div className="px-4 pt-3 pb-1 font-arcade text-[10.5px] tracking-wider text-zinc-500">STOCK</div>}
            {stocks.map((s) => (
              <a key={s.ticker} href={buildPath('stock', [s.ticker])} className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-arcade-cream text-left">
                <span className="font-stat font-black text-[12px] w-14 shrink-0 text-zinc-900">{tickerText(s.ticker)}</span>
                <span className="block flex-1 min-w-0 font-bold text-[14px] text-zinc-800 truncate">{s.nameKr || s.companyName}</span>
                <span className="ml-auto text-[12px] font-bold text-zinc-500 shrink-0">{s.holderCount ? `구루 ${s.holderCount}명 보유` : '보유 구루 없음'}</span>
              </a>
            ))}
            {!gurus.length && !stocks.length && <p className="px-4 py-5 text-[13px] text-zinc-500">검색 결과가 없습니다.</p>}
          </div>
        )}
      </div>
      <div className="flex flex-wrap justify-center gap-2.5 max-w-[800px] mx-auto">
        {quick.map((g) => (
          <a key={g.id} href={buildPath('guru', [g.id])} className="group arcade-btn bg-white pl-1 pr-3 h-10 text-[13px] text-zinc-900">
            <PortraitFrame guru={g} size={28} showInitial={false} className="!rounded-[4px]" />
            {g.nameKr}
          </a>
        ))}
      </div>
    </section>
  );
}

// ── 2. 이번 분기 인기 종목 ────────────────────────────────────
const POP_TABS = [
  ['new', '신규매수 TOP'],
  ['add', '추가매수 TOP'],
  ['dispute', '의견 대립 TOP'],
];

function PopularStocks({ data }) {
  const [tab, setTab] = useState('new');
  const [npsOnly, setNpsOnly] = useState(false);
  const base = data.consensusStocks || data.stocks;
  const npsSet = useMemo(
    () => (data.npsId ? new Set((data.holdingsByGuru[data.npsId] || []).filter((h) => (h.positionType || 'STOCK') === 'STOCK' && h.weight > 0).map((h) => h.ticker)) : null),
    [data],
  );
  const universe = useMemo(() => (npsOnly && npsSet ? base.filter((s) => npsSet.has(s.ticker)) : base), [base, npsOnly, npsSet]);
  const items = useMemo(() => (tab === 'new' ? rankTopNew(universe, 5) : tab === 'add' ? rankTopAdd(universe, 5) : rankDisputed(universe, 5)), [tab, universe]);

  return (
    <section className="arcade-card overflow-hidden">
      <header className="px-5 pt-5 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="font-arcade text-[11px] text-zinc-500">HOT STOCKS · {quarterLabelKr(data.quarter)}</div>
          <h2 className="text-[19px] font-black text-zinc-900">이번 분기 인기 종목</h2>
        </div>
        {data.npsId && (
          <div className="flex gap-2">
            <button onClick={() => setNpsOnly(false)} aria-pressed={!npsOnly} className={`arcade-btn h-9 px-3 text-[12px] ${!npsOnly ? 'bg-arcade-ink text-white' : 'bg-white text-zinc-800'}`}>
              전체
            </button>
            <button onClick={() => setNpsOnly(true)} aria-pressed={npsOnly} className={`arcade-btn h-9 px-3 text-[12px] ${npsOnly ? 'bg-arcade-ink text-white' : 'bg-white text-zinc-800'}`}>
              🇰🇷 국민연금 보유만
            </button>
          </div>
        )}
      </header>
      <div className="px-5 pb-3 flex gap-2 overflow-x-auto" role="tablist">
        {POP_TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`arcade-btn shrink-0 h-9 px-3 text-[12.5px] ${tab === k ? 'bg-arcade-gold text-zinc-900' : 'bg-white text-zinc-700'}`}>
            {label}
          </button>
        ))}
      </div>
      <ol className="border-t-2 border-arcade-ink">
        {items.map((s, i) => (
          <li key={s.ticker}>
            <a href={buildPath('stock', [s.ticker])} className="w-full flex items-center gap-3 px-5 py-3 hover:bg-arcade-cream text-left border-b border-dashed border-zinc-300 last:border-0">
              <span className="font-arcade w-6 text-[14px] text-zinc-400 shrink-0">{i + 1}</span>
              <TickerBox ticker={tickerText(s.ticker)} size={38} />
              <span className="flex-1 min-w-0">
                <span className="flex items-center gap-1.5 min-w-0">
                  <span className="block min-w-0 text-[14.5px] font-extrabold text-zinc-900 truncate">{s.nameKr || s.companyName}</span>
                  <SectorBadge sector={s.sector} />
                </span>
                <span className="text-[12px] text-zinc-500 truncate block">
                  {s.holders
                    .filter((h) => (tab === 'new' ? h.kind === 'new' : tab === 'add' ? h.kind === 'add' : h.kind !== 'hold'))
                    .map((h) => data.gurusById[h.guruId]?.nameKr)
                    .filter(Boolean)
                    .slice(0, 3)
                    .join(', ')}
                </span>
              </span>
              <span className="text-right shrink-0 font-stat">
                {tab === 'dispute' ? (
                  <span className="text-[12.5px] font-black">
                    <span className="text-arcade-rose">▲{s.buyCount}</span> <span className="text-zinc-500">vs</span> <span className="text-arcade-sky">▼{s.sellCount}</span>
                  </span>
                ) : (
                  <span className="text-[13px] font-black text-arcade-rose">{tab === 'new' ? `신규 ${s.newCount}` : `추가 ${s.addCount}`}명</span>
                )}
                <span className="block text-[11px] font-bold text-zinc-500">보유 {s.holderCount}명</span>
              </span>
            </a>
          </li>
        ))}
        {items.length === 0 && <li className="px-5 py-8 text-center text-[13px] text-zinc-500">해당하는 종목이 없습니다.</li>}
      </ol>
      <div className="flex items-center justify-between px-5 py-3 border-t-2 border-arcade-ink bg-arcade-cream">
        {data.npsId ? (
          <span className="flex flex-wrap gap-x-3 gap-y-1">
            <button onClick={() => navigate('consensus', [], { nps: 'overlap' })} className="text-[12.5px] font-bold text-zinc-600 hover:text-zinc-900">
              🇰🇷 국민연금 vs 월가 구루 →
            </button>
            <a href="/korea-funds" className="text-[12.5px] font-bold text-zinc-600 hover:text-zinc-900">
              국민연금·KIC 미국주식 →
            </a>
          </span>
        ) : (
          <span />
        )}
        <button onClick={() => navigate('consensus')} className="arcade-btn bg-white h-8 px-3 text-[12.5px] text-zinc-900">
          더 보기 <Icon name="chevron-right" size={14} />
        </button>
      </div>
    </section>
  );
}

// ── 3. 구루 도감 카드 ──────────────────────────────────────────
function MoveRow({ h }) {
  return (
    <li className="flex items-center gap-2 min-w-0">
      <span className="font-stat font-black text-[12px] w-[50px] shrink-0 text-zinc-900 truncate">{tickerText(h.ticker)}</span>
      <span className="text-[13px] font-bold text-zinc-800 truncate flex-1 min-w-0">{nameOf(h)}</span>
      {(h.positionType || 'STOCK') !== 'STOCK' ? <PositionTypeBadge type={h.positionType} /> : <ActivityBadge kind={h.kind} pct={h.pct} />}
    </li>
  );
}

const sortForAction = (a, b) => (b.kind === 'new') - (a.kind === 'new') || (b.weight || (b.prevValueUsd || 0) / 1e12) - (a.weight || (a.prevValueUsd || 0) / 1e12);

export function GuruDexCard({ guru, holdings, actionFilter = 'all', matched = null }) {
  const [side, setSide] = useState('buys');
  const fam = guruFamily(guru);
  const moves = useMemo(() => topMoves(holdings, 3), [holdings]);
  const filtered = useMemo(() => (matched ? [...matched].sort(sortForAction) : null), [matched]);
  const list = filtered ? filtered.slice(0, 3) : moves[side];
  return (
    <article className="group arcade-card overflow-hidden flex flex-col" data-testid="dex-card">
      <div className="flex items-center justify-between px-4 h-9 border-b-2 border-arcade-ink" style={{ background: fam.color }}>
        <span className="text-[12.5px] font-black tracking-tight" style={{ color: fam.onColor || '#fff' }}>{guruClassTitle(guru)}</span>
        {guru.category !== 'institution' && guru.mbtiType ? (
          <span className="font-arcade text-[11.5px] tracking-wider" style={{ color: fam.onColor || '#fff' }}>{guru.mbtiType}</span>
        ) : (
          <span className="font-arcade text-[11.5px] tracking-wider" style={{ color: fam.onColor || '#fff' }}>FUND</span>
        )}
      </div>
      <div className="p-4 flex-1 flex flex-col gap-3.5">
        <header className="flex items-start gap-3">
          <PortraitFrame guru={guru} size={72} />
          <div className="min-w-0 flex-1 space-y-1">
            <h3 className="text-[18px] font-black text-zinc-900 leading-tight">{guru.nameKr}</h3>
            <p className="text-[12px] text-zinc-500 truncate">{guru.firmName}</p>
            <div className="flex flex-wrap gap-1">
              {guru.isStale && <StaleBadge period={guru.periodOfReport} />}
              {!guru.isStale && guru.portfolioValueUsd ? <span className="font-stat text-[11.5px] font-bold text-zinc-700">{formatUsdKr(guru.portfolioValueUsd)}</span> : null}
            </div>
          </div>
        </header>
        <SegmentGauge value={guru.top5Weight} color={fam.color} />
        <p className="text-[13px] font-semibold text-zinc-700 leading-snug break-keep">{dexOneLiner(guru, holdings)}</p>
        {filtered ? (
          <div className="flex items-center justify-between h-9 px-3 rounded-lg border-2 border-arcade-ink bg-arcade-cream" data-testid="card-action-filter">
            <span className="text-[12.5px] font-extrabold text-zinc-800">{actionLabel(actionFilter)}</span>
            <span className="font-stat text-[12.5px] font-black text-zinc-900">{filtered.length}건</span>
          </div>
        ) : (
        <div className="grid grid-cols-2 gap-2" role="tablist">
          {[
            ['buys', '매수', moves.buyCount, 'bg-arcade-rose-soft text-rose-700'],
            ['sells', '매도', moves.sellCount, 'bg-arcade-sky-soft text-arcade-sky'],
          ].map(([k, kindLabel, cnt, on]) => (
            <button
              key={k}
              role="tab"
              aria-selected={side === k}
              onClick={() => setSide(k)}
              className={`arcade-btn h-9 px-2 inline-flex items-center justify-center gap-1 whitespace-nowrap ${side === k ? on : 'bg-white text-zinc-600'}`}
            >
              <span className="font-arcade text-[11px] leading-none">TOP 3</span>
              <span className="text-[12px] font-extrabold leading-none">{kindLabel}</span>
              <span className="font-stat text-[12px] font-black opacity-80 leading-none">{cnt}</span>
            </button>
          ))}
        </div>
        )}
        <ul className="space-y-2 min-h-[86px]">
          {list.map((h) => (
            <MoveRow key={`${h.ticker}-${h.positionType}`} h={h} />
          ))}
          {list.length === 0 && <li className="text-[12.5px] text-zinc-500 py-2">이번 분기 {side === 'buys' ? '매수' : '매도'} 내역이 없어요.</li>}
          {filtered && filtered.length > 3 && <li className="text-[12px] font-bold text-zinc-600 break-keep">외 {filtered.length - 3}건 · 카드 열기에서 확인</li>}
          {!filtered && moves.optionMoves > 0 && (
            <li className="text-[11.5px] font-semibold text-zinc-600 break-keep leading-snug" data-testid="option-note">
              옵션(콜·풋) {moves.optionMoves}건 별도 집계 · 카드 열기에서 확인
            </li>
          )}
        </ul>
        <a href={buildPath('guru', [guru.id])} className="arcade-btn mt-auto h-10 bg-arcade-ink text-white text-[13px]">
          카드 열기 <Icon name="arrow-right" size={14} />
        </a>
      </div>
    </article>
  );
}

export function GuruDexGrid({ data, limit = 9, title = 'SELECT GURU', initialStyle = 'all', initialAction = 'all', initialView = 'cards' }) {
  const [style, setStyle] = useState(initialStyle);
  const [action, setAction] = useState(initialAction);
  const [view, setView] = useState(initialView);
  const [sort, setSort] = useState('latest');
  const [showAll, setShowAll] = useState(false);
  const results = useMemo(() => filterDex(data, { style, action, sort }), [data, style, action, sort]);
  const current = results;
  const shown = showAll ? current : current.slice(0, limit);
  const feedCount = useMemo(() => (view === 'feed' ? buildActionFeed(data, { style, action }).length : 0), [data, style, action, view]);
  const reset = () => {
    setStyle('all');
    setAction('all');
  };

  return (
    <section className="space-y-4" id="dex">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h2 className="font-arcade text-[22px] md:text-[26px] text-zinc-900 leading-none">{title}</h2>
          <p className="text-[13px] font-semibold text-zinc-600 mt-1.5">성향 × 이번 분기 액션을 겹쳐서 누가 무엇을 샀고 팔았는지 바로 찾으세요</p>
        </div>
        <div className="flex gap-2" role="group" aria-label="보기 전환">
          {[
            ['cards', '도감 카드'],
            ['feed', '액션 모아보기'],
          ].map(([k, label]) => (
            <button key={k} onClick={() => setView(k)} aria-pressed={view === k} className={`arcade-btn h-9 px-3.5 text-[12.5px] ${view === k ? 'bg-arcade-rose text-white' : 'bg-white text-zinc-800'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="arcade-card p-3.5 md:p-4 space-y-3">
        <div className="flex items-center gap-2">
          <span className="font-arcade text-[10px] text-white bg-arcade-ink px-1.5 py-0.5 rounded shrink-0">1P</span>
          <span className="text-[12.5px] font-extrabold text-zinc-800">성향·유형</span>
        </div>
        <StyleChips value={style} onChange={setStyle} />
        <div className="flex items-center gap-2 pt-1">
          <span className="font-arcade text-[10px] text-white bg-arcade-rose px-1.5 py-0.5 rounded shrink-0">2P</span>
          <span className="text-[12.5px] font-extrabold text-zinc-800">이번 분기 액션</span>
        </div>
        <ActionChips value={action} onChange={setAction} />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <ComboBar style={style} action={view === 'feed' && action === 'all' ? 'action' : action} count={view === 'feed' ? feedCount : current.length} unit={view === 'feed' ? '건' : '곳'} onReset={reset} />
        {view === 'cards' && style !== 'latest' && (
          <div className="flex gap-2" role="group" aria-label="정렬">
            {[
              ['latest', '최신 제출 순'],
              ['value', '운용 규모 순'],
            ].map(([k, label]) => (
              <button key={k} onClick={() => setSort(k)} aria-pressed={sort === k} className={`arcade-btn h-8 px-3 text-[12px] ${sort === k ? 'bg-arcade-ink text-white' : 'bg-white text-zinc-800'}`}>
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {view === 'feed' ? (
        <ActionFeed data={data} style={style} action={action} />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 md:gap-6">
            {shown.map((r) => (
              <GuruDexCard key={r.guru.id} guru={r.guru} holdings={data.holdingsByGuru[r.guru.id] || []} actionFilter={action} matched={action === 'all' ? null : r.holdings} />
            ))}
          </div>
          {current.length === 0 && (
            <p className="arcade-inset text-center text-[13.5px] font-semibold text-zinc-700 py-8" data-testid="dex-empty">
              이 조합({styleDef(style).label} × {actionLabel(action)})에 해당하는 구루가 없어요. 필터를 넓혀 보세요.
            </p>
          )}
          <div className="flex flex-col items-center gap-3">
            {!showAll && current.length > limit && (
              <button onClick={() => setShowAll(true)} className="arcade-btn bg-arcade-gold h-11 px-6 text-[13.5px] text-zinc-900">
                <span className="font-arcade text-[11px]">MORE</span> {current.length - limit}곳 더 보기
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}

// ── 오늘의 아케이드 레이더 스포트라이트 (할인 · 연속 매집 · 옵션) ──
const HUB_SHORTCUTS = [
  { href: '/radar', label: '레이더 전체', icon: 'crosshair' },
  { href: '/vs', label: '구루 VS 대결', icon: 'scale' },
  { href: '/themes', label: '테마별 월가 픽', icon: 'layers' },
  { href: '/quiz', label: '30초 퀴즈', icon: 'zap' },
  { href: '/season', label: '공시 시즌', icon: 'calendar' },
  { href: '/korea-funds', label: '국민연금·KIC', icon: 'flag' },
  { href: '/seohak', label: '서학개미 vs 구루', icon: 'users' },
];

function TodayArcadeRadar({ data, prices }) {
  const priceDate = priceAsOf(prices);
  const discountPicks = useMemo(() => buildDiscountPicks(data, prices, { limit: 3 }), [data, prices]);
  const streakPicks = useMemo(() => buildStreakRadar(data, { limit: 3 }).accumulating.slice(0, 3), [data]);
  const optionPicks = useMemo(() => {
    const opt = buildOptionRadar(data, { limit: 3 });
    return [...opt.puts, ...opt.calls]
      .sort((a, b) => b.guruCount - a.guruCount || b.totalValueUsd - a.totalValueUsd)
      .slice(0, 3);
  }, [data]);

  return (
    <section className="arcade-card overflow-hidden" data-testid="home-radar-spotlight">
      <div className="arcade-bar">
        <span className="flex items-center gap-2 min-w-0">
          <span className="font-arcade text-[11px] text-arcade-gold">TODAY&apos;S ARCADE RADAR</span>
          <span className="hidden sm:inline text-[12px] font-bold text-zinc-300">할인주 · 연속 매집 · 옵션 베팅 요약</span>
        </span>
        <a href="/radar" className="arcade-btn h-8 px-3 bg-arcade-gold text-zinc-900 text-[11.5px] shrink-0">
          전체 레이더 <Icon name="arrow-right" size={13} />
        </a>
      </div>

      <div className="p-4 md:p-5 grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* 1. 거장보다 싼 주식 */}
        <div className="arcade-inset overflow-hidden flex flex-col">
          <div className="arcade-subbar py-2.5 px-4">
            <span className="text-[13px] font-black text-zinc-900">
              거장보다 싼 주식
              {priceDate && <span className="ml-1.5 text-[11px] font-semibold text-zinc-500" data-testid="home-price-date">{priceDate.label}</span>}
            </span>
            <a href="/radar?tab=discount" className="font-arcade text-[10px] text-arcade-green hover:underline">DISCOUNT →</a>
          </div>
          <div className="p-3 space-y-2 flex-1">
            {discountPicks.length > 0 ? (
              discountPicks.map((p) => (
                <a
                  key={p.ticker}
                  href={buildPath('stock', [p.ticker])}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white border border-zinc-300 hover:border-arcade-ink text-left transition"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-stat text-[12px] font-black text-zinc-900 shrink-0">{p.ticker}</span>
                      <span className="block min-w-0 text-[12.5px] font-bold text-zinc-700 truncate">{p.nameKr || p.companyName}</span>
                    </div>
                    <div className="font-stat text-[11px] font-semibold text-zinc-500">
                      주가 ${p.currentPrice.toFixed(2)} · 보고 ${p.reportedPrice.toFixed(2)}
                    </div>
                  </div>
                  <span className="font-stat text-[12px] font-black px-2 py-0.5 rounded bg-arcade-green-soft text-emerald-700 border border-arcade-green/40 shrink-0">
                    {p.discountPct.toFixed(1)}%
                  </span>
                </a>
              ))
            ) : (
              <div className="py-5 px-3 text-center space-y-2">
                <p className="text-[12.5px] font-semibold text-zinc-600 break-keep">
                  {prices?.status === 'loading' ? '일일 종가 스냅샷 불러오는 중…' : '할인 종목은 레이더에서 바로 확인할 수 있어요.'}
                </p>
                <a href="/radar?tab=discount" className="arcade-btn h-8 px-3 bg-white text-zinc-800 text-[11.5px]">
                  할인주 레이더 보기
                </a>
              </div>
            )}
          </div>
        </div>

        {/* 2. 연속 매집 스트릭 */}
        <div className="arcade-inset overflow-hidden flex flex-col">
          <div className="arcade-subbar py-2.5 px-4">
            <span className="text-[13px] font-black text-zinc-900">연속 매집 콤보</span>
            <a href="/radar?tab=streak" className="font-arcade text-[10px] text-arcade-rose hover:underline">STREAK →</a>
          </div>
          <div className="p-3 space-y-2 flex-1">
            {streakPicks.length > 0 ? (
              streakPicks.map((s) => (
                <a
                  key={s.ticker}
                  href={buildPath('stock', [s.ticker])}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white border border-zinc-300 hover:border-arcade-ink text-left transition"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-stat text-[12px] font-black text-zinc-900 shrink-0">{s.ticker}</span>
                      <span className="block min-w-0 text-[12.5px] font-bold text-zinc-700 truncate">{s.nameKr || s.companyName}</span>
                    </div>
                    <div className="font-stat text-[11px] font-semibold text-zinc-500">
                      구루 {s.guruCount}곳 연속 매집 · 평균 {s.avgWeight.toFixed(1)}%
                    </div>
                  </div>
                  <span className="font-stat text-[11.5px] font-black px-2 py-0.5 rounded bg-arcade-rose-soft text-rose-700 border border-arcade-rose/40 shrink-0">
                    {s.maxStreak}Q COMBO
                  </span>
                </a>
              ))
            ) : (
              <p className="py-6 text-center text-[12.5px] font-semibold text-zinc-500">2분기 이상 연속 매집 종목을 집계 중입니다.</p>
            )}
          </div>
        </div>

        {/* 3. PUT / CALL 옵션 베팅 */}
        <div className="arcade-inset overflow-hidden flex flex-col">
          <div className="arcade-subbar py-2.5 px-4">
            <span className="text-[13px] font-black text-zinc-900">PUT · CALL 옵션 베팅</span>
            <a href="/radar?tab=options" className="font-arcade text-[10px] text-arcade-sky hover:underline">OPTIONS →</a>
          </div>
          <div className="p-3 space-y-2 flex-1">
            {optionPicks.length > 0 ? (
              optionPicks.map((o) => {
                const isPut = o.positionType === 'PUT';
                return (
                  <a
                    key={`${o.positionType}-${o.ticker}`}
                    href={buildPath('stock', [o.ticker])}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white border border-zinc-300 hover:border-arcade-ink text-left transition"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-stat text-[12px] font-black text-zinc-900 shrink-0">{o.ticker}</span>
                        <span className="block min-w-0 text-[12.5px] font-bold text-zinc-700 truncate">{o.nameKr || o.companyName}</span>
                      </div>
                      <div className="font-stat text-[11px] font-semibold text-zinc-500">
                        구루 {o.guruCount}곳 · {formatUsdKr(o.totalValueUsd)}
                      </div>
                    </div>
                    <span
                      className={`font-arcade text-[10.5px] px-2 py-0.5 rounded border shrink-0 ${
                        isPut
                          ? 'bg-arcade-sky-soft text-arcade-sky border-arcade-sky'
                          : 'bg-arcade-rose-soft text-rose-700 border-arcade-rose'
                      }`}
                    >
                      {o.positionType}
                    </span>
                  </a>
                );
              })
            ) : (
              <p className="py-6 text-center text-[12.5px] font-semibold text-zinc-500">이번 분기 활성 옵션 포지션이 없습니다.</p>
            )}
          </div>
        </div>
      </div>

      <div className="bg-arcade-cream border-t-2 border-arcade-ink px-4 md:px-5 py-3 flex flex-wrap items-center gap-2">
        <span className="font-arcade text-[10px] text-zinc-500 mr-1">ARCADE HUBS</span>
        {HUB_SHORTCUTS.map((s) => (
          <a key={s.href} href={s.href} className="arcade-btn h-8 px-3 bg-white text-zinc-800 text-[12px]">
            <Icon name={s.icon === 'flag' ? 'globe' : s.icon} size={13} />
            <span>{s.label}</span>
          </a>
        ))}
      </div>
    </section>
  );
}

function LiveSignalStrip({ data, signals }) {
  const list = freshSignals(signals?.signals, 3, { onePerGuru: true }); // v34: 지난 13F 를 다시 쓴 기사와 같은 구루의 겹친 소식은 홈에서 뺀다
  if (!list.length) return null;
  return (
    <section className="arcade-card overflow-hidden" data-testid="home-live-signals">
      <div className="bg-arcade-ink text-white px-5 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full bg-[#10B981] shrink-0" aria-hidden="true" />
          <span className="font-arcade text-[12px] text-arcade-gold shrink-0">LIVE SIGNAL</span>
          <h2 className="text-[14.5px] md:text-[15.5px] font-black text-white break-keep">구루 실시간 발언 · SEC 속보</h2>
        </div>
        <a href="/radar?tab=live" className="font-arcade text-[10.5px] text-arcade-gold hover:underline shrink-0 whitespace-nowrap">
          ALL LIVE →
        </a>
      </div>
      <div className="p-4 md:p-5 bg-arcade-cream space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {list.map((sig) => (
            <SignalCard key={sig.id} signal={sig} data={data} compact />
          ))}
        </div>
        <p className="text-[11px] font-semibold text-zinc-500 break-keep">
          말(최근 발언·속보) vs 행동(최신 13F 보유) 비교 · 참고용 · 투자 권유 아님
        </p>
      </div>
    </section>
  );
}

// ── 홈 ────────────────────────────────────────────────────────
export function HomeView({ data, savedMbti, prices = null, signals = null }) {
  if (data.status !== 'ready') return <LoadingBlock />;
  return (
    <div className="w-full max-w-[1150px] mx-auto px-4 py-8 md:py-10 space-y-8 md:space-y-10">
      <HeroSearch data={data} />
      {/* v30: 첫 화면은 글과 공시 자료로 시작한다 (게임은 아래로) */}
      <HomeReads />
      <TodayArcadeRadar data={data} prices={prices} />
      <LiveSignalStrip data={data} signals={signals} />
      <WatchlistStrip data={data} prices={prices} />
      <LatestTimeline data={data} />
      <div className="flex justify-center">
        {data.isSec ? (
          <span className="arcade-card px-3 py-1.5">
            <SecTrustBadge periodOfReport={data.latestPeriod} compact />
          </span>
        ) : (
          <span className="arcade-inset text-[12px] font-bold text-zinc-900 bg-arcade-gold/50 px-3 py-1.5">오프라인 샘플 데이터 표시 중 — {data.error}</span>
        )}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8">
          <PopularStocks data={data} />
        </div>
        <aside className="lg:col-span-4 arcade-card overflow-hidden">
          <div className="bg-arcade-ink text-white px-5 py-3 flex items-center justify-between">
            <span className="font-arcade text-[13px]">PLAYER 1</span>
            <span className="font-arcade text-[11px] text-arcade-gold">INSERT COIN</span>
          </div>
          <div className="p-5 space-y-3">
            <div className="flex items-center gap-3">
              <AvatarStack size={44} />
              <span className="text-[12px] font-bold text-zinc-600 leading-snug">버핏 · 캐시 우드 · 버리 · 국민연금
                <br />
                중 나는 누구?</span>
            </div>
            <h3 className="text-[19px] font-black text-zinc-900 leading-snug">{savedMbti ? `내 유형 ${savedMbti}와 닮은 구루는?` : '나는 어떤 구루와 닮았을까?'}</h3>
            <p className="text-[13.5px] text-zinc-600">12문항, 2분이면 끝나요. 같은 성향 구루들이 이번 분기에 담은 종목까지 바로 보여드려요.</p>
            <button onClick={() => navigate('mbti', savedMbti ? ['result'] : [])} className="arcade-btn w-full h-12 bg-arcade-rose text-white text-[14px]">
              <span className="font-arcade text-[13px]">{savedMbti ? 'CONTINUE' : 'START MBTI'}</span>
              <span className="text-[13px]">{savedMbti ? '내 결과 보기' : '내 구루 찾기'}</span>
            </button>
            {/* v14: 질문 대신 보유 종목으로 닮은 구루 찾기 */}
            <a href="/match" className="arcade-btn w-full h-11 bg-white text-zinc-900 text-[13px]">
              <Icon name="target" size={15} /> 내 보유 종목으로 찾기
            </a>
          </div>
        </aside>
      </div>
      {/* v23: 게임 네 가지 (투자 MBTI · 예측 · 타임머신 · 팩폭 심사) · v24: 새해 카드 띠는 설 다음 주까지만 보인다 */}
      <div className="space-y-4">
        <NewYearBanner />
        <GamesDeck savedMbti={savedMbti} />
      </div>
      {/* v8: 13F 알림 신청 — v19: 긴 구루 도감 뒤(맨 아래)에서 도감 앞으로 올림 */}
      <div className="max-w-[760px] mx-auto w-full">
        <AlertSignup sourcePage="home" />
      </div>
      <GuruDexGrid data={data} />
      <AlertStickyBar sourcePage="home" />
    </div>
  );
}
