// ─────────────────────────────────────────────────────────────
// v16 ARCADE RADAR (/radar)
// 거장보다 싼 주식 · 연속 매집/변심 · 풋/콜 옵션 · 섹터 머니 무브
// ─────────────────────────────────────────────────────────────
import React, { useEffect, useMemo, useState } from 'react';
import { Icon, ActivityBadge, PositionTypeBadge, SectorBadge, TickerBox } from './ui.jsx';
import { LoadingBlock, DataStatusBanner } from './SharedViews.jsx';
import { buildDiscountPicks, buildOptionRadar, buildSectorMoneyMove, buildStreakRadar } from '../lib/radar.js';
import { formatUsdKr, shortDateKr } from '../lib/krFormat.js';
import { priceAsOf } from '../lib/priceDate.js';
import { getStockMeta } from '../data/koreanStockMeta.js';
import { buildPath, navigate } from '../lib/router.js';
import { AdSlot } from './AdSlot.jsx';
import { SignalCard } from './SignalCard.jsx';
import { SIGNAL_TYPE_META } from '../lib/signalSource.js';

const RADAR_TABS = [
  { key: 'discount', en: 'DISCOUNT', label: '거장보다 싼 주식' },
  { key: 'streak', en: 'COMBO', label: '연속 매집 · 변심' },
  { key: 'options', en: 'OPTIONS', label: '풋/콜 옵션' },
  { key: 'sector', en: 'SECTOR', label: '섹터 머니 무브' },
  { key: 'live', en: 'LIVE', label: '구루 발언 · 속보' },
];

const LIVE_FILTERS = [
  ['all', '전체'],
  ['sec', 'SEC 공시'],
  ['voice', 'X · 방송 발언'],
  ['bullish', '강세'],
  ['bearish', '약세'],
];

function LiveSignalTab({ data, signals }) {
  const [filter, setFilter] = useState('all');
  const rawList = Array.isArray(signals?.signals) ? signals.signals : [];
  const filtered = rawList.filter((s) => {
    if (filter === 'all') return true;
    const grp = (SIGNAL_TYPE_META[s.type] || SIGNAL_TYPE_META.news).group;
    if (filter === 'sec') return grp === 'sec';
    if (filter === 'voice') return grp === 'voice';
    return s.stance === filter;
  });

  if (signals?.status === 'loading') {
    return (
      <section className="arcade-card p-8 text-center text-[13.5px] font-semibold text-zinc-600" data-testid="radar-live-panel">
        실시간 구루 발언 · 속보를 불러오는 중입니다…
      </section>
    );
  }

  return (
    <section className="arcade-card overflow-hidden" data-testid="radar-live-panel">
      <div className="bg-arcade-cream border-b-2 border-arcade-ink px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-[16px] font-black text-zinc-900 break-keep">13F 이후 구루 실시간 발언 · SEC 속보</h2>
          <p className="text-[12px] text-zinc-600 break-keep">
            SEC 13D/13G · Form 4 공시와 주요 구루의 X·방송·인터뷰 발언을 최신 13F 보유 비중과 나란히 비교합니다. '13F 기사'는 이미 공시된 매매를 다시 다룬 보도입니다.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {LIVE_FILTERS.map(([k, label]) => (
            <button
              key={k}
              type="button"
              aria-pressed={filter === k}
              onClick={() => setFilter(k)}
              className={`arcade-btn h-8 px-2.5 text-[12px] ${filter === k ? 'bg-arcade-ink text-arcade-gold' : 'bg-white text-zinc-700'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4 md:p-5 space-y-3 bg-white">
        {filtered.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filtered.map((sig) => (
              <SignalCard key={sig.id} signal={sig} data={data} />
            ))}
          </div>
        ) : (
          <p className="py-10 text-center text-[13.5px] font-semibold text-zinc-500 break-keep">
            {rawList.length === 0 ? '아직 수집된 실시간 구루 발언·속보가 없습니다. 곧 자동 업데이트됩니다.' : '선택한 필터에 해당하는 속보가 없습니다.'}
          </p>
        )}
        <p className="pt-2 text-[11px] font-semibold text-zinc-500 break-keep">
          공식 분기 13F 공시 수치와 별도 집계 · 원문 출처를 기반으로 재작성한 요약 · 참고용 · 투자 권유 아님
        </p>
      </div>
    </section>
  );
}

const stockTitle = (item) => item.stockNameKr || item.nameKr || getStockMeta(item.ticker)?.nameKr || item.companyName || item.ticker;
const formatUsdPrice = (p) => (Number.isFinite(Number(p)) ? `$${Number(p).toFixed(2)}` : '-');
const signedPct = (v, d = 1) => {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return '-';
  const n = Number(v);
  return `${n > 0 ? '+' : ''}${n.toFixed(d)}%`;
};

function BroadQuantBar({ broadCount, includeBroad, onToggle }) {
  if (!broadCount) return null;
  return (
    <div className="arcade-card px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <p className="text-[13px] font-semibold text-zinc-700 break-keep">
        <b className="text-zinc-900">거장 확신 시그널 기준</b> — 수천 종목을 기계적으로 분산 보유하는 초대형 퀀트·인덱스형{' '}
        <span className="font-stat font-bold">{broadCount}</span>곳은 기본 집계에서 제외됩니다.
      </p>
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={includeBroad}
        className={`arcade-btn shrink-0 h-9 px-3.5 text-[12.5px] ${includeBroad ? 'bg-arcade-ink text-arcade-gold' : 'bg-white text-zinc-800'}`}
      >
        {includeBroad ? '✓ 초대형 퀀트 포함 중' : '초대형 퀀트 포함하기'}
      </button>
    </div>
  );
}

function DiscountTab({ picks, prices, sort, onSortChange }) {
  const hasPriceEntries = Boolean(prices?.prices && Object.keys(prices.prices).length > 0);
  if (prices?.status === 'loading') {
    return (
      <section className="arcade-card p-8 text-center text-[13.5px] font-semibold text-zinc-600" data-testid="radar-discount-list">
        실시간 주가 스냅샷을 불러오는 중입니다…
      </section>
    );
  }
  if (!hasPriceEntries || prices?.status === 'unavailable') {
    return (
      <section className="arcade-card p-8 text-center space-y-2" data-testid="radar-discount-list">
        <p className="text-[14px] font-extrabold text-zinc-900 break-keep">현재 주가 스냅샷을 불러오지 못해 거장 보고가 대비 할인 종목을 계산할 수 없습니다.</p>
        <p className="text-[12.5px] text-zinc-600 break-keep">다른 레이더 탭(연속 매집·변심, 풋/콜 옵션, 섹터 머니 무브)은 SEC 13F 공시 데이터만으로 바로 확인할 수 있습니다.</p>
      </section>
    );
  }

  return (
    <section className="arcade-card overflow-hidden" data-testid="radar-discount-list">
      <div className="bg-arcade-cream border-b-2 border-arcade-ink px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-[16px] font-black text-zinc-900 break-keep">13F 공시 추정 보고가보다 지금 더 싼 종목</h2>
          <p className="text-[12px] text-zinc-600 break-keep">거장들의 분기 말 보고가 평균보다 현재 주가가 낮은 종목만 추렸습니다 (이상치 -75% 초과 제외).</p>
          <p className="text-[12px] text-zinc-600 break-keep">
            보고가는 거장이 산 가격이 아니라 분기 마지막 날의 주가입니다.{' '}
            <a href={buildPath('read', ['cheaper-than-guru-price-trap'])} className="font-bold text-zinc-900 underline underline-offset-2 py-1">거장들은 실제로 더 샀을까? →</a>
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {[
            ['discount', '할인폭 큰 순'],
            ['buyers', '매수 구루 많은 순'],
          ].map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => onSortChange(k)}
              aria-pressed={sort === k}
              className={`arcade-btn h-8 px-3 text-[12px] ${sort === k ? 'bg-arcade-ink text-arcade-gold' : 'bg-white text-zinc-800'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {picks.length === 0 ? (
        <p className="px-5 py-10 text-center text-[13.5px] font-semibold text-zinc-600 break-keep">현재 조건에 맞는 할인 종목이 없습니다.</p>
      ) : (
        <div className="divide-y divide-dashed divide-zinc-300">
          {picks.map((item, idx) => (
            <a
              key={item.ticker}
              href={buildPath('stock', [item.ticker])}
              className="w-full text-left px-4 md:px-5 py-3.5 hover:bg-arcade-paper flex flex-col md:flex-row md:items-center gap-3"
              data-testid="discount-pick-row"
            >
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <span className="w-6 text-center font-stat text-[13px] font-black text-zinc-500 shrink-0">{idx + 1}</span>
                <TickerBox ticker={item.ticker} size={40} />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span className="block min-w-0 text-[14.5px] font-extrabold text-zinc-900 truncate">{stockTitle(item)}</span>
                    <span className="font-stat text-[11.5px] font-bold text-zinc-500 shrink-0">{item.ticker}</span>
                    <SectorBadge sector={item.sector} />
                  </div>
                  <div className="text-[11.5px] text-zinc-600 truncate">
                    <span>
                      보유 <b className="font-stat text-zinc-900">{item.holderCount}</b>명
                    </span>
                    {item.buyCount > 0 && (
                      <span className="text-arcade-rose font-bold">
                        {' '}· 이번 분기 매수 <span className="font-stat">{item.buyCount}</span>명
                      </span>
                    )}
                    <span className="text-zinc-500">
                      {' '}· {item.gurus.slice(0, 3).map((g) => `${g.nameKr}(${formatUsdPrice(g.reportedPrice)})`).join(', ')}
                      {item.gurus.length > 3 ? ` 외 ${item.gurus.length - 3}` : ''}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between md:justify-end gap-4 pl-9 md:pl-0 shrink-0">
                <div className="text-left md:text-right">
                  <div className="text-[11px] font-bold text-zinc-500">주가 vs 거장 보고가</div>
                  <div className="font-stat text-[13px] font-black text-zinc-900">
                    <span className="text-arcade-green">{formatUsdPrice(item.currentPrice)}</span>
                    <span className="text-zinc-400 mx-1">/</span>
                    <span className="text-zinc-600">{formatUsdPrice(item.reportedPrice)}</span>
                  </div>
                </div>
                <span className="font-stat px-2.5 py-1 rounded-lg border-2 border-arcade-green bg-arcade-green-soft text-emerald-700 text-[13px] font-black whitespace-nowrap">
                  {signedPct(item.discountPct, 1)} 할인
                </span>
              </div>
            </a>
          ))}
        </div>
      )}

      <div className="bg-arcade-cream border-t-2 border-arcade-ink px-5 py-3 text-[11.5px] font-semibold text-zinc-600 break-keep">
        ※ 13F 보고가는 분기 말(period_of_report) 보유 평가액 ÷ 주식수로 산출한 추정 종가입니다. 공시까지 최대 45일 시차가 있으므로 거장의 실제 평균 매입 단가와는 다를 수 있습니다.
      </div>
    </section>
  );
}

function StreakTab({ streakData }) {
  const { accumulating, turnaroundSells } = streakData;
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start" data-testid="radar-streak-panel">
      <section className="arcade-card overflow-hidden">
        <div className="bg-arcade-cream border-b-2 border-arcade-ink px-5 py-3 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[15.5px] font-black text-zinc-900 break-keep">연속 매집 레이더 (2분기+ 연속 매수)</h2>
            <p className="text-[11.5px] text-zinc-600 break-keep">여러 분기에 걸쳐 거장들이 주식을 꾸준히 늘린 종목입니다.</p>
          </div>
          <span className="font-stat text-[12px] font-black px-2 py-0.5 rounded border-2 border-arcade-ink bg-arcade-rose-soft text-rose-700 shrink-0">
            {accumulating.length}종목
          </span>
        </div>

        {accumulating.length === 0 ? (
          <p className="px-5 py-10 text-center text-[13px] font-semibold text-zinc-600 break-keep">2분기 이상 연속 매집 중인 종목 데이터가 없습니다.</p>
        ) : (
          <div className="divide-y divide-dashed divide-zinc-300">
            {accumulating.map((item) => (
              <a
                key={item.ticker}
                href={buildPath('stock', [item.ticker])}
                className="w-full text-left px-4 md:px-5 py-3 hover:bg-arcade-paper flex items-center gap-3"
              >
                <TickerBox ticker={item.ticker} size={38} />
                <div className="flex-1 min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="block min-w-0 text-[14px] font-extrabold text-zinc-900 truncate">{stockTitle(item)}</span>
                    <SectorBadge sector={item.sector} />
                  </div>
                  <div className="text-[11.5px] text-zinc-600 truncate">
                    {item.gurus
                      .slice(0, 3)
                      .map((g) => `${g.nameKr} ${g.buyingStreak}분기`)
                      .join(' · ')}
                    {item.gurus.length > 3 ? ` 외 ${item.gurus.length - 3}명` : ''}
                  </div>
                </div>
                <div className="text-right shrink-0 space-y-0.5">
                  <span className="inline-block font-stat text-[12px] font-black px-2 py-0.5 rounded border border-arcade-rose bg-arcade-rose-soft text-rose-700">
                    최대 {item.maxStreak}분기 연속
                  </span>
                  <div className="font-stat text-[11px] font-bold text-zinc-600">{item.guruCount}명 동시 매집</div>
                </div>
              </a>
            ))}
          </div>
        )}
      </section>

      <section className="arcade-card overflow-hidden">
        <div className="bg-arcade-cream border-b-2 border-arcade-ink px-5 py-3 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[15.5px] font-black text-zinc-900 break-keep">장기 보유 후 변심 (4분기+ 보유 후 매도)</h2>
            <p className="text-[11.5px] text-zinc-600 break-keep">1년 이상 쥐고 있던 종목을 거장이 축소하거나 전량 매도한 포착입니다.</p>
          </div>
          <span className="font-stat text-[12px] font-black px-2 py-0.5 rounded border-2 border-arcade-ink bg-arcade-sky-soft text-arcade-sky shrink-0">
            {turnaroundSells.length}건
          </span>
        </div>

        {turnaroundSells.length === 0 ? (
          <p className="px-5 py-10 text-center text-[13px] font-semibold text-zinc-600 break-keep">4분기 이상 보유 후 매도한 내역이 없습니다.</p>
        ) : (
          <div className="divide-y divide-dashed divide-zinc-300">
            {turnaroundSells.map((item) => (
              <a
                key={item.id}
                href={buildPath('guru', [item.guruId, 'stock', item.ticker])}
                className="w-full text-left px-4 md:px-5 py-3 hover:bg-arcade-paper flex items-center gap-3"
              >
                <TickerBox ticker={item.ticker} size={38} />
                <div className="flex-1 min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[14px] font-extrabold text-zinc-900 truncate shrink-0 max-w-[45%]">{item.nameKr}</span>
                    <span className="block flex-1 min-w-0 text-[12px] font-bold text-zinc-500 truncate">→ {stockTitle(item)}</span>
                  </div>
                  <div className="font-stat text-[11.5px] text-zinc-600">
                    {item.holdingQuarters}분기 보유{item.prevValueUsd > 0 ? ` · 직전 ${formatUsdKr(item.prevValueUsd)}` : ''}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <ActivityBadge kind={item.kind} pct={item.pct} />
                </div>
              </a>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function OptionList({ title, type, items, totalCount, totalValueUsd }) {
  const isPut = type === 'PUT';
  return (
    <section className="arcade-card overflow-hidden">
      <div className="bg-arcade-cream border-b-2 border-arcade-ink px-5 py-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-[15.5px] font-black text-zinc-900 flex items-center gap-2">
            <PositionTypeBadge type={type} />
            <span>{title}</span>
          </h2>
          <p className="text-[11.5px] text-zinc-600 font-stat">
            총 {totalCount}건 · 명목 합계 {totalValueUsd > 0 ? formatUsdKr(totalValueUsd) : '-'}
          </p>
        </div>
        <span
          className={`font-stat text-[12px] font-black px-2 py-0.5 rounded border-2 border-arcade-ink ${
            isPut ? 'bg-arcade-sky-soft text-arcade-sky' : 'bg-arcade-rose-soft text-rose-700'
          }`}
        >
          {items.length}종목
        </span>
      </div>

      {items.length === 0 ? (
        <p className="px-5 py-10 text-center text-[13px] font-semibold text-zinc-600">보고된 {type} 옵션 포지션이 없습니다.</p>
      ) : (
        <div className="divide-y divide-dashed divide-zinc-300">
          {items.map((item) => (
            <a
              key={`${type}-${item.ticker}`}
              href={buildPath('stock', [item.ticker])}
              className="w-full text-left px-4 md:px-5 py-3 hover:bg-arcade-paper flex items-center gap-3"
            >
              <TickerBox ticker={item.ticker} size={38} />
              <div className="flex-1 min-w-0 space-y-0.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="block min-w-0 text-[14px] font-extrabold text-zinc-900 truncate">{stockTitle(item)}</span>
                  <span className="font-stat text-[11px] font-bold text-zinc-500 shrink-0">{item.ticker}</span>
                </div>
                <div className="text-[11.5px] text-zinc-600 truncate">
                  {item.gurus
                    .slice(0, 3)
                    .map((g) => g.nameKr)
                    .join(', ')}
                  {item.gurus.length > 3 ? ` 외 ${item.gurus.length - 3}곳` : ''}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className={`font-stat text-[13.5px] font-black ${isPut ? 'text-arcade-sky' : 'text-arcade-rose'}`}>{item.guruCount}곳</div>
                <div className="font-stat text-[11px] font-bold text-zinc-600">{item.totalValueUsd > 0 ? formatUsdKr(item.totalValueUsd) : '-'}</div>
              </div>
            </a>
          ))}
        </div>
      )}
    </section>
  );
}

function OptionsTab({ optionData }) {
  const total = optionData.totalPuts + optionData.totalCalls || 1;
  const putRatio = Math.round((optionData.totalPuts / total) * 100);
  const callRatio = 100 - putRatio;

  return (
    <div className="space-y-5" data-testid="radar-options-panel">
      <div className="arcade-card p-4 md:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[13px] font-extrabold text-zinc-900">전체 SEC 구루 풋 vs 콜 옵션 비율</span>
          <span className="font-stat text-[12.5px] font-black">
            <span className="text-arcade-sky">PUT {optionData.totalPuts}건 ({putRatio}%)</span>
            <span className="text-zinc-400 mx-1.5">vs</span>
            <span className="text-arcade-rose">CALL {optionData.totalCalls}건 ({callRatio}%)</span>
          </span>
        </div>
        <div className="h-3 rounded border-2 border-arcade-ink overflow-hidden flex bg-zinc-100">
          <div className="bg-arcade-sky" style={{ width: `${putRatio}%` }} />
          <div className="bg-arcade-rose" style={{ width: `${callRatio}%` }} />
        </div>
        <p className="arcade-inset px-3.5 py-2.5 text-[12px] font-semibold text-zinc-700 break-keep">
          ※ 13F의 옵션 금액은 실제 옵션 프리미엄이 아닌 <b>기초자산 명목가치(Notional Value)</b>입니다. 풋옵션은 단순 하락 베팅뿐 아니라 보유 현물 주식의 하락 방어(헤지) 목적으로도 많이 활용됩니다.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <OptionList
          title="풋옵션(하락·헤지)"
          type="PUT"
          items={optionData.puts}
          totalCount={optionData.totalPuts}
          totalValueUsd={optionData.totalPutValueUsd}
        />
        <OptionList
          title="콜옵션"
          type="CALL"
          items={optionData.calls}
          totalCount={optionData.totalCalls}
          totalValueUsd={optionData.totalCallValueUsd}
        />
      </div>
    </div>
  );
}

function SectorTab({ sectors }) {
  const [showOther, setShowOther] = useState(true);
  const visible = useMemo(() => (showOther ? sectors : sectors.filter((s) => s.sector !== '기타')), [sectors, showOther]);

  return (
    <section className="arcade-card overflow-hidden" data-testid="radar-sector-panel">
      <div className="bg-arcade-cream border-b-2 border-arcade-ink px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-[16px] font-black text-zinc-900 break-keep">섹터별 13F 자금 이동 (전분기 대비)</h2>
          <p className="text-[12px] text-zinc-600 break-keep">섹터별 평가액 증감률과 순매수/매도 주체, 대표 매매 종목을 비교합니다.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowOther((v) => !v)}
          aria-pressed={!showOther}
          className={`arcade-btn shrink-0 h-8 px-3 text-[12px] ${!showOther ? 'bg-arcade-ink text-arcade-gold' : 'bg-white text-zinc-800'}`}
        >
          {showOther ? '미분류(기타) 숨기기' : '미분류(기타) 포함 중'}
        </button>
      </div>

      {visible.length === 0 ? (
        <p className="px-5 py-10 text-center text-[13px] font-semibold text-zinc-600">섹터 집계 데이터가 없습니다.</p>
      ) : (
        <div className="divide-y divide-dashed divide-zinc-300">
          {visible.map((s) => {
            const totalActs = s.buyCount + s.sellCount || 1;
            const buyW = Math.round((s.buyCount / totalActs) * 100);
            const deltaPositive = (s.netDeltaPct ?? 0) > 0;
            const deltaNegative = (s.netDeltaPct ?? 0) < 0;
            return (
              <div key={s.sector} className="px-4 md:px-5 py-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-sm border border-arcade-ink" style={{ background: s.color }} />
                    <span className="text-[15px] font-black text-zinc-900">{s.sector}</span>
                    <span className="font-stat text-[11.5px] font-bold text-zinc-500">보유 {s.holdingCount}건</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-stat text-[12.5px] font-bold text-zinc-700">
                      {formatUsdKr(s.currentValueUsd)}
                      {s.prevValueUsd > 0 ? ` (직전 ${formatUsdKr(s.prevValueUsd)})` : ''}
                    </span>
                    <span
                      className={`font-stat text-[12.5px] font-black px-2 py-0.5 rounded border ${
                        deltaPositive
                          ? 'bg-arcade-rose-soft text-rose-700 border-arcade-rose'
                          : deltaNegative
                            ? 'bg-arcade-sky-soft text-arcade-sky border-arcade-sky'
                            : 'bg-zinc-100 text-zinc-700 border-zinc-300'
                      }`}
                    >
                      {s.netDeltaPct === null ? '비교 없음' : signedPct(s.netDeltaPct, 1)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex-1 h-2 rounded border border-arcade-ink overflow-hidden flex bg-zinc-100">
                    <div className="bg-arcade-rose" style={{ width: `${buyW}%` }} />
                    <div className="bg-arcade-sky" style={{ width: `${100 - buyW}%` }} />
                  </div>
                  <span className="font-stat text-[11.5px] font-bold shrink-0">
                    <span className="text-arcade-rose">매수 {s.buyCount}</span>
                    <span className="text-zinc-400 mx-1">/</span>
                    <span className="text-arcade-sky">매도 {s.sellCount}</span>
                  </span>
                </div>

                {(s.topBought.length > 0 || s.topSold.length > 0) && (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {s.topBought.map((t) => (
                      <a
                        key={`b-${t.ticker}`}
                        href={buildPath('stock', [t.ticker])}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-arcade-rose bg-arcade-rose-soft text-rose-700 text-[11px] font-bold hover:brightness-95"
                      >
                        <span className="font-stat">▲ {t.ticker}</span>
                        <span className="font-stat">({t.buyCount})</span>
                      </a>
                    ))}
                    {s.topSold.map((t) => (
                      <a
                        key={`s-${t.ticker}`}
                        href={buildPath('stock', [t.ticker])}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-arcade-sky bg-arcade-sky-soft text-arcade-sky text-[11px] font-bold hover:brightness-95"
                      >
                        <span className="font-stat">▼ {t.ticker}</span>
                        <span className="font-stat">({t.sellCount})</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function RadarView({ data, prices = null, signals = null, initialTab = 'discount' }) {
  const validTab = (k) => (RADAR_TABS.some((t) => t.key === k) ? k : 'discount');
  const [tab, setTab] = useState(() => validTab(initialTab));
  const [includeBroad, setIncludeBroad] = useState(false);
  const [discountSort, setDiscountSort] = useState('discount');

  useEffect(() => {
    setTab(validTab(initialTab));
  }, [initialTab]);

  const ready = data?.status === 'ready';
  const discountPicks = useMemo(
    () => (ready ? buildDiscountPicks(data, prices, { includeBroad, limit: 30, sort: discountSort }) : []),
    [data, prices, ready, includeBroad, discountSort],
  );
  const streakData = useMemo(
    () => (ready ? buildStreakRadar(data, { includeBroad, limit: 25 }) : { accumulating: [], turnaroundSells: [] }),
    [data, ready, includeBroad],
  );
  const optionData = useMemo(
    () => (ready ? buildOptionRadar(data, { limit: 20 }) : { puts: [], calls: [], totalPuts: 0, totalCalls: 0, totalPutValueUsd: 0, totalCallValueUsd: 0 }),
    [data, ready],
  );
  const sectorData = useMemo(
    () => (ready ? buildSectorMoneyMove(data, { includeBroad }) : []),
    [data, ready, includeBroad],
  );

  if (!ready) return <LoadingBlock />;

  const topSector = sectorData.find((s) => s.sector !== '기타' && s.netDeltaPct !== null) || sectorData[0] || null;
  const updatedLabel = priceAsOf(prices)?.label || (data.latestPeriod ? shortDateKr(data.latestPeriod) : null);

  return (
    <div className="w-full max-w-[1150px] mx-auto px-4 py-8 md:py-10 space-y-6" data-testid="radar-view">
      <section className="arcade-card overflow-hidden">
        <div className="bg-arcade-ink text-white px-5 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-arcade-green arcade-blink" aria-hidden="true" />
            <span className="font-arcade text-[11px] text-arcade-gold">ARCADE RADAR</span>
          </div>
          <span className="font-stat text-[11.5px] font-bold text-zinc-300">
            {updatedLabel ? `주가 기준 ${updatedLabel}` : '13F SIGNAL SCANNER'}
          </span>
        </div>

        <div className="p-5 md:p-6 space-y-5 bg-white">
          <div className="space-y-1.5">
            <h1 className="text-[26px] md:text-[34px] font-black text-zinc-900 leading-tight break-keep">
              월가 13F 시그널 레이더
            </h1>
            <p className="text-[13.5px] font-semibold text-zinc-600 break-keep">
              거장들의 13F 보고가 대비 현재 할인 종목, 연속 매집·장기 보유 후 변심, 풋/콜 옵션 베팅, 섹터별 자금 이동을 포착합니다.
            </p>
          </div>

          <DataStatusBanner data={data} />

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="arcade-inset px-4 py-3">
              <div className="text-[11.5px] font-bold text-zinc-600">거장보다 싼 주식</div>
              <div className="font-stat text-[20px] font-black text-arcade-green">{discountPicks.length}종목</div>
            </div>
            <div className="arcade-inset px-4 py-3">
              <div className="text-[11.5px] font-bold text-zinc-600">연속 매집 / 변심</div>
              <div className="font-stat text-[20px] font-black text-zinc-900">
                <span className="text-arcade-rose">{streakData.accumulating.length}</span>
                <span className="text-zinc-400 mx-1">/</span>
                <span className="text-arcade-sky">{streakData.turnaroundSells.length}</span>
              </div>
            </div>
            <div className="arcade-inset px-4 py-3">
              <div className="text-[11.5px] font-bold text-zinc-600">풋 / 콜 옵션</div>
              <div className="font-stat text-[20px] font-black text-zinc-900">
                <span className="text-arcade-sky">{optionData.totalPuts}</span>
                <span className="text-zinc-400 mx-1">/</span>
                <span className="text-arcade-rose">{optionData.totalCalls}</span>
              </div>
            </div>
            <div className="arcade-inset px-4 py-3">
              <div className="text-[11.5px] font-bold text-zinc-600">자금 유입 TOP 섹터</div>
              <div className="font-stat text-[18px] font-black text-zinc-900 truncate">
                {topSector ? `${topSector.sector} ${signedPct(topSector.netDeltaPct, 1)}` : '-'}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1 pb-1.5 pr-2" role="tablist" aria-label="레이더 탭">
        {RADAR_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`arcade-btn shrink-0 h-10 px-3.5 text-[13px] ${tab === t.key ? 'bg-arcade-rose text-white' : 'bg-white text-zinc-800'}`}
          >
            <span className="font-arcade text-[10px]">{t.en}</span> {t.label}
          </button>
        ))}
      </div>

      {tab !== 'options' && tab !== 'live' && (
        <BroadQuantBar
          broadCount={data.broadCount}
          includeBroad={includeBroad}
          onToggle={() => setIncludeBroad((v) => !v)}
        />
      )}

      {tab === 'discount' && (
        <DiscountTab
          picks={discountPicks}
          prices={prices}
          sort={discountSort}
          onSortChange={setDiscountSort}
        />
      )}
      {tab === 'streak' && <StreakTab streakData={streakData} />}
      {tab === 'options' && <OptionsTab optionData={optionData} />}
      {tab === 'sector' && <SectorTab sectors={sectorData} />}
      {tab === 'live' && <LiveSignalTab data={data} signals={signals} />}

      <div className="my-6">
        <AdSlot placement="radar" pageKey={tab} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button type="button" onClick={() => navigate('ranking', [], { tab: 'return1y' })} className="arcade-btn h-9 px-3.5 bg-arcade-gold text-zinc-900 text-[12.5px]">
          <Icon name="trophy" size={14} /> 따라 샀다면? 1년 수익률 랭킹 보기
        </button>
        <button type="button" onClick={() => navigate('consensus')} className="arcade-btn h-9 px-3.5 bg-white text-zinc-800 text-[12.5px]">
          구루 컨센서스 전체 보기 →
        </button>
      </div>
    </div>
  );
}

export default RadarView;
