// ─────────────────────────────────────────────────────────────
// v27 분기 기록 조각: 종목 화면의 보유 거장 추이, 구루 화면의 지난 분기 바로가기
// ─────────────────────────────────────────────────────────────
import React from 'react';
import { useGuruArchive, useStockHistory } from '../lib/historySource.js';
import { TREND_NOTE, guruQuarterPath, pastPeriods, periodLabel, stockTrend, stockTrendSentences, tickerLabel } from '../lib/quarters.js';
import { fmtWeight, guruPath, searchName } from '../lib/seo.js';

function GuruLinks({ ids, gurusById, max = 4 }) {
  const list = ids.map((id) => gurusById[id]).filter(Boolean);
  if (!list.length) return null;
  return (
    <>
      {list.slice(0, max).map((g, i) => (
        <React.Fragment key={g.id}>
          {i > 0 && ', '}
          <a href={guruPath(g.id)} className="font-bold text-zinc-900 underline decoration-zinc-300 underline-offset-2 hover:decoration-zinc-900">
            {searchName(g)}
          </a>
        </React.Fragment>
      ))}
      {list.length > max && ` 외 ${list.length - max}곳`}
    </>
  );
}

/** 종목 화면: 분기마다 몇 곳이 들고 있었고 누가 새로 담고 팔았는지. 자료가 없으면 아무것도 그리지 않는다 */
export function StockTrendCard({ ticker, label, data }) {
  const { value } = useStockHistory();
  const trend = value && data.status === 'ready' ? stockTrend(value, ticker) : null;
  if (!trend) return null;
  const max = Math.max(1, ...trend.quarters.map((q) => q.holders));
  return (
    <section className="arcade-card overflow-hidden" data-testid="stock-trend">
      <header className="arcade-subbar !block space-y-0.5">
        <h3 className="text-[15.5px] font-black text-zinc-900">분기별 보유 거장 추이</h3>
        <p className="text-[12px] font-medium text-zinc-600 break-keep">{stockTrendSentences(trend, data.gurusById, label)[0]}</p>
      </header>
      <ol>
        {[...trend.quarters].reverse().map((q) => (
          <li key={q.period} className="px-4 md:px-5 py-3 border-b border-dashed border-zinc-300 last:border-0 space-y-1.5">
            <div className="flex items-center gap-3">
              <span className="w-[92px] shrink-0 text-[12.5px] font-bold text-zinc-600">{q.label}</span>
              <span className="flex-1 h-3 rounded-sm bg-zinc-100 overflow-hidden" aria-hidden="true">
                <span className="block h-full rounded-sm bg-arcade-ink" style={{ width: `${(q.holders / max) * 100}%` }} />
              </span>
              <span className="w-[44px] shrink-0 text-right text-[14px] font-black font-stat text-zinc-900">{q.holders}곳</span>
            </div>
            {(q.entered.length > 0 || q.left.length > 0) && (
              <p className="text-[12.5px] leading-relaxed text-zinc-600 break-keep">
                {q.entered.length > 0 && (
                  <>
                    <b className="text-arcade-rose">새로 담음</b> <GuruLinks ids={q.entered} gurusById={data.gurusById} />
                  </>
                )}
                {q.entered.length > 0 && q.left.length > 0 && ' · '}
                {q.left.length > 0 && (
                  <>
                    <b className="text-arcade-sky">모두 매도</b> <GuruLinks ids={q.left} gurusById={data.gurusById} />
                  </>
                )}
              </p>
            )}
          </li>
        ))}
      </ol>
      <p className="px-4 md:px-5 py-3 text-[11.5px] text-zinc-500 border-t border-zinc-200 break-keep">{TREND_NOTE(trend.panel)}</p>
    </section>
  );
}

/** 구루 화면: 지난 분기 포트폴리오로 가는 길 (기록을 남기는 10곳만) */
export function PastQuarters({ guru }) {
  const { value } = useGuruArchive(guru.id);
  const list = value ? pastPeriods(value, guru.periodOfReport) : [];
  if (!list.length) return null;
  return (
    <section className="arcade-card overflow-hidden" data-testid="past-quarters">
      <div className="arcade-subbar">
        <h2 className="text-[15.5px] font-black text-zinc-900">지난 분기 포트폴리오</h2>
        <a href="/quarters" className="text-[12px] font-bold text-zinc-600 hover:text-zinc-900 shrink-0 whitespace-nowrap">
          분기 기록실 →
        </a>
      </div>
      <div className="p-4 md:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {list.slice(0, 6).map((p) => {
          const q = value.quarters[p];
          const [ticker, name, weight] = q.rows[0];
          return (
            <a key={p} href={guruQuarterPath(guru.id, p)} className="p-3 rounded-lg border-2 border-arcade-ink bg-arcade-cream hover:bg-[#FEF3C7] transition min-w-0">
              <span className="block text-[14px] font-black text-zinc-900">{periodLabel(p)}</span>
              <span className="block text-[12.5px] text-zinc-600 truncate">
                1위 {tickerLabel(ticker, name, { short: true })} {fmtWeight(weight)} · {q.count.toLocaleString('en-US')}종목
              </span>
            </a>
          );
        })}
      </div>
    </section>
  );
}
