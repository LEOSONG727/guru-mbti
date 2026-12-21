// ─────────────────────────────────────────────────────────────
// v19 /seohak — 서학개미 vs 월가 구루
// 계산·문구는 src/lib/seohak.js (빌드 때 만드는 검색용 HTML 과 같은 함수)
// ─────────────────────────────────────────────────────────────
import React, { useMemo, useState } from 'react';
import { Icon, TickerBox } from './ui.jsx';
import { buildShareUrl, copyShareText, openXShare, shareNative } from '../lib/share.js';
import { pctText } from '../lib/numberFormat.js';
import { SEOHAK_FAQ, SEOHAK_ORIGIN, buildSeohak, dotDateKr, rankText, stockLabel } from '../lib/seohak.js';

const TONE = {
  many: 'bg-[#DCFCE7] text-[#166534] border-[#166534]',
  some: 'bg-[#FEF9C3] text-[#854D0E] border-[#854D0E]',
  none: 'bg-zinc-100 text-zinc-600 border-zinc-400',
};

function XGlyph({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function Card({ id, stage, title, sub, children }) {
  return (
    <section id={id} className="arcade-card overflow-hidden" aria-labelledby={`${id}-h`}>
      <header className="px-5 py-4 border-b border-zinc-100 space-y-1">
        <div className="flex items-center gap-2 flex-wrap">
          {stage && <span className="font-arcade text-[10.5px] px-2 py-0.5 rounded border-2 border-arcade-ink bg-arcade-gold text-zinc-900">{stage}</span>}
          <h2 id={`${id}-h`} className="text-[16px] md:text-[18px] font-black text-zinc-900 break-keep">{title}</h2>
        </div>
        {sub && <div className="text-[12px] text-zinc-500 break-keep">{sub}</div>}
      </header>
      {children}
    </section>
  );
}

function SourceLine({ list }) {
  return (
    <p className="px-5 py-3 text-[11.5px] text-zinc-500 leading-relaxed break-keep border-t border-zinc-100" data-testid={`seohak-source-${list.id}`}>
      출처: {list.source.outlet} {dotDateKr(list.source.publishedAt)} 보도 (
      <a href={list.source.url} target="_blank" rel="noopener noreferrer nofollow" className="underline hover:text-zinc-800">
        기사 원문 ↗
      </a>
      ), {SEOHAK_ORIGIN} 집계 인용 · {list.asOfLabel}. {list.note} 금액은 싣지 않았어요.
    </p>
  );
}

function SeohakRow({ row, quarterLabel }) {
  const { item, side, verdict } = row;
  const names = side.holders.slice(0, 3).map((h) => h.guru.nameKr || h.guru.id);
  const ticker = side.ticker;
  return (
    <li className="px-4 md:px-5 py-3 border-b border-dashed border-zinc-300 last:border-0" data-testid="seohak-row">
      <div className="flex items-center gap-2.5">
        <span className="w-12 shrink-0 text-[12px] font-black text-zinc-500 font-stat">{rankText(item.rank)}</span>
        <TickerBox ticker={ticker} size={32} />
        {side.holderCount > 0 ? (
          <a href={`/stock/${ticker}`} className="min-w-0 flex-1 hover:underline">
            <span className="block text-[14px] font-extrabold text-zinc-900 truncate">{item.name}</span>
            <span className="block text-[11px] font-bold text-zinc-500">{item.tickers.join(' · ')}</span>
          </a>
        ) : (
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-extrabold text-zinc-900 truncate">{item.name}</span>
            <span className="block text-[11px] font-bold text-zinc-500">{item.tickers.join(' · ')}</span>
          </span>
        )}
        {verdict && (
          <span className={`shrink-0 text-[11.5px] font-black px-2 py-0.5 rounded border-2 ${TONE[verdict.tone]}`} data-testid="seohak-verdict">
            {verdict.label}
          </span>
        )}
      </div>
      {verdict ? (
        <p className="mt-1.5 pl-[3.75rem] text-[12.5px] text-zinc-700 leading-relaxed break-keep">
          {verdict.text}
          {names.length > 0 && (
            <>
              {' '}
              비중 높은 순: {names.join(', ')}
              {side.holders.length > 3 ? ` 외 ${side.holders.length - 3}곳` : ''} (가장 큰 비중 {pctText(side.topWeight, 2)}, {quarterLabel} 13F).
            </>
          )}
        </p>
      ) : (
        <p className="mt-1.5 pl-[3.75rem] text-[12.5px] text-zinc-500">구루 보유 데이터를 불러오는 중이에요.</p>
      )}
    </li>
  );
}

export function SeohakView({ data }) {
  const [copied, setCopied] = useState(false);
  const s = useMemo(() => buildSeohak(data), [data]);
  const custody = s.lists[0];
  const tsla = custody.rows.find((r) => r.item.tickers.includes('TSLA'));

  const shareText = s.ready && tsla
    ? `서학개미 보관액 1위 테슬라, 월가 구루 ${s.guruCount}곳 중 ${tsla.side.holderCount}곳만 보유. 서학개미 vs 구루 한눈에 보기 #서학개미 #13F #미국주식`
    : '서학개미가 많이 가진 미국주식, 월가 구루도 들고 있을까? #서학개미 #13F #미국주식';

  const flash = () => {
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };
  async function handleShareNative() {
    const url = buildShareUrl('/seohak', { source: 'native', campaign: 'seohak_vs_guru', content: 'header' });
    const ok = await shareNative({ title: '서학개미 vs 월가 구루 | 13F ARCADE', text: shareText, url });
    if (!ok && (await copyShareText(`${shareText}\n${url}`))) flash();
  }
  function handleShareX() {
    openXShare({ text: shareText, url: buildShareUrl('/seohak', { source: 'x', campaign: 'seohak_vs_guru', content: 'header' }) });
  }
  async function handleCopyLink() {
    if (await copyShareText(buildShareUrl('/seohak', { source: 'copy_link', campaign: 'seohak_vs_guru', content: 'header' }))) flash();
  }

  return (
    <article className="w-full max-w-[980px] mx-auto px-4 py-8 md:py-12 space-y-6" data-testid="seohak">
      <header className="arcade-card overflow-hidden">
        <div className="bg-arcade-ink text-white px-5 py-2.5 flex items-center justify-between gap-3">
          <span className="font-arcade text-[11px] text-arcade-gold">서학개미 VS 구루</span>
          <span className="font-arcade text-[10px] text-zinc-300">13F ARCADE</span>
        </div>
        <div className="p-5 md:p-7 space-y-3">
          <h1 className="text-[24px] md:text-[32px] font-black text-zinc-900 leading-tight break-keep">🐜 서학개미 vs 🧙 월가 구루</h1>
          <p className="text-[14px] md:text-[15px] text-zinc-700 leading-relaxed break-keep">
            한국 개인투자자가 많이 가진·많이 산 미국주식을 월가 구루들의 최신 13F 보유와 나란히 놓았어요. 같은 종목을 구루도 들고 있는지, 구루는 많이 담았는데 서학개미 순위엔 없는 종목은 무엇인지 볼 수 있어요.
          </p>
          <p className="text-[12.5px] leading-relaxed rounded-lg border-2 border-arcade-ink bg-[#FFF7E0] px-3 py-2 text-zinc-800 break-keep" role="note">
            <b>기준일이 서로 달라요.</b> 서학개미 순위는 언론 보도 날짜 기준이고, 구루 보유는 {s.quarterLabel || '최근 분기'} 말 기준 SEC 13F(분기 종료 후 최대 45일 뒤 공개)예요. 같은 날의 모습이 아니며, 투자 권유가 아닌 정보입니다.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1" data-testid="seohak-share-bar">
            <button type="button" onClick={handleShareNative} className="arcade-btn h-9 px-3 bg-arcade-gold text-zinc-900 text-[12.5px]">
              <Icon name="share-2" size={14} /> 공유하기
            </button>
            <button type="button" onClick={handleShareX} className="arcade-btn h-9 px-3 bg-arcade-ink text-white text-[12.5px]">
              <XGlyph /> X 공유
            </button>
            <button type="button" onClick={handleCopyLink} className={`arcade-btn h-9 px-3 text-[12.5px] ${copied ? 'bg-arcade-green text-white' : 'bg-white text-zinc-800'}`}>
              <Icon name={copied ? 'check' : 'share-2'} size={14} /> {copied ? '복사됨!' : '링크 복사'}
            </button>
          </div>
        </div>
      </header>

      {s.lists.map((list) => (
        <Card key={list.id} id={`seohak-${list.id}`} stage={list.stage} title={list.title} sub={`${list.measure} · ${list.asOfLabel}`}>
          <ol>
            {list.rows.map((row) => (
              <SeohakRow key={row.item.tickers.join('-')} row={row} quarterLabel={s.quarterLabel} />
            ))}
          </ol>
          <SourceLine list={list} />
        </Card>
      ))}

      {s.guruOnly.length > 0 && (
        <Card
          id="seohak-guru-only"
          stage="GURU PICK"
          title="구루는 많이 담았는데 서학개미 순위엔 없는 종목"
          sub={`구루 ${s.guruCount}곳의 ${s.quarterLabel} 13F에서 보유 구루가 많은 순서예요. 위 서학개미 목록에 나온 종목은 뺐어요.`}
        >
          <ol>
            {s.guruOnly.map((st, i) => (
              <li key={st.ticker} className="border-b border-dashed border-zinc-300 last:border-0">
                <a href={`/stock/${st.ticker}`} className="flex items-center gap-2.5 px-4 md:px-5 py-2.5 hover:bg-arcade-paper" data-testid="seohak-guru-only-row">
                  <span className="w-6 text-[12px] font-black text-zinc-400 font-stat text-right">{i + 1}</span>
                  <TickerBox ticker={st.ticker} size={32} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13.5px] font-extrabold text-zinc-900 truncate">{stockLabel(st)}</span>
                    <span className="block text-[11px] font-bold text-zinc-500">{st.ticker}</span>
                  </span>
                  <span className="shrink-0 text-[12.5px] font-black font-stat text-zinc-800">{st.holderCount}곳 보유</span>
                </a>
              </li>
            ))}
          </ol>
        </Card>
      )}

      <p className="text-center flex flex-wrap justify-center gap-2">
        <a href="/korea-funds" className="arcade-btn inline-flex h-11 px-4 items-center text-[13px] bg-white text-zinc-900">
          국민연금·KIC는 어떤 미국주식을 들고 있을까 →
        </a>
        <a href="/match" className="arcade-btn inline-flex h-11 px-4 items-center text-[13px] bg-white text-zinc-900">
          내 종목으로 닮은 구루 찾기 →
        </a>
      </p>

      <Card id="faq" stage="FAQ" title="자주 묻는 질문">
        <div className="divide-y divide-zinc-100">
          {SEOHAK_FAQ.map(([q, a]) => (
            <details key={q} className="px-5 py-3 group">
              <summary className="cursor-pointer text-[14px] font-extrabold text-zinc-900 break-keep">{q}</summary>
              <p className="mt-2 text-[13.5px] leading-relaxed text-zinc-700 break-keep">{a}</p>
            </details>
          ))}
        </div>
      </Card>

      <p className="text-[11.5px] text-zinc-500 text-center break-keep">
        데이터 출처: 서학개미 순위는 {SEOHAK_ORIGIN} 수치를 인용한 언론 보도, 구루 보유는 미국 SEC EDGAR 13F-HR 공시. 정보 제공 목적이며 투자 조언이 아닙니다.
      </p>
    </article>
  );
}

export default SeohakView;
