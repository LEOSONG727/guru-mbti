// ─────────────────────────────────────────────────────────────
// v18 LIVE SIGNAL 카드 컴포넌트 ("말 vs 실제 13F 행동" 대비)
// ─────────────────────────────────────────────────────────────
import React from 'react';
import { Icon } from './ui.jsx';
import { buildPath } from '../lib/router.js';
import { SIGNAL_TYPE_META, STANCE_META, formatSignalDate, matchSignalTo13F, recapLabel } from '../lib/signalSource.js';

const MATCH_BADGE_CLS = {
  new: 'bg-arcade-rose-soft text-rose-700 border-arcade-rose/50',
  held: 'bg-arcade-green-soft text-emerald-700 border-arcade-green/50',
  put: 'bg-arcade-sky-soft text-arcade-sky border-arcade-sky/50',
  call: 'bg-arcade-rose-soft text-rose-700 border-arcade-rose/50',
  sold: 'bg-zinc-100 text-zinc-600 border-zinc-400',
  none: 'bg-arcade-cream text-zinc-600 border-zinc-300',
  unknown: 'bg-arcade-cream text-zinc-500 border-zinc-300',
};

export function SignalCard({ signal, data = null, compact = false, showGuruLink = true }) {
  const typeMeta = SIGNAL_TYPE_META[signal.type] || SIGNAL_TYPE_META.news;
  const stanceMeta = STANCE_META[signal.stance] || STANCE_META.neutral;
  const matches = matchSignalTo13F(signal, data);
  const typeLabel = signal.from13F ? recapLabel(signal, data?.gurusById?.[signal.guruId]) : typeMeta.label;
  const guruName = data?.gurusById?.[signal.guruId]?.nameKr || signal.guruNameKr || signal.guruId;

  return (
    <article
      className={`arcade-card bg-white overflow-hidden flex flex-col ${compact ? 'p-4 gap-2.5' : 'p-4 md:p-5 gap-3'}`}
      data-testid="signal-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className={`font-arcade text-[10px] px-2 py-0.5 rounded border whitespace-nowrap ${typeMeta.cls}`}>
            {typeLabel}
          </span>
          {signal.stance && signal.stance !== 'neutral' && (
            <span className={`text-[11px] font-extrabold px-2 py-0.5 rounded border whitespace-nowrap ${stanceMeta.cls}`}>
              {stanceMeta.label}
            </span>
          )}
          {showGuruLink && signal.guruId && (
            <a
              href={buildPath('guru', [signal.guruId])}
              className="text-[12.5px] font-extrabold text-zinc-900 hover:underline whitespace-nowrap"
            >
              {guruName}
            </a>
          )}
        </div>
        <span className="font-stat text-[11.5px] font-semibold text-zinc-500 shrink-0 whitespace-nowrap">
          {formatSignalDate(signal.publishedAt)}
        </span>
      </div>

      <div className="space-y-1.5 min-w-0">
        <h3 className={`${compact ? 'text-[14px]' : 'text-[15px] md:text-[15.5px]'} font-black text-zinc-900 leading-snug break-keep`}>
          {signal.titleKr}
        </h3>
        {!compact && signal.summaryKr && (
          <p className="text-[13px] leading-relaxed text-zinc-700 break-keep">{signal.summaryKr}</p>
        )}
      </div>

      {matches.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" data-testid="signal-13f-matches">
          {matches.map((m) => (
            <a
              key={m.ticker}
              href={buildPath('stock', [m.ticker])}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-zinc-300 bg-arcade-cream hover:border-arcade-ink transition text-[11.5px]"
            >
              <span className="font-stat font-black text-zinc-900">{m.ticker}</span>
              <span className={`font-stat font-bold px-1.5 py-0.5 rounded border text-[10.5px] whitespace-nowrap ${MATCH_BADGE_CLS[m.holdingStatus] || MATCH_BADGE_CLS.unknown}`}>
                {m.label}
              </span>
            </a>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 mt-auto border-t border-dashed border-zinc-200">
        <span className="text-[11px] font-semibold text-zinc-500 truncate min-w-0 flex-1">
          출처: {signal.sourceName || '원문'}
          {signal.aiSummarized ? ' · AI 요약' : ''}
        </span>
        <a
          href={signal.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[11.5px] font-extrabold text-arcade-sky hover:underline shrink-0 whitespace-nowrap"
        >
          원문 보기 <Icon name="external-link" size={11} />
        </a>
      </div>
    </article>
  );
}

export function SignalSection({
  title = '최근 구루 발언 · 속보',
  subtitle = '13F 공시 이후 나온 SEC 13D/Form 4 · X · 방송 발언을 실제 보유 비중과 비교합니다.',
  signals = [],
  data = null,
  showGuruLink = true,
  moreHref = '/radar?tab=live',
  testId = 'signal-section',
}) {
  if (!signals.length) return null;
  return (
    <section className="arcade-card overflow-hidden" data-testid={testId}>
      <div className="bg-arcade-ink text-white px-5 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full bg-[#10B981] shrink-0" aria-hidden="true" />
          <span className="font-arcade text-[12px] text-arcade-gold shrink-0">LIVE SIGNAL</span>
          <h2 className="text-[14.5px] md:text-[15.5px] font-black text-white break-keep">{title}</h2>
        </div>
        {moreHref && (
          <a href={moreHref} className="font-arcade text-[10.5px] text-arcade-gold hover:underline shrink-0 whitespace-nowrap">
            ALL LIVE →
          </a>
        )}
      </div>
      <div className="p-4 md:p-5 space-y-3 bg-arcade-cream">
        {subtitle && (
          <p className="text-[12px] font-semibold text-zinc-600 break-keep">{subtitle}</p>
        )}
        <div className="space-y-3">
          {signals.map((sig) => (
            <SignalCard key={sig.id} signal={sig} data={data} showGuruLink={showGuruLink} />
          ))}
        </div>
        <p className="text-[11px] font-semibold text-zinc-500 break-keep">
          공식 분기 13F 수치와 별도 집계 · 원문 출처를 기반으로 재작성한 요약 · 참고용 · 투자 권유 아님
        </p>
      </div>
    </section>
  );
}
