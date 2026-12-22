// ─────────────────────────────────────────────────────────────
// v16 구루 VS 구루 아케이드 대결 (/vs · /vs/:pair)
// ─────────────────────────────────────────────────────────────
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityBadge, Icon, MbtiBadge, SectorBadge, TickerBox } from './ui.jsx';
import { PortraitFrame } from './Portrait.jsx';
import { LoadingBlock } from './SharedViews.jsx';
import { AdSlot } from './AdSlot.jsx';
import { POPULAR_MATCHUPS, buildVsSlug, compareGurus, parseVsPair } from '../lib/guruVs.js';
import { guruClassTitle, guruFamily } from '../lib/guruFamily.js';
import { formatUsdKr } from '../lib/krFormat.js';
import { quarterLabelKr, periodQuarter } from '../lib/consensus.js';
import { navigate } from '../lib/router.js';
import { buildShareUrl, copyShareText, openXShare, shareNative } from '../lib/share.js';
import { pctText as pct } from '../lib/numberFormat.js';

const guruLabel = (g) => g?.nameKr || g?.nameEn || g?.id || '';
const stockLabel = (item) => item?.nameKr || item?.companyName || item?.ticker || '';

function XGlyph({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function resolvePair(pairSlug, gurus, gurusById) {
  const parsed = parseVsPair(pairSlug);
  if (parsed && gurusById?.[parsed.a] && gurusById?.[parsed.b]) return { ...parsed, fallback: false };
  const pop = POPULAR_MATCHUPS.find((m) => gurusById?.[m.a] && gurusById?.[m.b]);
  if (pop) return { a: pop.a, b: pop.b, fallback: Boolean(pairSlug) };
  if ((gurus || []).length >= 2) return { a: gurus[0].id, b: gurus[1].id, fallback: Boolean(pairSlug) };
  if ((gurus || []).length === 1) return { a: gurus[0].id, b: gurus[0].id, fallback: Boolean(pairSlug) };
  return null;
}

const guruPeriod = (g) => quarterLabelKr(periodQuarter(g.periodOfReport) || g.quarter);

function FighterCard({ side, guru, otherId, gurus, onSelect, stats }) {
  const isP1 = side === 'P1';
  const fam = guruFamily(guru);
  const qLabel = quarterLabelKr(periodQuarter(guru.periodOfReport) || guru.quarter);
  return (
    <div className="arcade-inset p-4 space-y-3 bg-white">
      <div className="flex items-center justify-between gap-2">
        <span className={`font-arcade text-[10px] px-2 py-0.5 rounded border border-arcade-ink ${isP1 ? 'bg-arcade-rose text-white' : 'bg-arcade-sky text-white'}`}>
          {isP1 ? 'PLAYER 1' : 'PLAYER 2'}
        </span>
        <span className="font-stat text-[11px] font-bold text-zinc-600">{qLabel} 13F</span>
      </div>

      <div className="flex items-center gap-3.5">
        <PortraitFrame guru={guru} size={76} bounce={false} />
        <div className="min-w-0 flex-1 space-y-1">
          <a href={`/guru/${guru.id}`} className="block text-[18px] md:text-[20px] font-black text-zinc-900 hover:underline truncate break-keep">
            {guruLabel(guru)}
          </a>
          <p className="text-[12px] font-semibold text-zinc-600 truncate">{guru.firmName}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {guru.category !== 'institution' && guru.mbtiType && <MbtiBadge code={guru.mbtiType} />}
            <span className="text-[10.5px] font-extrabold px-2 py-0.5 rounded border border-arcade-ink" style={{ background: fam.soft, color: fam.color }}>
              {guruClassTitle(guru)}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 text-[12px]">
        <div className="px-2.5 py-1.5 rounded bg-arcade-cream border border-zinc-300">
          <div className="text-[10.5px] font-bold text-zinc-500">운용 규모</div>
          <div className="font-stat font-black text-zinc-900">{stats.aum > 0 ? formatUsdKr(stats.aum) : '-'}</div>
        </div>
        <div className="px-2.5 py-1.5 rounded bg-arcade-cream border border-zinc-300">
          <div className="text-[10.5px] font-bold text-zinc-500">주력 섹터</div>
          <div className="font-extrabold text-zinc-900 truncate">{stats.topSector}</div>
        </div>
      </div>

      <div>
        <label htmlFor={`vs-select-${side}`} className="block text-[11px] font-extrabold text-zinc-600 mb-1">
          {isP1 ? '플레이어 1 교체' : '플레이어 2 교체'}
        </label>
        <select
          id={`vs-select-${side}`}
          aria-label={isP1 ? '플레이어 1 구루 선택' : '플레이어 2 구루 선택'}
          value={guru.id}
          onChange={(e) => onSelect(e.target.value)}
          className="w-full h-10 px-3 rounded-lg bg-arcade-cream border-2 border-arcade-ink text-[13px] font-extrabold text-zinc-900 outline-none focus:bg-white"
        >
          {gurus.map((g) => (
            <option key={g.id} value={g.id} disabled={g.id === otherId && gurus.length > 1}>
              {guruLabel(g)} ({g.firmName || g.id})
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

function StatCompareRow({ label, rawA, rawB, displayA, displayB }) {
  const max = Math.max(Number(rawA) || 0, Number(rawB) || 0, 1);
  const wA = Math.min(100, Math.round(((Number(rawA) || 0) / max) * 100));
  const wB = Math.min(100, Math.round(((Number(rawB) || 0) / max) * 100));
  const winA = (Number(rawA) || 0) > (Number(rawB) || 0);
  const winB = (Number(rawB) || 0) > (Number(rawA) || 0);
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-[12.5px]">
        <span className={`font-stat font-black ${winA ? 'text-arcade-rose' : 'text-zinc-800'}`}>{displayA}</span>
        <span className="font-extrabold text-zinc-700 text-center break-keep">{label}</span>
        <span className={`font-stat font-black text-right ${winB ? 'text-arcade-sky' : 'text-zinc-800'}`}>{displayB}</span>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <div className="h-3 rounded-sm bg-zinc-200 border border-arcade-ink overflow-hidden flex justify-end">
          <div className="h-full bg-arcade-rose" style={{ width: `${Math.max(wA, rawA > 0 ? 4 : 0)}%` }} />
        </div>
        <div className="h-3 rounded-sm bg-zinc-200 border border-arcade-ink overflow-hidden flex justify-start">
          <div className="h-full bg-arcade-sky" style={{ width: `${Math.max(wB, rawB > 0 ? 4 : 0)}%` }} />
        </div>
      </div>
    </div>
  );
}

export function GuruVsView({ data, pair = null }) {
  const [localPair, setLocalPair] = useState(null);
  const [showAllMatchups, setShowAllMatchups] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setLocalPair(null);
  }, [pair]);

  const sortedGurus = useMemo(() => {
    if (data?.status !== 'ready') return [];
    return [...(data.gurus || [])].sort((a, b) => (b.portfolioValueUsd || 0) - (a.portfolioValueUsd || 0));
  }, [data]);

  const active = useMemo(() => {
    if (localPair && data?.gurusById?.[localPair.a] && data?.gurusById?.[localPair.b]) {
      return { ...localPair, fallback: false };
    }
    return resolvePair(pair, sortedGurus, data?.gurusById);
  }, [localPair, pair, sortedGurus, data]);

  const comparison = useMemo(() => {
    if (!active || data?.status !== 'ready') return null;
    return compareGurus(data, active.a, active.b);
  }, [data, active]);

  const availableMatchups = useMemo(() => {
    if (data?.status !== 'ready') return [];
    return POPULAR_MATCHUPS.filter((m) => data.gurusById?.[m.a] && data.gurusById?.[m.b]);
  }, [data]);

  if (data?.status !== 'ready') return <LoadingBlock />;

  if (!comparison) {
    return (
      <div className="w-full max-w-[1150px] mx-auto px-4 py-8 md:py-10 space-y-6">
        <div className="arcade-card p-6 text-center text-[14px] font-bold text-zinc-700">비교할 구루 데이터가 부족합니다.</div>
      </div>
    );
  }

  const { guruA, guruB, statsA, statsB, overlapPct, shared, conflicts, samePeriod, onlyA, onlyB, onlyACount, onlyBCount, verdict, slug } = comparison;
  const matchupMeta = availableMatchups.find((m) => m.slug === slug) || null;
  const visibleMatchups = showAllMatchups ? availableMatchups : availableMatchups.slice(0, 8);

  function selectMatchup(idA, idB) {
    const nextSlug = buildVsSlug(idA, idB);
    setLocalPair({ a: idA, b: idB });
    navigate('vs', [nextSlug]);
  }

  function makeVsShareUrl(source) {
    return buildShareUrl(`/vs/${slug}`, {
      source,
      medium: 'share',
      campaign: 'guru_vs',
      content: slug,
    });
  }

  async function handleShareNative() {
    const url = makeVsShareUrl('native');
    const text = `${guruLabel(guruA)} vs ${guruLabel(guruB)} — 포트폴리오 겹침 ${overlapPct}%! ${verdict}`;
    const ok = await shareNative({
      title: `${guruLabel(guruA)} vs ${guruLabel(guruB)} | 13F ARCADE`,
      text,
      url,
    });
    if (!ok) {
      const didCopy = await copyShareText(`${text}\n${url}`);
      if (didCopy) {
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      }
    }
  }

  function handleShareX() {
    const text = `${guruLabel(guruA)} vs ${guruLabel(guruB)} — 포트폴리오 겹침 ${overlapPct}%!\n${verdict}\n#13F #미국주식`;
    openXShare({ text, url: makeVsShareUrl('x') });
  }

  async function handleCopyLink() {
    const ok = await copyShareText(makeVsShareUrl('copy_link'));
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } else {
      setCopied(false);
    }
  }

  return (
    <div className="w-full max-w-[1150px] mx-auto px-4 py-8 md:py-10 space-y-6" data-testid="guru-vs-view">
      {/* 1. 헤더 */}
      <header className="text-center space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-arcade-ink text-white">
          <span className="font-arcade text-[11px] text-arcade-gold">VS BATTLE</span>
          <span className="text-[12px] font-bold">SEC 13F 포트폴리오 맞대결</span>
        </div>
        <h1 className="text-[26px] md:text-[36px] font-black text-zinc-900 leading-tight break-keep">
          구루 VS 구루 아케이드 대결
        </h1>
        <p className="text-[14px] font-semibold text-zinc-600 break-keep">
          {matchupMeta ? matchupMeta.tagline : '두 월가 거장·기관의 최신 13F 보유 종목, 겹침 비중, 매수·매도 충돌을 한 화면에 세워 비교하세요.'}
        </p>
      </header>

      {active.fallback && (
        <div className="arcade-inset px-4 py-2.5 text-[12.5px] font-bold text-zinc-700 break-keep">
          요청한 대결 조합을 찾을 수 없어 대표 매치업({guruLabel(guruA)} vs {guruLabel(guruB)})을 표시합니다.
        </div>
      )}

      {/* 2. 인기 매치업 칩 */}
      {availableMatchups.length > 0 && (
        <section className="arcade-card overflow-hidden" data-testid="popular-matchups">
          <div className="bg-arcade-cream border-b-2 border-arcade-ink px-5 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-arcade text-[11px] text-zinc-900">ARCADE PRESETS</span>
              <span className="text-[13px] font-extrabold text-zinc-700 break-keep">화제의 라이벌 매치업</span>
            </div>
            {availableMatchups.length > 8 && (
              <button
                type="button"
                onClick={() => setShowAllMatchups((v) => !v)}
                className="arcade-btn h-8 px-3 bg-white text-zinc-800 text-[12px]"
              >
                {showAllMatchups ? '접기' : `전체 보기 (${availableMatchups.length})`}
              </button>
            )}
          </div>
          <div className="p-4 flex flex-wrap gap-2">
            {visibleMatchups.map((m) => {
              const isSelected = m.slug === slug;
              return (
                <button
                  key={m.slug}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => selectMatchup(m.a, m.b)}
                  className={`arcade-btn h-9 px-3 text-[12.5px] ${isSelected ? 'bg-arcade-rose text-white' : 'bg-white text-zinc-800'}`}
                >
                  {m.title}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. 아케이드 VS 배너 */}
      <section className="arcade-card overflow-hidden" data-testid="vs-arena">
        <div className="bg-arcade-ink text-white px-5 py-2.5 flex items-center justify-between gap-2">
          <span className="font-arcade text-[11px] text-arcade-gold">PLAYER 1 vs PLAYER 2</span>
          <span className="font-arcade text-[11px] text-white">OVERLAP <span className="font-stat text-arcade-gold">{pct(overlapPct)}</span></span>
        </div>

        <div className="p-4 md:p-6 space-y-5 bg-arcade-cream">
          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-4 items-center">
            <FighterCard
              side="P1"
              guru={guruA}
              otherId={guruB.id}
              gurus={sortedGurus}
              onSelect={(id) => selectMatchup(id, guruB.id)}
              stats={statsA}
            />

            <div className="flex md:flex-col items-center justify-center gap-2.5 py-1">
              <div
                className="w-16 h-16 rounded-xl bg-arcade-ink text-arcade-gold border-2 border-arcade-ink flex items-center justify-center font-arcade text-[22px]"
                style={{ boxShadow: '4px 4px 0 #E11D48' }}
                aria-label="VS"
              >
                VS
              </div>
              <div className="text-center">
                <div className="font-arcade text-[9.5px] text-zinc-600">PORTFOLIO OVERLAP</div>
                <div className="font-stat text-[24px] font-black text-zinc-900 leading-tight" data-testid="vs-overlap">{pct(overlapPct)}</div>
              </div>
              <button
                type="button"
                onClick={() => selectMatchup(guruB.id, guruA.id)}
                className="arcade-btn h-8 px-3 bg-white text-zinc-800 text-[12px]"
                aria-label="플레이어 1과 플레이어 2 자리 바꾸기"
              >
                ⇄ 자리 바꾸기
              </button>
            </div>

            <FighterCard
              side="P2"
              guru={guruB}
              otherId={guruA.id}
              gurus={sortedGurus}
              onSelect={(id) => selectMatchup(guruA.id, id)}
              stats={statsB}
            />
          </div>

          <div className="arcade-inset bg-arcade-gold/45 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-[13.5px] font-extrabold text-zinc-900 break-keep" data-testid="vs-verdict">
              {verdict}
            </p>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button type="button" onClick={handleShareNative} className="arcade-btn h-9 px-3.5 bg-arcade-gold text-zinc-900 text-[12.5px]" data-testid="vs-share-native">
                <Icon name="share-2" size={14} /> 공유하기
              </button>
              <button type="button" onClick={handleShareX} className="arcade-btn h-9 px-3.5 bg-arcade-ink text-white text-[12.5px]" data-testid="vs-share-x">
                <XGlyph /> X 공유
              </button>
              <button
                type="button"
                onClick={handleCopyLink}
                className={`arcade-btn h-9 px-3.5 text-[12.5px] ${copied ? 'bg-arcade-green text-white' : 'bg-white text-zinc-800'}`}
                data-testid="vs-copy-link"
              >
                <Icon name={copied ? 'check' : 'share-2'} size={14} /> {copied ? '링크 복사됨!' : '링크 복사'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4. 스탯 비교 바 */}
      <section className="arcade-card overflow-hidden">
        <div className="bg-arcade-cream border-b-2 border-arcade-ink px-5 py-3 flex items-center justify-between gap-2">
          <span className="font-arcade text-[11px] text-zinc-900">STAT COMPARISON</span>
          <span className="text-[12.5px] font-bold text-zinc-600 break-keep">
            <span className="text-arcade-rose font-extrabold">{guruLabel(guruA)}</span> vs{' '}
            <span className="text-arcade-sky font-extrabold">{guruLabel(guruB)}</span>
          </span>
        </div>
        <div className="p-5 space-y-4">
          <StatCompareRow
            label="현물 운용 규모 (AUM)"
            rawA={statsA.aum}
            rawB={statsB.aum}
            displayA={statsA.aum > 0 ? formatUsdKr(statsA.aum) : '-'}
            displayB={statsB.aum > 0 ? formatUsdKr(statsB.aum) : '-'}
          />
          <StatCompareRow
            label="보유 종목 수"
            rawA={statsA.holdingsCount}
            rawB={statsB.holdingsCount}
            displayA={`${statsA.holdingsCount}종목`}
            displayB={`${statsB.holdingsCount}종목`}
          />
          <StatCompareRow
            label="상위 5종목 집중도"
            rawA={statsA.top5Weight}
            rawB={statsB.top5Weight}
            displayA={pct(statsA.top5Weight)}
            displayB={pct(statsB.top5Weight)}
          />
          <StatCompareRow
            label={`${samePeriod ? '이번 분기 매수' : '매수'} (신규·추가)`}
            rawA={statsA.buyCount}
            rawB={statsB.buyCount}
            displayA={`${statsA.buyCount}건`}
            displayB={`${statsB.buyCount}건`}
          />
          <StatCompareRow
            label={`${samePeriod ? '이번 분기 매도' : '매도'} (축소·청산)`}
            rawA={statsA.sellCount}
            rawB={statsB.sellCount}
            displayA={`${statsA.sellCount}건`}
            displayB={`${statsB.sellCount}건`}
          />
        </div>
      </section>

      {/* 5. 매매 충돌 종목 */}
      <section className="arcade-card overflow-hidden" data-testid="vs-conflicts">
        <div className="bg-arcade-cream border-b-2 border-arcade-ink px-5 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-arcade text-[11px] text-arcade-rose">CLASH</span>
            <h2 className="text-[15px] font-black text-zinc-900 break-keep">정면 의견 충돌 (한쪽 매수 vs 다른쪽 매도)</h2>
          </div>
          <span className="font-stat text-[12.5px] font-black text-zinc-700">{conflicts.length}종목</span>
        </div>
        {conflicts.length === 0 ? (
          <p className="px-5 py-6 text-center text-[13.5px] font-semibold text-zinc-600 break-keep">
            {samePeriod
              ? '이번 분기 한쪽은 사고 다른 한쪽은 판 충돌 종목이 없습니다.'
              : `두 구루의 13F 기준 분기가 달라(${guruPeriod(guruA)} · ${guruPeriod(guruB)}) 매수·매도 방향은 비교하지 않아요.`}
          </p>
        ) : (
          <ul className="divide-y divide-dashed divide-zinc-300">
            {conflicts.map((c) => (
              <li key={c.ticker}>
                <a
                  href={`/stock/${c.ticker}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('stock', [c.ticker]);
                  }}
                  className="w-full text-left px-4 md:px-5 py-3 hover:bg-arcade-cream flex flex-col sm:flex-row sm:items-center gap-3 justify-between"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <TickerBox ticker={c.ticker} size={38} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[14px] font-extrabold text-zinc-900 truncate">{stockLabel(c)}</span>
                        <SectorBadge sector={c.sector} />
                      </div>
                      <span className="font-stat text-[11.5px] text-zinc-500">{c.ticker}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-arcade-ink bg-arcade-rose-soft">
                      <span className="text-[11px] font-extrabold text-zinc-800">{guruLabel(guruA)}</span>
                      <span className="font-stat text-[11.5px] font-black text-zinc-900">{pct(c.weightA)}</span>
                      <ActivityBadge kind={c.kindA} pct={c.pctA} />
                    </span>
                    <span className="font-arcade text-[10px] text-zinc-500">VS</span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-arcade-ink bg-arcade-sky-soft">
                      <span className="text-[11px] font-extrabold text-zinc-800">{guruLabel(guruB)}</span>
                      <span className="font-stat text-[11.5px] font-black text-zinc-900">{pct(c.weightB)}</span>
                      <ActivityBadge kind={c.kindB} pct={c.pctB} />
                    </span>
                  </div>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 6. 공통 보유 종목 */}
      <section className="arcade-card overflow-hidden" data-testid="vs-shared">
        <div className="bg-arcade-cream border-b-2 border-arcade-ink px-5 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-arcade text-[11px] text-arcade-green">SHARED</span>
            <h2 className="text-[15px] font-black text-zinc-900 break-keep">함께 보유 중인 종목</h2>
          </div>
          <span className="font-stat text-[12.5px] font-black text-zinc-700">{shared.length}종목</span>
        </div>
        {shared.length === 0 ? (
          <p className="px-5 py-6 text-center text-[13.5px] font-semibold text-zinc-600 break-keep">
            두 구루가 동시에 보유 중인 미국주식이 없습니다.
          </p>
        ) : (
          <ul className="divide-y divide-dashed divide-zinc-300">
            {shared.slice(0, 12).map((s) => (
              <li key={s.ticker}>
                <a
                  href={`/stock/${s.ticker}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('stock', [s.ticker]);
                  }}
                  className="w-full text-left px-4 md:px-5 py-3 hover:bg-arcade-cream flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <TickerBox ticker={s.ticker} size={36} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[14px] font-extrabold text-zinc-900 truncate">{stockLabel(s)}</span>
                        <SectorBadge sector={s.sector} />
                      </div>
                      <div className="font-stat text-[11.5px] text-zinc-500">
                        합산 비중 {pct(s.combinedWeight)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 text-right font-stat">
                    <div>
                      <div className="text-[10.5px] font-bold text-arcade-rose">{guruLabel(guruA)}</div>
                      <div className="text-[13px] font-black text-zinc-900">{pct(s.weightA)}</div>
                    </div>
                    <span className="text-zinc-400 font-bold">/</span>
                    <div>
                      <div className="text-[10.5px] font-bold text-arcade-sky">{guruLabel(guruB)}</div>
                      <div className="text-[13px] font-black text-zinc-900">{pct(s.weightB)}</div>
                    </div>
                  </div>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 7. 각 구루만의 독점 보유 카드 */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="arcade-card overflow-hidden" data-testid="vs-only-a">
          <div className="bg-arcade-ink text-white px-5 py-2.5 flex items-center justify-between gap-2">
            <span className="font-arcade text-[11px] text-arcade-gold">P1 ONLY · {guruLabel(guruA)}</span>
            <span className="font-stat text-[11.5px] font-bold text-zinc-300">총 {onlyACount}종목</span>
          </div>
          {onlyA.length === 0 ? (
            <p className="px-5 py-6 text-center text-[13px] text-zinc-600">독점 보유 종목이 없습니다.</p>
          ) : (
            <ul className="divide-y divide-dashed divide-zinc-300">
              {onlyA.map((item) => (
                <li key={item.ticker}>
                  <a
                    href={`/stock/${item.ticker}`}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('stock', [item.ticker]);
                    }}
                    className="w-full text-left px-4 py-2.5 hover:bg-arcade-rose-soft flex items-center justify-between gap-2"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <TickerBox ticker={item.ticker} size={32} />
                      <span className="min-w-0">
                        <span className="block text-[13.5px] font-extrabold text-zinc-900 truncate">{stockLabel(item)}</span>
                        <span className="block font-stat text-[11px] text-zinc-500">{item.ticker}</span>
                      </span>
                    </span>
                    <span className="flex items-center gap-2 shrink-0">
                      <ActivityBadge kind={item.kind} pct={item.pct} />
                      <span className="font-stat text-[13.5px] font-black text-zinc-900 w-14 text-right">{pct(item.weight)}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="arcade-card overflow-hidden" data-testid="vs-only-b">
          <div className="bg-arcade-ink text-white px-5 py-2.5 flex items-center justify-between gap-2">
            <span className="font-arcade text-[11px] text-arcade-gold">P2 ONLY · {guruLabel(guruB)}</span>
            <span className="font-stat text-[11.5px] font-bold text-zinc-300">총 {onlyBCount}종목</span>
          </div>
          {onlyB.length === 0 ? (
            <p className="px-5 py-6 text-center text-[13px] text-zinc-600">독점 보유 종목이 없습니다.</p>
          ) : (
            <ul className="divide-y divide-dashed divide-zinc-300">
              {onlyB.map((item) => (
                <li key={item.ticker}>
                  <a
                    href={`/stock/${item.ticker}`}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('stock', [item.ticker]);
                    }}
                    className="w-full text-left px-4 py-2.5 hover:bg-arcade-sky-soft flex items-center justify-between gap-2"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <TickerBox ticker={item.ticker} size={32} />
                      <span className="min-w-0">
                        <span className="block text-[13.5px] font-extrabold text-zinc-900 truncate">{stockLabel(item)}</span>
                        <span className="block font-stat text-[11px] text-zinc-500">{item.ticker}</span>
                      </span>
                    </span>
                    <span className="flex items-center gap-2 shrink-0">
                      <ActivityBadge kind={item.kind} pct={item.pct} />
                      <span className="font-stat text-[13.5px] font-black text-zinc-900 w-14 text-right">{pct(item.weight)}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <div className="my-6">
        <AdSlot placement="vs" pageKey={slug} />
      </div>

      <p className="text-[11.5px] font-semibold text-zinc-500 text-center break-keep">
        ※ SEC 13F 공시 기준(현물 보유 비중 합산). 동일 기업 다중 클래스(예: GOOG·GOOGL, BRK.A·BRK.B)는 합산 비교하며 투자 권유가 아닙니다.
      </p>
    </div>
  );
}

export default GuruVsView;
