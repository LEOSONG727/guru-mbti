// ─────────────────────────────────────────────────────────────
// v5 구루 상세 (캐릭터 스탯 시트) · 구루 × 종목 분기별 히스토리
// ─────────────────────────────────────────────────────────────
import React, { useMemo, useState } from 'react';
import { Icon, ActivityBadge, SectorBadge, MbtiBadge, TickerBox, PositionTypeBadge, StaleBadge, StreakBadge } from './ui.jsx';
import { LoadingBlock, MbtiEvidence } from './SharedViews.jsx';
import { PortraitFrame, PortraitCredit } from './Portrait.jsx';
import { HoldingMixBars, WeightLineChart, ShareChangeBars } from './charts.jsx';
import { shortQ } from '../lib/chartUtils.js';
import { guruPortfolioStats, optionPositions, periodQuarter, quarterLabelKr, positionStreaks, buildTickerSeries } from '../lib/consensus.js';
import { holdingCounts, portfolioChangePct } from '../lib/dex.js';
import { isGoneKind } from '../lib/activity.js';
import { eventNote } from '../lib/corporateEvents.js';
import { guruFamily, guruClassTitle } from '../lib/guruFamily.js';
import { SegmentGauge } from './GuruDex.jsx';
import { formatUsdKr, buildGuruSummary, isUnmappedCusip, reportedCount, splitKoreanClauses } from '../lib/krFormat.js';
import { getStockMeta, normalizeTicker } from '../data/koreanStockMeta.js';
import { useGuruTickerHistory } from '../lib/dataSource.js';
import { buildPath, navigate } from '../lib/router.js';
import { POPULAR_MATCHUPS, buildVsSlug } from '../lib/guruVs.js';
import { GuruBooks } from './GuruBooks.jsx';
import { PastQuarters } from './HistoryCards.jsx';
import { ReadCards } from './ReadCards.jsx';
import { articlesForGuru } from '../data/articles/index.js';
import { ShareChip } from './ShareBar.jsx';
import { guruPath, guruQuarterLabel, searchName } from '../lib/seo.js';
import { AdSlot } from './AdSlot.jsx';
import { AlertSignup } from './AlertSignup.jsx';
import { AlertCtaStrip, AlertStickyBar } from './AlertCta.jsx';
import { WatchlistButton } from './WatchlistButton.jsx';
import { SignalSection } from './SignalCard.jsx';
import { signalsForGuru } from '../lib/signalSource.js';
import { pctText as pct } from '../lib/numberFormat.js';
import { buildGuruCommentary } from '../lib/guruCommentary.js';
import { GURUS_LIST } from '../data/gurusList.js';
import { filingNote } from '../data/filingNotes.js';

const PROFILES = Object.fromEntries(GURUS_LIST.map((g) => [g.id, g]));

/** v19.1 구루 해설 카드: 소개 + 최신 13F 해설 + 읽을 때 알아둘 점 (검색용 HTML과 같은 문장) */
export function GuruCommentary({ guru, holdings }) {
  const c = buildGuruCommentary(guru, holdings, { profile: PROFILES[guru.id] || null });
  // 오른쪽 '투자 스타일' 카드와 같은 문장은 한 번만 보여 준다
  const intro = c.intro.filter((p) => p !== guru.description);
  return (
    <section className="arcade-card overflow-hidden" data-testid="guru-commentary">
      <div className="arcade-subbar">
        <h2 className="inline-flex items-baseline gap-2 text-[15.5px] font-black text-zinc-900">
          <span className="font-arcade text-[11px] tracking-wider text-zinc-500">GUIDE</span>
          <span>구루 해설</span>
        </h2>
        <a href="/guide" className="text-[12px] font-bold text-zinc-600 hover:text-zinc-900 shrink-0 whitespace-nowrap">
          13F 가이드 →
        </a>
      </div>
      <div className="p-5 md:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-5">
          {intro.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-[14.5px] font-black text-zinc-900 break-keep">{c.introTitle}</h3>
              {intro.map((p, i) => (
                <p key={i} className="text-[14px] leading-relaxed text-zinc-700 break-keep">{p}</p>
              ))}
            </div>
          )}
          {c.analysis.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-[14.5px] font-black text-zinc-900 break-keep">{c.analysisTitle}</h3>
              {c.analysis.map((p, i) => (
                <p key={i} className="text-[14px] leading-relaxed text-zinc-700 break-keep">{p}</p>
              ))}
            </div>
          )}
        </div>
        <div className="lg:col-span-5 space-y-2">
          <h3 className="text-[14.5px] font-black text-zinc-900 break-keep">{c.readingTitle}</h3>
          <ul className="space-y-2">
            {c.reading.map((p, i) => (
              <li key={i} className="text-[13px] leading-relaxed text-zinc-700 break-keep rounded-lg border-2 border-arcade-ink bg-arcade-cream px-3 py-2">{p}</li>
            ))}
          </ul>
          <p className="text-[12px] text-zinc-500 break-keep">{c.note}</p>
        </div>
      </div>
    </section>
  );
}

const CARD = 'arcade-card';
const TAB_ON = 'bg-arcade-ink text-white';
const TAB_OFF = 'bg-white text-zinc-700';
const nameOf = (h) => getStockMeta(h.ticker)?.nameKr || h.companyName || h.ticker;
const tickerText = (t) => (isUnmappedCusip(t) ? 'N/A' : t);
const qLabel = (q, before) => (q ? `${quarterLabelKr(q)}${before ? ' 이전부터' : ''}` : '-');

const PAREN_TAIL_RE = /([^\s(]*\)[가-힣.,·!?]+)/g;

function renderClauseText(clause) {
  const parts = clause.split(PAREN_TAIL_RE);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <span key={idx} className="whitespace-nowrap">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

function renderSummaryLine(line) {
  const clauses = splitKoreanClauses(line);
  return clauses.map((clause, idx) => (
    <React.Fragment key={idx}>
      {idx > 0 ? ' ' : null}
      <span className="inline-block max-w-full">{renderClauseText(clause)}</span>
    </React.Fragment>
  ));
}

function Chip({ children, href }) {
  const cls = 'inline-flex items-center gap-1 h-8 px-2.5 rounded-md border-2 border-arcade-ink bg-arcade-cream text-zinc-800 text-[12px] font-bold whitespace-nowrap font-stat';
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className="arcade-btn h-9 px-3 bg-arcade-gold text-zinc-900 text-[12.5px] whitespace-nowrap">
      {children}
    </a>
  ) : (
    <span className={cls}>{children}</span>
  );
}

function InfoTip() {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} onBlur={() => setOpen(false)} aria-label="13F 공시 안내" aria-expanded={open} title="13F는 분기 종료 후 최대 45일 뒤 공시됩니다" className="arcade-btn h-8 w-8 bg-white text-zinc-700">
        <Icon name="info" size={13} />
      </button>
      {open && (
        <span role="tooltip" className="absolute right-0 top-full mt-1.5 z-30 w-[260px] rounded-lg border-2 border-arcade-ink bg-arcade-ink text-white text-[12px] font-medium leading-relaxed p-3">
          13F는 분기 종료 후 <b>최대 45일 뒤</b> 공시돼요. 기준일 시점 스냅샷이라 이후 매매는 반영되지 않고, 미국 상장 롱 포지션·옵션만 포함돼요.
        </span>
      )}
    </span>
  );
}

const TABLE_FILTERS = [
  ['all', '전체'],
  ['new', '신규 매수'],
  ['add', '추가 매수'],
  ['reduce', '비중 축소'],
  ['sell', '전량 매도'],
  ['merged', '인수·합병'],
  ['spunoff', '분사로 받음'],
];
const STREAK_TABS = [
  ['buying', '연속 매수'],
  ['selling', '연속 매도'],
  ['holding', '장기 보유'],
];

const INITIAL_ROWS = 15;
const PAGE_STEP = 50;

export function GuruDetailV4({ data, guruId, signals = null }) {
  const [filter, setFilter] = useState('all');
  const [visibleCount, setVisibleCount] = useState(INITIAL_ROWS);
  const [streakTab, setStreakTab] = useState('buying');
  const holdings = useMemo(() => (data.status === 'ready' ? data.holdingsByGuru[guruId] || [] : []), [data, guruId]);
  const guruReady = data.status === 'ready' ? data.gurusById[guruId] : null;
  const famReady = guruReady ? guruFamily(guruReady) : null;

  // 맥락형 크로스셀: 동일 MBTI/투자 스타일 구루 + 대표 VS 맞대결
  const similarGurus = useMemo(() => {
    if (!guruReady || !famReady) return [];
    const all = (data.gurus || []).filter((g) => g.id !== guruReady.id);
    const sameMbti = guruReady.mbtiType ? all.filter((g) => g.category !== 'institution' && g.mbtiType === guruReady.mbtiType) : [];
    const sameFam = all.filter((g) => guruFamily(g).key === famReady.key && !sameMbti.some((m) => m.id === g.id));
    return [...sameMbti, ...sameFam].slice(0, 4);
  }, [data.gurus, guruReady, famReady]);

  const featuredVs = useMemo(() => {
    if (!guruReady || !famReady) return null;
    const preset = POPULAR_MATCHUPS.find((m) => m.a === guruReady.id || m.b === guruReady.id);
    if (preset) {
      const oppId = preset.a === guruReady.id ? preset.b : preset.a;
      const opp = data.gurusById[oppId];
      return {
        slug: preset.slug,
        title: preset.title,
        tagline: preset.tagline,
        opponentName: opp?.nameKr || opp?.nameEn || oppId,
      };
    }
    const other = (data.gurus || []).find((g) => g.id !== guruReady.id && guruFamily(g).key !== famReady.key && data.holdingsByGuru[g.id]?.length);
    if (!other) return null;
    return {
      slug: buildVsSlug(guruReady.id, other.id),
      title: `${guruReady.nameKr} vs ${other.nameKr}`,
      tagline: `${guruClassTitle(guruReady)}와 ${guruClassTitle(other)}의 포트폴리오 비교`,
      opponentName: other.nameKr,
    };
  }, [data.gurus, data.gurusById, data.holdingsByGuru, guruReady, famReady]);

  if (data.status !== 'ready') return <LoadingBlock />;
  const guru = guruReady;
  if (!guru) {
    return (
      <div className="max-w-[700px] mx-auto px-4 py-20 text-center space-y-4">
        <p className="text-zinc-500">구루 “{guruId}”를 찾을 수 없습니다.</p>
        <button onClick={() => navigate('gurus')} className="arcade-btn px-4 h-10 bg-arcade-ink text-white text-[13px]">
          구루 도감으로
        </button>
      </div>
    );
  }

  const fam = guruFamily(guru);
  const stats = guruPortfolioStats(holdings);
  const counts = holdingCounts(holdings);
  const filed = reportedCount(guru, counts.held);
  const change = portfolioChangePct(guru);
  const options = optionPositions(holdings);
  const streaks = positionStreaks(holdings, 8);
  const hasHistory = holdings.some((h) => h.historyQuarters);
  const summary = buildGuruSummary({ ...guru, quarterLabel: quarterLabelKr(periodQuarter(guru.periodOfReport) || guru.quarter) }, holdings);

  const stock = holdings.filter((h) => (h.positionType || 'STOCK') === 'STOCK' && (h.weight > 0 || isGoneKind(h.kind)));
  const rows = stock
    .filter((h) => filter === 'all' || h.kind === filter)
    .sort((a, b) => b.weight - a.weight || (b.prevValueUsd || 0) - (a.prevValueUsd || 0));
  const visible = rows.slice(0, visibleCount);
  const maxW = Math.max(1, ...stock.map((h) => h.weight));
  const streakList = streaks[streakTab];

  return (
    <div className="w-full max-w-[1150px] mx-auto px-4 py-6 md:py-8 space-y-5">
      <button onClick={() => (window.history.length > 1 ? window.history.back() : navigate('gurus'))} className="text-[12.5px] font-bold text-zinc-500 flex items-center gap-1 hover:text-zinc-700">
        <Icon name="chevron-left" size={14} /> 뒤로
      </button>

      {/* 1. 캐릭터 스탯 시트 헤더 */}
      <section className={`${CARD} overflow-hidden`}>
        <div className="flex items-center justify-between px-5 md:px-7 h-10 border-b-2 border-arcade-ink" style={{ background: fam.color }}>
          <span className="text-[13px] font-black" style={{ color: fam.onColor || '#fff' }}>{guruClassTitle(guru)}</span>
          <span className="font-arcade text-[11px]" style={{ color: fam.onColor || '#fff' }}>{guru.category === 'institution' ? 'FUND' : guru.mbtiType || 'GURU'} · STAT SHEET</span>
        </div>
        <div className="p-5 md:p-7 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start gap-5">
            <div className="self-start w-24 sm:w-32 space-y-1.5 shrink-0">
              <PortraitFrame guru={guru} size={128} className="!w-24 !h-24 sm:!w-32 sm:!h-32" />
              <PortraitCredit guru={guru} />
            </div>
            <div className="flex-1 min-w-0 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-[28px] md:text-[34px] font-black text-zinc-900 leading-tight">{guru.nameKr}</h1>
                {guru.category !== 'institution' && <MbtiBadge code={guru.mbtiType} withName />}
                {guru.isStale && <StaleBadge period={guru.periodOfReport} />}
              </div>
              <p className="text-[13px] text-zinc-600 font-semibold">
                {guru.nameEn !== guru.nameKr && `${guru.nameEn} · `}
                {guru.firmName}
              </p>
              <div className="max-w-[380px]">
                <SegmentGauge value={guru.top5Weight} color={fam.color} />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {guru.filingUrl && (
                  <Chip href={guru.filingUrl}>
                    <Icon name="shield-check" size={13} /> SEC 원문 ↗
                  </Chip>
                )}
                {guru.periodOfReport && <Chip>기준 {quarterLabelKr(periodQuarter(guru.periodOfReport))}</Chip>}
                {guru.filingDate && <Chip>제출 {guru.filingDate}</Chip>}
                <InfoTip />
                <WatchlistButton kind="guru" id={guru.id} label={guru.nameKr} />
                <a
                  href={`/vs/${guru.id}-vs-${guru.id === 'warren-buffett' ? 'cathie-wood' : 'warren-buffett'}`}
                  className="arcade-btn h-8 px-2.5 bg-arcade-gold text-zinc-900 text-[12px] whitespace-nowrap"
                  data-testid="guru-vs-link"
                >
                  <Icon name="scale" size={13} /> VS 대결
                </a>
                <ShareChip title={`${searchName(guru)} 포트폴리오`} text={`${searchName(guru)} ${guruQuarterLabel(guru)} 포트폴리오, 뭘 사고팔았는지 보기`} path={guruPath(guru.id)} campaign="guru_share" />
              </div>
            </div>
            {guru.portfolioValueUsd ? (
              <div className="arcade-inset px-4 py-3 sm:text-right shrink-0">
                <div className="font-arcade text-[11px] tracking-wider text-zinc-500">PORTFOLIO</div>
                <div className="text-[24px] font-black text-zinc-900 font-stat">{formatUsdKr(guru.portfolioValueUsd)}</div>
                {change !== null && (
                  <div className={`text-[12.5px] font-extrabold font-stat ${change > 0 ? 'text-rose-700' : change < 0 ? 'text-sky-700' : 'text-zinc-500'}`}>
                    {change > 0 ? '▲' : change < 0 ? '▼' : ''} {Math.abs(change).toFixed(1)}% <span className="text-zinc-500 font-bold font-sans">직전 분기 대비</span>
                  </div>
                )}
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              ['보유 종목', 'HOLD', filed.total.toLocaleString('en-US'), filed.partial ? `아래는 상위 ${filed.shown}종목` : '종목', 'text-zinc-900', '#FBF8F1'],
              ['매수', 'BUY', `${counts.buy}`, `신규 ${counts.newCount} · 추가 ${counts.addCount}`, 'text-rose-600', '#FFF1F2'],
              ['매도', 'SELL', `${counts.sell}`, `전량 ${counts.exitCount} · 축소 ${counts.reduceCount}`, 'text-sky-700', '#F0F9FF'],
              ['유지', 'KEEP', `${counts.hold}`, '종목', 'text-zinc-700', '#FBF8F1'],
            ].map(([label, en, value, sub, cls, bg]) => (
              <div key={label} className="rounded-lg border-2 border-arcade-ink px-4 py-3" style={{ background: bg, boxShadow: '3px 3px 0 #18181B' }}>
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-extrabold text-zinc-700">{label}</span>
                  <span className="font-arcade text-[10.5px] tracking-wider text-zinc-600">{en}</span>
                </div>
                <div className={`text-[30px] font-black font-stat leading-tight ${cls}`}>{value}</div>
                <div className="text-[11.5px] font-semibold text-zinc-600 font-stat">{sub}</div>
              </div>
            ))}
          </div>
          {/* v19: 첫 화면 안에서 알림 신청 칸으로 바로 가기 */}
          <AlertCtaStrip sourcePage="guru" guruName={guru.nameKr || guru.nameEn} />
        </div>
      </section>

      {/* 2. 3줄 요약 + Holding mix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className={`${CARD} lg:col-span-7 p-5 md:p-6 space-y-3`}>
          <div className="flex items-baseline gap-2">
            <span className="font-arcade text-[11.5px] tracking-wider text-zinc-500">QUEST LOG</span>
            <h2 className="text-[14.5px] font-black text-zinc-900 break-keep">{guru.isStale ? '마지막 공시' : '이번 분기'} 3줄 요약</h2>
          </div>
          <ol className="space-y-2.5">
            {summary.map((line, i) => (
              <li key={i} className="flex gap-2.5 text-[14.5px] leading-relaxed text-zinc-800 break-keep">
                <span className="w-6 h-6 shrink-0 rounded-[4px] border-2 border-arcade-ink text-white text-[12px] font-black font-stat flex items-center justify-center" style={{ background: fam.color }}>
                  {i + 1}
                </span>
                <span className="break-keep">{renderSummaryLine(line)}</span>
              </li>
            ))}
          </ol>
          {guru.isStale && <p className="text-[12px] text-amber-800 bg-amber-50 border-2 border-amber-300 rounded-lg px-3 py-2 break-keep">이번 분기 13F가 확인되지 않아 {quarterLabelKr(periodQuarter(guru.periodOfReport) || guru.quarter)} 자료를 보여 드려요. 이번 분기 집계에는 넣지 않아요.{filingNote(guru) && <span className="block mt-1">{filingNote(guru)}</span>}</p>}
        </section>
        <section className={`${CARD} lg:col-span-5 p-5 md:p-6 space-y-4`}>
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="inline-flex items-baseline gap-2 text-[15.5px] font-black text-zinc-900">
              <span className="font-arcade text-[11.5px] tracking-wider text-zinc-500">MIX</span>
              <span>섹터 비중</span>
            </h2>
            <span className="text-[11.5px] text-zinc-500 shrink-0">현물 섹터 비중</span>
          </div>
          {stats.sectorMix.length ? <HoldingMixBars items={stats.sectorMix.slice(0, 8)} color={fam.color} /> : <p className="text-[13px] text-zinc-500">데이터가 없습니다.</p>}
        </section>
      </div>

      {/* 2.5. 최근 13F 이후 발언 · 속보 (말 vs 실제 13F 행동) */}
      <SignalSection
        title={`${guru.nameKr} · 최근 13F 이후 발언 · 속보`}
        subtitle="최근 나온 SEC 13D/Form 4 · X · 방송 발언을 위 실제 13F 보유 비중과 비교해 보세요."
        signals={signalsForGuru(signals?.signals, guru.id, 3)}
        data={data}
        showGuruLink={false}
        testId="guru-live-signals"
      />

      {/* 3. Position Streaks */}
      <section className={`${CARD} overflow-hidden`}>
        <header className="px-5 pt-5 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="inline-flex items-baseline gap-2 text-[17px] font-black text-zinc-900">
              <span className="font-arcade text-[12px] tracking-wider text-zinc-500">COMBO</span>
              <span>Position Streaks</span>
            </h2>
            <p className="text-[12px] text-zinc-500 break-keep">{hasHistory ? `최근 ${holdings.find((h) => h.historyQuarters)?.historyQuarters}개 분기 13F 기준 연속 매매·장기 보유` : '분기 히스토리가 아직 없어요 (SEC 4~6분기 동기화 후 표시)'}</p>
          </div>
          <div className="flex gap-2 text-[12.5px]" role="tablist">
            {STREAK_TABS.map(([k, label]) => (
              <button key={k} role="tab" aria-selected={streakTab === k} onClick={() => setStreakTab(k)} className={`arcade-btn px-3 h-9 ${streakTab === k ? TAB_ON : TAB_OFF}`}>
                {label} <span className="font-stat opacity-70">{streaks[k].length}</span>
              </button>
            ))}
          </div>
        </header>
        <ul>
          {streakList.map((h) => (
            <li key={h.ticker}>
              <a href={buildPath('guru', [guru.id, 'stock', h.ticker])} className="w-full flex items-center gap-3 px-5 py-3 border-t border-dashed border-zinc-300 hover:bg-arcade-paper text-left">
                <TickerBox ticker={tickerText(h.ticker)} size={36} />
                <span className="flex-1 min-w-0">
                  <span className="block text-[14px] font-extrabold text-zinc-900 truncate">{nameOf(h)}</span>
                  <span className="block text-[11.5px] text-zinc-500">
                    비중 {pct(h.weight, 2)} · 최초 보유 {qLabel(h.firstHeldQuarter, h.firstHeldBeforeWindow)}
                  </span>
                </span>
                <StreakBadge type={streakTab} count={streakTab === 'buying' ? h.buyingStreak : streakTab === 'selling' ? h.sellingStreak : h.holdingQuarters} />
              </a>
            </li>
          ))}
          {streakList.length === 0 && <li className="px-5 py-8 text-center text-[13px] text-zinc-500 border-t border-dashed border-zinc-300">2분기 이상 이어진 {STREAK_TABS.find((t) => t[0] === streakTab)[1]} 종목이 없어요.</li>}
        </ul>
      </section>

      {/* 4. 보유 종목 테이블 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className={`${CARD} lg:col-span-8 overflow-hidden`}>
          <header className="px-5 pt-5 pb-3 space-y-3">
            <h2 className="text-[17px] font-black text-zinc-900">보유 종목</h2>
            <div className="flex gap-2 overflow-x-auto -mx-1 px-1 pb-1.5 pr-2" role="tablist">
              {TABLE_FILTERS.map(([k, label]) => {
                const n = k === 'all' ? stock.length : stock.filter((h) => h.kind === k).length;
                if (!n && (k === 'merged' || k === 'spunoff')) return null; // 없는 곳이 대부분이다
                return (
                  <button
                    key={k}
                    role="tab"
                    aria-selected={filter === k}
                    onClick={() => {
                      setFilter(k);
                      setVisibleCount(INITIAL_ROWS);
                    }}
                    className={`arcade-btn shrink-0 h-9 px-3 text-[12.5px] ${filter === k ? TAB_ON : TAB_OFF}`}
                  >
                    {label} <span className="font-stat opacity-70">{n}</span>
                  </button>
                );
              })}
            </div>
          </header>
          {visible.map((h) => {
            const meta = getStockMeta(h.ticker);
            return (
              <div key={h.ticker} className="grid grid-cols-[1fr_auto] md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_88px_92px_92px] gap-x-3 gap-y-1.5 items-center px-5 py-3 border-t border-dashed border-zinc-300">
                <a href={buildPath('stock', [h.ticker])} className="flex items-center gap-2.5 min-w-0 text-left hover:underline">
                  <TickerBox ticker={tickerText(h.ticker)} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13.5px] font-extrabold text-zinc-900 truncate">{nameOf(h)}</span>
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span className="block min-w-0 text-[11px] text-zinc-500 truncate">{meta ? h.companyName : tickerText(h.ticker)}</span>
                      {meta && <SectorBadge sector={meta.sector} />}
                    </span>
                  </span>
                </a>
                <span className="md:order-4 justify-self-end">
                  <ActivityBadge kind={h.kind} pct={h.pct} />
                </span>
                <span className="col-span-2 md:col-span-1 md:order-2 flex items-center gap-2">
                  <span className="flex-1 h-2.5 rounded-[2px] border border-arcade-ink bg-[#F4EFE3] overflow-hidden">
                    <span className="block h-full" style={{ width: `${(h.weight / maxW) * 100}%`, background: fam.color }} />
                  </span>
                  <span className="w-[54px] text-right text-[13px] font-black font-stat text-zinc-900">{pct(h.weight, 2)}</span>
                </span>
                <span className="hidden md:block md:order-3 text-right text-[12px] font-bold text-zinc-500 font-stat">{formatUsdKr(isGoneKind(h.kind) ? h.prevValueUsd : h.valueUsd)}</span>
                <a href={buildPath('guru', [guru.id, 'stock', h.ticker])} className="arcade-btn col-span-2 md:col-span-1 md:order-5 h-8 px-2.5 bg-white text-[12px] text-zinc-800 whitespace-nowrap">
                  <Icon name="line-chart" size={13} /> 추이 보기
                </a>
                {eventNote(h) && <span className="col-span-full md:order-6 text-[11.5px] leading-snug text-amber-900 break-keep">{eventNote(h)}</span>}
              </div>
            );
          })}
          {rows.length === 0 && <p className="px-5 py-10 text-center text-[13px] text-zinc-500 border-t border-dashed border-zinc-300">해당하는 종목이 없어요.</p>}
          {(rows.length > visibleCount || visibleCount > INITIAL_ROWS) && (
            <div className="flex border-t-2 border-arcade-ink">
              {rows.length > visibleCount && (
                <button
                  onClick={() => setVisibleCount((c) => c + PAGE_STEP)}
                  className="flex-1 h-12 bg-arcade-gold text-[13px] font-extrabold text-zinc-900 hover:brightness-95"
                >
                  더 보기 ({rows.length - visibleCount <= PAGE_STEP ? rows.length - visibleCount : `${PAGE_STEP} / 남은 ${rows.length - visibleCount}`}종목)
                </button>
              )}
              {visibleCount > INITIAL_ROWS && (
                <button
                  onClick={() => setVisibleCount(INITIAL_ROWS)}
                  className={`h-12 px-5 text-[13px] font-extrabold ${rows.length > visibleCount ? 'border-l-2 border-arcade-ink bg-white text-zinc-700 hover:bg-zinc-50' : 'flex-1 bg-arcade-gold text-zinc-900 hover:brightness-95'}`}
                >
                  접기
                </button>
              )}
            </div>
          )}
          {options.length > 0 && (
            <div className="border-t-2 border-arcade-ink">
              <div className="px-5 py-3 bg-arcade-cream">
                <h3 className="text-[14px] font-black text-zinc-900">옵션 포지션 {options.length}건 (현물과 별도)</h3>
                <p className="text-[11.5px] text-zinc-500">금액은 낸 돈이 아니라 기초자산의 가치예요. 콜옵션은 주가가 오르면, 풋옵션은 내리면 이익이 나요. 갖고 있는 주식을 지키려고 풋옵션을 사기도 해요.</p>
              </div>
              {options.map((h) => (
                <a key={`${h.ticker}-${h.positionType}`} href={buildPath('guru', [guru.id, 'stock', h.ticker])} className="w-full flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-1.5 px-5 py-3 border-t border-dashed border-zinc-300 hover:bg-arcade-paper text-left">
                  <TickerBox ticker={tickerText(h.ticker)} size={34} />
                  <span className="flex-1 min-w-0 basis-[calc(100%-46px)] sm:basis-0">
                    <span className="block text-[13.5px] font-extrabold text-zinc-900 truncate">{nameOf(h)}</span>
                    <span className="block text-[11px] text-zinc-500">명목 {formatUsdKr(h.valueUsd)} · 전체 보고액 대비 {pct(h.weight, 2)}</span>
                  </span>
                  <span className="flex items-center gap-2 pl-[46px] sm:pl-0">
                    <PositionTypeBadge type={h.positionType} />
                    <ActivityBadge kind={h.kind} pct={h.pct} />
                  </span>
                </a>
              ))}
            </div>
          )}
        </section>
        <div className="lg:col-span-4 space-y-5">
          {guru.description && (
            <section className={`${CARD} p-5`}>
              <div className="text-[12px] font-extrabold text-zinc-500 mb-1.5">투자 스타일</div>
              <p className="text-[13.5px] leading-relaxed text-zinc-700">{guru.description}</p>
            </section>
          )}
          {guru.category !== 'institution' && <MbtiEvidence guru={guru} holdings={holdings} />}
        </div>
      </div>

      {/* v19: 알림 신청 칸을 페이지 맨 아래(광고·필독서 뒤)에서 보유 종목 표 바로 아래로 올림 */}
      <AlertSignup sourcePage="guru" guruId={guru.id} guruName={guru.nameKr || guru.nameEn} />

      {/* v19.1: 표만 있는 페이지가 되지 않도록 사람이 읽을 해설을 붙인다 */}
      <GuruCommentary guru={guru} holdings={holdings} />

      {/* v27: 지난 분기 기록 */}
      <PastQuarters guru={guru} />
      <ReadCards list={articlesForGuru(guru.id)} title="함께 읽을 글" />

      {/* 맥락형 크로스셀: 유사 MBTI/투자스타일 구루 + 대표 VS 맞대결 */}
      {(similarGurus.length > 0 || featuredVs) && (
        <section className={`${CARD} overflow-hidden`} data-testid="guru-cross-sell">
          <div className="arcade-subbar">
            <h2 className="inline-flex items-baseline gap-2 text-[15.5px] font-black text-zinc-900">
              <span className="font-arcade text-[11px] tracking-wider text-zinc-500">NEXT STAGE</span>
              <span>비슷한 성향 구루 · 대표 맞대결</span>
            </h2>
            <a href="/gurus" className="text-[12px] font-bold text-zinc-600 hover:text-zinc-900 shrink-0 whitespace-nowrap">
              전체 구루 보기 →
            </a>
          </div>
          <div className="p-4 md:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {similarGurus.length > 0 && (
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {similarGurus.map((g) => (
                  <a
                    key={g.id}
                    href={buildPath('guru', [g.id])}
                    className="flex items-center gap-3 p-3 rounded-lg border-2 border-arcade-ink bg-arcade-cream hover:bg-[#FEF3C7] transition min-w-0"
                  >
                    <PortraitFrame guru={g} size={40} bounce={false} />
                    <div className="flex-1 min-w-0 space-y-0.5">
                      <div className="text-[13.5px] font-extrabold text-zinc-900 truncate">{g.nameKr}</div>
                      <div className="text-[11.5px] font-semibold text-zinc-500 truncate">{g.firmName}</div>
                    </div>
                  </a>
                ))}
              </div>
            )}
            {featuredVs && (
              <a
                href={buildPath('vs', [featuredVs.slug])}
                className={`${similarGurus.length > 0 ? 'lg:col-span-5' : 'lg:col-span-12'} flex flex-col justify-between gap-2 p-4 rounded-lg border-2 border-arcade-ink bg-arcade-ink text-white hover:brightness-110 transition`}
              >
                <div className="space-y-1">
                  <span className="font-arcade text-[10.5px] tracking-wider text-arcade-gold">VS MATCHUP</span>
                  <div className="text-[16px] font-black break-keep">{featuredVs.title}</div>
                  <p className="text-[12px] text-zinc-300 leading-snug break-keep">{featuredVs.tagline}</p>
                </div>
                <span className="inline-flex items-center gap-1 text-[12px] font-extrabold text-arcade-gold">
                  {featuredVs.opponentName}와 비교하기 <Icon name="arrow-right" size={13} />
                </span>
              </a>
            )}
          </div>
        </section>
      )}

      {/* v11: 광고 자리(설정값이 있을 때만) · v8: 필독서 제휴 슬롯(링크가 채워진 책만) */}
      <div className="my-6">
        <AdSlot placement="guru" pageKey={guru.id} />
      </div>
      <GuruBooks guruId={guru.id} guruName={guru.nameKr || guru.nameEn} />
      <AlertStickyBar sourcePage="guru" guruName={guru.nameKr || guru.nameEn} />
    </div>
  );
}

// ── 구루 × 종목 분기 히스토리 (/guru/:id/stock/:ticker) ───────
export function StockHistoryView({ data, guruId, ticker }) {
  const t = normalizeTicker(ticker);
  const hist = useGuruTickerHistory(guruId, t);
  if (data.status !== 'ready') return <LoadingBlock />;
  const guru = data.gurusById[guruId] || { id: guruId, nameKr: guruId };
  const fam = guruFamily(guru);
  const current = (data.holdingsByGuru[guruId] || []).find((h) => h.ticker === t && (h.positionType || 'STOCK') === 'STOCK');
  const options = (data.holdingsByGuru[guruId] || []).filter((h) => h.ticker === t && (h.positionType || 'STOCK') !== 'STOCK');
  const meta = getStockMeta(t);
  const { series, peakWeight, peakQuarter } = buildTickerSeries(hist.rows || []);
  const chartSeries = series.map((r) => ({ quarter: r.quarter, weight: r.weight }));
  const barSeries = series.map((r) => ({ quarter: r.quarter, changePct: r.changeCode === 'REDUCE' ? -(r.pct || 0) : r.changeCode === 'ADD' ? r.pct || 0 : r.changeCode === 'HOLD' ? 0 : null, changeCode: r.changeCode, shares: r.shares }));
  const first = current?.firstHeldQuarter ? qLabel(current.firstHeldQuarter, current.firstHeldBeforeWindow) : series.find((r) => r.shares > 0)?.quarter ? quarterLabelKr(series.find((r) => r.shares > 0).quarter) : '-';
  const peak = current?.peakWeight ?? peakWeight;
  const peakQ = current?.peakWeightQuarter ?? peakQuarter;

  return (
    <div className="w-full max-w-[960px] mx-auto px-4 py-6 md:py-8 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button onClick={() => navigate('guru', [guruId])} className="text-[12.5px] font-bold text-zinc-500 flex items-center gap-1 hover:text-zinc-700">
          <Icon name="chevron-left" size={14} /> {guru.nameKr} 포트폴리오
        </button>
        <button onClick={() => navigate('stock', [t])} className="arcade-btn h-9 px-3.5 bg-arcade-ink text-white text-[12.5px]">
          [{tickerText(t)}] 전체 구루 분석 보기 <Icon name="arrow-right" size={13} />
        </button>
      </div>

      <section className={`${CARD} overflow-hidden`}>
        <div className="h-3 border-b-2 border-arcade-ink" style={{ background: fam.color }} />
        <div className="p-5 md:p-6 space-y-5">
          <div className="flex items-center gap-3">
            <TickerBox ticker={tickerText(t)} size={52} />
            <div className="min-w-0">
              <h1 className="text-[22px] md:text-[26px] font-black text-zinc-900 leading-tight truncate">{meta?.nameKr || current?.companyName || t}</h1>
              <p className="text-[12.5px] text-zinc-500 font-semibold flex items-center gap-1.5 flex-wrap">
                <span>{guru.nameKr}의 분기별 보유 추이</span>
                {meta && <SectorBadge sector={meta.sector} />}
                {current && <ActivityBadge kind={current.kind} pct={current.pct} />}
                {options.map((o) => (
                  <PositionTypeBadge key={o.positionType} type={o.positionType} />
                ))}
              </p>
              {eventNote(current) && <p className="mt-1 text-[12px] leading-snug text-amber-900 break-keep">{eventNote(current)}</p>}
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              ['현재 비중', current ? pct(current.weight, 2) : '-'],
              ['평가액', current ? formatUsdKr(isGoneKind(current.kind) ? current.prevValueUsd : current.valueUsd) : '-'],
              ['최초 보유 분기', first],
              ['역대 최고 비중', peak ? `${pct(peak, 2)}${peakQ ? ` · ${shortQ(peakQ)}` : ''}` : '-'],
            ].map(([label, value]) => (
              <div key={label} className="arcade-inset px-4 py-3">
                <div className="text-[12px] font-bold text-zinc-500">{label}</div>
                <div className="text-[17px] md:text-[19px] font-black text-zinc-900 font-stat leading-snug">{value}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {hist.status === 'loading' ? (
        <LoadingBlock label="분기별 히스토리를 불러오는 중…" />
      ) : series.length < 2 ? (
        <section className={`${CARD} p-6 text-center text-[13.5px] text-zinc-500`}>
          {hist.status === 'unavailable'
            ? '오프라인 모드에서는 분기별 히스토리를 볼 수 없어요.'
            : hist.status === 'error'
              ? `히스토리를 불러오지 못했어요 (${hist.error}).`
              : '아직 분기 히스토리가 충분하지 않아요. SEC 4~6분기 동기화 후 표시돼요.'}
        </section>
      ) : (
        <>
          <section className={`${CARD} p-5 md:p-6 space-y-2`}>
            <h2 className="text-[15.5px] font-black text-zinc-900">분기별 포트폴리오 비중</h2>
            <WeightLineChart series={chartSeries} color={fam.color} />
          </section>
          <section className={`${CARD} p-5 md:p-6 space-y-2`}>
            <h2 className="text-[15.5px] font-black text-zinc-900">분기별 매수·매도 (보유 주식 수 증감)</h2>
            <ShareChangeBars data={barSeries} />
          </section>
        </>
      )}
    </div>
  );
}
