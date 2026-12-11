// ─────────────────────────────────────────────────────────────
// 한국판 Dataroma 핵심 뷰: 컨센서스(홈) · 종목 역검색 · 구루 목록/상세
// 데이터는 useGuruDataset() (Supabase 우선) 에서만 가져온다.
// ─────────────────────────────────────────────────────────────
import React, { useEffect, useMemo, useState } from 'react';
import { Icon, GuruAvatar, ActivityBadge, SectorBadge, MbtiBadge, TickerBox, PositionTypeBadge, SecTrustBadge } from './ui.jsx';
import { formatUsdKr, buildGuruSummary, isUnmappedCusip } from '../lib/krFormat.js';
import {
  rankTopBuys,
  rankTopSells,
  rankMostHeld,
  searchStocks,
  guruPortfolioStats,
  sortGuruHoldings,
  topPicksForGurus,
  quarterLabelKr,
  rankDisputed,
  npsComparison,
  optionPositions,
  periodQuarter,
} from '../lib/consensus.js';
import { classifyGuru, THRESHOLDS } from '../lib/mbtiClassifier.js';
import { getStockMeta, sectorColor, normalizeTicker } from '../data/koreanStockMeta.js';
import { TYPES } from '../data/mbtiData.js';
import { navigate } from '../lib/router.js';

// ── 포맷터 ───────────────────────────────────────────────────
const pct = (v, d = 1) => `${Number(v || 0).toFixed(d)}%`;
const formatDate = (iso) => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
};
const stockTitle = (s) => s.nameKr || getStockMeta(s.ticker)?.nameKr || s.companyName;
const tickerText = (t) => (isUnmappedCusip(t) ? 'N/A' : t);

// ── 공용 상태 블록 ───────────────────────────────────────────
export function LoadingBlock({ label = '구루 13F 데이터를 불러오는 중…' }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-slate-400">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500 mb-3" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function DataStatusBanner({ data }) {
  if (data.status !== 'ready') return null;
  if (data.source === 'live' && data.isSec) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <SecTrustBadge periodOfReport={data.latestPeriod} compact />
        <span className="text-[11.5px] font-semibold text-slate-500">
          구루·기관 {data.gurus.length}곳 · 종목 {data.stocks.filter((s) => s.holderCount > 0).length}개
          {formatDate(data.lastSyncedAt) && ` · 마지막 동기화 ${formatDate(data.lastSyncedAt)}`}
        </span>
      </div>
    );
  }
  if (data.source === 'live') {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] font-semibold text-slate-500">
        <span className="inline-flex items-center gap-1.5 text-emerald-700">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Supabase 실시간 동기화
        </span>
        <span>{quarterLabelKr(data.quarter)} 13F 기준</span>
        {formatDate(data.lastSyncedAt) && <span>· 마지막 동기화 {formatDate(data.lastSyncedAt)}</span>}
        <span>· 구루 {data.gurus.length}명 · 종목 {data.stocks.filter((s) => s.holderCount > 0).length}개</span>
      </div>
    );
  }
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[12.5px] text-amber-900 flex gap-2.5 items-start">
      <Icon name="alert-triangle" size={16} className="shrink-0 mt-0.5" />
      <div>
        <b>오프라인 샘플 데이터 표시 중</b> — 실시간 DB에 연결하지 못해 일부 구루({data.gurus.length}명)의 과거 샘플만 보여줍니다.
        <div className="text-amber-700/80 text-[11.5px] mt-0.5 break-all">원인: {data.error}</div>
      </div>
    </div>
  );
}

function PageHeader({ eyebrow, title, desc, children }) {
  return (
    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200">
      <div className="space-y-2 min-w-0">
        {eyebrow && <span className="text-[11px] font-extrabold tracking-widest uppercase text-indigo-600">{eyebrow}</span>}
        <h1 className="text-[26px] md:text-[34px] font-black tracking-tight text-slate-900 leading-tight">{title}</h1>
        {desc && <p className="text-[13.5px] text-slate-500 leading-relaxed">{desc}</p>}
      </div>
      {children}
    </div>
  );
}

function GuruNames({ guruIds, gurusById, max = 3 }) {
  const names = guruIds.map((id) => gurusById[id]?.nameKr || id);
  if (!names.length) return null;
  return (
    <span className="text-[11.5px] text-slate-500 truncate">
      {names.slice(0, max).join(', ')}
      {names.length > max && ` 외 ${names.length - max}명`}
    </span>
  );
}

// ═════════════════════════════════════════════════════════════
// 1. 구루 컨센서스 (홈)
// ═════════════════════════════════════════════════════════════
const isBuyK = (k) => k === 'new' || k === 'add';
const isSellK = (k) => k === 'reduce' || k === 'sell';

function DisputeRow({ s, rank, gurusById }) {
  const buyers = s.holders.filter((h) => isBuyK(h.kind)).map((h) => gurusById[h.guruId]?.nameKr || h.guruId);
  const sellers = s.holders.filter((h) => isSellK(h.kind)).map((h) => gurusById[h.guruId]?.nameKr || h.guruId);
  const total = s.buyCount + s.sellCount || 1;
  return (
    <button onClick={() => navigate('stock', [s.ticker])} className="w-full text-left px-4 py-3 hover:bg-slate-50 transition border-b border-slate-100 last:border-0 space-y-2">
      <div className="flex items-center gap-3">
        <span className="w-6 text-center text-[13px] font-black tabular-nums text-amber-600">{rank}</span>
        <TickerBox ticker={tickerText(s.ticker)} size={36} />
        <div className="flex-1 min-w-0 flex items-center gap-1.5">
          <span className="text-[14px] font-extrabold text-slate-900 truncate">{stockTitle(s)}</span>
          <SectorBadge sector={s.sector} />
        </div>
        <span className="shrink-0 text-[12px] font-black tabular-nums">
          <span className="text-emerald-600">매수 {s.buyCount}</span> <span className="text-slate-300">vs</span> <span className="text-rose-600">매도 {s.sellCount}</span>
        </span>
      </div>
      <div className="pl-9 space-y-1">
        <div className="h-1.5 rounded-full overflow-hidden flex bg-slate-100">
          <div className="bg-emerald-500" style={{ width: `${(s.buyCount / total) * 100}%` }} />
          <div className="bg-rose-500" style={{ width: `${(s.sellCount / total) * 100}%` }} />
        </div>
        <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-500">
          <span className="truncate">🟢 {buyers.slice(0, 3).join(', ')}{buyers.length > 3 ? ` 외 ${buyers.length - 3}` : ''}</span>
          <span className="truncate text-right">🔴 {sellers.slice(0, 3).join(', ')}{sellers.length > 3 ? ` 외 ${sellers.length - 3}` : ''}</span>
        </div>
      </div>
    </button>
  );
}

function ConsensusRow({ s, rank, mode, gurusById }) {
  const isBuy = mode === 'buy';
  const actors = s.holders.filter((h) => (isBuy ? isBuyK(h.kind) : isSellK(h.kind)));
  return (
    <button
      onClick={() => navigate('stock', [s.ticker])}
      className="w-full text-left flex items-center gap-3 px-4 py-3 hover:bg-slate-50 transition border-b border-slate-100 last:border-0"
    >
      <span className={`w-6 text-center text-[13px] font-black tabular-nums ${rank <= 3 ? (isBuy ? 'text-emerald-600' : 'text-rose-600') : 'text-slate-300'}`}>{rank}</span>
      <TickerBox ticker={tickerText(s.ticker)} size={40} />
      <div className="flex-1 min-w-0 space-y-0.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[14px] font-extrabold text-slate-900 truncate">{stockTitle(s)}</span>
          <SectorBadge sector={s.sector} />
        </div>
        <GuruNames guruIds={actors.map((a) => a.guruId)} gurusById={gurusById} />
      </div>
      <div className="text-right shrink-0 space-y-1">
        <div className={`text-[13px] font-black tabular-nums ${isBuy ? 'text-emerald-600' : 'text-rose-600'}`}>
          {isBuy ? `매수 ${s.buyCount}명` : `매도 ${s.sellCount}명`}
        </div>
        <div className="text-[10.5px] font-bold text-slate-400 tabular-nums">
          {isBuy ? (s.newCount ? `신규 ${s.newCount} · ` : '') : s.exitCount ? `청산 ${s.exitCount} · ` : ''}보유 {s.holderCount}명
        </div>
      </div>
    </button>
  );
}

function RankingCard({ title, subtitle, items, mode, gurusById, emptyText }) {
  const isBuy = mode === 'buy';
  const tone = mode === 'dispute' ? 'bg-amber-50 text-amber-600' : isBuy ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600';
  return (
    <section className="rounded-[24px] bg-white border border-slate-100 shadow-sm overflow-hidden">
      <header className="px-5 py-4 border-b border-slate-100 flex items-center gap-2.5">
        <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${tone}`}>
          <Icon name={mode === 'dispute' ? 'scale' : isBuy ? 'trending-up' : 'trending-down'} size={16} />
        </div>
        <div>
          <h2 className="text-[15.5px] font-extrabold text-slate-900">{title}</h2>
          <p className="text-[11.5px] text-slate-400">{subtitle}</p>
        </div>
      </header>
      {items.length ? (
        items.map((s, i) =>
          mode === 'dispute' ? (
            <DisputeRow key={s.ticker} s={s} rank={i + 1} gurusById={gurusById} />
          ) : (
            <ConsensusRow key={s.ticker} s={s} rank={i + 1} mode={mode} gurusById={gurusById} />
          ),
        )
      ) : (
        <p className="px-5 py-10 text-center text-[13px] text-slate-400">{emptyText}</p>
      )}
    </section>
  );
}

const NPS_FILTERS = [
  ['all', '전체 종목'],
  ['nps', '국민연금 보유 종목만'],
  ['overlap', '국민연금 vs 월가 구루'],
];

function NpsComparisonCard({ rows, gurusCount }) {
  const ALIGN = {
    same: ['같은 방향', 'text-emerald-700 bg-emerald-50'],
    opposite: ['반대 방향', 'text-rose-700 bg-rose-50'],
    neutral: ['-', 'text-slate-400 bg-slate-50'],
  };
  return (
    <section className="rounded-[24px] bg-white border border-slate-100 shadow-sm overflow-hidden">
      <header className="px-5 py-4 border-b border-slate-100">
        <h2 className="text-[15.5px] font-extrabold text-slate-900">🇰🇷 국민연금 vs 월가 구루 {gurusCount}명 — 겹치는 종목</h2>
        <p className="text-[11.5px] text-slate-400">국민연금의 이번 분기 변동과, 같은 종목을 보유한 구루들의 매수·매도를 나란히 비교합니다.</p>
      </header>
      <div className="hidden md:grid grid-cols-12 gap-3 px-5 py-2.5 bg-slate-50 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-400">
        <span className="col-span-4">종목</span>
        <span className="col-span-3">국민연금 (비중 · 변동)</span>
        <span className="col-span-3">월가 구루 (보유 · 매수/매도)</span>
        <span className="col-span-2 text-right">방향</span>
      </div>
      {rows.map((r) => (
        <button key={r.ticker} onClick={() => navigate('stock', [r.ticker])} className="w-full text-left grid grid-cols-12 gap-x-3 gap-y-1.5 items-center px-4 md:px-5 py-3 border-b border-slate-100 last:border-0 hover:bg-slate-50">
          <div className="col-span-12 md:col-span-4 flex items-center gap-2.5 min-w-0">
            <TickerBox ticker={tickerText(r.ticker)} size={34} />
            <span className="text-[13.5px] font-extrabold text-slate-900 truncate">{r.nameKr || r.companyName}</span>
          </div>
          <div className="col-span-5 md:col-span-3 flex items-center gap-2">
            <span className="text-[13px] font-black tabular-nums">{pct(r.nps.weight, 2)}</span>
            <ActivityBadge kind={r.nps.kind} pct={r.nps.pct} />
          </div>
          <div className="col-span-5 md:col-span-3 text-[12px] font-bold text-slate-500 tabular-nums">
            보유 {r.guruHolderCount} · <span className="text-emerald-600">매수 {r.guruBuyCount}</span> / <span className="text-rose-600">매도 {r.guruSellCount}</span>
          </div>
          <div className="col-span-2 text-right">
            <span className={`text-[11px] font-extrabold px-2 py-0.5 rounded-lg ${ALIGN[r.alignment][1]}`}>{ALIGN[r.alignment][0]}</span>
          </div>
        </button>
      ))}
      {rows.length === 0 && <p className="px-5 py-10 text-center text-[13px] text-slate-400">겹치는 종목이 없습니다.</p>}
    </section>
  );
}

export function ConsensusView({ data, theme, savedMbti }) {
  const [tab, setTab] = useState('buy');
  const [npsFilter, setNpsFilter] = useState('all');
  const ready = data.status === 'ready';
  const base = useMemo(() => (ready ? data.consensusStocks || data.stocks : []), [data, ready]);
  const npsTickers = useMemo(() => {
    if (!ready || !data.npsId) return null;
    return new Set((data.holdingsByGuru[data.npsId] || []).filter((h) => (h.positionType || 'STOCK') === 'STOCK' && h.weight > 0).map((h) => h.ticker));
  }, [data, ready]);
  const universe = useMemo(() => (npsFilter === 'nps' && npsTickers ? base.filter((s) => npsTickers.has(s.ticker)) : base), [base, npsFilter, npsTickers]);
  const buys = useMemo(() => rankTopBuys(universe, 20), [universe]);
  const sells = useMemo(() => rankTopSells(universe, 20), [universe]);
  const disputed = useMemo(() => rankDisputed(universe, 20), [universe]);
  const held = useMemo(() => rankMostHeld(universe, 10), [universe]);
  const npsRows = useMemo(() => (ready && data.npsId ? npsComparison(data.holdings, base, data.npsId, 'overlap', 40) : []), [data, ready, base]);
  if (!ready) return <LoadingBlock />;

  const consensusGuruIds = new Set(base.flatMap((s) => s.holders.map((h) => h.guruId)));
  const curHoldings = data.holdings.filter((h) => consensusGuruIds.has(h.guruId) && (h.positionType || 'STOCK') === 'STOCK');
  const newBuys = curHoldings.filter((h) => h.kind === 'new').length;
  const exits = curHoldings.filter((h) => h.kind === 'sell').length;
  const TABS = [
    ['buy', '🟢 동시 매수'],
    ['sell', '🔴 동시 매도'],
    ['dispute', '⚖️ 의견 대립'],
  ];

  return (
    <div className="w-full max-w-[1150px] mx-auto px-4 py-6 md:py-8 space-y-6">
      <PageHeader
        eyebrow={`GURU CONSENSUS · ${quarterLabelKr(data.quarter)}`}
        title={
          <>
            월가 구루들이 <span className="text-indigo-600">지금 사고 파는</span> 종목
          </>
        }
        desc="SEC 13F 공시로 이번 분기 여러 구루가 함께 산 종목, 함께 판 종목, 의견이 갈린 종목을 집계합니다."
      >
        <button
          onClick={() => navigate('mbti', savedMbti ? ['result'] : [])}
          className="shrink-0 flex items-center gap-3 rounded-2xl px-4 py-3 text-left text-white shadow-md hover:shadow-lg transition active:scale-[0.99]"
          style={{ background: `linear-gradient(135deg, ${theme.accent}, ${theme.accent2})` }}
        >
          <span className="text-2xl">🧬</span>
          <span>
            <span className="block text-[11px] font-bold text-white/70">{savedMbti ? `내 유형 ${savedMbti}` : '2분 투자성향 테스트'}</span>
            <span className="block text-[14px] font-extrabold">{savedMbti ? '나와 닮은 구루 보기' : '나는 어떤 구루와 닮았을까?'}</span>
          </span>
          <Icon name="arrow-right" size={16} />
        </button>
      </PageHeader>

      <DataStatusBanner data={data} />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: '집계 구루', value: `${consensusGuruIds.size}명`, icon: 'users' },
          { label: '의견 대립 종목', value: `${rankDisputed(base, 9999).length}개`, icon: 'scale' },
          { label: '이번 분기 신규 매수', value: `${newBuys}건`, icon: 'sparkles' },
          { label: '이번 분기 전량 매도', value: `${exits}건`, icon: 'x-circle' },
        ].map((k) => (
          <div key={k.label} className="rounded-2xl bg-white border border-slate-100 px-4 py-3.5 shadow-sm">
            <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-slate-400">
              <Icon name={k.icon} size={13} /> {k.label}
            </div>
            <div className="text-[22px] font-black text-slate-900 tabular-nums mt-0.5">{k.value}</div>
          </div>
        ))}
      </div>

      {data.npsId && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12px] font-extrabold text-slate-400 mr-1">퀵 필터</span>
          {NPS_FILTERS.map(([k, label]) => (
            <button
              key={k}
              onClick={() => setNpsFilter(k)}
              aria-pressed={npsFilter === k}
              className={`h-9 px-3.5 rounded-xl text-[12.5px] font-extrabold border transition ${npsFilter === k ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'}`}
            >
              {k !== 'all' && '🇰🇷 '}
              {label}
            </button>
          ))}
        </div>
      )}

      {npsFilter === 'overlap' ? (
        <NpsComparisonCard rows={npsRows} gurusCount={consensusGuruIds.size} />
      ) : (
        <>
          {npsFilter === 'nps' && (
            <p className="text-[12.5px] text-slate-500 -mt-2">국민연금이 보유한 {npsTickers?.size || 0}개 종목 중에서 월가 구루들의 이번 분기 움직임을 보여줍니다.</p>
          )}
          {/* 모바일·태블릿 탭 */}
          <div className="xl:hidden flex gap-1 p-1 bg-slate-100 rounded-2xl">
            {TABS.map(([k, label]) => (
              <button key={k} onClick={() => setTab(k)} className={`flex-1 h-10 rounded-xl text-[12.5px] font-extrabold transition ${tab === k ? 'bg-white shadow text-slate-900' : 'text-slate-500'}`}>
                {label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
            <div className={tab === 'buy' ? '' : 'hidden xl:block'}>
              <RankingCard title="① 동시 매수 Top 20" subtitle="신규 매수 + 비중 확대 구루 수" items={buys} mode="buy" gurusById={data.gurusById} emptyText="이번 분기 매수 데이터가 없습니다." />
            </div>
            <div className={tab === 'sell' ? '' : 'hidden xl:block'}>
              <RankingCard title="② 동시 매도 Top 20" subtitle="비중 축소 + 전량 매도 구루 수" items={sells} mode="sell" gurusById={data.gurusById} emptyText="이번 분기 매도 데이터가 없습니다." />
            </div>
            <div className={tab === 'dispute' ? '' : 'hidden xl:block'}>
              <RankingCard title="③ 구루 의견 대립" subtitle="같은 분기에 산 구루와 판 구루가 갈린 종목" items={disputed} mode="dispute" gurusById={data.gurusById} emptyText="의견이 갈린 종목이 없습니다." />
            </div>
          </div>

          <section className="rounded-[24px] bg-white border border-slate-100 shadow-sm p-5 md:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[15.5px] font-extrabold text-slate-900">구루들이 가장 많이 보유한 종목</h2>
              <button onClick={() => navigate('search')} className="text-[12.5px] font-bold text-indigo-600 flex items-center gap-1">
                종목 검색 <Icon name="arrow-right" size={13} />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {held.map((s) => (
                <button key={s.ticker} onClick={() => navigate('stock', [s.ticker])} className="text-left p-3.5 rounded-2xl border border-slate-100 bg-slate-50 hover:border-indigo-200 hover:bg-white transition">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-black text-[13px] text-slate-900">{tickerText(s.ticker)}</span>
                    <span className="text-[11px] font-black text-indigo-600">{s.holderCount}명</span>
                  </div>
                  <div className="text-[12.5px] font-bold text-slate-700 truncate mt-1">{stockTitle(s)}</div>
                  <div className="mt-1.5">
                    <SectorBadge sector={s.sector} />
                  </div>
                </button>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════
// 2. 종목 역검색
// ═════════════════════════════════════════════════════════════
const SEARCH_EXAMPLES = ['NVDA', '엔비디아', '애플', '마이크로소프트', '구글', '버크셔'];

export function StockSearchView({ data, query = '', ticker = null }) {
  const [input, setInput] = useState(query);
  useEffect(() => setInput(query), [query]);

  // 입력 → URL(q) 동기화 (뒤로가기/공유 가능), 히스토리는 쌓지 않음
  useEffect(() => {
    if (ticker) return undefined;
    const t = setTimeout(() => {
      if (input !== query) navigate('search', [], { q: input }, { replace: true });
    }, 200);
    return () => clearTimeout(t);
  }, [input, query, ticker]);

  const results = useMemo(() => (data.status === 'ready' ? searchStocks(input, data.stocks, 20) : []), [data, input]);
  if (data.status !== 'ready') return <LoadingBlock />;

  const selected = ticker
    ? data.stocks.find((s) => s.ticker === normalizeTicker(ticker)) || searchStocks(ticker, data.stocks, 1).find((s) => s.ticker === normalizeTicker(ticker))
    : null;

  return (
    <div className="w-full max-w-[1150px] mx-auto px-4 py-6 md:py-8 space-y-6">
      <PageHeader
        eyebrow="REVERSE SEARCH"
        title={
          <>
            이 종목, <span className="text-indigo-600">어떤 구루가</span> 갖고 있을까?
          </>
        }
        desc="티커(NVDA) 또는 한글 종목명(엔비디아, 애플)으로 검색하면 보유 구루와 포트폴리오 비중, 이번 분기 변동을 보여줍니다."
      />

      <div className="sticky top-[112px] md:top-[72px] z-20 -mx-1 px-1 py-1 bg-slate-50/90 backdrop-blur">
        <div className="relative">
          <Icon name="search" size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="search"
            value={input}
            autoFocus={!ticker}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && results[0]) navigate('stock', [results[0].ticker]);
            }}
            placeholder="티커 또는 종목명 (예: NVDA, 엔비디아, 애플)"
            aria-label="종목 검색"
            className="w-full h-14 pl-12 pr-4 rounded-2xl border border-slate-200 bg-white text-[16px] font-semibold text-slate-800 placeholder-slate-400 shadow-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
          />
        </div>
        {!input && !ticker && (
          <div className="flex flex-wrap gap-2 pt-3">
            {SEARCH_EXAMPLES.map((ex) => (
              <button key={ex} onClick={() => setInput(ex)} className="px-3 py-1.5 rounded-xl text-[12.5px] font-bold bg-white border border-slate-200 text-slate-600 hover:border-indigo-300">
                {ex}
              </button>
            ))}
          </div>
        )}
      </div>

      {selected ? (
        <StockDetail stock={selected} data={data} />
      ) : ticker ? (
        <p className="text-center py-16 text-slate-400 text-[14px]">“{ticker}” 종목을 찾을 수 없습니다.</p>
      ) : input ? (
        results.length ? (
          <div className="rounded-[24px] bg-white border border-slate-100 shadow-sm overflow-hidden">
            {results.map((s) => (
              <button
                key={s.ticker}
                onClick={() => navigate('stock', [s.ticker])}
                className="w-full text-left flex items-center gap-3 px-4 md:px-5 py-3.5 border-b border-slate-100 last:border-0 hover:bg-slate-50"
              >
                <TickerBox ticker={tickerText(s.ticker)} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[14.5px] font-extrabold text-slate-900 truncate">{stockTitle(s)}</span>
                    <SectorBadge sector={s.sector} />
                  </div>
                  <div className="text-[12px] text-slate-400 truncate">{s.desc || s.companyName}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className={`text-[13px] font-black ${s.holderCount ? 'text-indigo-600' : 'text-slate-300'}`}>
                    {s.holderCount ? `구루 ${s.holderCount}명 보유` : '보유 구루 없음'}
                  </div>
                  {(s.buyCount > 0 || s.sellCount > 0) && (
                    <div className="text-[11px] font-bold text-slate-400">
                      {s.buyCount > 0 && <span className="text-emerald-600">매수 {s.buyCount}</span>}
                      {s.buyCount > 0 && s.sellCount > 0 && ' · '}
                      {s.sellCount > 0 && <span className="text-rose-600">매도 {s.sellCount}</span>}
                    </div>
                  )}
                </div>
              </button>
            ))}
          </div>
        ) : (
          <p className="text-center py-16 text-slate-400 text-[14px]">“{input}” 검색 결과가 없습니다. 티커 또는 다른 한글명으로 검색해 보세요.</p>
        )
      ) : (
        <DataStatusBanner data={data} />
      )}
    </div>
  );
}

function StockDetail({ stock: s, data }) {
  const meta = getStockMeta(s.ticker);
  const holders = [...s.holders].sort((a, b) => b.weight - a.weight || (a.kind === 'sell') - (b.kind === 'sell'));
  return (
    <div className="space-y-5">
      <section className="rounded-[24px] bg-white border border-slate-100 shadow-sm p-5 md:p-7 space-y-5">
        <div className="flex items-start gap-4">
          <TickerBox ticker={tickerText(s.ticker)} size={56} />
          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[22px] md:text-[26px] font-black text-slate-900">{stockTitle(s)}</h2>
              <SectorBadge sector={s.sector} />
            </div>
            <p className="text-[12.5px] text-slate-400 font-semibold">
              {s.ticker} · {s.companyName}
            </p>
            {meta?.desc && <p className="text-[13.5px] text-slate-600 leading-relaxed pt-1">{meta.desc}</p>}
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            ['보유 구루', `${s.holderCount}명`, 'text-slate-900'],
            ['이번 분기 매수', `${s.buyCount}명`, 'text-emerald-600'],
            ['이번 분기 매도', `${s.sellCount}명`, 'text-rose-600'],
            ['평균 비중', s.holderCount ? pct(s.avgWeight, 2) : '-', 'text-indigo-600'],
          ].map(([label, value, cls]) => (
            <div key={label} className="rounded-2xl bg-slate-50 px-4 py-3">
              <div className="text-[11.5px] font-bold text-slate-400">{label}</div>
              <div className={`text-[20px] font-black tabular-nums ${cls}`}>{value}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-[24px] bg-white border border-slate-100 shadow-sm overflow-hidden">
        <header className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-[15.5px] font-extrabold text-slate-900">보유 구루 & 이번 분기 변동</h3>
          <p className="text-[11.5px] text-slate-400">포트폴리오 내 비중순 · 구루를 누르면 전체 포트폴리오로 이동</p>
        </header>
        {holders.length === 0 && <p className="px-5 py-10 text-center text-[13px] text-slate-400">이번 분기 이 종목을 보유한 구루가 없습니다.</p>}
        {holders.map((h) => {
          const g = data.gurusById[h.guruId] || { id: h.guruId, nameKr: h.guruId };
          return (
            <button
              key={h.guruId}
              onClick={() => navigate('guru', [h.guruId])}
              className="w-full text-left flex items-center gap-3 px-4 md:px-5 py-3 border-b border-slate-100 last:border-0 hover:bg-slate-50"
            >
              <GuruAvatar guru={g} size={38} fetchPhoto={false} />
              <div className="flex-1 min-w-0">
                <div className="text-[14px] font-extrabold text-slate-900 truncate">{g.nameKr}</div>
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="hidden sm:inline-flex">
                    <MbtiBadge code={g.mbtiType} />
                  </span>
                  <span className="text-[11.5px] text-slate-400 truncate">{g.firmName}</span>
                </div>
              </div>
              <div className="w-[26%] md:w-[30%] shrink-0 space-y-1">
                <div className="flex items-center justify-end gap-2">
                  <span className="text-[14px] font-black tabular-nums text-slate-900">{h.kind === 'sell' && h.weight === 0 ? '0%' : pct(h.weight, 2)}</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full rounded-full bg-indigo-500" style={{ width: `${Math.min(100, (h.weight / Math.max(s.maxWeight, 1)) * 100)}%` }} />
                </div>
              </div>
              <div className="w-[84px] md:w-[110px] shrink-0 text-right">
                <ActivityBadge kind={h.kind} pct={h.pct} />
              </div>
            </button>
          );
        })}
      </section>

      {(() => {
        const opts = data.holdings.filter((h) => h.ticker === s.ticker && (h.positionType || 'STOCK') !== 'STOCK' && h.weight > 0);
        if (!opts.length) return null;
        return (
          <section className="rounded-[24px] bg-white border border-violet-100 shadow-sm overflow-hidden">
            <header className="px-5 py-4 border-b border-slate-100">
              <h3 className="text-[15.5px] font-extrabold text-slate-900">옵션 포지션 (현물과 별도)</h3>
              <p className="text-[11.5px] text-slate-400">13F 옵션 금액은 기초자산 명목가치 기준이며, 위 현물 보유 집계에는 포함하지 않습니다.</p>
            </header>
            {opts.map((h) => {
              const g = data.gurusById[h.guruId] || { id: h.guruId, nameKr: h.guruId };
              return (
                <button key={`${h.guruId}-${h.positionType}`} onClick={() => navigate('guru', [h.guruId])} className="w-full text-left flex items-center gap-3 px-4 md:px-5 py-3 border-b border-slate-100 last:border-0 hover:bg-slate-50">
                  <GuruAvatar guru={g} size={34} fetchPhoto={false} />
                  <span className="flex-1 min-w-0 text-[14px] font-extrabold text-slate-900 truncate">{g.nameKr}</span>
                  <PositionTypeBadge type={h.positionType} />
                  <span className="w-[92px] text-right text-[12px] font-bold text-slate-500 tabular-nums">{formatUsdKr(h.valueUsd)}</span>
                </button>
              );
            })}
          </section>
        );
      })()}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════
// 3-a. 구루 목록
// ═════════════════════════════════════════════════════════════
export function GuruDirectoryView({ data, mbtiFilter = '' }) {
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    if (data.status !== 'ready') return [];
    const needle = q.trim().toLowerCase();
    return data.gurus
      .filter((g) => !mbtiFilter || g.mbtiType === mbtiFilter)
      .filter((g) => !needle || [g.nameKr, g.nameEn, g.firmName].some((x) => String(x || '').toLowerCase().includes(needle)))
      .map((g) => ({ g, stats: guruPortfolioStats(data.holdingsByGuru[g.id] || []) }))
      .sort((a, b) => (b.g.portfolioValueUsd || 0) - (a.g.portfolioValueUsd || 0) || b.stats.count - a.stats.count);
  }, [data, q, mbtiFilter]);
  if (data.status !== 'ready') return <LoadingBlock />;

  return (
    <div className="w-full max-w-[1150px] mx-auto px-4 py-6 md:py-8 space-y-6">
      <PageHeader eyebrow="SUPERINVESTORS" title={<>구루 {data.gurus.length}인 포트폴리오</>} desc="운용 규모순 · 구루를 선택하면 전체 13F 보유 종목과 투자성향 근거를 볼 수 있습니다." />
      <DataStatusBanner data={data} />
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Icon name="search" size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="구루 이름, 운용사 검색"
            className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 bg-white text-[14px] outline-none focus:border-indigo-400"
          />
        </div>
        <select
          value={mbtiFilter}
          onChange={(e) => navigate('gurus', [], { mbti: e.target.value }, { replace: true })}
          className="h-11 px-3 rounded-xl border border-slate-200 bg-white text-[13.5px] font-bold text-slate-700"
          aria-label="투자성향 필터"
        >
          <option value="">전체 투자성향</option>
          {Object.entries(TYPES).map(([code, t]) => (
            <option key={code} value={code}>
              {code} · {t.name}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {list.map(({ g, stats }) => {
          const top3 = sortGuruHoldings(data.holdingsByGuru[g.id] || [], 'weight').slice(0, 3);
          return (
            <button key={g.id} onClick={() => navigate('guru', [g.id])} className="text-left rounded-[22px] bg-white border border-slate-100 shadow-sm p-5 hover:border-indigo-200 hover:shadow transition space-y-3">
              <div className="flex items-center gap-3">
                <GuruAvatar guru={g} size={44} fetchPhoto={false} />
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-extrabold text-slate-900 truncate">{g.nameKr}</div>
                  <div className="text-[11.5px] text-slate-400 truncate">{g.firmName}</div>
                </div>
                {g.category === 'institution' ? (
                  <span className="text-[10.5px] font-black px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-100">기관</span>
                ) : (
                  <MbtiBadge code={g.mbtiType} />
                )}
              </div>
              {g.isStale && <div className="text-[11px] font-bold text-amber-600">⚠️ 최근 13F 미제출 · 마지막 기준일 {g.periodOfReport}</div>}
              <div className="flex gap-4 text-[12px] font-bold text-slate-500">
                <span>
                  종목 <b className="text-slate-900">{stats.count}</b>
                </span>
                <span>
                  Top5 <b className="text-slate-900">{pct(stats.top5Weight)}</b>
                </span>
                {g.portfolioValueUsd ? <span className="ml-auto text-slate-900">{formatUsdKr(g.portfolioValueUsd)}</span> : null}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {top3.map((h) => (
                  <span key={h.ticker} className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                    {getStockMeta(h.ticker)?.nameKr || h.ticker} {pct(h.weight)}
                  </span>
                ))}
              </div>
            </button>
          );
        })}
      </div>
      {list.length === 0 && <p className="text-center py-12 text-slate-400">조건에 맞는 구루가 없습니다.</p>}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════
// 3-b. 구루 상세 포트폴리오
// ═════════════════════════════════════════════════════════════
const AXIS_INFO = {
  MF: { M: '거시(Macro)', F: '기업분석(Firm)' },
  TC: { T: '추세(Trend)', C: '역발상(Contrarian)' },
  GV: { G: '성장(Growth)', V: '가치(Value)' },
  SA: { S: '집중(Sparse)', A: '분산(Abundant)' },
};

function MbtiEvidence({ guru, holdings }) {
  const { code, source, metrics: m } = classifyGuru(guru.id, holdings);
  const shown = guru.mbtiType || code;
  const t = TYPES[shown];
  const rows = [
    ['MF', `매크로·금융·ETF 비중 ${pct(m.macroRatio * 100)} · 지수 ETF ${m.etfCount}개`, `≥ ${THRESHOLDS.macroRatio * 100}% 또는 ETF ${THRESHOLDS.macroEtfCount}개↑ → M`],
    ['TC', `성장 ${pct(m.techRatio * 100)} / 매크로 ${pct(m.macroRatio * 100)}`, `G이면서 테크 ≥ ${THRESHOLDS.trendGrowth * 100}% 또는 M이면서 매크로 ≥ ${THRESHOLDS.trendMacro * 100}% → T`],
    ['GV', `테크·성장주 비중 ${pct(m.techRatio * 100)}`, `≥ ${THRESHOLDS.growthRatio * 100}% → G`],
    ['SA', `종목 ${m.holdingsCount}개 · 상위5 ${pct(m.top5Weight)}`, `종목 < ${THRESHOLDS.focusedMaxHoldings} 또는 상위5 ≥ ${THRESHOLDS.focusedTop5}% → S`],
  ];
  return (
    <section className="rounded-[24px] bg-white border border-slate-100 shadow-sm p-5 md:p-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-extrabold tracking-widest uppercase text-indigo-600">INVESTOR DNA</span>
          <h3 className="text-[16px] font-extrabold text-slate-900 flex items-center gap-2">
            {t?.emoji} {t?.name || shown}
          </h3>
        </div>
        <MbtiBadge code={shown} onClick={() => navigate('gurus', [], { mbti: shown })} />
      </div>
      <div className="space-y-2.5">
        {rows.map(([axis, evidence, rule], i) => {
          const letter = shown[i];
          const computedLetter = m.axes[axis];
          return (
            <div key={axis} className="flex items-start gap-3">
              <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white font-black text-[14px] flex items-center justify-center shrink-0">{letter}</span>
              <div className="min-w-0">
                <div className="text-[13px] font-extrabold text-slate-800">
                  {AXIS_INFO[axis][letter]}
                  {source === 'manual' && computedLetter !== letter && <span className="ml-1.5 text-[10.5px] font-bold text-amber-600">(데이터상 {computedLetter})</span>}
                </div>
                <div className="text-[12px] text-slate-500">{evidence}</div>
                <div className="text-[10.5px] text-slate-400">{rule}</div>
              </div>
            </div>
          );
        })}
      </div>
      {source === 'manual' && <p className="text-[11px] text-slate-400 leading-relaxed">※ 대표 거장은 투자 철학을 반영한 큐레이션 분류가 우선 적용되며, 위 수치는 이번 분기 13F 기준 계산 근거입니다.</p>}
    </section>
  );
}

const SORTS = [
  ['weight', '비중순'],
  ['buy', '최근 매수순'],
  ['sell', '매도순'],
];
const FILTERS = [
  ['all', '전체'],
  ['buy', '매수만'],
  ['sell', '매도만'],
];

export function GuruDetailView({ data, guruId }) {
  const [sort, setSort] = useState('weight');
  const [filter, setFilter] = useState('all');
  const holdings = useMemo(() => (data.status === 'ready' ? data.holdingsByGuru[guruId] || [] : []), [data, guruId]);
  const rows = useMemo(() => sortGuruHoldings(holdings, sort, filter), [holdings, sort, filter]);
  if (data.status !== 'ready') return <LoadingBlock />;

  const guru = data.gurusById[guruId];
  if (!guru) {
    return (
      <div className="max-w-[700px] mx-auto px-4 py-20 text-center space-y-4">
        <p className="text-slate-500">구루 “{guruId}”를 찾을 수 없습니다.</p>
        <button onClick={() => navigate('gurus')} className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold text-[13px]">
          구루 목록으로
        </button>
      </div>
    );
  }
  const stats = guruPortfolioStats(holdings);
  const maxW = Math.max(...holdings.filter((h) => (h.positionType || 'STOCK') === 'STOCK').map((h) => h.weight), 1);
  const options = optionPositions(holdings);
  const summary = buildGuruSummary({ ...guru, quarterLabel: quarterLabelKr(periodQuarter(guru.periodOfReport) || guru.quarter) }, holdings);

  return (
    <div className="w-full max-w-[1150px] mx-auto px-4 py-6 md:py-8 space-y-6">
      <button onClick={() => window.history.length > 1 ? window.history.back() : navigate('gurus')} className="text-[12.5px] font-bold text-slate-400 flex items-center gap-1 hover:text-slate-700">
        <Icon name="chevron-left" size={14} /> 뒤로
      </button>

      <section className="rounded-[28px] bg-white border border-slate-100 shadow-sm p-5 md:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <GuruAvatar guru={guru} size={72} />
          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[24px] md:text-[30px] font-black text-slate-900">{guru.nameKr}</h1>
              <MbtiBadge code={guru.mbtiType} withName />
            </div>
            <p className="text-[13px] text-slate-500 font-semibold">
              {guru.nameEn !== guru.nameKr && `${guru.nameEn} · `}
              {guru.firmName}
            </p>
            {guru.filingUrl || guru.periodOfReport ? (
              <div className="pt-1">
                <SecTrustBadge periodOfReport={guru.periodOfReport} filingDate={guru.filingDate} filingUrl={guru.filingUrl} />
              </div>
            ) : (
              <p className="text-[12px] text-slate-400">
                {quarterLabelKr(guru.quarter || data.quarter)} 13F
                {guru.portfolioDate && ` · 기준일 ${formatDate(guru.portfolioDate)}`}
              </p>
            )}
            {guru.portfolioValueUsd ? <p className="text-[12px] text-slate-500 font-semibold">현물 포트폴리오 {formatUsdKr(guru.portfolioValueUsd)}</p> : null}
          </div>
        </div>
        {guru.isStale && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[12.5px] text-amber-900">
            ⚠️ 이 구루는 최근 분기 13F를 제출하지 않았습니다. 아래는 마지막 공시(기준일 {guru.periodOfReport}) 기준이며, 이번 분기 컨센서스 집계에서는 제외됩니다.
          </div>
        )}
        <div className="rounded-2xl p-4 md:p-5 space-y-2 border border-indigo-100" style={{ background: 'linear-gradient(135deg,#EEF2FF,#F5F3FF)' }}>
          <div className="text-[11px] font-extrabold tracking-widest uppercase text-indigo-600">{guru.isStale ? '마지막 공시' : '이번 분기'} 3줄 요약</div>
          <ol className="space-y-1.5">
            {summary.map((line, i) => (
              <li key={i} className="flex gap-2 text-[14px] leading-relaxed text-slate-800 break-keep">
                <span className="font-black text-indigo-500 shrink-0">{i + 1}.</span>
                <span>{line}</span>
              </li>
            ))}
          </ol>
        </div>
        {guru.description && <p className="text-[14px] leading-relaxed text-slate-600">{guru.description}</p>}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            ['총 보유 종목', `${stats.count}개`, 'text-slate-900'],
            ['상위 5종목 집중도', pct(guru.top5Weight ?? stats.top5Weight), 'text-indigo-600'],
            ['이번 분기 매수', `${stats.buys}건`, 'text-emerald-600'],
            ['이번 분기 매도', `${stats.sells}건`, 'text-rose-600'],
          ].map(([label, value, cls]) => (
            <div key={label} className="rounded-2xl bg-slate-50 px-4 py-3">
              <div className="text-[11.5px] font-bold text-slate-400">{label}</div>
              <div className={`text-[22px] font-black tabular-nums ${cls}`}>{value}</div>
            </div>
          ))}
        </div>
        {stats.sectorMix.length > 0 && (
          <div className="space-y-2">
            <div className="h-3 rounded-full overflow-hidden flex">
              {stats.sectorMix.map((s) => (
                <div key={s.name} title={`${s.name} ${s.value}%`} style={{ width: `${s.value}%`, background: sectorColor(s.name) }} />
              ))}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {stats.sectorMix.map((s) => (
                <span key={s.name} className="flex items-center gap-1.5 text-[11.5px] font-semibold text-slate-500">
                  <span className="w-2 h-2 rounded-sm" style={{ background: sectorColor(s.name) }} />
                  {s.name} <b className="text-slate-800 tabular-nums">{s.value}%</b>
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 rounded-[24px] bg-white border border-slate-100 shadow-sm overflow-hidden">
          <header className="px-4 md:px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-[15.5px] font-extrabold text-slate-900">전체 보유 종목</h2>
            <div className="flex flex-wrap gap-2">
              <div className="flex p-0.5 bg-slate-100 rounded-xl">
                {SORTS.map(([k, label]) => (
                  <button key={k} onClick={() => setSort(k)} className={`px-3 h-8 rounded-lg text-[12px] font-extrabold transition ${sort === k ? 'bg-white shadow text-slate-900' : 'text-slate-500'}`}>
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex p-0.5 bg-slate-100 rounded-xl">
                {FILTERS.map(([k, label]) => (
                  <button key={k} onClick={() => setFilter(k)} className={`px-3 h-8 rounded-lg text-[12px] font-extrabold transition ${filter === k ? 'bg-white shadow text-slate-900' : 'text-slate-500'}`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </header>
          <div className="hidden md:grid grid-cols-12 gap-3 px-5 py-2.5 bg-slate-50 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-400">
            <span className="col-span-4">종목</span>
            <span className="col-span-4">포트폴리오 비중</span>
            <span className="col-span-2 text-right">금액</span>
            <span className="col-span-2 text-right">최근 활동</span>
          </div>
          {rows.map((h) => {
            const meta = getStockMeta(h.ticker);
            return (
              <button
                key={h.ticker}
                onClick={() => navigate('stock', [h.ticker])}
                className="w-full text-left grid grid-cols-12 gap-x-3 gap-y-1.5 items-center px-4 md:px-5 py-3 border-b border-slate-100 last:border-0 hover:bg-slate-50"
              >
                <div className="col-span-8 md:col-span-4 flex items-center gap-2.5 min-w-0">
                  <TickerBox ticker={tickerText(h.ticker)} size={36} />
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-extrabold text-slate-900 truncate">{meta?.nameKr || h.companyName}</div>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[11px] text-slate-400 truncate">{meta ? h.companyName : h.ticker}</span>
                      {meta && <SectorBadge sector={meta.sector} />}
                    </div>
                  </div>
                </div>
                <div className="col-span-4 md:col-span-2 md:order-last text-right">
                  <ActivityBadge kind={h.kind} pct={h.pct} />
                </div>
                <div className="col-span-12 md:col-span-4 flex items-center gap-2">
                  <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full rounded-full bg-indigo-500" style={{ width: `${(h.weight / maxW) * 100}%` }} />
                  </div>
                  <span className="w-[52px] text-right text-[13px] font-black tabular-nums text-slate-900">{pct(h.weight, 2)}</span>
                </div>
                <div className="hidden md:block md:col-span-2 text-right text-[11.5px] font-bold text-slate-500 tabular-nums">{formatUsdKr(h.valueUsd)}</div>
              </button>
            );
          })}
          {rows.length === 0 && <p className="px-5 py-10 text-center text-[13px] text-slate-400">해당 조건의 종목이 없습니다.</p>}
          {options.length > 0 && (
            <div className="border-t-4 border-slate-100">
              <div className="px-4 md:px-5 py-3 bg-violet-50/50">
                <h3 className="text-[14px] font-extrabold text-slate-900">옵션 포지션 {options.length}건 (현물과 별도)</h3>
                <p className="text-[11px] text-slate-500">13F 옵션 금액은 기초자산 명목가치입니다. 풋옵션은 주가 하락에, 콜옵션은 상승에 베팅하는 포지션입니다.</p>
              </div>
              {options.map((h) => (
                <button key={`${h.ticker}-${h.positionType}`} onClick={() => navigate('stock', [h.ticker])} className="w-full text-left flex items-center gap-3 px-4 md:px-5 py-3 border-b border-slate-100 last:border-0 hover:bg-slate-50">
                  <TickerBox ticker={tickerText(h.ticker)} size={36} />
                  <div className="flex-1 min-w-0">
                    <div className="text-[13.5px] font-extrabold text-slate-900 truncate">{getStockMeta(h.ticker)?.nameKr || h.companyName}</div>
                    <div className="text-[11px] text-slate-400">명목 {formatUsdKr(h.valueUsd)} · 전체 보고액 대비 {pct(h.weight, 2)}</div>
                  </div>
                  <PositionTypeBadge type={h.positionType} />
                  <ActivityBadge kind={h.kind} pct={h.pct} />
                </button>
              ))}
            </div>
          )}
        </section>
        <div className="lg:col-span-4 space-y-6">
          <MbtiEvidence guru={guru} holdings={holdings} />
        </div>
      </div>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════
// MBTI 결과 → 같은 성향 구루 Top 5 (ResultScreen 하단)
// ═════════════════════════════════════════════════════════════
export function MbtiGuruPicks({ code, data, theme }) {
  const groupGurus = useMemo(
    () => (data.status === 'ready' ? data.gurus.filter((g) => g.mbtiType === code && g.category !== 'institution' && !g.isStale) : []),
    [data, code],
  );
  const picks = useMemo(
    () => (data.status === 'ready' ? topPicksForGurus(data.holdings, groupGurus.map((g) => g.id), 5) : { items: [] }),
    [data, groupGurus],
  );
  if (data.status !== 'ready') return <LoadingBlock label="나와 같은 성향 구루의 13F를 불러오는 중…" />;
  const ids = new Set(groupGurus.map((g) => g.id));

  return (
    <section className="rounded-[28px] bg-white border-2 border-indigo-100 shadow-sm p-5 md:p-8 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <span className="text-[11px] font-extrabold tracking-widest uppercase text-indigo-600">LIVE 13F · {quarterLabelKr(data.quarter)}</span>
          <h3 className="text-[19px] md:text-[22px] font-black text-slate-900">
            나와 같은 성향 구루들이 이번 분기 <span style={{ color: theme.accent }}>가장 많이 담은 종목 Top 5</span>
          </h3>
          <p className="text-[12.5px] text-slate-500">
            {code} 유형 구루 {groupGurus.length}명의 실제 13F 공시 기준
            {picks.mode === 'held' && ' (이번 분기 매수 내역이 없어 보유 구루 수 기준으로 표시)'}
          </p>
        </div>
        <button onClick={() => navigate('gurus', [], { mbti: code })} className="text-[12.5px] font-bold text-indigo-600 flex items-center gap-1 shrink-0">
          {code} 구루 전체 보기 <Icon name="arrow-right" size={13} />
        </button>
      </div>

      {picks.items.length === 0 ? (
        <p className="py-6 text-center text-[13px] text-slate-400">아직 이 유형으로 분류된 구루의 13F 데이터가 없습니다.</p>
      ) : (
        <ol className="space-y-2.5">
          {picks.items.map((s, i) => {
            const groupHolders = s.holders.filter((h) => ids.has(h.guruId));
            const buyers = groupHolders.filter((h) => h.kind === 'new' || h.kind === 'add');
            const lead = (buyers[0] || groupHolders[0])?.guruId;
            const leadGuru = data.gurusById[lead];
            return (
              <li key={s.ticker} className="flex items-center gap-3 p-3 md:p-4 rounded-2xl bg-slate-50 border border-slate-100">
                <span className="w-5 text-center text-[14px] font-black text-indigo-600">{i + 1}</span>
                <button onClick={() => navigate('stock', [s.ticker])} className="flex items-center gap-3 flex-1 min-w-0 text-left">
                  <TickerBox ticker={tickerText(s.ticker)} size={42} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[14.5px] font-extrabold text-slate-900 truncate">{stockTitle(s)}</span>
                      <SectorBadge sector={s.sector} />
                    </div>
                    <div className="text-[11.5px] text-slate-500 truncate">
                      {buyers.length ? `매수 ${buyers.length}명` : `보유 ${groupHolders.length}명`} ·{' '}
                      {(buyers.length ? buyers : groupHolders).map((h) => data.gurusById[h.guruId]?.nameKr).filter(Boolean).slice(0, 3).join(', ')}
                    </div>
                  </div>
                </button>
                {leadGuru && (
                  <button
                    onClick={() => navigate('guru', [leadGuru.id])}
                    className="shrink-0 flex items-center gap-1.5 h-9 px-3 rounded-xl text-[12px] font-extrabold text-white transition hover:opacity-90"
                    style={{ background: theme.accent }}
                    title={`${leadGuru.nameKr} 포트폴리오 보기`}
                  >
                    <span className="hidden sm:inline">{leadGuru.nameKr}</span> 포트폴리오 <Icon name="arrow-right" size={12} />
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {groupGurus.length > 0 && (
        <div className="pt-1 space-y-2">
          <div className="text-[11px] font-extrabold tracking-wider text-slate-400 uppercase">같은 성향 구루 포트폴리오 바로가기</div>
          <div className="flex flex-wrap gap-2">
            {groupGurus.map((g) => (
              <button key={g.id} onClick={() => navigate('guru', [g.id])} className="flex items-center gap-1.5 pl-1 pr-3 py-1 rounded-full border border-slate-200 bg-white hover:border-indigo-300 text-[12.5px] font-bold text-slate-700">
                <GuruAvatar guru={g} size={24} fetchPhoto={false} />
                {g.nameKr}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
