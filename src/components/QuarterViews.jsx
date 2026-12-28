// ─────────────────────────────────────────────────────────────
// v27 분기 기록실 화면
//   /guru/<id>/2026q2 · /quarters · /quarters/2026q2
//   숫자와 문장은 src/lib/quarters.js (빌드 때 만드는 검색용 HTML 과 같은 함수)
// ─────────────────────────────────────────────────────────────
import React, { useEffect } from 'react';
import { PortraitFrame } from './Portrait.jsx';
import { ActivityBadge, Icon, TickerBox } from './ui.jsx';
import { LoadingBlock, PageHeader } from './SharedViews.jsx';
import { AlertSignup } from './AlertSignup.jsx';
import { ShareChip } from './ShareBar.jsx';
import { useGuruArchive, useQuarterIndex } from '../lib/historySource.js';
import { applyDocumentMeta } from '../lib/useDocumentMeta.js';
import { navigate } from '../lib/router.js';
import { KIND_OF_CODE } from '../lib/corporateEvents.js';
import { formatUsdKr, isUnmappedCusip } from '../lib/krFormat.js';
import { fmtWeight, guruPath, searchName, stockPath } from '../lib/seo.js';
import {
  ARCHIVE_GURUS,
  OPTION_LABEL,
  guruQuarterMeta,
  guruQuarterPath,
  guruQuarterSentences,
  guruQuarterView,
  isArchiveGuru,
  mainPeriod,
  marketQuarterMeta,
  marketQuarterPath,
  marketQuarterSentences,
  marketQuarterView,
  pastPeriods,
  periodLabel,
  slugToPeriod,
  tickerLabel,
  weightText,
} from '../lib/quarters.js';

const WRAP = 'w-full max-w-[960px] mx-auto px-4 py-6 md:py-8 space-y-5';

function useMeta(meta) {
  const key = meta ? `${meta.title}|${meta.path}|${meta.index}` : '';
  useEffect(() => {
    if (meta) applyDocumentMeta(meta);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

function Card({ title, note, children, testId }) {
  return (
    <section className="arcade-card overflow-hidden" data-testid={testId}>
      <header className="arcade-subbar !block space-y-0.5">
        <h2 className="text-[15.5px] font-black text-zinc-900 break-keep">{title}</h2>
        {note && <p className="text-[12px] font-medium text-zinc-600 break-keep">{note}</p>}
      </header>
      {children}
    </section>
  );
}

const rowCls = 'flex items-center gap-3 px-4 md:px-5 py-2.5 border-b border-dashed border-zinc-300 last:border-0';

/** 종목 한 줄 (종목 페이지가 있을 만한 티커만 링크) */
function StockRow({ rank, ticker, companyName, right }) {
  const cusip = isUnmappedCusip(ticker);
  const inner = (
    <>
      {rank != null && <span className="w-6 shrink-0 text-right text-[12.5px] font-black text-zinc-500 font-stat">{rank}</span>}
      <TickerBox ticker={cusip ? 'N/A' : ticker} size={34} />
      <span className="flex-1 min-w-0">
        <span className="block text-[14px] font-extrabold text-zinc-900 truncate">{tickerLabel(ticker, companyName, { short: true })}</span>
        {!cusip && <span className="block text-[11.5px] text-zinc-500 truncate">{ticker} · {companyName}</span>}
      </span>
      {right}
    </>
  );
  return cusip ? <div className={rowCls}>{inner}</div> : <a href={stockPath(ticker)} className={`${rowCls} hover:bg-arcade-cream`}>{inner}</a>;
}

function PrevNext({ prev, next, hrefOf }) {
  if (!prev && !next) return null;
  const cls = 'arcade-btn h-10 px-3.5 bg-white text-zinc-800 text-[13px]';
  return (
    <nav className="flex items-center justify-between gap-3" aria-label="다른 분기">
      {prev ? (
        <a href={hrefOf(prev)} className={cls}>
          <Icon name="chevron-left" size={14} /> {periodLabel(prev)}
        </a>
      ) : <span />}
      {next && (
        <a href={hrefOf(next)} className={cls}>
          {periodLabel(next)} <Icon name="arrow-right" size={14} />
        </a>
      )}
    </nav>
  );
}

function NotFound({ title, children }) {
  useMeta(guruQuarterMeta({ id: 'x' }, null));
  return (
    <div className={WRAP}>
      <section className="arcade-card p-8 text-center space-y-3">
        <h1 className="text-[20px] font-black text-zinc-900 break-keep">{title}</h1>
        {children}
      </section>
    </div>
  );
}

function GuruQuarterBody({ guru, view: v }) {
  useMeta(guruQuarterMeta(guru, v));
  const name = searchName(guru);
  const [lead, ...rest] = guruQuarterSentences(v, guru);
  const moves = [
    ['새로 산 종목', v.bought, v.counts?.new, (h) => weightText(h.weight)],
    ['크게 늘린 종목', v.added, v.counts?.add, (h) => `주식 수 +${fmtWeight(h.pct)}`],
    ['크게 줄인 종목', v.cut, v.counts?.reduce, (h) => `주식 수 -${fmtWeight(h.pct)}`],
    ['모두 판 종목', v.sold, v.counts?.sold, () => '전량 매도'],
    ['인수·합병으로 사라진 종목', v.merged, v.counts?.merged, () => '매도 아님'],
  ].filter(([, list]) => list.length);
  return (
    <div className={WRAP}>
      <a href={guruPath(guru.id)} className="inline-flex items-center gap-1 text-[13px] font-bold text-zinc-600 hover:text-zinc-900">
        <Icon name="chevron-left" size={14} /> {name} 최신 포트폴리오
      </a>
      <section className="arcade-card p-5 md:p-6 space-y-4">
        <div className="flex items-start gap-4">
          <PortraitFrame guru={guru} size={72} />
          <div className="min-w-0 space-y-1">
            <h1 className="text-[22px] md:text-[28px] font-black text-zinc-900 leading-tight break-keep">
              {name} {v.label} 포트폴리오
            </h1>
            <p className="text-[13px] font-semibold text-zinc-600 break-keep">
              {v.count.toLocaleString('en-US')}종목 · {formatUsdKr(v.total)}
              {v.filed && <> · <span className="whitespace-nowrap">SEC 제출 {v.filed}</span></>}
              {v.options > 0 && ` · 옵션 ${v.options}건 별도`}
            </p>
          </div>
        </div>
        <div className="space-y-2 text-[14.5px] leading-relaxed text-zinc-800 break-keep">
          <p>{lead}</p>
          {rest.map((s) => <p key={s}>{s}</p>)}
          {!v.counts && <p className="text-[13px] text-zinc-600">기록이 시작된 분기라 직전 분기와 비교한 매매는 알 수 없습니다.</p>}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <ShareChip title={`${name} ${v.label} 포트폴리오`} text={`${name} ${v.label} 포트폴리오, 그 뒤 어떻게 됐을까?`} path={guruQuarterPath(guru.id, v.period)} campaign="quarter_share" />
          {v.url && (
            <a href={v.url} target="_blank" rel="noopener noreferrer" className="inline-block text-[12.5px] font-bold text-zinc-600 underline underline-offset-2 hover:text-zinc-900">
              SEC 공시 원문 보기
            </a>
          )}
        </div>
      </section>

      <Card title={`${v.label} 보유 종목 ${v.count > v.rows.length ? `상위 ${v.rows.length}개` : `${v.rows.length}개`}`} note="평가액이 큰 순서입니다. 오른쪽은 직전 분기와 비교한 변화입니다." testId="quarter-holdings">
        {v.rows.map((h, i) => (
          <StockRow
            key={h.ticker}
            rank={i + 1}
            {...h}
            right={
              <span className="shrink-0 text-right space-y-0.5">
                <span className="block text-[14px] font-black font-stat text-zinc-900">{weightText(h.weight)}</span>
                {h.code && <ActivityBadge kind={KIND_OF_CODE[h.code] || 'hold'} pct={h.pct} />}
              </span>
            }
          />
        ))}
      </Card>

      {v.opts.length > 0 && (
        <Card title={`옵션 ${v.options}건`} note="옵션 금액은 기초자산의 명목가치라 위 현물 금액과 더할 수 없습니다." testId="quarter-options">
          {v.opts.map((h) => (
            <StockRow
              key={`${h.ticker}-${h.type}`}
              {...h}
              right={
                <span className="shrink-0 text-right text-[12.5px] font-bold font-stat text-zinc-700">
                  <span className="block">{OPTION_LABEL[h.type] || '옵션'}</span>
                  <span className="block text-zinc-900">{formatUsdKr(h.valueUsd)}</span>
                </span>
              }
            />
          ))}
        </Card>
      )}

      {moves.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
          {moves.map(([title, list, total, right]) => (
            <Card key={title} title={`${title} ${total}개`} note={total > Math.min(list.length, 8) ? `큰 순서로 ${Math.min(list.length, 8)}개` : null}>
              {list.slice(0, 8).map((h) => (
                <StockRow key={h.ticker} {...h} right={<span className="shrink-0 text-[12.5px] font-bold font-stat text-zinc-700">{right(h)}</span>} />
              ))}
            </Card>
          ))}
        </div>
      )}

      {v.later.length > 0 && (
        <Card title="그 뒤 어떻게 됐나" note={`당시 상위 ${v.later.length}종목의 비중을 ${periodLabel(v.currentPeriod)} 공시와 비교했습니다.`} testId="quarter-later">
          {v.later.map((h) => (
            <StockRow
              key={h.ticker}
              {...h}
              right={
                <span className="shrink-0 text-right text-[13.5px] font-black font-stat text-zinc-900">
                  {weightText(h.weight)} → {h.nowWeight > 0 ? weightText(h.nowWeight) : '없음'}
                </span>
              }
            />
          ))}
        </Card>
      )}

      <PrevNext prev={v.prev} next={v.next} hrefOf={(p) => guruQuarterPath(guru.id, p)} />
      <p className="text-center">
        <a href="/quarters" className="text-[13px] font-bold text-zinc-600 underline underline-offset-2 hover:text-zinc-900">다른 거장의 지난 분기 보기</a>
      </p>
      <AlertSignup sourcePage="guru" guruId={guru.id} guruName={guru.nameKr || guru.nameEn} />
    </div>
  );
}

export function GuruQuarterView({ data, guruId, slug }) {
  const { status, value } = useGuruArchive(guruId);
  const period = slugToPeriod(slug);
  const guru = data.status === 'ready' ? data.gurusById[guruId] : null;
  // 최신 분기의 대표 주소는 구루 화면이다. 대문자 주소도 하나로 모은다
  const latest = Boolean(guru?.periodOfReport && period === guru.periodOfReport);
  useEffect(() => {
    if (latest) navigate('guru', [guruId], null, { replace: true });
    else if (period && slug !== slug.toLowerCase()) navigate('guru', [guruId, slug.toLowerCase()], null, { replace: true });
  }, [latest, guruId, period, slug]);
  if (data.status !== 'ready' || latest || (isArchiveGuru(guruId) && status === 'loading')) return <LoadingBlock label="지난 분기 기록을 불러오는 중…" />;
  const view = guru && value ? guruQuarterView(value, period, { guru, current: data.holdingsByGuru[guruId] }) : null;
  if (!view || (guru.periodOfReport && period > guru.periodOfReport)) {
    return (
      <NotFound title="이 분기의 기록이 없어요">
        <p className="text-[13.5px] text-zinc-600 break-keep">거장 {ARCHIVE_GURUS.length}곳의 지난 분기만 남기고 있습니다.</p>
        <p className="flex flex-wrap justify-center gap-2">
          {guru && <a href={guruPath(guruId)} className="arcade-btn h-10 px-4 bg-white text-zinc-900 text-[13px]">{searchName(guru)} 최신 포트폴리오</a>}
          <a href="/quarters" className="arcade-btn h-10 px-4 bg-arcade-gold text-zinc-900 text-[13px]">분기 기록실</a>
        </p>
      </NotFound>
    );
  }
  return <GuruQuarterBody guru={guru} view={view} />;
}

function QuarterGuruTable({ gurus, period, data }) {
  return (
    <Card title={`거장 ${gurus.length}곳의 ${periodLabel(period)}`} note="누르면 그 분기 보유 종목을 모두 볼 수 있습니다.">
      {gurus.map((x) => {
        const g = data.gurusById[x.id];
        if (!g) return null;
        const href = period === g.periodOfReport ? guruPath(x.id) : guruQuarterPath(x.id, period);
        return (
          <a key={x.id} href={href} className={`${rowCls} hover:bg-arcade-cream`}>
            <PortraitFrame guru={g} size={38} />
            <span className="flex-1 min-w-0">
              <span className="block text-[14px] font-extrabold text-zinc-900 truncate">{searchName(g)}</span>
              <span className="block text-[12px] text-zinc-600 truncate">
                1위 {tickerLabel(x.ticker, x.companyName, { short: true })} {fmtWeight(x.weight)}
                {x.nNew != null && ` · 신규 ${x.nNew} · 전량 매도 ${x.nSold}`}
              </span>
            </span>
            <span className="shrink-0 text-right text-[12.5px] font-bold font-stat text-zinc-700">{x.count.toLocaleString('en-US')}종목</span>
          </a>
        );
      })}
    </Card>
  );
}

function MarketQuarterBody({ view: v, data }) {
  useMeta(marketQuarterMeta(v));
  const lists = [
    ['가장 많이 산 종목', v.bought, (h) => `${h.n}곳${h.m ? ` (신규 ${h.m})` : ''}`],
    ['가장 많이 판 종목', v.sold, (h) => `${h.n}곳${h.m ? ` (전량 ${h.m})` : ''}`],
    ['가장 많이 들고 있던 종목', v.held, (h) => `${h.n}곳`],
  ].filter(([, l]) => l.length);
  return (
    <div className={WRAP}>
      <a href="/quarters" className="inline-flex items-center gap-1 text-[13px] font-bold text-zinc-600 hover:text-zinc-900">
        <Icon name="chevron-left" size={14} /> 분기 기록실
      </a>
      <PageHeader title={`${v.label} 월가 거장 13F 결산`} desc={`추적하는 거장 ${v.panel}곳이 SEC에 신고한 보유 내역을 모아 셌습니다. 연기금·재단과 초대형 퀀트는 빠져 있습니다.`} />
      <div className="arcade-card p-5 md:p-6 space-y-2 text-[14.5px] leading-relaxed text-zinc-800 break-keep">
        {marketQuarterSentences(v).map((s) => <p key={s}>{s}</p>)}
        {!v.bought.length && <p className="text-[13px] text-zinc-600">기록이 시작된 분기라 직전 분기와 비교한 매매는 알 수 없습니다.</p>}
        <ShareChip title={`${v.label} 월가 거장 13F 결산`} text={`${v.label}에 월가 거장들이 가장 많이 사고판 종목`} path={marketQuarterPath(v.period)} campaign="quarter_share" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
        {lists.map(([title, list, right]) => (
          <Card key={title} title={title}>
            {list.slice(0, 10).map((h, i) => (
              <StockRow key={h.ticker} rank={i + 1} {...h} right={<span className="shrink-0 text-[13px] font-black font-stat text-zinc-900">{right(h)}</span>} />
            ))}
          </Card>
        ))}
      </div>
      {v.gurus.length > 0 && <QuarterGuruTable gurus={v.gurus} period={v.period} data={data} />}
      <PrevNext prev={v.prev} next={v.next} hrefOf={marketQuarterPath} />
    </div>
  );
}

export function QuartersView({ data, slug = null }) {
  const { status, value } = useQuarterIndex();
  const main = data.status === 'ready' ? mainPeriod(data) : null;
  const period = slug ? slugToPeriod(slug) : null;
  const latest = Boolean(period && main && period === main);
  useEffect(() => {
    if (latest) navigate('consensus', [], null, { replace: true }); // 이번 분기는 컨센서스 화면이 맡는다
    else if (period && slug !== slug.toLowerCase()) navigate('quarters', [slug.toLowerCase()], null, { replace: true });
  }, [latest, period, slug]);
  if (data.status !== 'ready' || status === 'loading' || latest) return <LoadingBlock label="분기 기록을 불러오는 중…" />;
  if (slug) {
    const view = period && main && period < main ? marketQuarterView(value, period, main) : null;
    if (!view) {
      return (
        <NotFound title="이 분기의 기록이 없어요">
          <a href="/quarters" className="arcade-btn h-10 px-4 bg-arcade-gold text-zinc-900 text-[13px]">분기 기록실</a>
        </NotFound>
      );
    }
    return <MarketQuarterBody key={period} view={view} data={data} />;
  }
  const past = pastPeriods(value, main);
  return (
    <div className={WRAP}>
      <PageHeader eyebrow="ARCHIVE" title="분기 기록실" desc="거장들의 지난 분기 포트폴리오를 그대로 남겨 둔 곳입니다. 새 분기 공시가 끝나면 한 분기씩 늘어납니다." />
      {!past.length && <p className="arcade-card p-6 text-center text-[13.5px] text-zinc-600">기록을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p>}
      {past.map((p) => {
        const v = marketQuarterView(value, p, main);
        const lead = v.bought[0] || v.held[0];
        return (
          <section key={p} className="arcade-card overflow-hidden" data-testid="quarter-block">
            <a href={marketQuarterPath(p)} className="arcade-subbar hover:bg-arcade-cream">
              <h2 className="text-[16px] font-black text-zinc-900">{v.label} 결산</h2>
              <span className="text-[12.5px] font-bold text-zinc-600 text-right truncate">
                {v.bought[0] ? '가장 많이 산' : '가장 많이 보유'} {tickerLabel(lead.ticker, lead.companyName, { short: true })} →
              </span>
            </a>
            <ul className="p-4 md:p-5 grid grid-cols-2 md:grid-cols-5 gap-2.5">
              {v.gurus.filter((x) => data.gurusById[x.id] && p < (data.gurusById[x.id].periodOfReport || '9')).map((x) => (
                <li key={x.id}>
                  <a href={guruQuarterPath(x.id, p)} className="flex items-center gap-2 p-2 rounded-lg border-2 border-arcade-ink bg-arcade-cream hover:bg-[#FEF3C7] min-w-0">
                    <PortraitFrame guru={data.gurusById[x.id]} size={32} bounce={false} />
                    <span className="min-w-0 text-[12.5px] font-bold text-zinc-900 truncate">{searchName(data.gurusById[x.id])}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <p className="text-center text-[13px] text-zinc-600">
        이번 분기는 <a href="/consensus" className="font-bold underline underline-offset-2">컨센서스</a>에서 볼 수 있습니다.
      </p>
    </div>
  );
}
