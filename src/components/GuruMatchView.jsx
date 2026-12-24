// v14 내 종목으로 닮은 구루 찾기 (/match, 공유받은 결과는 /match/<거장 id>)
// v16 내 포트폴리오 건강검진(컨센서스 온도계 · 매도 경고 · 국민연금 겹침 · 섹터 균형) + 워치리스트 연동 + 맞춤 알림
import React, { useMemo, useRef, useState } from 'react';
import { Icon, TickerBox } from './ui.jsx';
import { PortraitFrame } from './Portrait.jsx';
import { XLogo } from './MbtiReport.jsx';
import { AlertSignup } from './AlertSignup.jsx';
import { RoastPanel } from './RoastPanel.jsx';
import { searchStocks, isStock } from '../lib/consensus.js';
import { isUnmappedCusip, josa } from '../lib/krFormat.js';
import { navigate } from '../lib/router.js';
import { SITE_HOST } from '../lib/site.js';
import { MAX_PICKS, WEIGHT_LEVELS, DEFAULT_LEVEL, nextLevel, matchGurus, matchKey, matchLevelLabel, guruPeriodLabel, pickLabel } from '../lib/guruMatch.js';
import { matchShareText, matchShareUrl, matchXIntentUrl } from '../lib/matchShare.js';
import { analyzePortfolioHealth } from '../lib/portfolioHealth.js';
import { saveWatchTickers, useWatchlist } from '../lib/watchlist.js';
import { normalizeTicker } from '../data/koreanStockMeta.js';

const LEVEL_LABEL = Object.fromEntries(WEIGHT_LEVELS.map((l) => [l.key, l.label]));
const TICKER_RE = /^[A-Z][A-Z0-9.-]{0,9}$/;
const EXAMPLE = ['NVDA', 'AAPL', 'MSFT', 'TSLA', 'GOOGL'];
const pctText = (n) => `${Math.round(Number(n) * 10) / 10}%`;
const guruName = (g) => g?.nameKr || g?.nameEn || g?.id || '';

const THERMOMETER_BADGE = {
  hot_buy: { label: '집중 매수', cls: 'bg-arcade-rose text-white border-arcade-ink' },
  buy: { label: '매수·보유', cls: 'bg-arcade-rose-soft text-arcade-rose border-arcade-rose' },
  mixed: { label: '의견 혼재', cls: 'bg-arcade-gold text-zinc-900 border-arcade-ink' },
  sell_warning: { label: '매도 주의', cls: 'bg-arcade-sky-soft text-arcade-sky border-arcade-sky' },
  no_holders: { label: '거장 미보유', cls: 'bg-white text-zinc-600 border-zinc-300' },
};

/** 겹침 막대 (0~100%) — 숫자를 항상 함께 적는다 */
function OverlapBar({ score, color = '#E11D48' }) {
  return (
    <div className="h-3 rounded-sm bg-zinc-200 border border-arcade-ink overflow-hidden" role="meter" aria-label="포트폴리오 겹침" aria-valuenow={Math.round(score)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full" style={{ width: `${Math.max(2, Math.min(100, score))}%`, background: color }} />
    </div>
  );
}

function StockPicker({ data, picks, setPicks }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const { tickers: watchedTickers } = useWatchlist();
  const stocks = useMemo(() => (data?.status === 'ready' ? data.stocks || [] : []), [data]);
  const pickedKeys = new Set(picks.map((p) => matchKey(p.ticker)));
  const suggestions = useMemo(() => {
    if (!q.trim()) return [];
    return searchStocks(q, stocks, 12)
      .filter((s) => !isUnmappedCusip(s.ticker))
      .slice(0, 6);
  }, [q, stocks]);
  const full = picks.length >= MAX_PICKS;

  function add(ticker) {
    const t = normalizeTicker(ticker);
    if (!t || full || pickedKeys.has(matchKey(t))) return;
    setPicks([...picks, { ticker: t, level: DEFAULT_LEVEL }]);
    setQ('');
    setOpen(false);
  }

  function loadFromWatchlist() {
    if (!watchedTickers.length) return;
    const next = [...picks];
    const seen = new Set(next.map((p) => matchKey(p.ticker)));
    for (const raw of watchedTickers) {
      if (next.length >= MAX_PICKS) break;
      const t = normalizeTicker(raw);
      const k = matchKey(t);
      if (!t || seen.has(k)) continue;
      seen.add(k);
      next.push({ ticker: t, level: DEFAULT_LEVEL });
    }
    setPicks(next);
  }

  function onKeyDown(e) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (suggestions[0]) add(suggestions[0].ticker);
    else if (TICKER_RE.test(q.trim().toUpperCase())) add(q);
  }

  return (
    <div className="space-y-4">
      <div className="relative">
        <label htmlFor="match-search" className="block text-[13px] font-extrabold text-zinc-800 mb-1.5">
          보유한 미국 주식을 검색해서 넣어 주세요 <span className="font-stat text-zinc-500">({picks.length}/{MAX_PICKS})</span>
        </label>
        <div className="flex items-center gap-2 h-12 px-3 rounded-lg bg-white border-2 border-arcade-ink shadow-[3px_3px_0_#18181B]">
          <Icon name="search" size={17} className="text-zinc-500 shrink-0" />
          <input
            id="match-search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={onKeyDown}
            disabled={full}
            autoComplete="off"
            placeholder={full ? `최대 ${MAX_PICKS}개까지 넣을 수 있어요` : '예: 엔비디아, 애플, TSLA'}
            className="flex-1 min-w-0 bg-transparent outline-none text-[15px] font-semibold placeholder:text-zinc-400"
            data-testid="match-search"
          />
        </div>
        {open && suggestions.length > 0 && (
          <ul className="absolute z-20 left-0 right-0 mt-2 rounded-lg bg-white border-2 border-arcade-ink shadow-[3px_3px_0_#18181B] overflow-hidden" role="listbox" data-testid="match-suggestions">
            {suggestions.map((s) => {
              const taken = pickedKeys.has(matchKey(s.ticker));
              return (
                <li key={s.ticker}>
                  <button
                    type="button"
                    disabled={taken}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => add(s.ticker)}
                    className="w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-[#FEF3C7] disabled:opacity-50"
                  >
                    <TickerBox ticker={s.ticker} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-extrabold text-zinc-900 truncate">{s.nameKr || s.companyName}</span>
                      <span className="block text-[12px] font-semibold text-zinc-500 truncate">
                        {s.ticker} · 보유 거장·기관 <span className="font-stat">{s.holderCount}</span>곳
                      </span>
                    </span>
                    {taken && <span className="text-[12px] font-bold text-zinc-500">추가됨</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {picks.length > 0 ? (
        <ul className="space-y-2" data-testid="match-picks">
          {picks.map((p, i) => (
            <li key={p.ticker} className="flex items-center gap-3 px-3 py-2 rounded-lg bg-white border-2 border-arcade-ink">
              <TickerBox ticker={p.ticker} size={36} />
              <span className="flex-1 min-w-0 text-[14px] font-extrabold text-zinc-900 truncate">{pickLabel(p.ticker, data?.stocks)}</span>
              <button
                type="button"
                onClick={() => setPicks(picks.map((x, j) => (j === i ? { ...x, level: nextLevel(x.level) } : x)))}
                className="arcade-btn h-8 px-2.5 bg-arcade-gold text-zinc-900 text-[12.5px]"
                aria-label={`${p.ticker} 비중 ${LEVEL_LABEL[p.level]} (누르면 바뀜)`}
                data-testid="match-level"
              >
                비중 {LEVEL_LABEL[p.level]}
              </button>
              <button type="button" onClick={() => setPicks(picks.filter((_, j) => j !== i))} className="p-1.5 text-zinc-500 hover:text-zinc-900" aria-label={`${p.ticker} 빼기`}>
                <Icon name="x" size={16} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setPicks(EXAMPLE.map((t) => ({ ticker: t, level: DEFAULT_LEVEL })))} className="arcade-btn h-10 px-4 bg-white text-zinc-900 text-[13px]" data-testid="match-example">
            <Icon name="sparkles" size={14} /> 예시로 해 보기 (엔비디아·애플·MS·테슬라·구글)
          </button>
          {watchedTickers.length > 0 && (
            <button type="button" onClick={loadFromWatchlist} className="arcade-btn h-10 px-4 bg-arcade-gold text-zinc-900 text-[13px]" data-testid="match-load-watchlist">
              ⭐ 내 워치리스트 불러오기 (<span className="font-stat">{watchedTickers.length}</span>)
            </button>
          )}
        </div>
      )}

      {picks.length > 0 && watchedTickers.length > 0 && !full && (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={loadFromWatchlist} className="arcade-btn h-9 px-3.5 bg-arcade-gold text-zinc-900 text-[12.5px]" data-testid="match-load-watchlist">
            ⭐ 내 워치리스트 불러오기
          </button>
        </div>
      )}

      <p className="flex items-start gap-1.5 text-[12px] font-semibold text-zinc-600 break-keep">
        <Icon name="lock" size={13} className="mt-0.5 shrink-0" />
        넣은 종목은 이 브라우저 안에서만 계산해요. 저장하거나 서버로 보내지 않고, 공유 링크에도 들어가지 않아요.
      </p>
    </div>
  );
}

/** 1등 결과 카드 (html2canvas 로 그대로 이미지 저장) */
function MatchCard({ top, pickCount, cardRef }) {
  const g = top.guru;
  return (
    <div ref={cardRef} className="arcade-card overflow-hidden bg-white" data-testid="match-card">
      <div className="flex items-center justify-between px-5 h-11 border-b-2 border-arcade-ink bg-arcade-ink text-white">
        <span className="font-arcade text-[12px]">13F ARCADE · GURU MATCH</span>
        <span className="font-arcade text-[12px] text-arcade-gold">1P WIN</span>
      </div>
      <div className="p-5 md:p-7 grid md:grid-cols-[1fr_auto] gap-6 items-start">
        <div className="space-y-4 min-w-0">
          <div>
            <div className="text-[13px] font-extrabold text-zinc-600">내 포트폴리오와 가장 닮은 거장</div>
            <h2 className="text-[28px] md:text-[36px] font-black text-zinc-900 leading-tight break-keep">{guruName(g)}</h2>
            <p className="text-[13.5px] font-semibold text-zinc-600 break-words">{g.firmName}</p>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-end gap-3">
              <span className="font-stat text-[44px] leading-none font-black text-arcade-rose" data-testid="match-score">{Math.round(top.score)}%</span>
              <span className="pb-1 text-[14px] font-extrabold text-zinc-800">포트폴리오 겹침 · {matchLevelLabel(top.score)}</span>
            </div>
            <OverlapBar score={top.score} />
            <p className="text-[12.5px] font-semibold text-zinc-600">
              내 종목 <span className="font-stat">{pickCount}</span>개 중 <span className="font-stat">{top.heldCount}</span>개를 {top.periodLabel} 13F에서 보유
            </p>
          </div>
          <ul className="flex flex-wrap gap-2">
            {top.overlap.slice(0, 6).map((o) => (
              <li key={o.key} className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md bg-white border-2 border-arcade-ink text-[12.5px] font-extrabold text-zinc-900">
                <span className="font-stat">{o.tickers[0]}</span>
                <span className="text-zinc-500 font-stat">거장 비중 {pctText(o.guruWeight)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex md:flex-col items-center gap-3 md:w-[200px]">
          <PortraitFrame guru={g} size={160} className="w-28 h-28 md:w-[160px] md:h-[160px] !shadow-[4px_4px_0_#18181B]" />
          <div className="md:text-center min-w-0">
            <div className="font-arcade text-[10px] text-zinc-500">YOUR MATCH</div>
            <div className="text-[17px] font-black text-zinc-900">{guruName(g)}</div>
          </div>
        </div>
      </div>
      <div className="px-5 py-2 border-t-2 border-dashed border-zinc-300 flex justify-between gap-3 text-[11px] font-bold text-zinc-500">
        <span>SEC 공식 13F 기반 · 투자 권유 아님</span>
        <span className="font-stat">{SITE_HOST}</span>
      </div>
    </div>
  );
}

function ShareButtons({ top, cardRef }) {
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const g = top.guru;
  const name = guruName(g);

  async function handleShare() {
    const text = matchShareText(name, top.score);
    const copy = (t) =>
      navigator.clipboard?.writeText(t).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      });
    if (navigator.share) {
      try {
        await navigator.share({ title: `13F ARCADE · 닮은 구루 ${name}`, text, url: matchShareUrl(g.id, 'native') });
      } catch (e) {
        if (e.name !== 'AbortError') copy(`${text}\n${matchShareUrl(g.id, 'copy')}`);
      }
    } else copy(`${text}\n${matchShareUrl(g.id, 'copy')}`);
  }

  async function handleSaveImage() {
    if (!cardRef.current || saving) return;
    setSaving(true);
    try {
      const html2canvas = (await import('html2canvas')).default;
      const canvas = await html2canvas(cardRef.current, { scale: 2, useCORS: true, backgroundColor: '#FFFFFF', logging: false });
      const link = document.createElement('a');
      link.download = `13f-arcade-match-${g.id}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch (e) {
      console.error('Image save failed:', e);
    }
    setSaving(false);
  }

  return (
    <div className="flex flex-wrap justify-center gap-3">
      <button onClick={() => window.open(matchXIntentUrl(g.id, name, top.score), '_blank', 'noopener,noreferrer')} className="arcade-btn h-11 px-5 bg-arcade-ink text-white text-[13.5px]" data-testid="match-share-x">
        <XLogo /> X에 공유
      </button>
      <button onClick={handleShare} className={`arcade-btn h-11 px-5 text-[13.5px] ${copied ? 'bg-arcade-green text-white' : 'bg-white text-zinc-900'}`}>
        <Icon name={copied ? 'check' : 'share-2'} size={15} /> {copied ? '클립보드에 복사됨!' : '결과 공유하기'}
      </button>
      <button onClick={handleSaveImage} disabled={saving} className="arcade-btn h-11 px-5 bg-arcade-gold text-zinc-900 text-[13.5px] disabled:opacity-60">
        <Icon name="download" size={15} /> {saving ? '저장 중…' : '이미지 저장'}
      </button>
    </div>
  );
}

/** v16 Feature ⑩: 내 포트폴리오 건강검진 패널 */
function PortfolioHealthPanel({ data, picks, prices }) {
  const health = useMemo(() => analyzePortfolioHealth(data, picks, prices), [data, picks, prices]);
  if (!health.items.length) return null;

  return (
    <section className="arcade-card overflow-hidden" data-testid="portfolio-health-panel">
      <div className="bg-arcade-ink text-white px-5 py-2.5 flex items-center justify-between gap-2">
        <span className="font-arcade text-[11px] text-arcade-gold">PORTFOLIO HEALTH CHECK</span>
        <span className="font-arcade text-[10px] text-zinc-300">13F DIAGNOSIS</span>
      </div>
      <div className="bg-arcade-cream border-b-2 border-arcade-ink px-5 py-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[16px] font-black text-zinc-900 break-keep">내 포트폴리오 건강검진</h3>
        {health.npsMatch.hasNpsData && (
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border-2 border-arcade-ink bg-arcade-gold text-zinc-900 text-[12px] font-black font-stat"
            data-testid="health-nps"
          >
            국민연금(NPS) 겹침 {health.npsMatch.overlapPct}%
            {health.npsMatch.sharedTickers.length > 0 && ` · ${health.npsMatch.sharedTickers.join(', ')}`}
          </span>
        )}
      </div>

      <div className="p-5 space-y-5">
        {health.warnings.length > 0 && (
          <div className="rounded-lg border-2 border-arcade-rose bg-arcade-rose-soft p-3.5 space-y-1.5" data-testid="health-warnings">
            <div className="flex items-center gap-1.5 text-[13px] font-black text-arcade-rose">
              <Icon name="alert-triangle" size={15} />
              <span>거장 매도 주의 종목 ({health.warnings.length}개)</span>
            </div>
            <ul className="flex flex-wrap gap-2">
              {health.warnings.map((w) => (
                <li key={w.key} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white border border-arcade-rose text-[12px] font-extrabold text-zinc-900 font-stat">
                  <span>{w.label}</span>
                  <span className="text-arcade-sky">매도 {w.sellCount}</span>
                  <span className="text-zinc-400">/</span>
                  <span className="text-arcade-rose">매수 {w.buyCount}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="space-y-2.5" data-testid="health-thermometer">
          <div className="text-[13px] font-black text-zinc-800">종목별 거장 컨센서스 온도계</div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {health.items.map((item) => {
              const badge = THERMOMETER_BADGE[item.status] || THERMOMETER_BADGE.no_holders;
              const totalFlow = item.buyCount + item.sellCount;
              const buyRatio = totalFlow > 0 ? Math.round((item.buyCount / totalFlow) * 100) : 50;
              return (
                <div key={item.key} className="arcade-inset p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => navigate('stock', [item.ticker])}
                      className="min-w-0 text-left group"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="block min-w-0 text-[14px] font-black text-zinc-900 truncate group-hover:underline">{item.label}</span>
                        <span className="font-stat text-[11px] font-bold text-zinc-500 shrink-0">{item.ticker}</span>
                      </div>
                      <div className="text-[11.5px] font-bold text-zinc-600 font-stat">
                        내 비중 {item.userWeight}% · {item.sector}
                      </div>
                    </button>
                    <span className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-black shrink-0 ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>

                  <div className="h-2.5 rounded-sm bg-zinc-200 border border-arcade-ink overflow-hidden flex">
                    {totalFlow > 0 ? (
                      <>
                        <div className="h-full bg-arcade-rose" style={{ width: `${buyRatio}%` }} />
                        <div className="h-full bg-arcade-sky" style={{ width: `${100 - buyRatio}%` }} />
                      </>
                    ) : (
                      <div className="h-full bg-zinc-400" style={{ width: item.holderCount > 0 ? '100%' : '0%' }} />
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11.5px] font-extrabold font-stat">
                    <div className="flex items-center gap-2">
                      <span className="text-arcade-rose">매수 {item.buyCount}</span>
                      <span className="text-arcade-sky">매도 {item.sellCount}</span>
                      <span className="text-zinc-600">보유 {item.holderCount}</span>
                    </div>
                    {item.discountPct !== null && (
                      <span className="px-1.5 py-0.5 rounded bg-arcade-green-soft border border-arcade-green text-arcade-green">
                        보고가 대비 {item.discountPct.toFixed(1)}%
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {health.sectorBreakdown.length > 0 && (
          <div className="space-y-3 pt-1 border-t-2 border-dashed border-zinc-300" data-testid="health-sectors">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[13px] font-black text-zinc-800">섹터 균형 비교 (내 포트폴리오 vs 거장 평균)</div>
              <div className="flex items-center gap-3 text-[11px] font-bold text-zinc-600">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-arcade-ink inline-block" /> 내 비중
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-arcade-rose inline-block" /> 거장 평균
                </span>
              </div>
            </div>
            <div className="space-y-2">
              {health.sectorBreakdown.slice(0, 6).map((row) => (
                <div key={row.sector} className="space-y-1">
                  <div className="flex items-center justify-between text-[12px] font-bold">
                    <span className="text-zinc-800">{row.sector}</span>
                    <span className="font-stat text-zinc-700">
                      나 {row.userPct}% · 거장 {row.guruAvgPct}%
                    </span>
                  </div>
                  <div className="space-y-0.5">
                    <div className="h-2 rounded-sm bg-zinc-200 overflow-hidden">
                      <div className="h-full bg-arcade-ink" style={{ width: `${Math.min(100, row.userPct)}%` }} />
                    </div>
                    <div className="h-1.5 rounded-sm bg-zinc-100 overflow-hidden">
                      <div className="h-full bg-arcade-rose" style={{ width: `${Math.min(100, row.guruAvgPct)}%` }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {health.feedback.length > 0 && (
          <ul className="arcade-inset p-3.5 space-y-1.5 text-[12.5px] font-bold text-zinc-700 break-keep" data-testid="health-feedback">
            {health.feedback.map((line, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="font-arcade text-[10px] px-1.5 py-0.5 rounded bg-arcade-ink text-arcade-gold shrink-0 mt-0.5">TIP</span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function Results({ data, picks, prices }) {
  const cardRef = useRef(null);
  const { tickers: watchedTickers } = useWatchlist();
  const [savedKey, setSavedKey] = useState(null);
  const result = useMemo(() => matchGurus(data, picks, { limit: 5 }), [data, picks]);

  if (data?.status !== 'ready') return <p className="text-center text-[14px] font-semibold text-zinc-600">거장 포트폴리오를 불러오는 중이에요…</p>;
  const [top, ...rest] = result.gurus;
  const unmatchedLabels = result.unmatched.map((k) => pickLabel(k, data.stocks));
  const pickedTickers = picks.map((p) => normalizeTicker(p.ticker)).filter(Boolean);
  const picksSig = pickedTickers.join(',');
  const saved = savedKey === picksSig;

  function savePicksToWatchlist() {
    saveWatchTickers([...watchedTickers, ...pickedTickers]);
    setSavedKey(picksSig);
  }

  return (
    <section className="space-y-5" aria-live="polite" data-testid="match-results">
      {top ? (
        <>
          <MatchCard top={top} pickCount={result.userMap.size} cardRef={cardRef} />
          <div className="flex flex-wrap justify-center gap-3">
            <ShareButtons top={top} cardRef={cardRef} />
            <button
              type="button"
              onClick={savePicksToWatchlist}
              className={`arcade-btn h-11 px-5 text-[13.5px] ${saved ? 'bg-arcade-ink text-arcade-gold' : 'bg-white text-zinc-900'}`}
              data-testid="match-save-watchlist"
            >
              <span>{saved ? '★ 워치리스트에 저장됨!' : '⭐ 이 종목들 워치리스트에 저장'}</span>
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="arcade-card p-5 flex flex-wrap items-center justify-between gap-3 text-[14px] font-semibold text-zinc-700" data-testid="match-empty">
            <span className="break-keep">
              추적 중인 거장 <span className="font-stat">{result.eligibleCount}</span>곳 중 넣은 종목을 들고 있는 곳이 아직 없어요. 다른 보유 종목을 더 넣어 보세요.
            </span>
            <button
              type="button"
              onClick={savePicksToWatchlist}
              className={`arcade-btn h-9 px-3.5 text-[12.5px] ${saved ? 'bg-arcade-ink text-arcade-gold' : 'bg-white text-zinc-900'}`}
              data-testid="match-save-watchlist"
            >
              {saved ? '★ 워치리스트에 저장됨!' : '⭐ 이 종목들 워치리스트에 저장'}
            </button>
          </div>
        </>
      )}

      {/* v23: 거장 4곳의 공시로 본 통과·보류·탈락 */}
      <RoastPanel data={data} picks={picks} />

      <PortfolioHealthPanel data={data} picks={picks} prices={prices} />

      {rest.length > 0 && (
        <div className="arcade-card overflow-hidden">
          <div className="bg-arcade-cream border-b-2 border-arcade-ink px-5 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-arcade text-[11px] px-2 py-0.5 rounded bg-arcade-gold border border-arcade-ink text-zinc-900">RUNNER UP</span>
              <span className="text-[13.5px] font-black text-zinc-900">그다음으로 닮은 거장</span>
            </div>
          </div>
          <ol className="divide-y-2 divide-zinc-200">
            {rest.map((r, i) => (
              <li key={r.guru.id}>
                <a href={`/guru/${r.guru.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-arcade-cream">
                  <span className="font-arcade text-[12px] w-6 text-zinc-500">{i + 2}</span>
                  <PortraitFrame guru={r.guru} size={44} bounce={false} />
                  <span className="flex-1 min-w-0 space-y-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="text-[14.5px] font-extrabold text-zinc-900 truncate">{guruName(r.guru)}</span>
                      <span className="font-stat text-[15px] font-black text-zinc-900 shrink-0">{Math.round(r.score)}%</span>
                    </span>
                    <OverlapBar score={r.score} color="#0369A1" />
                    <span className="block text-[12px] font-semibold text-zinc-500 truncate">겹친 종목 {r.overlap.map((o) => o.tickers[0]).join(' · ')}</span>
                  </span>
                </a>
              </li>
            ))}
          </ol>
        </div>
      )}

      {result.institutions[0] && (
        <p className="arcade-card px-5 py-3 text-[13.5px] font-semibold text-zinc-700" data-testid="match-institution">
          <Icon name="building" size={14} className="inline -mt-0.5 mr-1" />
          기관 중에서는{' '}
          <a href={`/guru/${result.institutions[0].guru.id}`} className="font-extrabold text-zinc-900 underline">
            {guruName(result.institutions[0].guru)}
          </a>
          {josa(guruName(result.institutions[0].guru), '과', '와').slice(guruName(result.institutions[0].guru).length)} 가장 많이 겹쳐요 · <span className="font-stat">{Math.round(result.institutions[0].score)}%</span>
        </p>
      )}

      {unmatchedLabels.length > 0 && (
        <p className="text-[12.5px] font-semibold text-zinc-600">{unmatchedLabels.join(', ')}: 추적 중인 거장·기관이 최근 13F에서 들고 있지 않아요.</p>
      )}

      <AlertSignup sourcePage="watchlist" tickers={pickedTickers} />

      <div className="text-[12px] font-semibold text-zinc-600 space-y-1 break-keep">
        <p>
          겹침은 내 비중과 거장 비중 중 작은 값을 종목마다 더한 값이에요. 비중은 조금·보통·많이를 1·2·3으로 나눠 계산해요. 같은 회사의 다른 주식(GOOG·GOOGL 등)은 한 종목으로 봐요.
        </p>
        <p>
          거장 비중은 {top ? top.periodLabel : '최근 분기'} 말 기준 SEC 13F 공시예요. 13F는 분기가 끝나고 최대 45일 뒤에 나오는 자료라 지금 보유와 다를 수 있어요. 미국 상장 주식의 롱 포지션만 담겨요.
          수천 종목을 담는 초대형 퀀트와 공시가 오래된 곳은 빼고 비교해요. 투자 권유가 아니에요.
        </p>
      </div>
    </section>
  );
}

/** 공유받은 결과 배너: 친구가 닮았다고 나온 거장 + 그 거장의 상위 보유 종목 */
function SharedBanner({ data, guruId }) {
  const g = data?.status === 'ready' ? data.gurusById?.[guruId] : null;
  if (!g) return null;
  const top = (data.holdingsByGuru?.[g.id] || [])
    .filter((h) => isStock(h) && h.weight > 0 && !isUnmappedCusip(h.ticker))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 5);
  return (
    <section className="arcade-card overflow-hidden" data-testid="match-shared">
      <div className="px-5 h-10 flex items-center gap-2 bg-arcade-ink text-white">
        <span className="font-arcade text-[11px] text-arcade-gold">SHARED</span>
        <span className="text-[13.5px] font-black">친구의 포트폴리오는 이 거장과 가장 닮았대요</span>
      </div>
      <div className="p-5 flex items-center gap-4">
        <PortraitFrame guru={g} size={72} bounce={false} />
        <div className="min-w-0 space-y-1">
          <a href={`/guru/${g.id}`} className="text-[20px] font-black text-zinc-900 hover:underline">
            {guruName(g)}
          </a>
          <p className="text-[12.5px] font-semibold text-zinc-600">
            {guruPeriodLabel(g)} 13F 상위 보유: {top.map((h) => pickLabel(h.ticker, data.stocks)).join(' · ')}
          </p>
        </div>
      </div>
    </section>
  );
}

export function GuruMatchView({ data, prices = null, sharedGuruId = null }) {
  const [picks, setPicks] = useState([]);
  return (
    <div className="w-full max-w-[1150px] mx-auto px-4 py-8 md:py-10 space-y-6" data-testid="guru-match-view">
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-arcade-ink text-white">
          <span className="font-arcade text-[11px] text-arcade-gold">GURU MATCH</span>
          <span className="text-[12px] font-bold">SEC 13F 기준</span>
        </div>
        <h1 className="text-[26px] md:text-[34px] font-black text-zinc-900 leading-tight break-keep">내 종목으로 닮은 구루 찾기</h1>
        <p className="text-[14px] font-semibold text-zinc-600 break-keep">보유한 미국 주식 몇 개만 넣으면, 가장 닮은 월가 거장과 포트폴리오 건강검진을 한 번에 볼 수 있어요.</p>
      </div>

      {sharedGuruId && <SharedBanner data={data} guruId={sharedGuruId} />}

      <section className="arcade-card p-5 md:p-6">
        <StockPicker data={data} picks={picks} setPicks={setPicks} />
      </section>

      {picks.length > 0 ? (
        <Results data={data} picks={picks} prices={prices} />
      ) : (
        <div className="flex flex-wrap justify-center gap-3">
          <button onClick={() => navigate('mbti')} className="arcade-btn h-10 px-4 bg-white text-zinc-900 text-[13px]">
            종목 대신 12문항으로 찾기 (투자 MBTI) <Icon name="arrow-right" size={14} />
          </button>
        </div>
      )}
    </div>
  );
}

export default GuruMatchView;
