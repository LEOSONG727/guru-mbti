// v6 아케이드 RANKING (전체 순위) — SEC 13F 공식 데이터 (+ v16 따라 샀다면? 1년 수익률 비교)
import React, { useEffect, useMemo, useState } from 'react';
import { Icon, StaleBadge } from './ui.jsx';
import { PortraitFrame } from './Portrait.jsx';
import { LoadingBlock } from './DataromaViews.jsx';
import { SegmentGauge } from './GuruDex.jsx';
import { StyleChips } from './ArcadeFilters.jsx';
import { RANKING_TABS, buildRanking } from '../lib/rankings.js';
import { styleDef } from '../lib/filters.js';
import { guruFamily } from '../lib/guruFamily.js';
import { formatUsdKr, shortDateKr } from '../lib/krFormat.js';
import { quarterLabelKr, periodQuarter } from '../lib/consensus.js';
import { buildPath } from '../lib/router.js';
import { BONUS_ART } from '../data/guruPortraits.js';
import { AdSlot } from './AdSlot.jsx';

const MEDAL = {
  1: { bg: '#FACC15', fg: '#18181B', label: 'GOLD' },
  2: { bg: '#D4D4D8', fg: '#18181B', label: 'SILVER' },
  3: { bg: '#D97706', fg: '#18181B', label: 'BRONZE' },
};

const INVEST_AMOUNTS = [
  { value: 10_000_000, label: '1,000만 원' },
  { value: 50_000_000, label: '5,000만 원' },
  { value: 100_000_000, label: '1억 원' },
];

function RankBadge({ rank }) {
  const m = MEDAL[rank];
  return m ? (
    <span className="w-10 h-10 shrink-0 rounded-full border-2 border-arcade-ink flex flex-col items-center justify-center leading-none" style={{ background: m.bg, color: m.fg, boxShadow: '2px 2px 0 #18181B' }} aria-label={`${rank}위 ${m.label} 메달`}>
      <span className="font-stat text-[15px] font-black">{rank}</span>
      <span className="font-arcade text-[8px] tracking-wider">{m.label}</span>
    </span>
  ) : (
    <span className="w-10 h-10 shrink-0 flex items-center justify-center font-stat text-[15px] font-black text-zinc-600">{rank}</span>
  );
}

const pct = (v) => (v === null || v === undefined ? '-' : `${v > 0 ? '+' : ''}${v.toFixed(1)}%`);
const pctCls = (v) => (v > 0 ? 'text-rose-700' : v < 0 ? 'text-sky-800' : 'text-zinc-600');

function formatKrwSim(amountWon, returnPct) {
  const finalWon = Math.max(0, Math.round(amountWon * (1 + Number(returnPct || 0) / 100)));
  const man = Math.round(finalWon / 10000);
  if (man >= 10000) {
    const eok = Math.floor(man / 10000);
    const rem = man % 10000;
    return rem ? `${eok}억 ${rem.toLocaleString('en-US')}만 원` : `${eok}억 원`;
  }
  return `${man.toLocaleString('en-US')}만 원`;
}

function Metric({ tab, row, amount }) {
  const g = row.guru;
  switch (tab) {
    case 'aum':
      return (
        <span className="text-right">
          <span className="block font-stat text-[15px] font-black text-zinc-900">{formatUsdKr(g.portfolioValueUsd)}</span>
          <span className={`block font-stat text-[11.5px] font-bold ${pctCls(row.qoq)}`}>QoQ {pct(row.qoq)}</span>
        </span>
      );
    case 'growth':
      return (
        <span className="text-right">
          <span className={`block font-stat text-[15px] font-black ${pctCls(row.value)}`}>{pct(row.value)}</span>
          <span className="block font-stat text-[11.5px] font-bold text-zinc-600">{formatUsdKr(g.portfolioValueUsd)}</span>
        </span>
      );
    case 'concentration':
      return (
        <span className="w-[150px] sm:w-[220px]">
          <SegmentGauge value={row.value} color={guruFamily(g).color} showLabel={false} />
        </span>
      );
    case 'newbuys':
      return (
        <span className="text-right">
          <span className="block font-stat text-[15px] font-black text-rose-700">신규 {row.value}종목</span>
          <span className="block font-stat text-[11.5px] font-bold text-zinc-700">{row.newBuys.tickers.join(' · ')}</span>
        </span>
      );
    case 'return1y': {
      const spyDiff = row.vsSpy;
      return (
        <span className="text-right shrink-0">
          <span className="flex items-center justify-end gap-2">
            <span className={`font-stat text-[15px] font-black ${pctCls(row.value)}`}>{pct(row.value)}</span>
            <span className="font-stat text-[13px] font-extrabold text-zinc-900">{formatKrwSim(amount, row.value)}</span>
          </span>
          <span className="flex items-center justify-end gap-1.5 text-[11px] font-bold font-stat">
            {spyDiff !== null && spyDiff !== undefined && (
              <span className={spyDiff >= 0 ? 'text-arcade-green' : 'text-arcade-sky'}>
                SPY 대비 {spyDiff > 0 ? '+' : ''}{spyDiff.toFixed(1)}%p
              </span>
            )}
            <span className="text-zinc-500">· 커버리지 {row.coveragePct?.toFixed(0)}%</span>
          </span>
        </span>
      );
    }
    case 'latest':
    default:
      return (
        <span className="text-right shrink-0">
          <span className="block font-stat text-[13.5px] font-black text-zinc-900">{shortDateKr(g.filingDate)} 제출</span>
          <span className="block text-[11.5px] font-bold text-zinc-600">{quarterLabelKr(periodQuarter(g.periodOfReport))} 기준</span>
        </span>
      );
  }
}

export function RankingView({ data, prices = null, initialTab = 'aum', initialStyle = 'all' }) {
  const validTab = (k) => (RANKING_TABS.some((t) => t.key === k) ? k : 'aum');
  const [tab, setTab] = useState(() => validTab(initialTab));
  const [style, setStyle] = useState(initialStyle);
  const [amount, setAmount] = useState(10_000_000);

  useEffect(() => {
    setTab(validTab(initialTab));
  }, [initialTab]);

  const rows = useMemo(
    () => (data.status === 'ready' ? buildRanking(data, tab, { style, limit: 50, prices }) : []),
    [data, tab, style, prices],
  );
  if (data.status !== 'ready') return <LoadingBlock />;
  const tabDef = RANKING_TABS.find((t) => t.key === tab);
  const spy = prices?.benchmarks?.SPY || prices?.prices?.SPY || null;
  const qqq = prices?.benchmarks?.QQQ || prices?.prices?.QQQ || null;

  return (
    <div className="w-full max-w-[1150px] mx-auto px-4 py-8 md:py-10 space-y-5">
      <header className="text-center space-y-2">
        <img
          src={BONUS_ART.trophy}
          alt=""
          aria-hidden="true"
          width={88}
          height={88}
          className="mx-auto w-[72px] h-[72px] md:w-[88px] md:h-[88px] rounded-xl border-2 border-arcade-ink shadow-[3px_3px_0_#18181B] object-cover"
          data-testid="ranking-trophy"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-arcade-ink text-white">
          <Icon name="trophy" size={13} />
          <span className="font-arcade text-[11px]">HIGH SCORE</span>
        </div>
        <h1 className="font-arcade text-[30px] md:text-[44px] leading-none text-zinc-900">RANKING</h1>
        <p className="text-[14px] font-bold text-zinc-700 break-keep">
          {tab === 'return1y'
            ? 'SEC 13F 최신 공시 보유 비중 + 일일 종가 스냅샷 기반 1년 수익률 추정 비교'
            : 'SEC 13F 공식 공시만으로 매긴 전체 순위 · 외부 주가 데이터 없음'}
        </p>
      </header>

      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1 pb-1.5 pr-2" role="tablist" aria-label="랭킹 종류">
        {RANKING_TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)} className={`arcade-btn shrink-0 h-10 px-3.5 text-[13px] ${tab === t.key ? 'bg-arcade-rose text-white' : 'bg-white text-zinc-800'}`}>
            <span className="font-arcade text-[10px]">{t.en}</span> {t.label}
          </button>
        ))}
      </div>

      <div className="arcade-card p-3.5 md:p-4">
        <StyleChips value={style} onChange={setStyle} />
      </div>

      {tab === 'return1y' && (
        <section className="arcade-card overflow-hidden" data-testid="return1y-simulator">
          <div className="bg-arcade-ink text-white px-5 py-2.5 flex items-center justify-between gap-2">
            <span className="font-arcade text-[11px] text-arcade-gold">1Y RETURN SIMULATOR</span>
            <span className="text-[11.5px] font-bold text-zinc-300">투자금 기준 수익률 비교</span>
          </div>
          <div className="p-4 md:p-5 space-y-4 bg-white">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-[13.5px] font-extrabold text-zinc-900 break-keep">1년 전 이 금액을 거장 포트폴리오에 따라 샀다면?</span>
              <div className="flex flex-wrap gap-2" role="group" aria-label="투자 금액 선택">
                {INVEST_AMOUNTS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={amount === opt.value}
                    onClick={() => setAmount(opt.value)}
                    className={`arcade-btn h-9 px-3 text-[12.5px] font-stat ${amount === opt.value ? 'bg-arcade-ink text-arcade-gold' : 'bg-white text-zinc-800'}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { sym: 'SPY', name: 'S&P500 (SPY)', quote: spy },
                { sym: 'QQQ', name: '나스닥100 (QQQ)', quote: qqq },
              ].map((b) => (
                <div key={b.sym} className="arcade-inset px-4 py-3 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-arcade text-[10px] text-zinc-500">BENCHMARK · {b.sym}</div>
                    <div className="text-[13.5px] font-extrabold text-zinc-900">{b.name}</div>
                  </div>
                  {b.quote && Number.isFinite(Number(b.quote.r1y)) ? (
                    <div className="text-right">
                      <div className={`font-stat text-[15px] font-black ${pctCls(b.quote.r1y)}`}>{pct(b.quote.r1y)}</div>
                      <div className="font-stat text-[12.5px] font-bold text-zinc-800">{formatKrwSim(amount, b.quote.r1y)}</div>
                    </div>
                  ) : (
                    <span className="font-stat text-[12px] font-bold text-zinc-500">벤치마크 없음</span>
                  )}
                </div>
              ))}
            </div>

            <p className="text-[11.5px] font-semibold text-zinc-600 break-keep">
              ※ 최신 공시된 현물 상위 종목의 최근 1년 주가 변동률 가중 평균 추정치입니다. 거장의 실제 매입 시점·현금·배당·보수를 반영한 공식 펀드 성과가 아닙니다.
            </p>
          </div>
        </section>
      )}

      <section className="arcade-card overflow-hidden" data-testid="ranking-list">
        <div className="flex items-center justify-between px-4 md:px-5 py-3 border-b-2 border-arcade-ink bg-arcade-cream">
          <h2 className="text-[16px] font-black text-zinc-900">
            {tabDef.label} <span className="text-zinc-500 text-[13px] font-bold">· {styleDef(style).label}</span>
          </h2>
          <span className="font-stat text-[12.5px] font-bold text-zinc-600">{rows.length}곳</span>
        </div>
        {rows.length === 0 && (
          <p className="px-5 py-10 text-center text-[13.5px] font-semibold text-zinc-600 break-keep">
            {tab === 'return1y' && (!prices || prices.status === 'unavailable' || !Object.keys(prices.prices || {}).length)
              ? '주가 스냅샷을 불러오지 못해 수익률 순위를 계산할 수 없습니다.'
              : '이 성향에는 순위를 매길 데이터가 없어요.'}
          </p>
        )}
        <ol>
          {rows.map((r) => (
            <li key={r.guru.id} className="border-b border-dashed border-zinc-300 last:border-0 flex items-center hover:bg-arcade-paper">
              <a href={buildPath('guru', [r.guru.id])} className="group flex-1 min-w-0 flex items-center gap-3 px-3 md:px-5 py-3 text-left" data-testid="ranking-row">
                <RankBadge rank={r.rank} />
                <PortraitFrame guru={r.guru} size={44} />
                <span className="flex-1 min-w-0">
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span className="block min-w-0 text-[14.5px] font-extrabold text-zinc-900 truncate">{r.guru.nameKr}</span>
                    {tab === 'return1y' && r.guru.isStale && <StaleBadge period={r.guru.periodOfReport} />}
                  </span>
                  <span className="block text-[11.5px] text-zinc-600 truncate">{r.guru.firmName}</span>
                </span>
                <Metric tab={tab} row={r} amount={amount} />
              </a>
              {tab === 'latest' && r.guru.filingUrl && (
                <a
                  href={r.guru.filingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="arcade-btn hidden sm:inline-flex shrink-0 mr-4 h-8 px-2.5 bg-arcade-gold text-zinc-900 text-[11.5px] whitespace-nowrap"
                >
                  SEC 원문 ↗
                </a>
              )}
            </li>
          ))}
        </ol>
      </section>

      <div className="mt-6">
        <AdSlot placement="ranking" pageKey={tab} />
      </div>
    </div>
  );
}

export default RankingView;
