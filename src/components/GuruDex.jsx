// ─────────────────────────────────────────────────────────────
// v5 홈 "SELECT YOUR GURU" · 구루 도감 (레트로 트레이딩 카드 / 아케이드)
// ─────────────────────────────────────────────────────────────
import React, { useMemo, useState } from 'react';
import { Icon, ActivityBadge, SectorBadge, MbtiBadge, TickerBox, PositionTypeBadge, SecTrustBadge, LegacyBadge, StaleBadge } from './ui.jsx';
import { PortraitFrame } from './Portrait.jsx';
import { LoadingBlock } from './DataromaViews.jsx';
import { searchStocks, rankTopNew, rankTopAdd, rankDisputed, quarterLabelKr } from '../lib/consensus.js';
import { topMoves, dexOneLiner, searchGurus, liveLabel } from '../lib/dex.js';
import { guruFamily, guruClassTitle, concentrationSegments, FAMILIES, FAMILY_ORDER } from '../lib/guruFamily.js';
import { formatUsdKr, isUnmappedCusip } from '../lib/krFormat.js';
import { getStockMeta } from '../data/koreanStockMeta.js';
import { navigate } from '../lib/router.js';

const nameOf = (h) => getStockMeta(h.ticker)?.nameKr || h.companyName || h.ticker;
const tickerText = (t) => (isUnmappedCusip(t) ? 'N/A' : t);
const QUICK_GURUS = ['warren-buffett', 'nps', 'cathie-wood', 'michael-burry', 'stanley-druckenmiller', 'ray-dalio', 'bill-ackman'];

// ── HP 바 스타일 세그먼트 게이지 (Top5 집중도) ──────────────────
export function SegmentGauge({ value, color, label = 'TOP5' }) {
  const filled = concentrationSegments(value);
  const shown = value === null || value === undefined ? '-' : `${Number(value).toFixed(1)}%`;
  return (
    <div className="flex items-center gap-2" role="meter" aria-label="상위 5종목 집중도" aria-valuenow={Number(value) || 0} aria-valuemin={0} aria-valuemax={100}>
      <span className="font-arcade text-[10px] text-zinc-500 w-9 shrink-0">{label}</span>
      <span className="flex-1 flex gap-[3px] p-[3px] rounded bg-[#18181B]">
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} className="flex-1 h-2.5 rounded-[1px]" style={{ background: i < filled ? color : '#3F3F46' }} />
        ))}
      </span>
      <span className="font-stat text-[12px] font-bold text-zinc-900 w-[52px] text-right">{shown}</span>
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
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-[#18181B] text-white">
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
          className="arcade-card w-full h-[60px] pl-14 pr-5 text-[16px] font-bold text-zinc-900 placeholder-zinc-400 outline-none focus:shadow-[4px_4px_0_#F43F5E]"
        />
        {q.trim() && (
          <div className="arcade-card absolute left-0 right-0 top-[70px] z-30 overflow-hidden">
            {gurus.length > 0 && <div className="px-4 pt-3 pb-1 font-arcade text-[10px] text-zinc-500">GURU</div>}
            {gurus.map((g) => (
              <button key={g.id} onClick={() => navigate('guru', [g.id])} className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[#FBF3E4] text-left">
                <PortraitFrame guru={g} size={32} showInitial={false} />
                <span className="font-extrabold text-[14px] text-zinc-900">{g.nameKr}</span>
                <span className="text-[12px] text-zinc-500 truncate">{g.firmName}</span>
                <span className="ml-auto text-[11px] font-extrabold shrink-0" style={{ color: guruFamily(g).color }}>
                  {guruClassTitle(g)}
                </span>
              </button>
            ))}
            {stocks.length > 0 && <div className="px-4 pt-3 pb-1 font-arcade text-[10px] text-zinc-500">STOCK</div>}
            {stocks.map((s) => (
              <button key={s.ticker} onClick={() => navigate('stock', [s.ticker])} className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[#FBF3E4] text-left">
                <span className="font-stat font-black text-[12px] w-14 text-zinc-900">{tickerText(s.ticker)}</span>
                <span className="font-bold text-[14px] text-zinc-800 truncate">{s.nameKr || s.companyName}</span>
                <span className="ml-auto text-[12px] font-bold text-zinc-500 shrink-0">{s.holderCount ? `구루 ${s.holderCount}명 보유` : '보유 구루 없음'}</span>
              </button>
            ))}
            {!gurus.length && !stocks.length && <p className="px-4 py-5 text-[13px] text-zinc-500">검색 결과가 없습니다.</p>}
          </div>
        )}
      </div>
      <div className="flex flex-wrap justify-center gap-2.5 max-w-[800px] mx-auto">
        {quick.map((g) => (
          <button key={g.id} onClick={() => navigate('guru', [g.id])} className="arcade-btn bg-white pl-1 pr-3 h-10 text-[13px] text-zinc-900">
            <PortraitFrame guru={g} size={28} showInitial={false} className="!rounded-[4px]" />
            {g.nameKr}
          </button>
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
            <button onClick={() => setNpsOnly(false)} aria-pressed={!npsOnly} className={`arcade-btn h-9 px-3 text-[12px] ${!npsOnly ? 'bg-[#18181B] text-white' : 'bg-white text-zinc-800'}`}>
              전체
            </button>
            <button onClick={() => setNpsOnly(true)} aria-pressed={npsOnly} className={`arcade-btn h-9 px-3 text-[12px] ${npsOnly ? 'bg-[#18181B] text-white' : 'bg-white text-zinc-800'}`}>
              🇰🇷 국민연금 보유만
            </button>
          </div>
        )}
      </header>
      <div className="px-5 pb-3 flex gap-2 overflow-x-auto" role="tablist">
        {POP_TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`arcade-btn shrink-0 h-9 px-3 text-[12.5px] ${tab === k ? 'bg-[#FDE68A] text-zinc-900' : 'bg-white text-zinc-700'}`}>
            {label}
          </button>
        ))}
      </div>
      <ol className="border-t-2 border-[#18181B]">
        {items.map((s, i) => (
          <li key={s.ticker}>
            <button onClick={() => navigate('stock', [s.ticker])} className="w-full flex items-center gap-3 px-5 py-3 hover:bg-[#FBF3E4] text-left border-b border-dashed border-zinc-300 last:border-0">
              <span className="font-arcade w-6 text-[14px] text-zinc-400">{i + 1}</span>
              <TickerBox ticker={tickerText(s.ticker)} size={38} />
              <span className="flex-1 min-w-0">
                <span className="flex items-center gap-1.5">
                  <span className="text-[14.5px] font-extrabold text-zinc-900 truncate">{s.nameKr || s.companyName}</span>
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
                    <span className="text-rose-600">▲{s.buyCount}</span> <span className="text-zinc-300">vs</span> <span className="text-sky-700">▼{s.sellCount}</span>
                  </span>
                ) : (
                  <span className="text-[13px] font-black text-rose-600">{tab === 'new' ? `신규 ${s.newCount}` : `추가 ${s.addCount}`}명</span>
                )}
                <span className="block text-[11px] font-bold text-zinc-500">보유 {s.holderCount}명</span>
              </span>
            </button>
          </li>
        ))}
        {items.length === 0 && <li className="px-5 py-8 text-center text-[13px] text-zinc-500">해당하는 종목이 없습니다.</li>}
      </ol>
      <div className="flex items-center justify-between px-5 py-3 border-t-2 border-[#18181B] bg-[#FBF8F1]">
        {data.npsId ? (
          <button onClick={() => navigate('consensus', [], { nps: 'overlap' })} className="text-[12.5px] font-bold text-zinc-600 hover:text-zinc-900">
            🇰🇷 국민연금 vs 월가 구루 →
          </button>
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
      <span className="text-[13px] font-bold text-zinc-800 truncate flex-1">{nameOf(h)}</span>
      {(h.positionType || 'STOCK') !== 'STOCK' ? <PositionTypeBadge type={h.positionType} /> : <ActivityBadge kind={h.kind} pct={h.pct} />}
    </li>
  );
}

export function GuruDexCard({ guru, holdings }) {
  const [side, setSide] = useState('buys');
  const fam = guruFamily(guru);
  const moves = useMemo(() => topMoves(holdings, 3), [holdings]);
  const list = moves[side];
  return (
    <article className="arcade-card overflow-hidden flex flex-col" data-testid="dex-card">
      <div className="flex items-center justify-between px-4 h-9 border-b-2 border-[#18181B]" style={{ background: fam.color }}>
        <span className="text-[12.5px] font-black tracking-tight" style={{ color: fam.onColor || '#fff' }}>{guruClassTitle(guru)}</span>
        {guru.category !== 'institution' && guru.mbtiType ? <span className="font-arcade text-[11px]" style={{ color: fam.onColor || '#fff' }}>{guru.mbtiType}</span> : <span className="font-arcade text-[11px]" style={{ color: fam.onColor || '#fff' }}>FUND</span>}
      </div>
      <div className="p-4 flex-1 flex flex-col gap-3.5">
        <header className="flex items-start gap-3">
          <PortraitFrame guru={guru} size={72} />
          <div className="min-w-0 flex-1 space-y-1">
            <h3 className="text-[18px] font-black text-zinc-900 leading-tight">{guru.nameKr}</h3>
            <p className="text-[12px] text-zinc-500 truncate">{guru.firmName}</p>
            <div className="flex flex-wrap gap-1">
              {guru.isLegacy && <LegacyBadge />}
              {guru.isStale && <StaleBadge period={guru.periodOfReport} />}
              {!guru.isLegacy && !guru.isStale && guru.portfolioValueUsd ? <span className="font-stat text-[11.5px] font-bold text-zinc-700">{formatUsdKr(guru.portfolioValueUsd)}</span> : null}
            </div>
          </div>
        </header>
        <SegmentGauge value={guru.top5Weight} color={fam.color} />
        <p className="text-[13px] font-semibold text-zinc-700 leading-snug">{dexOneLiner(guru, holdings)}</p>
        <div className="grid grid-cols-2 gap-2" role="tablist">
          {[
            ['buys', 'TOP 3 매수', moves.buyCount, 'bg-[#FFE4E6] text-rose-700'],
            ['sells', 'TOP 3 매도', moves.sellCount, 'bg-[#E0F2FE] text-sky-800'],
          ].map(([k, label, cnt, on]) => (
            <button key={k} role="tab" aria-selected={side === k} onClick={() => setSide(k)} className={`arcade-btn h-9 text-[12px] ${side === k ? on : 'bg-white text-zinc-600'}`}>
              <span className="font-arcade text-[10px]">{label.split(' ').slice(0, 2).join(' ')}</span> {label.split(' ')[2]} <span className="font-stat opacity-70">{cnt}</span>
            </button>
          ))}
        </div>
        <ul className="space-y-2 min-h-[86px]">
          {list.map((h) => (
            <MoveRow key={`${h.ticker}-${h.positionType}`} h={h} />
          ))}
          {list.length === 0 && <li className="text-[12.5px] text-zinc-500 py-2">이번 분기 {side === 'buys' ? '매수' : '매도'} 내역이 없어요.</li>}
        </ul>
        <button onClick={() => navigate('guru', [guru.id])} className="arcade-btn mt-auto h-10 bg-[#18181B] text-white text-[13px]">
          카드 열기 <Icon name="arrow-right" size={14} />
        </button>
      </div>
    </article>
  );
}

export function GuruDexGrid({ data, initialFamily = '', limit = 9, title = 'SELECT GURU', showLegacyToggle = true }) {
  const [family, setFamily] = useState(initialFamily);
  const [showAll, setShowAll] = useState(false);
  const [showLegacy, setShowLegacy] = useState(false);
  const all = useMemo(
    () =>
      data.gurus
        .filter((g) => !family || guruFamily(g).key === family)
        .sort((a, b) => (a.isLegacy - b.isLegacy) || (a.isStale - b.isStale) || (b.portfolioValueUsd || 0) - (a.portfolioValueUsd || 0) || (data.holdingsByGuru[b.id]?.length || 0) - (data.holdingsByGuru[a.id]?.length || 0)),
    [data, family],
  );
  const current = all.filter((g) => !g.isLegacy);
  const legacy = all.filter((g) => g.isLegacy);
  const shown = showAll ? current : current.slice(0, limit);

  return (
    <section className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h2 className="font-arcade text-[22px] md:text-[26px] text-zinc-900 leading-none">{title}</h2>
          <p className="text-[13px] font-semibold text-zinc-600 mt-1.5">구루 도감 · 성향별 컬러 카드로 이번 분기 TOP 3 매수/매도를 넘겨보세요</p>
        </div>
        <div className="flex gap-2 overflow-x-auto -mx-1 px-1 pb-1.5 pr-2" role="group" aria-label="성향 필터">
          <button onClick={() => setFamily('')} aria-pressed={!family} className={`arcade-btn shrink-0 h-9 px-3.5 text-[12.5px] ${!family ? 'bg-[#18181B] text-white' : 'bg-white text-zinc-800'}`}>
            전체
          </button>
          {FAMILY_ORDER.map((k) => {
            const f = FAMILIES[k];
            const on = family === k;
            return (
              <button key={k} onClick={() => setFamily(on ? '' : k)} aria-pressed={on} className="arcade-btn shrink-0 h-9 px-3.5 text-[12.5px]" style={on ? { background: f.color, color: '#fff' } : { background: '#fff', color: '#27272A' }}>
                <span className="w-2.5 h-2.5 border-2 border-[#18181B]" style={{ background: on ? '#fff' : f.color }} />
                {f.title}
              </button>
            );
          })}
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 md:gap-6">
        {shown.map((g) => (
          <GuruDexCard key={g.id} guru={g} holdings={data.holdingsByGuru[g.id] || []} />
        ))}
      </div>
      {current.length === 0 && <p className="text-center text-[13px] text-zinc-500 py-8">해당 성향의 구루가 없습니다.</p>}
      <div className="flex flex-col items-center gap-3">
        {!showAll && current.length > limit && (
          <button onClick={() => setShowAll(true)} className="arcade-btn bg-[#FDE68A] h-11 px-6 text-[13.5px] text-zinc-900">
            <span className="font-arcade text-[11px]">MORE</span> 구루 {current.length - limit}명 더 보기
          </button>
        )}
        {showLegacyToggle && legacy.length > 0 && (
          <button onClick={() => setShowLegacy((v) => !v)} className="text-[12.5px] font-bold text-zinc-500 hover:text-zinc-800 underline underline-offset-4">
            {showLegacy ? '구 데이터 숨기기' : `구 데이터(Dataroma) ${legacy.length}명 보기 — 컨센서스 집계 제외`}
          </button>
        )}
      </div>
      {showLegacy && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 md:gap-6 opacity-90">
          {legacy.map((g) => (
            <GuruDexCard key={g.id} guru={g} holdings={data.holdingsByGuru[g.id] || []} />
          ))}
        </div>
      )}
    </section>
  );
}

// ── 홈 ────────────────────────────────────────────────────────
export function HomeView({ data, savedMbti }) {
  if (data.status !== 'ready') return <LoadingBlock />;
  return (
    <div className="w-full max-w-[1150px] mx-auto px-4 py-8 md:py-12 space-y-9 md:space-y-12">
      <HeroSearch data={data} />
      <div className="flex justify-center">
        {data.isSec ? (
          <span className="arcade-card !shadow-[2px_2px_0_#18181B] px-3 py-1.5">
            <SecTrustBadge periodOfReport={data.latestPeriod} compact />
          </span>
        ) : (
          <span className="arcade-card !shadow-[2px_2px_0_#18181B] text-[12px] font-bold text-amber-800 bg-amber-50 px-3 py-1.5">오프라인 샘플 데이터 표시 중 — {data.error}</span>
        )}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8">
          <PopularStocks data={data} />
        </div>
        <aside className="lg:col-span-4 arcade-card overflow-hidden">
          <div className="bg-[#18181B] text-white px-5 py-3 flex items-center justify-between">
            <span className="font-arcade text-[13px]">PLAYER 1</span>
            <span className="font-arcade text-[11px] text-[#FDE68A]">INSERT COIN</span>
          </div>
          <div className="p-5 space-y-3">
            <h3 className="text-[19px] font-black text-zinc-900 leading-snug">{savedMbti ? `내 유형 ${savedMbti}와 닮은 구루는?` : '나는 어떤 구루와 닮았을까?'}</h3>
            <p className="text-[13.5px] text-zinc-600">12문항, 2분이면 끝나요. 같은 성향 구루들이 이번 분기에 담은 종목까지 바로 보여드려요.</p>
            <button onClick={() => navigate('mbti', savedMbti ? ['result'] : [])} className="arcade-btn w-full h-12 bg-[#E11D48] text-white text-[14px]">
              <span className="font-arcade text-[13px]">{savedMbti ? 'CONTINUE' : 'START MBTI'}</span>
              <span className="text-[13px]">{savedMbti ? '내 결과 보기' : '내 구루 찾기'}</span>
            </button>
          </div>
        </aside>
      </div>
      <GuruDexGrid data={data} />
    </div>
  );
}
