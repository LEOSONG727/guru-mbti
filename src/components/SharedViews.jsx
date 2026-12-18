// ─────────────────────────────────────────────────────────────
// 공용 UI 상태 블록 (LoadingBlock · DataStatusBanner · PageHeader · MbtiEvidence)
// ─────────────────────────────────────────────────────────────
import React from 'react';
import { Icon, MbtiBadge, SecTrustBadge } from './ui.jsx';
import { quarterLabelKr } from '../lib/consensus.js';
import { classifyGuru, THRESHOLDS } from '../lib/mbtiClassifier.js';
import { TYPES } from '../data/mbtiData.js';
import { navigate } from '../lib/router.js';

const pct = (v, d = 1) => `${Number(v || 0).toFixed(d)}%`;
const formatDate = (iso) => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
};

export function LoadingBlock({ label = '구루 13F 데이터를 불러오는 중…' }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-zinc-500">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-zinc-700 mb-3" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function DataStatusBanner({ data }) {
  if (data.status !== 'ready') return null;
  if (data.source === 'live' && data.isSec) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <SecTrustBadge periodOfReport={data.latestPeriod} compact />
        <span className="text-[11.5px] font-semibold text-zinc-500">
          구루·기관 {data.gurus.length}곳 · 종목 {data.stocks.filter((s) => s.holderCount > 0).length}개
          {formatDate(data.lastSyncedAt) && ` · 마지막 동기화 ${formatDate(data.lastSyncedAt)}`}
        </span>
      </div>
    );
  }
  if (data.source === 'live') {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] font-semibold text-zinc-500">
        <span className="inline-flex items-center gap-1.5 text-zinc-700">
          <span className="w-1.5 h-1.5 rounded-full bg-zinc-500" /> Supabase 실시간 동기화
        </span>
        <span>{quarterLabelKr(data.quarter)} 13F 기준</span>
        {formatDate(data.lastSyncedAt) && <span>· 마지막 동기화 {formatDate(data.lastSyncedAt)}</span>}
        <span>· 구루 {data.gurus.length}명 · 종목 {data.stocks.filter((s) => s.holderCount > 0).length}개</span>
      </div>
    );
  }
  return (
    <div className="rounded-lg border-2 border-amber-400 bg-amber-50 px-4 py-3 text-[12.5px] text-amber-900 flex gap-2.5 items-start">
      <Icon name="alert-triangle" size={16} className="shrink-0 mt-0.5" />
      <div>
        <b>오프라인 샘플 데이터 표시 중</b> — 실시간 DB에 연결하지 못해 일부 구루({data.gurus.length}명)의 과거 샘플만 보여줍니다.
        <div className="text-amber-700/80 text-[11.5px] mt-0.5 break-all">원인: {data.error}</div>
      </div>
    </div>
  );
}

export function PageHeader({ eyebrow, title, desc, children }) {
  return (
    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b-2 border-[#18181B]">
      <div className="space-y-2 min-w-0">
        {eyebrow && <span className="inline-block font-arcade text-[11px] text-white bg-[#18181B] px-2 py-0.5 rounded">{eyebrow}</span>}
        <h1 className="text-[26px] md:text-[34px] font-black tracking-tight text-zinc-900 leading-tight">{title}</h1>
        {desc && <p className="text-[13.5px] text-zinc-600 font-semibold leading-relaxed">{desc}</p>}
      </div>
      {children}
    </div>
  );
}

const AXIS_INFO = {
  MF: { M: '거시(Macro)', F: '기업분석(Firm)' },
  TC: { T: '추세(Trend)', C: '역발상(Contrarian)' },
  GV: { G: '성장(Growth)', V: '가치(Value)' },
  SA: { S: '집중(Sparse)', A: '분산(Abundant)' },
};

export function MbtiEvidence({ guru, holdings }) {
  const { code, source, metrics: m } = classifyGuru(guru.id, holdings);
  const shown = guru.mbtiType || code;
  const t = TYPES[shown];
  const rows = [
    ['MF', `매크로·금융·ETF 비중 ${pct(m.macroRatio * 100)} · 지수 ETF ${m.etfCount}개`, `≥ ${THRESHOLDS.macroRatio * 100}% 또는 ETF ${THRESHOLDS.macroEtfCount}개↑ → M`],
    ['TC', `성장 ${pct(m.techRatio * 100)} / 매크로 ${pct(m.macroRatio * 100)}`, `G이면서 테크 ≥ ${THRESHOLDS.trendGrowth * 100}% 또는 M이면서 매크로 ≥ ${THRESHOLDS.trendMacro * 100}% → T`],
    ['GV', `테크·성장주 비중 ${pct(m.techRatio * 100)}`, `≥ ${THRESHOLDS.growthRatio * 100}% → G`],
    ['SA', `종목 ${m.holdingsCount}개 · 상위5 ${pct(m.top5Weight)}`, `종목 < ${THRESHOLDS.focusedMaxHoldings} 또는 상위5 ≥ ${THRESHOLDS.focusedTop5}% → S`],
  ];
  return (
    <section className="arcade-card p-5 md:p-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-extrabold tracking-widest uppercase text-zinc-900">INVESTOR DNA</span>
          <h3 className="text-[16px] font-extrabold text-zinc-900 flex items-center gap-2">
            {t?.emoji} {t?.name || shown}
          </h3>
        </div>
        <MbtiBadge code={shown} onClick={() => navigate('gurus', [], { mbti: shown })} />
      </div>
      <div className="space-y-2.5">
        {rows.map(([axis, evidence, rule], i) => {
          const letter = shown[i];
          const computedLetter = m.axes[axis];
          return (
            <div key={axis} className="flex items-start gap-3">
              <span className="w-8 h-8 rounded-lg bg-zinc-900 text-white font-black text-[14px] flex items-center justify-center shrink-0">{letter}</span>
              <div className="min-w-0">
                <div className="text-[13px] font-extrabold text-zinc-800">
                  {AXIS_INFO[axis][letter]}
                  {source === 'manual' && computedLetter !== letter && <span className="ml-1.5 text-[10.5px] font-bold text-amber-800">(데이터상 {computedLetter})</span>}
                </div>
                <div className="text-[12px] text-zinc-500">{evidence}</div>
                <div className="text-[10.5px] text-zinc-500">{rule}</div>
              </div>
            </div>
          );
        })}
      </div>
      {source === 'manual' && <p className="text-[11px] text-zinc-500 leading-relaxed">※ 대표 거장은 투자 철학을 반영한 큐레이션 분류가 우선 적용되며, 위 수치는 이번 분기 13F 기준 계산 근거입니다.</p>}
    </section>
  );
}
