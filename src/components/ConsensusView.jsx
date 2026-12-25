// ─────────────────────────────────────────────────────────────
// 구루 컨센서스 (/consensus): 동시 매수 · 동시 매도 · 의견 대립 · 국민연금 비교
// ─────────────────────────────────────────────────────────────
import React, { useMemo, useState } from 'react';
import { AvatarStack } from './AvatarStack.jsx';
import { Icon, ActivityBadge, SectorBadge, TickerBox } from './ui.jsx';
import { LoadingBlock, DataStatusBanner, PageHeader } from './SharedViews.jsx';
import { isUnmappedCusip } from '../lib/krFormat.js';
import {
  rankTopBuys,
  rankTopSells,
  rankMostHeld,
  quarterLabelKr,
  rankDisputed,
  npsComparison,
} from '../lib/consensus.js';
import { getStockMeta } from '../data/koreanStockMeta.js';
import { buildPath, navigate } from '../lib/router.js';
import { AdSlot } from './AdSlot.jsx';
import { pctText as pct } from '../lib/numberFormat.js';

const stockTitle = (s) => s.nameKr || getStockMeta(s.ticker)?.nameKr || s.companyName;
const stockPath = (t) => buildPath('stock', [t]);
const tickerText = (t) => (isUnmappedCusip(t) ? 'N/A' : t);
const isBuyK = (k) => k === 'new' || k === 'add';
const isSellK = (k) => k === 'reduce' || k === 'sell';

function GuruNames({ guruIds, gurusById, max = 3, className = '' }) {
  const names = guruIds.map((id) => gurusById[id]?.nameKr || id);
  if (!names.length) return null;
  return (
    <span className={`block min-w-0 text-[11.5px] text-zinc-500 truncate ${className}`}>
      {names.slice(0, max).join(', ')}
      {names.length > max && ` 외 ${names.length - max}명`}
    </span>
  );
}

function DisputeRow({ s, rank, gurusById }) {
  const buyers = s.holders.filter((h) => isBuyK(h.kind)).map((h) => gurusById[h.guruId]?.nameKr || h.guruId);
  const sellers = s.holders.filter((h) => isSellK(h.kind)).map((h) => gurusById[h.guruId]?.nameKr || h.guruId);
  const total = s.buyCount + s.sellCount || 1;
  return (
    <a href={stockPath(s.ticker)} className="block w-full text-left px-4 py-3 hover:bg-arcade-cream transition border-b border-dashed border-zinc-300 last:border-0 space-y-2">
      <div className="flex items-start gap-2.5">
        <span className="w-5 pt-2 text-center text-[13px] font-black font-stat text-zinc-900 shrink-0">{rank}</span>
        <TickerBox ticker={tickerText(s.ticker)} size={36} />
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-baseline justify-between gap-2 min-w-0">
            <span className="block flex-1 min-w-0 text-[14px] font-extrabold text-zinc-900 truncate">{stockTitle(s)}</span>
            <span className="shrink-0 whitespace-nowrap text-[11.5px] font-black font-stat">
              <span className="text-arcade-rose">매수 {s.buyCount}</span> <span className="text-zinc-500">vs</span> <span className="text-arcade-sky">매도 {s.sellCount}</span>
            </span>
          </div>
          <div className="flex items-center gap-1.5 min-w-0">
            <SectorBadge sector={s.sector} />
            <span className="block text-[11px] font-bold text-zinc-500 font-stat truncate">보유 {s.holderCount}명</span>
          </div>
        </div>
      </div>
      <div className="pl-7 space-y-1">
        <div className="h-1.5 rounded-full overflow-hidden flex bg-zinc-200">
          <div className="bg-arcade-rose" style={{ width: `${(s.buyCount / total) * 100}%` }} />
          <div className="bg-arcade-sky" style={{ width: `${(s.sellCount / total) * 100}%` }} />
        </div>
        <div className="grid grid-cols-2 gap-2 text-[11px] text-zinc-500">
          <span className="block min-w-0 truncate">▲ {buyers.slice(0, 3).join(', ')}{buyers.length > 3 ? ` 외 ${buyers.length - 3}` : ''}</span>
          <span className="block min-w-0 truncate text-right">▼ {sellers.slice(0, 3).join(', ')}{sellers.length > 3 ? ` 외 ${sellers.length - 3}` : ''}</span>
        </div>
      </div>
    </a>
  );
}

function ConsensusRow({ s, rank, mode, gurusById }) {
  const isBuy = mode === 'buy';
  const actors = s.holders.filter((h) => (isBuy ? isBuyK(h.kind) : isSellK(h.kind)));
  return (
    <a
      href={stockPath(s.ticker)}
      className="block w-full text-left px-4 py-3 hover:bg-arcade-cream transition border-b border-dashed border-zinc-300 last:border-0"
    >
      <div className="flex items-start gap-2.5">
        <span className={`w-5 pt-2 text-center text-[13px] font-black font-stat shrink-0 ${rank <= 3 ? (isBuy ? 'text-arcade-rose' : 'text-arcade-sky') : 'text-zinc-500'}`}>{rank}</span>
        <TickerBox ticker={tickerText(s.ticker)} size={38} />
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-baseline justify-between gap-2 min-w-0">
            <span className="block flex-1 min-w-0 text-[14px] font-extrabold text-zinc-900 truncate">{stockTitle(s)}</span>
            <span className={`shrink-0 whitespace-nowrap text-[12.5px] font-black font-stat ${isBuy ? 'text-arcade-rose' : 'text-arcade-sky'}`}>
              {isBuy ? `매수 ${s.buyCount}명` : `매도 ${s.sellCount}명`}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-1.5 flex-1 min-w-0">
              <SectorBadge sector={s.sector} />
              <GuruNames guruIds={actors.map((a) => a.guruId)} gurusById={gurusById} className="flex-1" />
            </div>
            <span className="shrink-0 whitespace-nowrap text-[10.5px] font-bold text-zinc-500 font-stat">
              {isBuy ? (s.newCount ? `신규 ${s.newCount} · ` : '') : s.exitCount ? `청산 ${s.exitCount} · ` : ''}보유 {s.holderCount}명
            </span>
          </div>
        </div>
      </div>
    </a>
  );
}

function RankingCard({ title, subtitle, items, mode, gurusById, emptyText }) {
  const isBuy = mode === 'buy';
  const tone = mode === 'dispute' ? 'bg-arcade-gold text-zinc-900' : isBuy ? 'bg-arcade-rose text-white' : 'bg-arcade-sky text-white';
  return (
    <section className="arcade-card overflow-hidden">
      <header className="arcade-subbar !justify-start gap-2.5">
        <div className={`w-8 h-8 rounded-lg border-2 border-arcade-ink flex items-center justify-center shrink-0 ${tone}`}>
          <Icon name={mode === 'dispute' ? 'scale' : isBuy ? 'trending-up' : 'trending-down'} size={16} />
        </div>
        <div className="min-w-0">
          <h2 className="text-[15.5px] font-black text-zinc-900 break-keep">{title}</h2>
          <p className="text-[11.5px] font-medium text-zinc-500 break-keep">{subtitle}</p>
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
        <p className="px-5 py-10 text-center text-[13px] text-zinc-500">{emptyText}</p>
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
    same: ['같은 방향', 'text-rose-700 bg-arcade-rose-soft border border-arcade-rose/40'],
    opposite: ['반대 방향', 'text-arcade-sky bg-arcade-sky-soft border border-arcade-sky/40'],
    neutral: ['-', 'text-zinc-600 bg-arcade-cream border border-zinc-300'],
  };
  return (
    <section className="arcade-card overflow-hidden">
      <header className="arcade-subbar !block space-y-0.5">
        <h2 className="text-[15.5px] font-black text-zinc-900 break-keep">🇰🇷 국민연금 vs 월가 구루 {gurusCount}명 — 겹치는 종목</h2>
        <p className="text-[11.5px] font-medium text-zinc-500 break-keep">국민연금의 이번 분기 변동과, 같은 종목을 보유한 구루들의 매수·매도를 나란히 비교합니다.</p>
      </header>
      <div className="hidden md:grid grid-cols-12 gap-3 px-5 py-2.5 bg-arcade-cream border-b border-zinc-300 text-[10.5px] font-extrabold uppercase tracking-wider text-zinc-500">
        <span className="col-span-4">종목</span>
        <span className="col-span-3">국민연금 (비중 · 변동)</span>
        <span className="col-span-3">월가 구루 (보유 · 매수/매도)</span>
        <span className="col-span-2 text-right">방향</span>
      </div>
      {rows.map((r) => (
        <a key={r.ticker} href={stockPath(r.ticker)} className="w-full text-left grid grid-cols-12 gap-x-3 gap-y-1.5 items-center px-4 md:px-5 py-3 border-b border-dashed border-zinc-300 last:border-0 hover:bg-arcade-cream">
          <div className="col-span-12 md:col-span-4 flex items-center gap-2.5 min-w-0">
            <TickerBox ticker={tickerText(r.ticker)} size={34} />
            <span className="block min-w-0 text-[13.5px] font-extrabold text-zinc-900 truncate">{r.nameKr || r.companyName}</span>
          </div>
          <div className="col-span-5 md:col-span-3 flex items-center gap-2">
            <span className="text-[13px] font-black font-stat">{pct(r.nps.weight, 2)}</span>
            <ActivityBadge kind={r.nps.kind} pct={r.nps.pct} />
          </div>
          <div className="col-span-5 md:col-span-3 text-[12px] font-bold text-zinc-500 font-stat">
            보유 {r.guruHolderCount} · <span className="text-arcade-rose">매수 {r.guruBuyCount}</span> / <span className="text-arcade-sky">매도 {r.guruSellCount}</span>
          </div>
          <div className="col-span-2 text-right">
            <span className={`inline-block whitespace-nowrap text-[11px] font-extrabold px-2 py-0.5 rounded-lg ${ALIGN[r.alignment][1]}`}>{ALIGN[r.alignment][0]}</span>
          </div>
        </a>
      ))}
      {rows.length === 0 && <p className="px-5 py-10 text-center text-[13px] text-zinc-500">겹치는 종목이 없습니다.</p>}
    </section>
  );
}

export function ConsensusView({ data, savedMbti, initialNps = 'all' }) {
  const [tab, setTab] = useState('buy');
  const [npsFilter, setNpsFilter] = useState(initialNps);
  const [includeBroad, setIncludeBroad] = useState(false);
  const ready = data.status === 'ready';
  const base = useMemo(
    () => (ready ? (includeBroad && data.consensusStocksWithBroad) || data.consensusStocks || data.stocks : []),
    [data, ready, includeBroad],
  );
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
    ['buy', '🔴 동시 매수'],
    ['sell', '🔵 동시 매도'],
    ['dispute', '⚖️ 의견 대립'],
  ];

  return (
    <div className="w-full max-w-[1150px] mx-auto px-4 py-8 md:py-10 space-y-6">
      <PageHeader
        eyebrow={`GURU CONSENSUS · ${quarterLabelKr(data.quarter)}`}
        title={
          <>
            월가 구루들이 <span className="text-zinc-900">지금 사고 파는</span> 종목
          </>
        }
        desc="SEC 13F 공시로 이번 분기 여러 구루가 함께 산 종목, 함께 판 종목, 의견이 갈린 종목을 집계합니다."
      >
        <button
          onClick={() => navigate('mbti', savedMbti ? ['result'] : [])}
          className="arcade-btn shrink-0 !justify-start gap-3 px-4 py-3 text-left text-white bg-arcade-rose"
        >
          <AvatarStack size={34} ring="#FFFFFF" className="shrink-0" />
          <span>
            <span className="block text-[11px] font-bold text-white">{savedMbti ? `내 유형 ${savedMbti}` : '2분 투자성향 테스트'}</span>
            <span className="block text-[14px] font-extrabold">{savedMbti ? '나와 닮은 구루 보기' : '나는 어떤 구루와 닮았을까?'}</span>
          </span>
          <Icon name="arrow-right" size={16} />
        </button>
      </PageHeader>

      <DataStatusBanner data={data} />

      <div className="arcade-card px-4 py-2.5 flex flex-wrap items-center gap-2" data-testid="consensus-quick-bar">
        <span className="font-arcade text-[10px] text-zinc-500 mr-1">EXPLORE HUBS</span>
        <a href="/themes" className="arcade-btn h-8 px-3 bg-arcade-gold text-zinc-900 text-[12px]">
          <Icon name="layers" size={13} /> 테마별 월가 픽
        </a>
        <a href="/radar" className="arcade-btn h-8 px-3 bg-white text-zinc-800 text-[12px]">
          <Icon name="crosshair" size={13} /> 할인주·옵션 레이더
        </a>
        <a href="/feed" className="arcade-btn h-8 px-3 bg-white text-zinc-800 text-[12px]">
          <Icon name="list" size={13} /> 13F 매매 피드
        </a>
        <a href="/season" className="arcade-btn h-8 px-3 bg-white text-zinc-800 text-[12px]">
          <Icon name="calendar" size={13} /> 공시 시즌
        </a>
        <a href="/quarters" className="arcade-btn h-8 px-3 bg-white text-zinc-800 text-[12px]">
          <Icon name="clock" size={13} /> 지난 분기 기록실
        </a>
      </div>

      {data.broadCount > 0 && (
        <div className="arcade-card px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-[13px] font-semibold text-zinc-700">
            <b className="text-zinc-900">거장 확신 매수 컨센서스</b> — 수천 종목을 기계적으로 담는 초대형 퀀트·인덱스형 {data.broadCount}곳(시타델·르네상스 등)은 기본 집계에서 뺐어요.
          </p>
          <button onClick={() => setIncludeBroad((v) => !v)} aria-pressed={includeBroad} className={`arcade-btn shrink-0 h-9 px-3.5 text-[12.5px] ${includeBroad ? 'bg-arcade-ink text-white' : 'bg-white text-zinc-800'}`}>
            {includeBroad ? '✓ 초대형 퀀트 포함 중' : '초대형 퀀트 포함하기'}
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: '집계 구루', value: `${consensusGuruIds.size}명`, icon: 'users' },
          { label: '의견 대립 종목', value: `${rankDisputed(base, 9999).length}개`, icon: 'scale' },
          { label: '이번 분기 신규 매수', value: `${newBuys}건`, icon: 'sparkles' },
          { label: '이번 분기 전량 매도', value: `${exits}건`, icon: 'x-circle' },
        ].map((k) => (
          <div key={k.label} className="arcade-card px-4 py-3.5">
            <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-zinc-500">
              <Icon name={k.icon} size={13} /> {k.label}
            </div>
            <div className="text-[22px] font-black text-zinc-900 font-stat mt-0.5">{k.value}</div>
          </div>
        ))}
      </div>

      {data.npsId && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12px] font-extrabold text-zinc-500 mr-1">퀵 필터</span>
          {NPS_FILTERS.map(([k, label]) => (
            <button
              key={k}
              onClick={() => setNpsFilter(k)}
              aria-pressed={npsFilter === k}
              className={`arcade-btn h-9 px-3.5 text-[12.5px] ${npsFilter === k ? 'bg-arcade-ink text-white' : 'bg-white text-zinc-800'}`}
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
            <p className="text-[12.5px] text-zinc-500 -mt-2">국민연금이 보유한 {npsTickers?.size || 0}개 종목 중에서 월가 구루들의 이번 분기 움직임을 보여줍니다.</p>
          )}
          {/* 모바일·태블릿 탭 */}
          <div className="xl:hidden flex gap-2">
            {TABS.map(([k, label]) => (
              <button key={k} onClick={() => setTab(k)} className={`arcade-btn flex-1 h-10 text-[12.5px] ${tab === k ? 'bg-arcade-gold text-zinc-900' : 'bg-white text-zinc-700'}`}>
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

          <section className="arcade-card overflow-hidden">
            <div className="arcade-subbar">
              <h2 className="text-[15.5px] font-black text-zinc-900">구루들이 가장 많이 보유한 종목</h2>
              <button onClick={() => navigate('search')} className="arcade-btn h-8 px-3 bg-white text-zinc-900 text-[12px]">
                종목 검색 <Icon name="arrow-right" size={13} />
              </button>
            </div>
            <div className="p-4 md:p-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {held.map((s) => (
                <a key={s.ticker} href={stockPath(s.ticker)} className="arcade-btn !justify-start !items-start flex-col p-3.5 bg-arcade-cream text-left !font-normal">
                  <div className="flex items-center justify-between w-full">
                    <span className="font-stat font-black text-[13px] text-zinc-900">{tickerText(s.ticker)}</span>
                    <span className="font-stat text-[11px] font-black text-zinc-900">{s.holderCount}명</span>
                  </div>
                  <div className="text-[12.5px] font-bold text-zinc-700 truncate mt-1 w-full">{stockTitle(s)}</div>
                  <div className="mt-1.5">
                    <SectorBadge sector={s.sector} />
                  </div>
                </a>
              ))}
            </div>
          </section>
        </>
      )}

      <div className="mt-6">
        <AdSlot placement="consensus" pageKey="consensus" />
      </div>
    </div>
  );
}

export default ConsensusView;
