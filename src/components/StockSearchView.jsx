// ─────────────────────────────────────────────────────────────
// 종목 역검색 (/search · /stock/:ticker)
// ─────────────────────────────────────────────────────────────
import React, { useEffect, useMemo, useState } from 'react';
import { PortraitFrame } from './Portrait.jsx';
import { AdSlot } from './AdSlot.jsx';
import { WatchlistButton } from './WatchlistButton.jsx';
import { AlertSignup } from './AlertSignup.jsx';
import { AlertCtaStrip, AlertStickyBar } from './AlertCta.jsx';
import { SignalSection } from './SignalCard.jsx';
import { signalsForTicker } from '../lib/signalSource.js';
import { Icon, ActivityBadge, SectorBadge, MbtiBadge, TickerBox, PositionTypeBadge } from './ui.jsx';
import { LoadingBlock, DataStatusBanner, PageHeader } from './SharedViews.jsx';
import { formatUsdKr, isUnmappedCusip } from '../lib/krFormat.js';
import { isStock, periodQuarter, quarterLabelKr, searchStocks } from '../lib/consensus.js';
import { priceAsOf } from '../lib/priceDate.js';
import { getStockMeta, normalizeTicker } from '../data/koreanStockMeta.js';
import { THEMES } from '../lib/themes.js';
import { buildPath, navigate } from '../lib/router.js';
import { pctText as pct } from '../lib/numberFormat.js';

const stockTitle = (s) => s.nameKr || getStockMeta(s.ticker)?.nameKr || s.companyName;
const tickerText = (t) => (isUnmappedCusip(t) ? 'N/A' : t);
const SEARCH_EXAMPLES = ['NVDA', '엔비디아', '애플', '마이크로소프트', '구글', '버크셔'];

function resolvePriceSummary(ticker, data, prices) {
  const norm = normalizeTicker(ticker);
  const priceMap = prices?.prices && typeof prices.prices === 'object' ? prices.prices : prices;
  const rawEntry = priceMap?.[norm] || priceMap?.[ticker] || prices?.benchmarks?.[norm];
  const currentPrice =
    typeof rawEntry === 'number'
      ? Number.isFinite(rawEntry) && rawEntry > 0
        ? rawEntry
        : null
      : rawEntry && Number.isFinite(Number(rawEntry.p)) && Number(rawEntry.p) > 0
        ? Number(rawEntry.p)
        : null;
  if (!currentPrice) return null;

  let repSum = 0;
  let repCount = 0;
  for (const h of data?.holdings || []) {
    if (!isStock(h) || !(Number(h.weight) > 0)) continue;
    if (normalizeTicker(h.ticker) !== norm) continue;
    if (data.gurusById?.[h.guruId]?.isStale) continue; // 지난 분기 말 가격은 평균에 섞지 않는다
    const rep =
      Number(h.reportedPrice) > 0
        ? Number(h.reportedPrice)
        : Number(h.valueUsd) > 0 && Number(h.sharesHeld) > 0
          ? Number(h.valueUsd) / Number(h.sharesHeld)
          : null;
    if (rep && Number.isFinite(rep) && rep > 0) {
      repSum += rep;
      repCount += 1;
    }
  }
  const avgReported = repCount > 0 ? repSum / repCount : null;
  const rawDiff = avgReported ? Math.round(((currentPrice - avgReported) / avgReported) * 1000) / 10 : null;
  const diffPct = rawDiff !== null && rawDiff >= -75 && rawDiff <= 300 ? rawDiff : null;
  const r1y = rawEntry && typeof rawEntry === 'object' && Number.isFinite(Number(rawEntry.r1y)) ? Number(rawEntry.r1y) : null;

  return { currentPrice, asOf: priceAsOf(prices), avgReported: avgReported ? Math.round(avgReported * 100) / 100 : null, diffPct, r1y };
}

function StockDetail({ stock: s, data, prices = null, signals = null }) {
  const meta = getStockMeta(s.ticker);
  const normTicker = normalizeTicker(s.ticker);
  const holders = [...s.holders].sort((a, b) => b.weight - a.weight || (a.kind === 'sell') - (b.kind === 'sell'));
  const pastHolders = (s.pastHolders || []).map((x) => ({ ...x, guru: data.gurusById[x.guruId] })).filter((x) => x.guru);
  const priceInfo = useMemo(() => resolvePriceSummary(s.ticker, data, prices), [s.ticker, data, prices]);
  const matchingThemes = useMemo(
    () => THEMES.filter((t) => t.tickers.some((tk) => normalizeTicker(tk) === normTicker)),
    [normTicker],
  );
  const sectorPeers = useMemo(() => {
    if (!s.sector) return [];
    return (data.stocks || [])
      .filter((peer) => peer.sector === s.sector && normalizeTicker(peer.ticker) !== normTicker && peer.holderCount > 0)
      .sort((a, b) => b.holderCount - a.holderCount)
      .slice(0, 6);
  }, [data.stocks, s.sector, normTicker]);

  return (
    <div className="space-y-5">
      <section className="arcade-card overflow-hidden">
        <div className="arcade-subbar">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-arcade text-[11px] text-zinc-700">STOCK · {tickerText(s.ticker)}</span>
            <SectorBadge sector={s.sector} />
          </div>
          <WatchlistButton kind="ticker" id={s.ticker} label={stockTitle(s)} />
        </div>
        <div className="p-5 md:p-7 space-y-5">
          <div className="flex items-start gap-4">
            <TickerBox ticker={tickerText(s.ticker)} size={56} />
            <div className="flex-1 min-w-0 space-y-1">
              <h2 className="text-[22px] md:text-[26px] font-black text-zinc-900 break-keep">{stockTitle(s)}</h2>
              <p className="text-[12.5px] text-zinc-500 font-semibold font-stat">
                {s.ticker} · {s.companyName}
              </p>
              {meta?.desc && <p className="text-[13.5px] text-zinc-600 leading-relaxed pt-1 break-keep">{meta.desc}</p>}
            </div>
          </div>

          {priceInfo && (
            <div className="arcade-inset px-4 py-3 flex flex-wrap items-center justify-between gap-2.5" data-testid="stock-price-badge">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-stat text-[13px] font-bold text-zinc-800">
                <span>
                  주가 <b className="text-[15px] font-black text-zinc-900">${priceInfo.currentPrice.toFixed(2)}</b>
                  {priceInfo.asOf && (
                    <span className="ml-1.5 text-[11.5px] font-semibold text-zinc-500" data-testid="stock-price-date">
                      {priceInfo.asOf.label}
                    </span>
                  )}
                </span>
                {priceInfo.avgReported && (
                  <span className="text-zinc-600">
                    거장 추정 보고가 <b className="text-zinc-900">${priceInfo.avgReported.toFixed(2)}</b>
                  </span>
                )}
                {priceInfo.r1y !== null && (
                  <span className={priceInfo.r1y >= 0 ? 'text-arcade-rose' : 'text-arcade-sky'}>
                    1Y {priceInfo.r1y > 0 ? `+${priceInfo.r1y.toFixed(1)}%` : `${priceInfo.r1y.toFixed(1)}%`}
                  </span>
                )}
              </div>
              {priceInfo.diffPct !== null && (
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`font-stat text-[12px] font-black px-2.5 py-1 rounded-md border-2 whitespace-nowrap ${
                      priceInfo.diffPct < 0
                        ? 'bg-arcade-green-soft text-arcade-green border-arcade-green'
                        : 'bg-arcade-rose-soft text-arcade-rose border-arcade-rose'
                    }`}
                  >
                    {priceInfo.diffPct < 0
                      ? `거장 보고가 대비 ${priceInfo.diffPct.toFixed(1)}% 할인`
                      : `거장 보고가 대비 +${priceInfo.diffPct.toFixed(1)}%`}
                  </span>
                  <span className="text-[11px] font-semibold text-zinc-500 whitespace-nowrap" data-testid="stock-ymyl-disclaimer">
                    참고용 · 투자 권유 아님
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              ['보유 구루', `${s.holderCount}명`, 'text-zinc-900'],
              ['이번 분기 매수', `${s.buyCount}명`, 'text-arcade-rose'],
              ['이번 분기 매도', `${s.sellCount}명`, 'text-arcade-sky'],
              ['평균 비중', s.holderCount ? pct(s.avgWeight, 2) : '-', 'text-zinc-900'],
            ].map(([label, value, cls]) => (
              <div key={label} className="arcade-inset px-4 py-3">
                <div className="text-[11.5px] font-bold text-zinc-500">{label}</div>
                <div className={`text-[20px] font-black font-stat ${cls}`}>{value}</div>
              </div>
            ))}
          </div>
          {/* v19: 첫 화면 안에서 알림 신청 칸으로 바로 가기 */}
          <AlertCtaStrip sourcePage="stock" stockName={stockTitle(s)} ticker={s.ticker} />
        </div>
      </section>

      <section className="arcade-card overflow-hidden">
        <header className="arcade-subbar !block space-y-0.5">
          <h3 className="text-[15.5px] font-black text-zinc-900">보유 구루 &amp; 이번 분기 변동</h3>
          <p className="text-[11.5px] font-medium text-zinc-500">포트폴리오 내 비중순 · 구루를 누르면 전체 포트폴리오로 이동</p>
        </header>
        {holders.length === 0 && <p className="px-5 py-10 text-center text-[13px] text-zinc-500">이번 분기 이 종목을 보유한 구루가 없습니다.</p>}
        {holders.map((h) => {
          const g = data.gurusById[h.guruId] || { id: h.guruId, nameKr: h.guruId };
          return (
            <a
              key={h.guruId}
              href={buildPath('guru', [h.guruId])}
              className="w-full text-left flex items-center gap-3 px-4 md:px-5 py-3 border-b border-dashed border-zinc-300 last:border-0 hover:bg-arcade-cream"
            >
              <PortraitFrame guru={g} size={38} showInitial={false} />
              <div className="flex-1 min-w-0">
                <div className="text-[14px] font-extrabold text-zinc-900 truncate">{g.nameKr}</div>
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="hidden sm:inline-flex shrink-0">
                    <MbtiBadge code={g.mbtiType} />
                  </span>
                  <span className="block flex-1 min-w-0 text-[11.5px] text-zinc-500 truncate">{g.firmName}</span>
                </div>
              </div>
              <div className="w-[26%] md:w-[30%] shrink-0 space-y-1">
                <div className="flex items-center justify-end gap-2">
                  <span className="text-[14px] font-black font-stat text-zinc-900">{h.kind === 'sell' && h.weight === 0 ? '0%' : pct(h.weight, 2)}</span>
                </div>
                <div className="h-1.5 rounded-full bg-zinc-200 overflow-hidden">
                  <div className="h-full rounded-full bg-arcade-ink" style={{ width: `${Math.min(100, (h.weight / Math.max(s.maxWeight, 1)) * 100)}%` }} />
                </div>
              </div>
              <div className="w-[84px] md:w-[110px] shrink-0 text-right">
                <ActivityBadge kind={h.kind} pct={h.pct} />
              </div>
            </a>
          );
        })}
      </section>

      {pastHolders.length > 0 && (
        <section className="arcade-card overflow-hidden" data-testid="stock-past-holders">
          <header className="arcade-subbar !block space-y-0.5">
            <h3 className="text-[15.5px] font-black text-zinc-900">지난 분기 자료 기준 보유</h3>
            <p className="text-[11.5px] font-medium text-zinc-500 break-keep">이번 분기 13F가 확인되지 않은 곳이라 위 보유·매수·매도 수에는 넣지 않았어요.</p>
          </header>
          {pastHolders.map((x) => (
            <a key={x.guruId} href={buildPath('guru', [x.guruId])} className="w-full text-left flex items-center gap-3 px-4 md:px-5 py-3 border-b border-dashed border-zinc-300 last:border-0 hover:bg-arcade-cream">
              <PortraitFrame guru={x.guru} size={34} showInitial={false} />
              <span className="flex-1 min-w-0">
                <span className="block text-[14px] font-extrabold text-zinc-900 truncate">{x.guru.nameKr}</span>
                <span className="block text-[11.5px] text-zinc-500 truncate">{quarterLabelKr(periodQuarter(x.period))} 기준</span>
              </span>
              <span className="text-[13.5px] font-black font-stat text-zinc-600 shrink-0">{pct(x.weight, 2)}</span>
            </a>
          ))}
        </section>
      )}

      {(() => {
        const opts = data.holdings.filter((h) => !data.gurusById[h.guruId]?.isStale && h.ticker === s.ticker && (h.positionType || 'STOCK') !== 'STOCK' && h.weight > 0);
        if (!opts.length) return null;
        return (
          <section className="arcade-card overflow-hidden">
            <header className="arcade-subbar !block space-y-0.5">
              <h3 className="text-[15.5px] font-black text-zinc-900">옵션 포지션 (현물과 별도)</h3>
              <p className="text-[11.5px] font-medium text-zinc-500">13F 옵션 금액은 기초자산 명목가치 기준이며, 위 현물 보유 집계에는 포함하지 않습니다.</p>
            </header>
            {opts.map((h) => {
              const g = data.gurusById[h.guruId] || { id: h.guruId, nameKr: h.guruId };
              return (
                <a key={`${h.guruId}-${h.positionType}`} href={buildPath('guru', [h.guruId])} className="w-full text-left flex items-center gap-3 px-4 md:px-5 py-3 border-b border-dashed border-zinc-300 last:border-0 hover:bg-arcade-cream">
                  <PortraitFrame guru={g} size={34} showInitial={false} />
                  <span className="block flex-1 min-w-0 text-[14px] font-extrabold text-zinc-900 truncate">{g.nameKr}</span>
                  <PositionTypeBadge type={h.positionType} />
                  <span className="w-[92px] text-right text-[12px] font-bold text-zinc-500 font-stat shrink-0">{formatUsdKr(h.valueUsd)}</span>
                </a>
              );
            })}
          </section>
        );
      })()}

      {/* v19: 알림 신청 칸을 크로스셀 아래에서 보유 구루 목록 바로 아래로 올림 */}
      <AlertSignup sourcePage="stock" ticker={s.ticker} stockName={stockTitle(s)} />

      {/* 구루들의 최근 발언 · 속보 */}
      <SignalSection
        title={`${stockTitle(s)} · 구루들의 최근 발언 · 속보`}
        subtitle="이 종목이 언급된 최근 X · 방송 발언 및 SEC 공시와 해당 구루의 실제 13F 비중을 비교합니다."
        signals={signalsForTicker(signals?.signals, s.ticker, 4)}
        data={data}
        testId="stock-live-signals"
      />

      {/* 맥락형 크로스셀: 포함 테마 · 레이더 · 동일 섹터 종목 */}
      <section className="arcade-card overflow-hidden" data-testid="stock-cross-sell">
        <div className="arcade-subbar">
          <h3 className="inline-flex items-baseline gap-2 text-[15.5px] font-black text-zinc-900">
            <span className="font-arcade text-[11px] tracking-wider text-zinc-500">EXPLORE</span>
            <span>함께 보면 좋은 테마 · 동일 섹터</span>
          </h3>
          <a href="/radar" className="text-[12px] font-bold text-arcade-green hover:underline shrink-0 whitespace-nowrap">
            할인주·옵션 레이더 →
          </a>
        </div>
        <div className="p-4 md:p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {matchingThemes.map((t) => (
              <a
                key={t.slug}
                href={buildPath('themes', [t.slug])}
                className="arcade-btn h-8 px-3 bg-arcade-gold text-zinc-900 text-[12px]"
              >
                <Icon name="layers" size={13} />
                <span>{t.title}</span>
              </a>
            ))}
            <a href="/radar" className="arcade-btn h-8 px-3 bg-white text-zinc-800 text-[12px]">
              <Icon name="crosshair" size={13} />
              <span>13F 시그널 레이더</span>
            </a>
          </div>
          {sectorPeers.length > 0 && (
            <div className="space-y-2">
              <div className="text-[12px] font-extrabold text-zinc-600">{s.sector} 섹터의 다른 주요 종목</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {sectorPeers.map((peer) => (
                  <a
                    key={peer.ticker}
                    href={buildPath('stock', [peer.ticker])}
                    className="p-2.5 rounded-lg border-2 border-arcade-ink bg-arcade-cream hover:bg-[#FEF3C7] transition min-w-0"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-stat text-[12px] font-black text-zinc-900 truncate">{tickerText(peer.ticker)}</span>
                      <span className="font-stat text-[10.5px] font-bold text-zinc-600 shrink-0">{peer.holderCount}명</span>
                    </div>
                    <div className="text-[12px] font-bold text-zinc-700 truncate mt-0.5">{stockTitle(peer)}</div>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      <AlertStickyBar sourcePage="stock" stockName={stockTitle(s)} ticker={s.ticker} />
      <div className="mt-6">
        <AdSlot placement="stock" pageKey={s.ticker} />
      </div>
    </div>
  );
}

export function StockSearchView({ data, prices = null, signals = null, query = '', ticker = null }) {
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
    <div className="w-full max-w-[1150px] mx-auto px-4 py-8 md:py-10 space-y-6">
      <PageHeader
        eyebrow="REVERSE SEARCH"
        title={
          <>
            이 종목, <span className="text-zinc-900">어떤 구루가</span> 갖고 있을까?
          </>
        }
        desc="티커(NVDA) 또는 한글 종목명(엔비디아, 애플)으로 검색하면 보유 구루와 포트폴리오 비중, 이번 분기 변동을 보여줍니다."
      />

      <div className="sticky top-[112px] md:top-[72px] z-20 -mx-1 px-1 py-1 bg-[#F6F2E9]/95 backdrop-blur">
        <div className="relative">
          <Icon name="search" size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none" />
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
            className="arcade-card w-full h-14 pl-12 pr-4 text-[16px] font-bold text-zinc-900 placeholder-zinc-400 outline-none focus:shadow-[4px_4px_0_#E11D48]"
          />
        </div>
        {!input && !ticker && (
          <div className="flex flex-wrap gap-2 pt-3">
            {SEARCH_EXAMPLES.map((ex) => (
              <button key={ex} onClick={() => setInput(ex)} className="arcade-btn px-3 h-9 text-[12.5px] bg-white text-zinc-800">
                {ex}
              </button>
            ))}
          </div>
        )}
      </div>

      {selected ? (
        <StockDetail stock={selected} data={data} prices={prices} signals={signals} />
      ) : ticker ? (
        <p className="text-center py-16 text-zinc-500 text-[14px]">“{ticker}” 종목을 찾을 수 없습니다.</p>
      ) : input ? (
        results.length ? (
          <div className="arcade-card overflow-hidden">
            {results.map((s) => (
              <a
                key={s.ticker}
                href={buildPath('stock', [s.ticker])}
                className="w-full text-left flex items-center gap-3 px-4 md:px-5 py-3.5 border-b border-dashed border-zinc-300 last:border-0 hover:bg-arcade-cream"
              >
                <TickerBox ticker={tickerText(s.ticker)} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="block min-w-0 text-[14.5px] font-extrabold text-zinc-900 truncate">{stockTitle(s)}</span>
                    <SectorBadge sector={s.sector} />
                  </div>
                  <div className="text-[12px] text-zinc-500 truncate">{s.desc || s.companyName}</div>
                </div>
                <div className="text-right shrink-0 font-stat">
                  <div className={`text-[13px] font-black ${s.holderCount ? 'text-zinc-900' : 'text-zinc-500'}`}>
                    {s.holderCount ? `구루 ${s.holderCount}명 보유` : '보유 구루 없음'}
                  </div>
                  {(s.buyCount > 0 || s.sellCount > 0) && (
                    <div className="text-[11px] font-bold text-zinc-500">
                      {s.buyCount > 0 && <span className="text-arcade-rose">매수 {s.buyCount}</span>}
                      {s.buyCount > 0 && s.sellCount > 0 && ' · '}
                      {s.sellCount > 0 && <span className="text-arcade-sky">매도 {s.sellCount}</span>}
                    </div>
                  )}
                </div>
              </a>
            ))}
          </div>
        ) : (
          <p className="text-center py-16 text-zinc-500 text-[14px]">“{input}” 검색 결과가 없습니다. 티커 또는 다른 한글명으로 검색해 보세요.</p>
        )
      ) : (
        <DataStatusBanner data={data} />
      )}
    </div>
  );
}

export default StockSearchView;
