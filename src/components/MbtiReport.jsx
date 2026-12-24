// v7 투자 DNA 결과 리포트 (13F ARCADE 스타일) — 결과 화면 · 로그인 후 리포트 공용
import React, { useMemo, useRef, useState } from 'react';
import { Icon, TickerBox, SectorBadge } from './ui.jsx';
import { PortraitFrame } from './Portrait.jsx';
import { localPortraitUrl } from '../data/guruPortraits.js';
import { TYPES } from '../data/mbtiData';
import { axisStats, insightsFor, roleModelFor, oppositeGuruFor, similarGurus, quarterPicks, typeFamily } from '../lib/mbtiReport.js';
import { quarterLabelKr } from '../lib/consensus.js';
import { isUnmappedCusip } from '../lib/krFormat.js';
import { navigate } from '../lib/router.js';
import { SITE_HOST } from '../lib/site.js';
import { typeShareUrl, typeShareText, xIntentUrl } from '../lib/mbtiShare.js';
import { DuoInviteShare, MatchTable } from './DuoView.jsx';
import { NewYearBanner } from './NewYearBanner.jsx';
import { track } from '../lib/events.js';

const tickerText = (t) => (isUnmappedCusip(t) ? 'N/A' : t);

/** X 로고 (lucide 에 없어 직접 그림) */
export function XLogo({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

/** 4축 HP 바: 왼쪽 글자 ← → 오른쪽 글자, 이긴 쪽을 성향 컬러로 채운다 */
export function AxisBar({ stat, color }) {
  const segs = 10;
  const leftFill = Math.round((stat.leftPct / 100) * segs);
  const win = stat.winner;
  return (
    <div className="space-y-1" data-testid="axis-bar" data-axis={stat.key}>
      <div className="flex items-center justify-between text-[12.5px] font-extrabold">
        <span className={win === 'left' ? 'text-zinc-900' : 'text-zinc-500'}>
          {stat.left.label}({stat.left.letter}) <span className="font-stat">{stat.leftPct}%</span>
        </span>
        <span className="font-arcade text-[9px] text-zinc-500 hidden sm:inline">{stat.title}</span>
        <span className={win === 'right' ? 'text-zinc-900' : 'text-zinc-500'}>
          <span className="font-stat">{100 - stat.leftPct}%</span> {stat.right.label}({stat.right.letter})
        </span>
      </div>
      <div className="flex gap-[3px] p-[3px] rounded bg-arcade-ink" role="meter" aria-label={`${stat.left.label} 대 ${stat.right.label}`} aria-valuenow={stat.pct} aria-valuemin={0} aria-valuemax={100}>
        {Array.from({ length: segs }, (_, i) => {
          const isLeft = i < leftFill;
          const on = (win === 'left' && isLeft) || (win === 'right' && !isLeft);
          return <span key={i} className="flex-1 h-3 rounded-[1px]" style={{ background: on ? color : '#52525B' }} />;
        })}
      </div>
    </div>
  );
}

/** 4축 성향 글자 칩 (공유받은 유형 페이지 — 친구의 점수는 모르므로 막대 대신 글자만) */
export function TraitChips({ stats, color, onColor }) {
  return (
    <div className="flex flex-wrap gap-2" data-testid="trait-chips">
      {stats.map((s) => (
        <span key={s.key} className="inline-flex items-center gap-1.5 h-9 pl-1.5 pr-3 rounded-md bg-white border-2 border-arcade-ink shadow-[2px_2px_0_#18181B] text-[13.5px] font-extrabold text-zinc-900">
          <span className="font-arcade w-6 h-6 rounded-[4px] grid place-items-center text-[11px]" style={{ background: color, color: onColor || '#fff' }}>
            {s.winnerLetter}
          </span>
          {s.winnerLabel}
        </span>
      ))}
    </div>
  );
}

/** 공유 이미지 영역 (html2canvas 로 그대로 저장) — 같은 출처 PNG 라 깨지지 않는다 */
export function ShareCard({ result, role, stats, fam, cardRef, shared = false }) {
  return (
    <div ref={cardRef} className="arcade-card overflow-hidden bg-white" data-testid="share-card">
      <div className="flex items-center justify-between px-5 h-11 border-b-2 border-arcade-ink" style={{ background: fam.color, color: fam.onColor || '#fff' }}>
        <span className="font-arcade text-[12px]">13F ARCADE · INVESTOR DNA</span>
        <span className="font-arcade text-[14px]">{result.code}</span>
      </div>
      <div className="p-5 md:p-7 grid md:grid-cols-[1fr_auto] gap-6 items-start">
        <div className="space-y-4 min-w-0">
          <div>
            <div className="text-[13px] font-extrabold text-zinc-600">{shared ? '친구의 투자 DNA' : '나의 투자 DNA'}</div>
            <h1 className="text-[28px] md:text-[38px] font-black text-zinc-900 leading-tight">{result.name}</h1>
            <p className="text-[14.5px] font-semibold text-zinc-700 mt-1">{result.tagline}</p>
          </div>
          {shared ? (
            <TraitChips stats={stats} color={fam.color} onColor={fam.onColor} />
          ) : (
            <div className="space-y-3" data-testid="axis-stats">
              {stats.map((s) => (
                <AxisBar key={s.key} stat={s} color={fam.color} />
              ))}
              {stats[0]?.estimated && <p className="text-[11.5px] font-semibold text-zinc-600">예전 결과라 답변 점수가 없어 유형 기준으로 표시했어요. 다시 진단하면 내 점수로 보여드려요.</p>}
            </div>
          )}
        </div>
        <div className="flex md:flex-col items-center gap-3 md:w-[200px]">
          <img
            src={localPortraitUrl(role.id)}
            alt={`${role.nameKr} 초상`}
            width={200}
            height={200}
            className="w-28 h-28 md:w-[200px] md:h-[200px] rounded-lg object-cover object-top shrink-0"
            style={{ border: '2px solid #18181B', boxShadow: '4px 4px 0 #18181B', background: fam.frame }}
            data-testid="role-model-portrait"
          />
          <div className="md:text-center min-w-0">
            <div className="font-arcade text-[10px] text-zinc-500">ROLE MODEL</div>
            <div className="text-[18px] font-black text-zinc-900">{role.nameKr}</div>
            <div className="text-[12px] leading-normal text-zinc-600 break-words pb-0.5">{role.firmName}</div>
          </div>
        </div>
      </div>
      <div className="px-5 py-2 border-t-2 border-dashed border-zinc-300 flex justify-between text-[11px] font-bold text-zinc-500">
        <span>SEC 공식 13F 기반 · 투자 권유 아님</span>
        <span className="font-stat">{SITE_HOST}</span>
      </div>
    </div>
  );
}

export function ArcadeReport({ result, data, children, onRestart }) {
  const cardRef = useRef(null);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const code = result.code;
  const fam = typeFamily(code);
  const stats = useMemo(() => axisStats(code, result.scores), [code, result.scores]);
  const insight = useMemo(() => insightsFor(code, result.scores, result.weakness), [code, result.scores, result.weakness]);
  const role = roleModelFor(code, data);
  const opposite = oppositeGuruFor(code, data);
  const oppType = TYPES[opposite.code];
  const similar = useMemo(() => similarGurus(data, code, 6), [data, code]);
  const picks = useMemo(() => quarterPicks(data, similar.map((s) => s.guru.id), 5), [data, similar]);
  const simIds = new Set(similar.map((s) => s.guru.id));

  // v13: 공유 링크는 내 유형 페이지(/mbti/FCVS) — 미리보기에 내 유형 카드가 뜨고, 친구는 그 결과를 보고 테스트로 이어진다.
  //      utm 으로 어떤 공유(X 버튼 · 휴대폰 공유창 · 링크 복사)가 방문·알림 신청까지 이어졌는지 센다.
  function handleShareX() {
    window.open(xIntentUrl(code), '_blank', 'noopener,noreferrer');
    track('mbti_share', { channel: 'x' });
  }

  async function handleShare() {
    const text = typeShareText(code);
    const copy = (t) =>
      navigator.clipboard?.writeText(t).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      });
    if (navigator.share) {
      try {
        await navigator.share({ title: `13F ARCADE · ${result.name}`, text, url: typeShareUrl(code, 'native') });
        track('mbti_share', { channel: 'share_sheet' });
      } catch (e) {
        if (e.name !== 'AbortError') copy(`${text}\n${typeShareUrl(code, 'copy')}`);
      }
    } else copy(`${text}\n${typeShareUrl(code, 'copy')}`);
  }

  async function handleSaveImage() {
    if (!cardRef.current || saving) return;
    setSaving(true);
    try {
      const html2canvas = (await import('html2canvas')).default;
      const canvas = await html2canvas(cardRef.current, { scale: 2, useCORS: true, backgroundColor: '#FFFFFF', logging: false });
      const link = document.createElement('a');
      link.download = `13f-arcade-dna-${code}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch (e) {
      console.error('Image save failed:', e);
    }
    setSaving(false);
  }

  return (
    <div className="w-full max-w-[1100px] mx-auto px-4 py-8 md:py-10 space-y-6" data-testid="mbti-report">
      <div className="text-center space-y-1">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-arcade-ink text-white">
          <span className="font-arcade text-[11px]">RESULT</span>
          <span className="text-[12px] font-bold">{data?.quarter ? `${quarterLabelKr(data.quarter)} 13F 기준` : 'SEC 13F 기준'}</span>
        </div>
      </div>

      <ShareCard result={result} role={role} stats={stats} fam={fam} cardRef={cardRef} />

      <div className="flex flex-wrap justify-center gap-3">
        <button onClick={handleShareX} className="arcade-btn h-11 px-5 bg-arcade-ink text-white text-[13.5px]" data-testid="share-x">
          <XLogo /> X에 공유
        </button>
        <button onClick={handleShare} className={`arcade-btn h-11 px-5 text-[13.5px] ${copied ? 'bg-[#15803D] text-white' : 'bg-white text-zinc-900'}`}>
          <Icon name={copied ? 'check' : 'share-2'} size={15} /> {copied ? '클립보드에 복사됨!' : '결과 공유하기'}
        </button>
        <button onClick={handleSaveImage} disabled={saving} className="arcade-btn h-11 px-5 bg-arcade-gold text-zinc-900 text-[13.5px] disabled:opacity-60">
          <Icon name="download" size={15} /> {saving ? '저장 중…' : '이미지 저장'}
        </button>
        {onRestart && (
          <button onClick={onRestart} className="arcade-btn h-11 px-5 bg-white text-zinc-900 text-[13.5px]">
            <Icon name="rotate-ccw" size={15} /> 다시 진단
          </button>
        )}
      </div>

      <NewYearBanner />

      {/* v23: 결과를 본 바로 그 자리에서 친구를 부른다 */}
      <section className="arcade-card overflow-hidden" data-testid="duo-invite-card">
        <div className="arcade-bar">
          <span className="font-arcade text-[11px] text-arcade-gold">PLAYER 2 WANTED</span>
          <span className="text-[13px] font-black">투자 궁합</span>
        </div>
        <div className="p-5 sm:p-6 space-y-4 text-center">
          <h2 className="text-[20px] sm:text-[24px] font-black text-zinc-900 break-keep">친구와 나, 투자 궁합 몇 %일까?</h2>
          <p className="text-[14px] font-semibold text-zinc-700 break-keep">링크를 받은 친구가 12문항을 마치면 둘의 궁합이 바로 나와요.</p>
          <DuoInviteShare code={code} />
        </div>
      </section>
      <MatchTable code={code} />

      {/* 강점 · 함정 */}
      <section className="grid md:grid-cols-2 gap-5" data-testid="insights">
        <div className="arcade-card overflow-hidden">
          <div className="px-5 h-10 flex items-center gap-2 border-b-2 border-arcade-ink bg-[#DCFCE7]">
            <span className="font-arcade text-[11px] text-zinc-900">POWER UP</span>
            <span className="text-[14px] font-black text-zinc-900">이 성향의 강점</span>
          </div>
          <ul className="p-5 space-y-3">
            {insight.strengths.map((s) => (
              <li key={s} className="flex gap-2.5 text-[14px] font-semibold text-zinc-800 leading-relaxed">
                <span className="mt-1 w-4 h-4 shrink-0 rounded-[3px] border-2 border-arcade-ink bg-[#15803D]" aria-hidden="true" />
                {s}
              </li>
            ))}
          </ul>
        </div>
        <div className="arcade-card overflow-hidden">
          <div className="px-5 h-10 flex items-center gap-2 border-b-2 border-arcade-ink bg-[#FFE4E6]">
            <span className="font-arcade text-[11px] text-zinc-900">TRAP</span>
            <span className="text-[14px] font-black text-zinc-900">조심할 함정</span>
          </div>
          <ul className="p-5 space-y-3">
            {insight.pitfalls.map((s) => (
              <li key={s} className="flex gap-2.5 text-[14px] font-semibold text-zinc-800 leading-relaxed">
                <span className="mt-1 w-4 h-4 shrink-0 rounded-[3px] border-2 border-arcade-ink bg-arcade-rose" aria-hidden="true" />
                {s}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 닮은 거장 + 이번 분기 픽 */}
      <section className="grid lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 arcade-card p-5 space-y-4" data-testid="similar-gurus">
          <div>
            <div className="font-arcade text-[11px] text-zinc-500">PARTY MEMBERS</div>
            <h2 className="text-[18px] font-black text-zinc-900">나와 닮은 거장</h2>
            <p className="text-[12.5px] font-semibold text-zinc-600">SEC 13F를 낸 {data?.gurus?.length || 46}곳을 같은 4축 기준으로 분류했어요. 같은 유형이 적으면 한 축만 다른 거장을 함께 보여줘요.</p>
          </div>
          {data?.status !== 'ready' ? (
            <p className="text-[13px] text-zinc-500">13F 데이터를 불러오는 중…</p>
          ) : similar.length === 0 ? (
            <p className="text-[13px] text-zinc-600">아직 이 유형으로 분류된 거장이 없어요.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {similar.map(({ guru, match, diffAxis }) => (
                <button key={guru.id} onClick={() => navigate('guru', [guru.id])} className="group arcade-btn !flex-col !items-start !justify-start gap-2 p-3 bg-white text-left !font-normal">
                  <PortraitFrame guru={guru} size={56} />
                  <span className="text-[13.5px] font-extrabold text-zinc-900 leading-tight">{guru.nameKr}</span>
                  <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded border ${match === 'same' ? 'border-arcade-ink bg-arcade-gold text-zinc-900' : 'border-zinc-400 text-zinc-700'}`}>
                    {match === 'same' ? `같은 유형 ${guru.mbtiType}` : `${diffAxis?.left.label}·${diffAxis?.right.label}만 달라요`}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 arcade-card overflow-hidden" data-testid="quarter-picks">
          <div className="px-5 pt-5 pb-3">
            <div className="font-arcade text-[11px] text-zinc-500">LOOT · TOP 5</div>
            <h2 className="text-[18px] font-black text-zinc-900">닮은 거장들의 이번 분기 픽</h2>
            <p className="text-[12.5px] font-semibold text-zinc-600">위 거장들이 새로 사거나(신규) 늘린(추가) 종목을, 함께 산 거장 수와 담은 비중이 큰 순서로 모았어요.</p>
          </div>
          <ol className="border-t-2 border-arcade-ink">
            {picks.map((s, i) => {
              const buyers = s.holders.filter((h) => simIds.has(h.guruId) && (h.kind === 'new' || h.kind === 'add'));
              return (
                <li key={s.ticker} className="border-b border-dashed border-zinc-300 last:border-0">
                  <button onClick={() => navigate('stock', [s.ticker])} className="w-full flex items-center gap-3 px-5 py-3 text-left hover:bg-arcade-paper">
                    <span className="font-arcade w-5 text-[13px] text-zinc-500">{i + 1}</span>
                    <TickerBox ticker={tickerText(s.ticker)} size={36} />
                    <span className="flex-1 min-w-0">
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span className="block min-w-0 text-[14px] font-extrabold text-zinc-900 truncate">{s.nameKr || s.companyName}</span>
                        <SectorBadge sector={s.sector} />
                      </span>
                      <span className="block text-[12px] font-semibold text-zinc-600 truncate">
                        {buyers.map((h) => data.gurusById[h.guruId]?.nameKr).filter(Boolean).slice(0, 2).join(' · ')}
                        {buyers.length > 2 ? ` 외 ${buyers.length - 2}명` : ''}
                      </span>
                    </span>
                    <span className="text-right font-stat shrink-0">
                      <span className="block text-[12.5px] font-black text-rose-700">{buyers.length}명 매수</span>
                      <span className="block text-[11px] font-bold text-zinc-600">신규 {buyers.filter((h) => h.kind === 'new').length}</span>
                    </span>
                  </button>
                </li>
              );
            })}
            {data?.status === 'ready' && picks.length === 0 && <li className="px-5 py-8 text-center text-[13px] text-zinc-600">이번 분기 새로 사거나 늘린 종목이 없어요.</li>}
          </ol>
        </div>
      </section>

      {/* 정반대 성향 거장 */}
      <section className="arcade-card overflow-hidden" data-testid="opposite-guru">
        <div className="px-5 h-10 flex items-center justify-between border-b-2 border-arcade-ink bg-[#E0F2FE]">
          <span className="flex items-center gap-2">
            <span className="font-arcade text-[11px] text-zinc-900">RIVAL</span>
            <span className="text-[14px] font-black text-zinc-900">반대 성향 거장의 시각</span>
          </span>
          <span className="font-arcade text-[12px] text-zinc-900">{opposite.code}</span>
        </div>
        <div className="p-5 flex flex-col sm:flex-row sm:items-center gap-4">
          <PortraitFrame guru={opposite.guru} size={72} />
          <div className="flex-1 min-w-0 space-y-1">
            <div className="text-[16px] font-black text-zinc-900">
              {opposite.guru.nameKr} <span className="text-[12.5px] font-bold text-zinc-600">· {oppType?.name}</span>
            </div>
            <p className="text-[13.5px] font-semibold text-zinc-700 leading-relaxed">
              4축이 모두 나와 반대인 유형이에요. "{oppType?.tagline}" — 내가 놓치기 쉬운 기회와 위험을 이 거장의 포트폴리오에서 확인해 보세요.
            </p>
          </div>
          <button onClick={() => navigate('guru', [opposite.guru.id])} className="arcade-btn h-10 px-4 bg-arcade-ink text-white text-[13px] shrink-0">
            포트폴리오 보기 <Icon name="arrow-right" size={14} />
          </button>
        </div>
      </section>

      {children}
    </div>
  );
}
