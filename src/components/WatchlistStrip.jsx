// ─────────────────────────────────────────────────────────────
// v16 홈/허브 상단 관심 종목·구루 스트립 (MY WATCHLIST)
// ─────────────────────────────────────────────────────────────
import React, { useMemo, useState } from 'react';
import { Icon, TickerBox } from './ui.jsx';
import { PortraitFrame } from './Portrait.jsx';
import { AlertSignup } from './AlertSignup.jsx';
import { getStockMeta, normalizeTicker } from '../data/koreanStockMeta.js';
import { isStock, periodQuarter, quarterLabelKr } from '../lib/consensus.js';
import { priceAsOf } from '../lib/priceDate.js';
import { splitFactor } from '../lib/splitAdjust.js';
import { navigate } from '../lib/router.js';
import { useWatchlist } from '../lib/watchlist.js';

const QUICK_TICKERS = ['NVDA', 'AAPL', 'TSLA', 'MSFT'];
const QUICK_GURUS = [
  { id: 'warren-buffett', label: '워런 버핏' },
  { id: 'nps', label: '국민연금' },
];

function resolvePriceEntry(prices, ticker) {
  if (!prices) return null;
  const map = prices.prices && typeof prices.prices === 'object' ? prices.prices : prices;
  const entry = map?.[ticker];
  if (typeof entry === 'number') return Number.isFinite(entry) && entry > 0 ? { p: entry } : null;
  if (entry && Number.isFinite(Number(entry.p)) && Number(entry.p) > 0) return entry;
  return null;
}

function buildReportedPriceMap(holdings, gurusById = {}) {
  const acc = new Map();
  for (const h of holdings || []) {
    if (!isStock(h) || !(h.weight > 0) || !(Number(h.reportedPrice) > 0) || gurusById[h.guruId]?.isStale) continue;
    const t = normalizeTicker(h.ticker);
    if (!t) continue;
    const cur = acc.get(t) || { sum: 0, count: 0 };
    cur.sum += Number(h.reportedPrice);
    cur.count += 1;
    acc.set(t, cur);
  }
  const out = new Map();
  for (const [t, v] of acc) {
    if (v.count > 0) out.set(t, v.sum / v.count);
  }
  return out;
}

function pickTopMove(holdings) {
  const stocks = (holdings || []).filter((h) => isStock(h));
  const bestBuy = stocks
    .filter((h) => h.kind === 'new' || h.kind === 'add')
    .sort((a, b) => (b.weight || 0) - (a.weight || 0))[0];
  if (bestBuy) return bestBuy;
  return stocks.filter((h) => h.weight > 0).sort((a, b) => (b.weight || 0) - (a.weight || 0))[0] || null;
}

export function WatchlistStrip({ data, prices = null }) {
  const { tickers, gurus, toggleTicker, toggleGuru } = useWatchlist();
  const [showAlert, setShowAlert] = useState(false);

  const priceDate = priceAsOf(prices);

  const stockMap = useMemo(() => {
    const map = new Map();
    for (const s of data?.stocks || []) map.set(normalizeTicker(s.ticker), s);
    return map;
  }, [data]);

  const reportedPriceMap = useMemo(() => buildReportedPriceMap(data?.holdings, data?.gurusById), [data]);

  if (tickers.length === 0 && gurus.length === 0) {
    return (
      <section className="arcade-card px-4 py-3 flex flex-wrap items-center justify-between gap-2.5" data-testid="watchlist-strip-empty">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="font-arcade text-[10px] px-2 py-0.5 rounded bg-arcade-ink text-arcade-gold shrink-0">
            MY WATCHLIST
          </span>
          <span className="text-[12.5px] font-extrabold text-zinc-700 break-keep">
            관심 종목·구루를 고정해 두면 이번 분기 매수·매도를 바로 모아 볼 수 있어요
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_TICKERS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => toggleTicker(t)}
              className="arcade-btn h-8 px-2.5 bg-white text-zinc-800 text-[12px] font-stat"
              data-testid={`quick-pin-ticker-${t}`}
            >
              <span>⭐</span>
              <span>{t}</span>
            </button>
          ))}
          {QUICK_GURUS.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => toggleGuru(g.id)}
              className="arcade-btn h-8 px-2.5 bg-arcade-cream text-zinc-800 text-[12px]"
              data-testid={`quick-pin-guru-${g.id}`}
            >
              <span>⭐</span>
              <span>{g.label}</span>
            </button>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section className="arcade-card overflow-hidden" data-testid="watchlist-strip">
      <div className="bg-arcade-ink text-white px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="font-arcade text-[11px] text-arcade-gold">MY WATCHLIST</span>
          <span className="font-stat text-[11.5px] font-bold text-zinc-300">
            종목 {tickers.length} · 구루 {gurus.length}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setShowAlert((v) => !v)}
          aria-expanded={showAlert}
          className="arcade-btn h-8 px-3 bg-arcade-rose text-white text-[12px]"
          data-testid="watchlist-alert-cta"
        >
          <Icon name="bell" size={13} />
          <span>종목 알림 받기</span>
        </button>
      </div>

      <div className="p-4 md:p-5 space-y-4">
        {tickers.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {tickers.map((ticker) => {
              const s = stockMap.get(ticker);
              const meta = getStockMeta(ticker);
              const title = s?.nameKr || meta?.nameKr || s?.companyName || ticker;
              const priceEntry = resolvePriceEntry(prices, ticker);
              const reported = reportedPriceMap.get(ticker);
              const avgReported = reported ? reported / splitFactor(priceEntry, data?.latestPeriod) : null;
              const currentPrice = priceEntry ? Number(priceEntry.p) : null;
              const rawDiff =
                currentPrice && avgReported
                  ? Math.round(((currentPrice - avgReported) / avgReported) * 1000) / 10
                  : null;
              const validDiff = rawDiff !== null && rawDiff >= -75 && rawDiff <= 300 ? rawDiff : null;

              return (
                <div key={ticker} className="arcade-inset p-3 flex items-start gap-2.5" data-testid={`watchlist-ticker-${ticker}`}>
                  <button
                    type="button"
                    onClick={() => navigate('stock', [ticker])}
                    className="flex items-start gap-2.5 flex-1 min-w-0 text-left group"
                  >
                    <TickerBox ticker={ticker} size={36} />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="block min-w-0 text-[13.5px] font-black text-zinc-900 truncate group-hover:underline">
                          {title}
                        </span>
                        <span className="font-stat text-[11px] font-bold text-zinc-500 shrink-0">{ticker}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold font-stat">
                        <span className="px-1.5 py-0.5 rounded bg-white border border-zinc-300 text-zinc-700">
                          보유 {s?.holderCount ?? 0}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-arcade-rose-soft border border-arcade-rose text-rose-700">
                          매수 {s?.buyCount ?? 0}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-arcade-sky-soft border border-arcade-sky text-arcade-sky">
                          매도 {s?.sellCount ?? 0}
                        </span>
                      </div>
                      {currentPrice && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold font-stat">
                          <span className="text-zinc-800">
                            ${currentPrice.toFixed(2)}
                            {priceDate && <span className="ml-1 font-semibold text-zinc-500">{priceDate.label}</span>}
                          </span>
                          {validDiff !== null && (
                            <span
                              className={`px-1.5 py-0.5 rounded border ${
                                validDiff < 0
                                  ? 'bg-arcade-green-soft text-emerald-700 border-arcade-green'
                                  : 'bg-arcade-rose-soft text-rose-700 border-arcade-rose'
                              }`}
                            >
                              보고가 대비 {validDiff > 0 ? `+${validDiff.toFixed(1)}%` : `${validDiff.toFixed(1)}%`}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleTicker(ticker)}
                    aria-label={`${ticker} 관심 해제`}
                    className="p-1 text-zinc-500 hover:text-zinc-900 shrink-0"
                  >
                    <Icon name="x" size={14} />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {gurus.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {gurus.map((guruId) => {
              const g = data?.gurusById?.[guruId] || { id: guruId, nameKr: guruId };
              const holdings = data?.holdingsByGuru?.[guruId] || [];
              const qLabel = g.periodOfReport
                ? quarterLabelKr(periodQuarter(g.periodOfReport) || g.quarter)
                : g.quarter
                  ? quarterLabelKr(g.quarter)
                  : '13F 추적 중';
              const topMove = pickTopMove(holdings);
              const moveLabel = topMove
                ? `${topMove.kind === 'new' ? '신규' : topMove.kind === 'add' ? '추가' : '1위'} ${topMove.ticker}`
                : null;

              return (
                <div key={guruId} className="arcade-inset p-3 flex items-center gap-2.5" data-testid={`watchlist-guru-${guruId}`}>
                  <button
                    type="button"
                    onClick={() => navigate('guru', [guruId])}
                    className="flex items-center gap-2.5 flex-1 min-w-0 text-left group"
                  >
                    <PortraitFrame guru={g} size={36} bounce={false} />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-[13.5px] font-black text-zinc-900 truncate group-hover:underline">
                        {g.nameKr || g.nameEn || guruId}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                        <span className="px-1.5 py-0.5 rounded bg-white border border-zinc-300 text-zinc-700 font-stat">
                          {qLabel}
                        </span>
                        {moveLabel && (
                          <span
                            className={`px-1.5 py-0.5 rounded border font-stat ${
                              topMove.kind === 'new' || topMove.kind === 'add'
                                ? 'bg-arcade-rose-soft text-rose-700 border-arcade-rose'
                                : 'bg-arcade-gold text-zinc-900 border-arcade-ink'
                            }`}
                          >
                            {moveLabel}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleGuru(guruId)}
                    aria-label={`${g.nameKr || guruId} 관심 해제`}
                    className="p-1 text-zinc-500 hover:text-zinc-900 shrink-0"
                  >
                    <Icon name="x" size={14} />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {showAlert && (
          <div data-testid="watchlist-inline-alert">
            <AlertSignup
              anchor={false}
              sourcePage="watchlist"
              tickers={tickers.length > 0 ? tickers : null}
              guruId={tickers.length === 0 && gurus.length > 0 ? gurus[0] : null}
              guruName={tickers.length === 0 && gurus.length > 0 ? data?.gurusById?.[gurus[0]]?.nameKr || '' : ''}
            />
          </div>
        )}
      </div>
    </section>
  );
}
