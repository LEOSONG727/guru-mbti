// v14 13F 공시 시즌 특집 (/season): 공시가 나오는 대로 "구루들이 가장 많이 산 종목 / 판 종목" TOP10 + 제출 현황
import React, { useMemo, useState } from 'react';
import { Icon, TickerBox, SectorBadge } from './ui.jsx';
import { LoadingBlock, DataStatusBanner } from './DataromaViews.jsx';
import { AlertSignup } from './AlertSignup.jsx';
import { XLogo } from './MbtiReport.jsx';
import { isUnmappedCusip } from '../lib/krFormat.js';
import { getStockMeta } from '../data/koreanStockMeta.js';
import { navigate, buildPath } from '../lib/router.js';
import { buildSeason, moverNames, dateKr, dDayLabel, seasonShareText, seasonShareUrl, seasonXIntentUrl } from '../lib/season.js';

const stockTitle = (s) => s.nameKr || getStockMeta(s.ticker)?.nameKr || s.companyName;
const tickerText = (t) => (isUnmappedCusip(t) ? 'N/A' : t);

function MoverRow({ s, rank, side, gurusById }) {
  const isBuy = side === 'buy';
  const names = moverNames(s, side, gurusById);
  const main = isBuy ? s.buyCount : s.sellCount;
  const detail = isBuy ? [s.newCount ? `신규 ${s.newCount}` : '', s.addCount ? `확대 ${s.addCount}` : ''] : [s.exitCount ? `전량 매도 ${s.exitCount}` : '', s.reduceCount ? `축소 ${s.reduceCount}` : ''];
  return (
    <a
      href={buildPath('stock', [s.ticker])}
      className="flex items-center gap-3 px-4 md:px-5 py-3 border-b border-dashed border-zinc-300 last:border-0 hover:bg-arcade-paper"
      data-testid={`season-${side}-row`}
    >
      <span className={`w-7 text-center font-arcade text-[13px] shrink-0 ${rank <= 3 ? 'text-zinc-900' : 'text-zinc-500'}`}>{rank}</span>
      <TickerBox ticker={tickerText(s.ticker)} size={38} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 min-w-0">
          <span className="block min-w-0 text-[14px] font-extrabold text-zinc-900 truncate">{stockTitle(s)}</span>
          <span className="hidden sm:inline-flex">
            <SectorBadge sector={s.sector} />
          </span>
        </div>
        <p className="text-[11.5px] text-zinc-500 truncate">
          {names.slice(0, 3).join(', ')}
          {names.length > 3 && ` 외 ${names.length - 3}곳`}
        </p>
      </div>
      <div className="text-right shrink-0">
        <div className={`text-[17px] font-black font-stat ${isBuy ? 'text-[#BE123C]' : 'text-arcade-sky'}`}>{main}곳</div>
        <div className="text-[10.5px] font-bold text-zinc-500">{detail.filter(Boolean).join(' · ')}</div>
      </div>
    </a>
  );
}

function MoversCard({ title, subtitle, items, side, gurusById, emptyText }) {
  const isBuy = side === 'buy';
  return (
    <section className="arcade-card overflow-hidden" data-testid={`season-${side}`}>
      <header className={`px-5 py-3.5 border-b-2 border-arcade-ink flex items-center gap-2.5 ${isBuy ? 'bg-[#FFE4E6]' : 'bg-[#E0F2FE]'}`}>
        <Icon name={isBuy ? 'trending-up' : 'trending-down'} size={17} />
        <div>
          <h2 className="text-[15.5px] font-black text-zinc-900">{title}</h2>
          <p className="text-[11.5px] font-semibold text-zinc-600">{subtitle}</p>
        </div>
      </header>
      {items.length ? items.map((s, i) => <MoverRow key={s.ticker} s={s} rank={i + 1} side={side} gurusById={gurusById} />) : <p className="px-5 py-10 text-center text-[13px] text-zinc-500">{emptyText}</p>}
    </section>
  );
}

const STATUS = {
  filed: ['제출', 'bg-[#DCFCE7] text-[#14532D]'],
  waiting: ['대기', 'bg-[#FEF3C7] text-[#78350F]'],
  behind: ['장기 미제출', 'bg-zinc-100 text-zinc-600'],
};

function FilingTracker({ season }) {
  const [open, setOpen] = useState(false);
  const rows = [...season.filed, ...season.waiting, ...season.behind];
  const shown = open ? rows : rows.slice(0, 12);
  const afterDeadline = season.daysLeft != null && season.daysLeft < 0;
  return (
    <section className="arcade-card overflow-hidden" data-testid="season-tracker">
      <header className="px-5 py-3.5 border-b-2 border-arcade-ink bg-arcade-cream">
        <h2 className="text-[15.5px] font-black text-zinc-900">기관별 {season.targetLabel} 공시 현황</h2>
        <p className="text-[11.5px] font-semibold text-zinc-600">최근에 낸 곳부터. 공시일은 SEC 접수일(미국 날짜)이에요.</p>
      </header>
      <ul>
        {shown.map((r) => (
          <li key={r.id} className="flex items-center gap-3 px-4 md:px-5 py-2.5 border-b border-dashed border-zinc-300 last:border-0" data-testid="season-tracker-row">
            <span className={`shrink-0 w-[74px] text-center text-[11px] font-extrabold rounded-md px-1.5 py-0.5 ${STATUS[r.status][1]}`}>{STATUS[r.status][0]}</span>
            <a href={buildPath('guru', [r.id])} className="min-w-0 flex-1 text-[13.5px] font-bold text-zinc-900 truncate hover:underline">
              {r.name}
              {r.category === 'institution' && <span className="ml-1.5 text-[11px] font-semibold text-zinc-500">기관</span>}
            </a>
            <span className="shrink-0 text-right text-[12px] font-semibold text-zinc-600 font-stat">
              {r.status === 'filed'
                ? `${dateKr(r.filingDate)} 공시`
                : r.status === 'waiting'
                  ? afterDeadline
                    ? '마감 지났는데 아직 없음'
                    : `직전 공시 ${dateKr(r.filingDate)}`
                  : r.period
                    ? `마지막 ${r.period.slice(0, 7)} 기준`
                    : '공시 없음'}
            </span>
          </li>
        ))}
      </ul>
      {rows.length > 12 && (
        <button onClick={() => setOpen((v) => !v)} className="w-full py-3 text-[12.5px] font-extrabold text-zinc-800 border-t-2 border-arcade-ink bg-white hover:bg-arcade-paper">
          {open ? '접기' : `${rows.length}곳 모두 보기`}
        </button>
      )}
    </section>
  );
}

function ShareButtons({ season }) {
  const [copied, setCopied] = useState(false);
  const openX = () => window.open(seasonXIntentUrl(season), '_blank', 'noopener,noreferrer');
  async function share() {
    const text = seasonShareText(season);
    const copy = (t) =>
      navigator.clipboard?.writeText(t).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      });
    if (navigator.share) {
      try {
        await navigator.share({ title: '13F ARCADE · 13F 공시 시즌', text, url: seasonShareUrl(season, 'native') });
      } catch (e) {
        if (e.name !== 'AbortError') copy(`${text}\n${seasonShareUrl(season, 'copy')}`);
      }
    } else copy(`${text}\n${seasonShareUrl(season, 'copy')}`);
  }
  return (
    <div className="flex flex-wrap gap-2.5">
      <button onClick={openX} className="arcade-btn h-10 px-4 bg-arcade-ink text-white text-[13px]" data-testid="season-share-x">
        <XLogo /> X에 공유
      </button>
      <button onClick={share} className={`arcade-btn h-10 px-4 text-[13px] ${copied ? 'bg-[#15803D] text-white' : 'bg-white text-zinc-900'}`} data-testid="season-share">
        <Icon name={copied ? 'check' : 'share-2'} size={15} /> {copied ? '복사됨!' : '링크 공유'}
      </button>
    </div>
  );
}

function StatusHeadline({ season }) {
  if (season.phase === 'waiting') {
    return (
      <>
        {season.targetLabel} 공시를 기다리는 중이에요. 마감은 <b>{dateKr(season.deadline, { withYear: true })}</b>({dDayLabel(season.daysLeft)})이고, 첫 공시가 나오면 순위가 바뀌기 시작해요. 아래는 지난 {season.rankLabel} 순위예요.
      </>
    );
  }
  if (season.phase === 'live') {
    return (
      <>
        지금까지 추적 중인 {season.trackedCount}곳 중 <b>{season.filedCount}곳</b>이 {season.targetLabel} 13F를 냈어요. 마감 <b>{dateKr(season.deadline, { withYear: true })}</b>({dDayLabel(season.daysLeft)})까지 공시가 나오는 대로 순위가 바뀌어요.
      </>
    );
  }
  return (
    <>
      {season.targetLabel} 시즌이 끝났어요. {season.trackedCount}곳 중 <b>{season.filedCount}곳</b>이 공시했어요 (마감 {dateKr(season.deadline, { withYear: true })}).
      {season.next && (
        <>
          {' '}
          다음 {season.next.label} 공시 마감은 <b>{dateKr(season.next.deadline, { withYear: true })}</b>({dDayLabel(season.next.daysLeft)})이에요.
        </>
      )}
    </>
  );
}

export function SeasonView({ data, now }) {
  const season = useMemo(() => buildSeason(data, { now: now || new Date() }), [data, now]);
  if (data.status !== 'ready') return <LoadingBlock />;
  if (!season) {
    return (
      <div className="w-full max-w-[1150px] mx-auto px-4 py-10">
        <p className="arcade-card p-6 text-[14px] text-zinc-700">아직 공시 데이터가 없어요.</p>
      </div>
    );
  }
  const pctFiled = season.trackedCount ? Math.round((season.filedCount / season.trackedCount) * 100) : 0;
  const LIVE = season.phase === 'live';

  return (
    <div className="w-full max-w-[1150px] mx-auto px-4 py-6 md:py-8 space-y-6" data-testid="season-view">
      <div className="pb-5 border-b-2 border-arcade-ink space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-block font-arcade text-[11px] text-white bg-arcade-ink px-2 py-0.5 rounded">13F SEASON · {season.targetQuarter}</span>
          {LIVE && (
            <span className="inline-flex items-center gap-1.5 font-arcade text-[11px] text-[#9F1239] bg-[#FFE4E6] border-2 border-arcade-ink px-2 py-0.5 rounded">
              <span className="w-1.5 h-1.5 rounded-full bg-arcade-rose arcade-blink" aria-hidden="true" /> LIVE
            </span>
          )}
        </div>
        <h1 className="text-[26px] md:text-[34px] font-black tracking-tight text-zinc-900 leading-tight">
          {season.rankLabel} 월가 구루들이 <span className="bg-arcade-gold px-1">가장 많이 산 종목</span> TOP10
        </h1>
        <p className="text-[14px] text-zinc-700 font-semibold leading-relaxed" data-testid="season-headline">
          <StatusHeadline season={season} />
        </p>
        <ShareButtons season={season} />
      </div>

      <DataStatusBanner data={data} />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3" data-testid="season-stats">
        <div className="arcade-card px-4 py-3.5 col-span-2">
          <div className="flex items-center justify-between text-[11.5px] font-bold text-zinc-500">
            <span>{season.targetLabel} 공시 제출</span>
            <span>{pctFiled}%</span>
          </div>
          <div className="text-[22px] font-black text-zinc-900 font-stat mt-0.5">
            {season.filedCount} <span className="text-[14px] text-zinc-500">/ {season.trackedCount}곳</span>
          </div>
          <div className="mt-2 h-3 rounded-full border-2 border-arcade-ink bg-white overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={season.trackedCount} aria-valuenow={season.filedCount} aria-label="공시 제출 기관 수">
            <div className="h-full bg-[#15803D]" style={{ width: `${pctFiled}%` }} />
          </div>
        </div>
        <div className="arcade-card px-4 py-3.5">
          <div className="text-[11.5px] font-bold text-zinc-500">제출 마감 (미국)</div>
          <div className="text-[18px] font-black text-zinc-900 mt-0.5">{dateKr(season.deadline)}</div>
          <div className="text-[11.5px] font-bold text-zinc-600">{dDayLabel(season.daysLeft)}</div>
        </div>
        <div className="arcade-card px-4 py-3.5">
          <div className="text-[11.5px] font-bold text-zinc-500">가장 최근 공시</div>
          <div className="text-[18px] font-black text-zinc-900 mt-0.5">{season.lastFilingDate ? dateKr(season.lastFilingDate) : '-'}</div>
          <div className="text-[11.5px] font-bold text-zinc-600">{season.dailySync ? '시즌 중 매일 아침 반영' : '매주 월요일 아침 반영'}</div>
        </div>
      </div>

      <p className="text-[12.5px] text-zinc-600 font-semibold -mt-2" data-testid="season-basis">
        {season.rankLabel}(분기 말 {season.rankPeriod} 보유 기준) 공시를 낸 구루 {season.rankGuruCount}곳의 매매를 셌어요. 국민연금 같은 기관과 수천 종목을 담는 초대형 퀀트는 뺐어요.
        {season.rankIsPrevious && ' 이번 분기 공시가 아직 없어 지난 분기 순위를 보여 줘요.'}
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <MoversCard title="가장 많이 산 종목 TOP10" subtitle="신규 매수 + 비중 확대한 구루 수" items={season.topBuys} side="buy" gurusById={data.gurusById} emptyText="아직 집계할 매수가 없어요." />
        <MoversCard title="가장 많이 판 종목 TOP10" subtitle="전량 매도 + 비중 축소한 구루 수" items={season.topSells} side="sell" gurusById={data.gurusById} emptyText="아직 집계할 매도가 없어요." />
      </div>

      <FilingTracker season={season} />

      <section className="arcade-card p-5 text-[12.5px] text-zinc-600 leading-relaxed space-y-1.5" data-testid="season-notice">
        <p>
          <b className="text-zinc-800">13F는 실시간 매매가 아니에요.</b> 분기 마지막 날 보유 종목을 분기가 끝난 뒤 최대 45일 안에 SEC에 내는 자료라, 지금은 이미 팔았거나 더 샀을 수 있어요. 미국 상장 주식의 롱 포지션만 담기고 공매도·현금·해외 주식은 빠져요.
        </p>
        <p>순위는 공시에 적힌 보유 주식 수를 직전 분기와 비교해 센 숫자예요. 정보 제공 목적이며 특정 종목의 매매를 권유하지 않아요.</p>
        <p>
          <a href="/guide" className="font-bold underline text-zinc-800">
            13F 공시 보는 법
          </a>{' '}
          ·{' '}
          <button onClick={() => navigate('consensus')} className="font-bold underline text-zinc-800">
            전체 컨센서스 보기
          </button>
        </p>
      </section>

      <AlertSignup sourcePage="home" />
    </div>
  );
}

export default SeasonView;
