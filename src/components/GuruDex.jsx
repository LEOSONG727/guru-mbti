// ─────────────────────────────────────────────────────────────
// v4 홈 · 구루 도감(트레이딩 카드) 그리드
// ─────────────────────────────────────────────────────────────
import React, { useMemo, useState } from 'react';
import { Icon, GuruAvatar, ActivityBadge, SectorBadge, MbtiBadge, TickerBox, PositionTypeBadge, SecTrustBadge, FamilyChip, LegacyBadge, StaleBadge } from './ui.jsx';
import { LoadingBlock } from './DataromaViews.jsx';
import { searchStocks, rankTopNew, rankTopAdd, rankDisputed, quarterLabelKr } from '../lib/consensus.js';
import { topMoves, dexOneLiner, searchGurus } from '../lib/dex.js';
import { guruFamily, FAMILIES, FAMILY_ORDER } from '../lib/guruFamily.js';
import { formatUsdKr, isUnmappedCusip } from '../lib/krFormat.js';
import { getStockMeta } from '../data/koreanStockMeta.js';
import { navigate } from '../lib/router.js';

const CARD = 'bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_16px_-8px_rgba(15,23,42,0.08)]';
const nameOf = (h) => getStockMeta(h.ticker)?.nameKr || h.companyName || h.ticker;
const tickerText = (t) => (isUnmappedCusip(t) ? 'N/A' : t);
const QUICK_GURUS = ['warren-buffett', 'nps', 'cathie-wood', 'michael-burry', 'stanley-druckenmiller', 'ray-dalio', 'bill-ackman'];

// ── 1. 히어로 통합 검색 ─────────────────────────────────────
function HeroSearch({ data }) {
  const [q, setQ] = useState('');
  const gurus = useMemo(() => searchGurus(q, data.gurus, 4), [q, data.gurus]);
  const stocks = useMemo(() => (q.trim() ? searchStocks(q, data.stocks, 6) : []), [q, data.stocks]);
  const first = gurus[0] ? ['guru', gurus[0].id] : stocks[0] ? ['stock', stocks[0].ticker] : null;
  const quick = QUICK_GURUS.map((id) => data.gurusById[id]).filter((g) => g && data.holdingsByGuru[g.id]?.length);

  return (
    <section className="text-center space-y-5 pt-2">
      <div className="space-y-2">
        <h1 className="text-[28px] md:text-[42px] font-black tracking-tight text-slate-900 leading-tight">
          월가 구루, <span className="underline decoration-rose-300 decoration-[6px] underline-offset-[6px]">이번 분기</span>에 뭐 샀을까?
        </h1>
        <p className="text-[14px] md:text-[15.5px] text-slate-500">SEC 공식 13F로 구루와 국민연금의 포트폴리오를 한국어로 넘겨보세요.</p>
      </div>
      <div className="relative max-w-[680px] mx-auto text-left">
        <Icon name="search" size={20} className="absolute left-5 top-[30px] -translate-y-1/2 text-slate-400 pointer-events-none" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && first) navigate(first[0], [first[1]]);
          }}
          placeholder="기관명, 종목명, 티커로 검색 — 예: 국민연금, 엔비디아, NVDA"
          aria-label="기관·종목 통합 검색"
          className={`w-full h-[60px] pl-14 pr-5 text-[16px] font-semibold text-slate-800 placeholder-slate-400 outline-none focus:ring-4 focus:ring-slate-200 ${CARD} rounded-2xl`}
        />
        {q.trim() && (
          <div className={`absolute left-0 right-0 top-[66px] z-30 overflow-hidden ${CARD}`}>
            {gurus.length > 0 && <div className="px-4 pt-3 pb-1 text-[11px] font-extrabold text-slate-400">구루 · 기관</div>}
            {gurus.map((g) => {
              const fam = guruFamily(g);
              return (
                <button key={g.id} onClick={() => navigate('guru', [g.id])} className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50 text-left">
                  <GuruAvatar guru={g} size={30} fetchPhoto={false} />
                  <span className="font-extrabold text-[14px] text-slate-900">{g.nameKr}</span>
                  <span className="text-[12px] text-slate-400 truncate">{g.firmName}</span>
                  <span className="ml-auto">
                    <FamilyChip family={fam} />
                  </span>
                </button>
              );
            })}
            {stocks.length > 0 && <div className="px-4 pt-3 pb-1 text-[11px] font-extrabold text-slate-400">종목</div>}
            {stocks.map((s) => (
              <button key={s.ticker} onClick={() => navigate('stock', [s.ticker])} className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50 text-left">
                <span className="font-mono font-black text-[12px] w-14 text-slate-900">{tickerText(s.ticker)}</span>
                <span className="font-bold text-[14px] text-slate-800 truncate">{s.nameKr || s.companyName}</span>
                <span className="ml-auto text-[12px] font-bold text-slate-400 shrink-0">{s.holderCount ? `구루 ${s.holderCount}명 보유` : '보유 구루 없음'}</span>
              </button>
            ))}
            {!gurus.length && !stocks.length && <p className="px-4 py-5 text-[13px] text-slate-400">검색 결과가 없습니다.</p>}
          </div>
        )}
      </div>
      <div className="flex flex-wrap justify-center gap-2 max-w-[760px] mx-auto">
        {quick.map((g) => (
          <button key={g.id} onClick={() => navigate('guru', [g.id])} className="flex items-center gap-1.5 pl-1 pr-3 h-9 rounded-full bg-white border border-slate-200 hover:border-slate-400 text-[13px] font-bold text-slate-700 transition">
            <GuruAvatar guru={g} size={26} fetchPhoto={false} />
            {g.nameKr}
          </button>
        ))}
      </div>
    </section>
  );
}

// ── 2. 이번 분기 인기 종목 ───────────────────────────────────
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
    <section className={`${CARD} overflow-hidden`}>
      <header className="px-5 pt-5 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-[18px] font-black text-slate-900">이번 분기 인기 종목</h2>
          <p className="text-[12px] text-slate-400">{quarterLabelKr(data.quarter)} · SEC 공식 13F를 낸 구루만 집계</p>
        </div>
        {data.npsId && (
          <div className="flex gap-1.5">
            <button onClick={() => setNpsOnly(false)} aria-pressed={!npsOnly} className={`h-8 px-3 rounded-full text-[12px] font-extrabold border ${!npsOnly ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200'}`}>
              전체
            </button>
            <button onClick={() => setNpsOnly(true)} aria-pressed={npsOnly} className={`h-8 px-3 rounded-full text-[12px] font-extrabold border ${npsOnly ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200'}`}>
              🇰🇷 국민연금 보유 종목만
            </button>
          </div>
        )}
      </header>
      <div className="px-5 flex gap-1 border-b border-slate-100" role="tablist">
        {POP_TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`h-10 px-3 text-[13.5px] font-extrabold border-b-2 -mb-px transition ${tab === k ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-400 hover:text-slate-700'}`}>
            {label}
          </button>
        ))}
      </div>
      <ol>
        {items.map((s, i) => (
          <li key={s.ticker}>
            <button onClick={() => navigate('stock', [s.ticker])} className="w-full flex items-center gap-3 px-5 py-3 hover:bg-slate-50 text-left border-b border-slate-50 last:border-0">
              <span className="w-5 text-[14px] font-black text-slate-300 tabular-nums">{i + 1}</span>
              <TickerBox ticker={tickerText(s.ticker)} size={38} />
              <span className="flex-1 min-w-0">
                <span className="flex items-center gap-1.5">
                  <span className="text-[14.5px] font-extrabold text-slate-900 truncate">{s.nameKr || s.companyName}</span>
                  <SectorBadge sector={s.sector} />
                </span>
                <span className="text-[11.5px] text-slate-400 truncate block">
                  {s.holders
                    .filter((h) => (tab === 'new' ? h.kind === 'new' : tab === 'add' ? h.kind === 'add' : h.kind !== 'hold'))
                    .map((h) => data.gurusById[h.guruId]?.nameKr)
                    .filter(Boolean)
                    .slice(0, 3)
                    .join(', ')}
                </span>
              </span>
              <span className="text-right shrink-0">
                {tab === 'dispute' ? (
                  <span className="text-[12.5px] font-black tabular-nums">
                    <span className="text-rose-600">매수 {s.buyCount}</span> <span className="text-slate-300">vs</span> <span className="text-sky-600">매도 {s.sellCount}</span>
                  </span>
                ) : (
                  <span className="text-[13px] font-black text-rose-600 tabular-nums">{tab === 'new' ? `신규 ${s.newCount}명` : `추가 ${s.addCount}명`}</span>
                )}
                <span className="block text-[11px] font-bold text-slate-400">보유 {s.holderCount}명</span>
              </span>
            </button>
          </li>
        ))}
        {items.length === 0 && <li className="px-5 py-8 text-center text-[13px] text-slate-400">해당하는 종목이 없습니다.</li>}
      </ol>
      <div className="flex items-center justify-between px-5 py-3 bg-slate-50/60">
        {data.npsId ? (
          <button onClick={() => navigate('consensus', [], { nps: 'overlap' })} className="text-[12.5px] font-bold text-slate-500 hover:text-slate-900">
            🇰🇷 국민연금 vs 월가 구루 비교 →
          </button>
        ) : (
          <span />
        )}
        <button onClick={() => navigate('consensus')} className="text-[13px] font-extrabold text-slate-900 flex items-center gap-1">
          더 보기 <Icon name="chevron-right" size={14} />
        </button>
      </div>
    </section>
  );
}

// ── 3. 구루 도감 카드 ─────────────────────────────────────────
function MoveRow({ h }) {
  return (
    <li className="flex items-center gap-2 min-w-0">
      <span className="font-mono font-black text-[11.5px] w-[46px] shrink-0 text-slate-900 truncate">{tickerText(h.ticker)}</span>
      <span className="text-[12.5px] font-bold text-slate-700 truncate flex-1">{nameOf(h)}</span>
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
    <article className={`${CARD} overflow-hidden flex flex-col`}>
      <div className="h-1.5" style={{ background: fam.color }} aria-hidden="true" />
      <div className="p-5 flex-1 flex flex-col gap-4">
        <header className="flex items-start gap-3">
          <div className="rounded-full p-[2px]" style={{ background: fam.ring }}>
            <GuruAvatar guru={guru} size={48} fetchPhoto={false} />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h3 className="text-[17px] font-black text-slate-900 leading-tight">{guru.nameKr}</h3>
              {guru.category !== 'institution' && guru.mbtiType && <MbtiBadge code={guru.mbtiType} />}
            </div>
            <p className="text-[11.5px] text-slate-400 truncate">{guru.firmName}</p>
            <div className="flex flex-wrap gap-1">
              <FamilyChip family={fam} />
              {guru.isLegacy && <LegacyBadge />}
              {guru.isStale && <StaleBadge period={guru.periodOfReport} />}
            </div>
          </div>
        </header>
        <p className="text-[13px] font-semibold text-slate-600 leading-snug">{dexOneLiner(guru, holdings)}</p>
        <div className="flex p-0.5 rounded-xl bg-slate-100 text-[12px] font-extrabold" role="tablist">
          {[
            ['buys', `Top 3 매수`, moves.buyCount],
            ['sells', `Top 3 매도`, moves.sellCount],
          ].map(([k, label, cnt]) => (
            <button key={k} role="tab" aria-selected={side === k} onClick={() => setSide(k)} className={`flex-1 h-8 rounded-lg transition ${side === k ? 'bg-white shadow-sm ' + (k === 'buys' ? 'text-rose-600' : 'text-sky-700') : 'text-slate-500'}`}>
              {label} <span className="opacity-60">{cnt}</span>
            </button>
          ))}
        </div>
        <ul className="space-y-2 min-h-[84px]">
          {list.map((h) => (
            <MoveRow key={`${h.ticker}-${h.positionType}`} h={h} />
          ))}
          {list.length === 0 && <li className="text-[12.5px] text-slate-400 py-2">이번 분기 {side === 'buys' ? '매수' : '매도'} 내역이 없어요.</li>}
        </ul>
        <div className="mt-auto flex items-center justify-between pt-1">
          <span className="text-[12px] font-bold text-slate-400">{guru.portfolioValueUsd ? formatUsdKr(guru.portfolioValueUsd) : ''}</span>
          <button onClick={() => navigate('guru', [guru.id])} className="h-9 px-3.5 rounded-xl bg-slate-900 text-white text-[12.5px] font-extrabold flex items-center gap-1 hover:bg-slate-700 transition">
            전체 포트폴리오 <Icon name="arrow-right" size={13} />
          </button>
        </div>
      </div>
    </article>
  );
}

export function GuruDexGrid({ data, initialFamily = '', limit = 9, title = '구루 도감', showLegacyToggle = true }) {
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
    <section className="space-y-4">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h2 className="text-[20px] md:text-[22px] font-black text-slate-900">{title}</h2>
          <p className="text-[12.5px] text-slate-400">성향별 컬러로 구분된 구루 카드 · 이번 분기 Top 3 매수/매도를 넘겨보세요</p>
        </div>
        <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1 pb-1" role="group" aria-label="성향 필터">
          <button onClick={() => setFamily('')} aria-pressed={!family} className={`shrink-0 h-9 px-3.5 rounded-full text-[12.5px] font-extrabold border ${!family ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200'}`}>
            전체
          </button>
          {FAMILY_ORDER.map((k) => {
            const f = FAMILIES[k];
            const on = family === k;
            return (
              <button
                key={k}
                onClick={() => setFamily(on ? '' : k)}
                aria-pressed={on}
                className="shrink-0 h-9 px-3.5 rounded-full text-[12.5px] font-extrabold border flex items-center gap-1.5"
                style={on ? { background: f.color, color: '#fff', borderColor: f.color } : { background: '#fff', color: '#475569', borderColor: '#E2E8F0' }}
              >
                <span className="w-2 h-2 rounded-full" style={{ background: on ? '#fff' : f.color }} />
                {f.label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5">
        {shown.map((g) => (
          <GuruDexCard key={g.id} guru={g} holdings={data.holdingsByGuru[g.id] || []} />
        ))}
      </div>
      {current.length === 0 && <p className="text-center text-[13px] text-slate-400 py-8">해당 성향의 구루가 없습니다.</p>}
      <div className="flex flex-col items-center gap-2">
        {!showAll && current.length > limit && (
          <button onClick={() => setShowAll(true)} className="h-11 px-6 rounded-xl bg-white border border-slate-200 text-[13.5px] font-extrabold text-slate-700 hover:border-slate-400">
            구루 {current.length - limit}명 더 보기
          </button>
        )}
        {showLegacyToggle && legacy.length > 0 && (
          <button onClick={() => setShowLegacy((v) => !v)} className="text-[12.5px] font-bold text-slate-400 hover:text-slate-700">
            {showLegacy ? '구 데이터 숨기기' : `구 데이터(Dataroma) ${legacy.length}명 보기 — 컨센서스 집계 제외`}
          </button>
        )}
      </div>
      {showLegacy && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5 opacity-90">
          {legacy.map((g) => (
            <GuruDexCard key={g.id} guru={g} holdings={data.holdingsByGuru[g.id] || []} />
          ))}
        </div>
      )}
    </section>
  );
}

// ── 홈 ──────────────────────────────────────────────────────
export function HomeView({ data, savedMbti }) {
  if (data.status !== 'ready') return <LoadingBlock />;
  return (
    <div className="w-full max-w-[1150px] mx-auto px-4 py-8 md:py-12 space-y-8 md:space-y-10">
      <HeroSearch data={data} />
      <div className="flex justify-center">
        {data.isSec ? (
          <SecTrustBadge periodOfReport={data.latestPeriod} compact />
        ) : (
          <span className="text-[12px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-3 py-1">오프라인 샘플 데이터 표시 중 — {data.error}</span>
        )}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8">
          <PopularStocks data={data} />
        </div>
        <aside className={`lg:col-span-4 ${CARD} p-5 space-y-3`}>
          <div className="text-[11px] font-extrabold tracking-widest text-rose-500 uppercase">투자성향 테스트</div>
          <h3 className="text-[18px] font-black text-slate-900 leading-snug">{savedMbti ? `내 유형 ${savedMbti}와 닮은 구루는?` : '나는 어떤 구루와 닮았을까?'}</h3>
          <p className="text-[13px] text-slate-500">12문항, 2분이면 끝나요. 같은 성향 구루들이 이번 분기에 담은 종목까지 바로 보여드려요.</p>
          <button onClick={() => navigate('mbti', savedMbti ? ['result'] : [])} className="w-full h-11 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-[14px] font-extrabold transition">
            {savedMbti ? '내 결과 다시 보기' : '테스트 시작하기'}
          </button>
        </aside>
      </div>
      <GuruDexGrid data={data} />
    </div>
  );
}
