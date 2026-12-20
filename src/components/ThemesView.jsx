// ─────────────────────────────────────────────────────────────
// v16 테마별 월가 픽 SEO 허브 (/themes · /themes/:slug)
// ─────────────────────────────────────────────────────────────
import React, { useEffect, useMemo, useState } from 'react';
import { Icon, SectorBadge, TickerBox } from './ui.jsx';
import { PortraitFrame } from './Portrait.jsx';
import { LoadingBlock } from './SharedViews.jsx';
import { AdSlot } from './AdSlot.jsx';
import { THEMES, buildThemeReport, getThemeDef } from '../lib/themes.js';
import { quarterLabelKr } from '../lib/consensus.js';
import { navigate } from '../lib/router.js';
import { buildShareUrl, copyShareText, openXShare, shareNative } from '../lib/share.js';
import { pctText as pct } from '../lib/numberFormat.js';

const guruLabel = (g) => g?.nameKr || g?.nameEn || g?.id || '';
const stockLabel = (s) => s?.nameKr || s?.companyName || s?.ticker || '';

function XGlyph({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function ThemeShareBar({ path, campaign, content, title, text }) {
  const [copied, setCopied] = useState(false);

  async function onNative() {
    const url = buildShareUrl(path, { source: 'native', campaign, content });
    const ok = await shareNative({ title, text, url });
    if (!ok) {
      const didCopy = await copyShareText(`${text}\n${url}`);
      if (didCopy) {
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      }
    }
  }

  function onX() {
    const url = buildShareUrl(path, { source: 'x', campaign, content });
    openXShare({ text, url });
  }

  async function onCopy() {
    const url = buildShareUrl(path, { source: 'copy_link', campaign, content });
    const ok = await copyShareText(url);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 shrink-0" data-testid="theme-share-bar">
      <button type="button" onClick={onNative} className="arcade-btn h-9 px-3 bg-arcade-gold text-zinc-900 text-[12.5px]">
        <Icon name="share-2" size={14} /> 공유하기
      </button>
      <button type="button" onClick={onX} className="arcade-btn h-9 px-3 bg-arcade-ink text-white text-[12.5px]">
        <XGlyph /> X 공유
      </button>
      <button
        type="button"
        onClick={onCopy}
        className={`arcade-btn h-9 px-3 text-[12.5px] ${copied ? 'bg-arcade-green text-white' : 'bg-white text-zinc-800'}`}
      >
        <Icon name={copied ? 'check' : 'share-2'} size={14} /> {copied ? '복사됨!' : '링크 복사'}
      </button>
    </div>
  );
}

function FlowBadge({ netFlow }) {
  if (netFlow > 0) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded border border-arcade-ink bg-arcade-rose-soft text-arcade-rose font-stat text-[11px] font-black whitespace-nowrap">
        +{netFlow} 순매수
      </span>
    );
  }
  if (netFlow < 0) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded border border-arcade-ink bg-arcade-sky-soft text-arcade-sky font-stat text-[11px] font-black whitespace-nowrap">
        {netFlow} 순매도
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded border border-zinc-300 bg-arcade-cream text-zinc-600 font-stat text-[11px] font-bold whitespace-nowrap">
      0 보합
    </span>
  );
}

function ThemeHub({ data, unknownSlug, onOpenTheme }) {
  const reports = useMemo(
    () => THEMES.map((t) => ({ theme: t, report: buildThemeReport(data, t.slug) })),
    [data],
  );

  return (
    <div className="w-full max-w-[1150px] mx-auto px-4 py-8 md:py-10 space-y-6" data-testid="themes-hub">
      <header className="text-center space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-arcade-ink text-white">
          <span className="font-arcade text-[11px] text-arcade-gold">THEME SELECT</span>
          <span className="text-[12px] font-bold">{quarterLabelKr(data.quarter)} 13F 기준</span>
        </div>
        <h1 className="text-[26px] md:text-[36px] font-black text-zinc-900 leading-tight break-keep">
          테마별 월가 픽
        </h1>
        <p className="text-[14px] font-semibold text-zinc-600 break-keep">
          서학개미 핵심 6대 테마별로 월가 거장들이 어떤 종목을 사고팔았는지 한눈에 비교해 보세요.
        </p>
        <div className="flex justify-center pt-1">
          <ThemeShareBar
            path="/themes"
            campaign="themes_hub"
            content="hub"
            title="테마별 월가 픽 | 13F ARCADE"
            text="서학개미 핵심 6대 테마별 월가 거장 13F 매수·매도 현황 한눈에 비교 #13F #미국주식"
          />
        </div>
      </header>

      {unknownSlug && (
        <div className="arcade-inset px-4 py-2.5 text-[12.5px] font-bold text-zinc-700 break-keep">
          요청한 테마({unknownSlug})를 찾지 못해 전체 테마 허브를 표시합니다.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {reports.map(({ theme, report }) => {
          const sum = report.summary;
          const leadGuru = report.topGurus[0];
          return (
            <article key={theme.slug} className="arcade-card overflow-hidden flex flex-col" data-testid={`theme-card-${theme.slug}`}>
              <div className="bg-arcade-ink text-white px-5 py-2.5 flex items-center justify-between gap-2">
                <span className="font-arcade text-[11px] text-arcade-gold">{theme.code}</span>
                <span className="font-stat text-[11.5px] font-bold text-zinc-300">{sum.tickerCount}종목</span>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <div>
                    <h2 className="text-[20px] font-black text-zinc-900 break-keep">{theme.title}</h2>
                    <p className="text-[12.5px] font-bold text-zinc-600 break-keep">{theme.subtitle}</p>
                  </div>
                  <p className="text-[12.5px] font-medium text-zinc-600 leading-relaxed break-keep">
                    {theme.description}
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {theme.tickers.slice(0, 6).map((tk) => (
                      <span key={tk} className="font-stat text-[11px] font-black px-2 py-0.5 rounded bg-arcade-cream border border-arcade-ink text-zinc-900">
                        {tk}
                      </span>
                    ))}
                    {theme.tickers.length > 6 && (
                      <span className="font-stat text-[11px] font-bold px-1.5 py-0.5 text-zinc-500">
                        +{theme.tickers.length - 6}
                      </span>
                    )}
                  </div>
                </div>

                <div className="space-y-3 pt-2 border-t border-dashed border-zinc-300">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="arcade-inset py-1.5 px-2">
                      <div className="text-[10px] font-bold text-zinc-500">매수</div>
                      <div className="font-stat text-[14px] font-black text-arcade-rose">{sum.totalBuyCount}건</div>
                    </div>
                    <div className="arcade-inset py-1.5 px-2">
                      <div className="text-[10px] font-bold text-zinc-500">매도</div>
                      <div className="font-stat text-[14px] font-black text-arcade-sky">{sum.totalSellCount}건</div>
                    </div>
                    <div className="arcade-inset py-1.5 px-2">
                      <div className="text-[10px] font-bold text-zinc-500">1위 거장</div>
                      <div className="text-[12px] font-black text-zinc-900 truncate">
                        {leadGuru ? guruLabel(leadGuru.guru) : '-'}
                      </div>
                    </div>
                  </div>

                  <a
                    href={`/themes/${theme.slug}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onOpenTheme(theme.slug);
                    }}
                    className="arcade-btn w-full h-10 bg-arcade-ink text-arcade-gold text-[13px]"
                  >
                    테마 상세 보기 <Icon name="arrow-right" size={14} />
                  </a>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <div className="my-6">
        <AdSlot placement="theme" pageKey="hub" />
      </div>
    </div>
  );
}

function ThemeDetail({ data, report, onOpenTheme }) {
  const { theme, stocks, topGurus, summary } = report;

  return (
    <div className="w-full max-w-[1150px] mx-auto px-4 py-8 md:py-10 space-y-6" data-testid="theme-detail">
      {/* 테마 스위처 */}
      <div className="flex flex-wrap items-center gap-2">
        <a
          href="/themes"
          onClick={(e) => {
            e.preventDefault();
            onOpenTheme(null);
          }}
          className="arcade-btn h-9 px-3 bg-white text-zinc-800 text-[12.5px]"
        >
          <Icon name="chevron-left" size={14} /> 전체 테마
        </a>
        {THEMES.map((t) => {
          const active = t.slug === theme.slug;
          return (
            <a
              key={t.slug}
              href={`/themes/${t.slug}`}
              onClick={(e) => {
                e.preventDefault();
                onOpenTheme(t.slug);
              }}
              aria-current={active ? 'page' : undefined}
              className={`arcade-btn h-9 px-3 text-[12.5px] ${active ? 'bg-arcade-rose text-white' : 'bg-white text-zinc-800'}`}
            >
              {t.title}
            </a>
          );
        })}
      </div>

      {/* 1. 테마 히어로 + KPI */}
      <section className="arcade-card overflow-hidden">
        <div className="bg-arcade-ink text-white px-5 py-2.5 flex items-center justify-between gap-2">
          <span className="font-arcade text-[11px] text-arcade-gold">THEME · {theme.code}</span>
          <span className="font-stat text-[11.5px] font-bold text-zinc-300">{quarterLabelKr(data.quarter)} 13F 기준</span>
        </div>
        <div className="p-5 md:p-7 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <h1 className="text-[26px] md:text-[34px] font-black text-zinc-900 leading-tight break-keep">
                {theme.title} · 월가 거장 픽
              </h1>
              <p className="text-[13.5px] font-extrabold text-zinc-700 break-keep">{theme.subtitle}</p>
              <p className="text-[13.5px] font-medium text-zinc-600 leading-relaxed break-keep">{theme.description}</p>
            </div>
            <ThemeShareBar
              path={`/themes/${theme.slug}`}
              campaign="themes"
              content={theme.slug}
              title={`${theme.title} · 월가 거장 픽 | 13F ARCADE`}
              text={`${theme.title} 테마 이번 분기 월가 거장 매수 ${summary.totalBuyCount}건 vs 매도 ${summary.totalSellCount}건 #13F #미국주식`}
            />
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="arcade-inset px-4 py-3">
              <div className="text-[11.5px] font-bold text-zinc-500">추적 종목</div>
              <div className="font-stat text-[22px] font-black text-zinc-900">
                {summary.activeTickerCount}<span className="text-[13px] font-bold text-zinc-500"> / {summary.tickerCount}개</span>
              </div>
            </div>
            <div className="arcade-inset px-4 py-3 bg-arcade-rose-soft">
              <div className="text-[11.5px] font-bold text-zinc-600">이번 분기 매수</div>
              <div className="font-stat text-[22px] font-black text-arcade-rose">{summary.totalBuyCount}건</div>
            </div>
            <div className="arcade-inset px-4 py-3 bg-arcade-sky-soft">
              <div className="text-[11.5px] font-bold text-zinc-600">이번 분기 매도</div>
              <div className="font-stat text-[22px] font-black text-arcade-sky">{summary.totalSellCount}건</div>
            </div>
            <div className="arcade-inset px-4 py-3">
              <div className="text-[11.5px] font-bold text-zinc-500">순매수 흐름</div>
              <div className={`font-stat text-[22px] font-black ${summary.netFlow > 0 ? 'text-arcade-rose' : summary.netFlow < 0 ? 'text-arcade-sky' : 'text-zinc-800'}`}>
                {summary.netFlow > 0 ? `+${summary.netFlow}` : summary.netFlow}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. 챔피언 구루 랭킹 */}
      <section className="arcade-card overflow-hidden" data-testid="theme-champions">
        <div className="bg-arcade-cream border-b-2 border-arcade-ink px-5 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-arcade text-[11px] text-zinc-900">CHAMPIONS</span>
            <h2 className="text-[15.5px] font-black text-zinc-900 break-keep">이 테마 비중이 가장 높은 구루</h2>
          </div>
          <span className="font-stat text-[12px] font-bold text-zinc-600">{summary.championGuruCount}곳 보유</span>
        </div>
        {topGurus.length === 0 ? (
          <p className="px-5 py-8 text-center text-[13.5px] font-semibold text-zinc-600">
            이 테마 종목을 보유한 구루 데이터가 아직 없습니다.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:gap-px bg-zinc-200">
            {topGurus.slice(0, 8).map((row, idx) => (
              <div key={row.guru.id} className="bg-white p-4 flex items-start gap-3">
                <span className={`font-stat w-6 h-6 rounded border border-arcade-ink flex items-center justify-center text-[12px] font-black shrink-0 ${idx < 3 ? 'bg-arcade-gold text-zinc-900' : 'bg-arcade-cream text-zinc-700'}`}>
                  {idx + 1}
                </span>
                <PortraitFrame guru={row.guru} size={44} bounce={false} />
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <a href={`/guru/${row.guru.id}`} className="text-[14.5px] font-black text-zinc-900 hover:underline truncate">
                      {guruLabel(row.guru)}
                    </a>
                    <span className="font-stat text-[15px] font-black text-arcade-rose shrink-0">{pct(row.themeWeight)}</span>
                  </div>
                  <div className="text-[11.5px] font-semibold text-zinc-500 truncate">
                    {row.guru.firmName} · <span className="font-stat">{row.matchedCount}</span>개 보유
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {row.topPicks.map((p) => (
                      <a
                        key={p.ticker}
                        href={`/stock/${p.ticker}`}
                        className="font-stat text-[11px] font-bold px-2 py-0.5 rounded bg-arcade-cream border border-zinc-300 text-zinc-800 hover:border-arcade-ink"
                      >
                        {p.ticker} {pct(p.weight)}
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. 종목별 수급 테이블 */}
      <section className="arcade-card overflow-hidden" data-testid="theme-stocks">
        <div className="bg-arcade-cream border-b-2 border-arcade-ink px-5 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-arcade text-[11px] text-zinc-900">STOCK BREAKDOWN</span>
            <h2 className="text-[15.5px] font-black text-zinc-900 break-keep">테마 종목별 구루 보유 · 매수/매도</h2>
          </div>
          <span className="font-stat text-[12px] font-bold text-zinc-600">{stocks.length}종목</span>
        </div>

        <div className="divide-y divide-dashed divide-zinc-300">
          {stocks.map((s) => {
            const topHolders = s.holders
              .filter((x) => x.weight > 0)
              .slice(0, 3)
              .map((x) => guruLabel(data.gurusById?.[x.guruId]) || x.guruId);

            return (
              <a
                key={s.ticker}
                href={`/stock/${s.ticker}`}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 md:px-5 py-3.5 hover:bg-arcade-cream transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <TickerBox ticker={s.ticker} size={38} />
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[14.5px] font-black text-zinc-900 truncate">{stockLabel(s)}</span>
                      <SectorBadge sector={s.sector} />
                    </div>
                    <div className="text-[11.5px] font-semibold text-zinc-500 truncate">
                      <span className="font-stat">{s.ticker}</span>
                      {topHolders.length > 0 ? ` · ${topHolders.join(', ')}` : ' · 이번 분기 보유 거장 없음'}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 sm:gap-4 shrink-0">
                  <div className="text-right">
                    <div className="font-stat text-[13px] font-black text-zinc-900">보유 {s.holderCount}곳</div>
                    <div className="font-stat text-[11px] font-bold text-zinc-500">평균 {pct(s.avgWeight)}</div>
                  </div>
                  <div className="font-stat text-[12px] font-bold text-zinc-700">
                    <span className="text-arcade-rose">매수 {s.buyCount}</span> · <span className="text-arcade-sky">매도 {s.sellCount}</span>
                  </div>
                  <FlowBadge netFlow={s.netFlow} />
                </div>
              </a>
            );
          })}
        </div>
      </section>

      <div className="my-6">
        <AdSlot placement="theme" pageKey={theme.slug} />
      </div>

      {/* 4. FAQ */}
      <section className="arcade-card overflow-hidden" data-testid="theme-faqs">
        <div className="bg-arcade-cream border-b-2 border-arcade-ink px-5 py-3 flex items-center justify-between gap-2">
          <span className="font-arcade text-[11px] text-zinc-900">FAQ · 자주 묻는 질문</span>
          <span className="text-[12px] font-bold text-zinc-600">{theme.title}</span>
        </div>
        <dl className="divide-y divide-dashed divide-zinc-300">
          {theme.faqs.map((item) => (
            <div key={item.q} className="p-5 space-y-1.5">
              <dt className="text-[14.5px] font-black text-zinc-900 break-keep">Q. {item.q}</dt>
              <dd className="text-[13.5px] font-medium text-zinc-700 leading-relaxed break-keep">{item.a}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}

export function ThemesView({ data, slug = null }) {
  const [localSlug, setLocalSlug] = useState(null);

  useEffect(() => {
    setLocalSlug(null);
  }, [slug]);

  if (data?.status !== 'ready') return <LoadingBlock />;

  const activeSlug = localSlug !== null ? localSlug : slug;
  const themeDef = activeSlug ? getThemeDef(activeSlug) : null;

  function handleOpenTheme(nextSlug) {
    if (nextSlug) {
      setLocalSlug(nextSlug);
      navigate('themes', [nextSlug]);
    } else {
      setLocalSlug('');
      navigate('themes');
    }
  }

  if (!themeDef) {
    return <ThemeHub data={data} unknownSlug={activeSlug || null} onOpenTheme={handleOpenTheme} />;
  }

  const report = buildThemeReport(data, themeDef.slug);
  return <ThemeDetail data={data} report={report} onOpenTheme={handleOpenTheme} />;
}

export default ThemesView;
