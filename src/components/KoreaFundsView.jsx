// ─────────────────────────────────────────────────────────────
// v14 /korea-funds — 국민연금·한국투자공사(KIC) 미국주식 13F 한눈에
// 계산·문구는 src/lib/koreaFunds.js (빌드 때 만드는 검색용 HTML 과 같은 함수)
// ─────────────────────────────────────────────────────────────
import React, { useMemo, useState } from 'react';
import { PortraitFrame } from './Portrait.jsx';
import { ActivityBadge, Icon, TickerBox } from './ui.jsx';
import { AdSlot } from './AdSlot.jsx';
import { formatUsdKr } from '../lib/krFormat.js';
import { navigate } from '../lib/router.js';
import { buildShareUrl, copyShareText, openXShare, shareNative } from '../lib/share.js';
import {
  KOREA_FUNDS,
  KOREA_FUNDS_TITLE,
  KOREA_FUNDS_FAQ,
  fundSummary,
  sharedHoldings,
  stockNameKr,
  displayTicker,
  dotDate,
} from '../lib/koreaFunds.js';
import { pctText } from '../lib/numberFormat.js';

const pct = (v, d = 2) => pctText(v, d);

function Card({ id, stage, title, sub, children }) {
  return (
    <section id={id} className="arcade-card overflow-hidden" aria-labelledby={`${id}-h`}>
      <header className="px-5 py-4 border-b border-zinc-100 space-y-1">
        <div className="flex items-center gap-2 flex-wrap">
          {stage && <span className="font-arcade text-[10.5px] px-2 py-0.5 rounded border-2 border-arcade-ink bg-arcade-gold text-zinc-900">{stage}</span>}
          <h2 id={`${id}-h`} className="text-[16px] md:text-[18px] font-black text-zinc-900 break-keep">{title}</h2>
        </div>
        {sub && <p className="text-[12px] text-zinc-500 break-keep">{sub}</p>}
      </header>
      {children}
    </section>
  );
}

/** 기준일·제출일 — 모든 숫자가 실시간이 아니라는 표시 */
function AsOf({ s }) {
  return (
    <span className="text-[11.5px] font-bold text-zinc-600">
      {s.quarterLabel} 말({s.period || '-'}) 기준 · SEC 제출 {dotDate(s.filingDate) || '-'}
    </span>
  );
}

function XGlyph({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function FundHeader({ fund, s }) {
  return (
    <div className="arcade-card p-4 flex gap-3.5 items-start" data-testid={`fund-card-${fund.id}`}>
      <PortraitFrame guru={{ id: fund.id, nameKr: fund.full, category: 'institution' }} size={64} />
      <div className="min-w-0 space-y-1">
        <h2 className="text-[17px] font-black text-zinc-900 break-keep">{fund.full}</h2>
        {s ? (
          <>
            <AsOf s={s} />
            <p className="text-[13px] font-bold text-zinc-800 font-stat">
              미국주식 {s.count}종목 · {formatUsdKr(s.totalUsd)}
            </p>
            <p className="text-[12px] flex flex-wrap gap-x-3">
              <a href={`/guru/${fund.id}`} className="font-extrabold text-indigo-700 hover:underline">
                전체 포트폴리오 →
              </a>
              {s.filingUrl && (
                <a href={s.filingUrl} target="_blank" rel="noopener noreferrer" className="font-bold text-zinc-500 hover:underline">
                  SEC 공시 원문 ↗
                </a>
              )}
            </p>
          </>
        ) : (
          <p className="text-[12.5px] text-zinc-600">공시 데이터를 불러오는 중이거나, 다음 주간 SEC 동기화(매주 월요일) 뒤에 표시돼요.</p>
        )}
        <p className="text-[12px] text-zinc-500 leading-relaxed break-keep">{fund.about}</p>
      </div>
    </div>
  );
}

function HoldingRow({ rank, h, stockByTicker, right }) {
  const t = displayTicker(h.ticker);
  const content = (
    <>
      {rank != null && <span className="w-6 text-[12px] font-black text-zinc-400 font-stat text-right">{rank}</span>}
      <TickerBox ticker={t || 'N/A'} size={32} />
      <span className="min-w-0 flex-1">
        <span className="block text-[13.5px] font-extrabold text-zinc-900 truncate">{stockNameKr(h, stockByTicker)}</span>
        {t && <span className="block text-[11px] font-bold text-zinc-500">{t}</span>}
      </span>
      {right}
    </>
  );
  const rowCls = 'w-full text-left flex items-center gap-2.5 px-4 md:px-5 py-2.5 border-b border-dashed border-zinc-300 last:border-0 hover:bg-arcade-paper';
  if (!t) {
    return <div className={rowCls}>{content}</div>;
  }
  return (
    <a
      href={`/stock/${t}`}
      onClick={(e) => {
        e.preventDefault();
        navigate('stock', [t]);
      }}
      className={rowCls}
    >
      {content}
    </a>
  );
}

function TopTable({ s, stockByTicker }) {
  return (
    <Card id={`top-${s.fund.id}`} stage="TOP 20" title={`${s.fund.short} 미국주식 비중 상위 ${s.top.length}`} sub={<AsOf s={s} />}>
      {s.top.map((h, i) => (
        <HoldingRow
          key={h.ticker}
          rank={i + 1}
          h={h}
          stockByTicker={stockByTicker}
          right={
            <span className="flex items-center gap-2 shrink-0">
              <span className="hidden sm:inline text-[12px] font-bold text-zinc-500 font-stat">{formatUsdKr(h.valueUsd)}</span>
              <span className="text-[13px] font-black font-stat w-14 text-right">{pct(h.weight)}</span>
              <ActivityBadge kind={h.kind} pct={h.pct} />
            </span>
          }
        />
      ))}
    </Card>
  );
}

function MovesCard({ s, stockByTicker }) {
  const groups = [
    ['신규 매수', s.newBuys, 'new'],
    ['비중 확대', s.adds, 'add'],
    ['전량 매도', s.exits, 'sell'],
  ];
  return (
    <Card
      id={`moves-${s.fund.id}`}
      stage="MOVES"
      title={`${s.fund.short} 직전 분기 대비 변화`}
      sub={<>직전 분기 말과 {s.quarterLabel} 말 보유를 비교했어요. 분기 중간의 매매는 13F에 나오지 않아요.</>}
    >
      <div className="grid md:grid-cols-3 gap-0 md:divide-x divide-zinc-100">
        {groups.map(([label, rows, kind]) => (
          <div key={kind} className="py-2">
            <h3 className="px-4 md:px-5 pt-1 pb-1.5 text-[13px] font-black text-zinc-800 flex items-center gap-2">
              <ActivityBadge kind={kind} /> {label} {rows.length ? `${rows.length}` : ''}
            </h3>
            {rows.length ? (
              rows.map((h) => (
                <HoldingRow
                  key={h.ticker}
                  h={h}
                  stockByTicker={stockByTicker}
                  right={<span className="text-[12px] font-bold text-zinc-500 font-stat shrink-0">{formatUsdKr(kind === 'sell' ? h.prevValueUsd : h.valueUsd)}</span>}
                />
              ))
            ) : (
              <p className="px-5 py-3 text-[12.5px] text-zinc-500">해당 종목이 없어요.</p>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}

export function KoreaFundsView({ data }) {
  const [copied, setCopied] = useState(false);
  const ready = data?.status === 'ready';
  const sums = useMemo(() => KOREA_FUNDS.map((f) => [f, ready ? fundSummary(data, f) : null]), [data, ready]);
  const shared = useMemo(() => (ready ? sharedHoldings(data) : []), [data, ready]);
  const stockByTicker = useMemo(() => new Map((ready ? data.stocks || [] : []).map((x) => [x.ticker, x])), [data, ready]);
  const present = sums.filter(([, s]) => s);

  const shareText = `${KOREA_FUNDS_TITLE} — 국민연금·한국투자공사(KIC) 최신 13F 미국주식 보유 내역 한눈에 보기 #국민연금 #13F #미국주식`;

  async function handleShareNative() {
    const url = buildShareUrl('/korea-funds', { source: 'native', campaign: 'korea_funds', content: 'header' });
    const ok = await shareNative({ title: `${KOREA_FUNDS_TITLE} | 13F ARCADE`, text: shareText, url });
    if (!ok) {
      const didCopy = await copyShareText(`${shareText}\n${url}`);
      if (didCopy) {
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      }
    }
  }

  function handleShareX() {
    const url = buildShareUrl('/korea-funds', { source: 'x', campaign: 'korea_funds', content: 'header' });
    openXShare({ text: shareText, url });
  }

  async function handleCopyLink() {
    const url = buildShareUrl('/korea-funds', { source: 'copy_link', campaign: 'korea_funds', content: 'header' });
    const ok = await copyShareText(url);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  }

  return (
    <article className="w-full max-w-[980px] mx-auto px-4 py-8 md:py-12 space-y-6" data-testid="korea-funds">
      <header className="arcade-card overflow-hidden">
        <div className="bg-arcade-ink text-white px-5 py-2.5 flex items-center justify-between gap-3">
          <span className="font-arcade text-[11px] text-arcade-gold">KOREA FUNDS</span>
          <span className="font-arcade text-[10px] text-zinc-300">13F ARCADE</span>
        </div>
        <div className="p-5 md:p-7 space-y-3">
          <h1 className="text-[24px] md:text-[32px] font-black text-zinc-900 leading-tight break-keep">🇰🇷 {KOREA_FUNDS_TITLE}</h1>
          <p className="text-[14px] md:text-[15px] text-zinc-700 leading-relaxed break-keep">
            국민연금과 한국투자공사가 미국 SEC에 직접 낸 13F 공시를 한국어로 정리했어요. 어떤 미국 주식을 얼마나 들고 있는지, 직전 분기보다 무엇을 새로 담고 덜어냈는지 볼 수 있어요.
          </p>
          <p className="text-[12.5px] leading-relaxed rounded-lg border-2 border-arcade-ink bg-[#FFF7E0] px-3 py-2 text-zinc-800 break-keep" role="note">
            <b>실시간 매매가 아니에요.</b> 13F는 분기 마지막 날 보유 내역을 분기가 끝나고 최대 45일 뒤에 공개하는 자료라, 아래 숫자는 모두 표시된 기준일 시점의 모습이에요. 투자 권유가 아닌 공시 정보입니다.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1" data-testid="korea-funds-share-bar">
            <button type="button" onClick={handleShareNative} className="arcade-btn h-9 px-3 bg-arcade-gold text-zinc-900 text-[12.5px]">
              <Icon name="share-2" size={14} /> 공유하기
            </button>
            <button type="button" onClick={handleShareX} className="arcade-btn h-9 px-3 bg-arcade-ink text-white text-[12.5px]">
              <XGlyph /> X 공유
            </button>
            <button
              type="button"
              onClick={handleCopyLink}
              className={`arcade-btn h-9 px-3 text-[12.5px] ${copied ? 'bg-arcade-green text-white' : 'bg-white text-zinc-800'}`}
            >
              <Icon name={copied ? 'check' : 'share-2'} size={14} /> {copied ? '복사됨!' : '링크 복사'}
            </button>
          </div>
        </div>
      </header>

      <div className="grid md:grid-cols-2 gap-4">
        {sums.map(([f, s]) => (
          <FundHeader key={f.id} fund={f} s={s} />
        ))}
      </div>

      {present.map(([f, s]) => (
        <TopTable key={`t-${f.id}`} s={s} stockByTicker={stockByTicker} />
      ))}

      {shared.length > 0 && (
        <Card id="shared" stage="BOTH" title="국민연금과 한국투자공사가 함께 담은 종목" sub="두 기관의 각자 최신 13F에서 모두 보유한 종목을 두 비중의 합 순으로 보여 줘요.">
          {shared.map((r, i) => (
            <HoldingRow
              key={r.ticker}
              rank={i + 1}
              h={r}
              stockByTicker={stockByTicker}
              right={
                <span className="flex flex-col items-end shrink-0 text-[11.5px] font-bold font-stat text-zinc-700">
                  <span>국민연금 {pct(r.byFund.nps.weight)}</span>
                  <span>KIC {pct(r.byFund.kic.weight)}</span>
                </span>
              }
            />
          ))}
        </Card>
      )}

      {present.map(([f, s]) => (
        <MovesCard key={`m-${f.id}`} s={s} stockByTicker={stockByTicker} />
      ))}

      {data?.npsId && (
        <p className="text-center">
          <a href="/consensus?nps=overlap" className="arcade-btn inline-flex h-11 px-4 items-center text-[13px] bg-white text-zinc-900">
            국민연금 vs 월가 구루, 같은 종목을 어떻게 움직였을까 →
          </a>
        </p>
      )}

      <div className="my-6">
        <AdSlot placement="korea-funds" pageKey="korea-funds" />
      </div>

      <Card id="faq" stage="FAQ" title="자주 묻는 질문">
        <div className="divide-y divide-zinc-100">
          {KOREA_FUNDS_FAQ.map(([q, a]) => (
            <details key={q} className="px-5 py-3 group">
              <summary className="cursor-pointer text-[14px] font-extrabold text-zinc-900 break-keep">{q}</summary>
              <p className="mt-2 text-[13.5px] leading-relaxed text-zinc-700 break-keep">{a}</p>
            </details>
          ))}
        </div>
      </Card>

      <p className="text-[11.5px] text-zinc-500 text-center break-keep">데이터 출처: 미국 SEC EDGAR 공식 13F-HR 공시. 정보 제공 목적이며 투자 조언이 아닙니다.</p>
    </article>
  );
}
