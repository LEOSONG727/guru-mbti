// 경량 SVG 차트 (외부 라이브러리 없음)
//  - 측정값마다 별도 차트 (이중 축 금지)
//  - 2px 라인, ≥8px 마커, 4px 라운드 막대 끝(기준선 고정), 막대 간 2px 간격
//  - 호버 툴팁 + 표 보기(접근성), 텍스트는 잉크색(시리즈 색 X)
import React, { useEffect, useRef, useState } from 'react';
import { TRADE } from '../lib/guruFamily.js';
import { shortQ, niceMax } from '../lib/chartUtils.js';

const INK = '#18181B';
const MUTED = '#52525B';
const GRID = '#E7E0D0';
/** 컨테이너 실제 폭으로 그려 모바일에서도 글자 크기를 실제 px 로 유지 */
function useWidth(fallback = 600) {
  const ref = useRef(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function Tooltip({ leftPct, topPct, children }) {
  const clamped = Math.min(Math.max(leftPct, 14), 86);
  return (
    <div
      className="absolute pointer-events-none z-10 rounded-md border-2 border-arcade-ink bg-arcade-ink text-white text-[11.5px] font-semibold px-2.5 py-1.5 whitespace-nowrap font-stat"
      style={{ left: `${clamped}%`, top: `${topPct}%`, transform: 'translate(-50%, -110%)' }}
    >
      {children}
    </div>
  );
}

function DataTable({ rows, columns }) {
  return (
    <details className="mt-2 text-[12px]">
      <summary className="cursor-pointer text-zinc-600 font-bold select-none">표로 보기</summary>
      <table className="mt-2 w-full text-left font-stat">
        <thead>
          <tr className="text-zinc-500">
            {columns.map((c) => (
              <th key={c.key} className="py-1 pr-3 font-bold">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-dashed border-zinc-300 text-zinc-800">
              {columns.map((c) => (
                <td key={c.key} className="py-1 pr-3">
                  {c.format ? c.format(r[c.key], r) : r[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

/** 분기별 포트폴리오 비중(%) 라인 */
export function WeightLineChart({ series, color = INK, height = 190 }) {
  const [hover, setHover] = useState(null);
  const [ref, W] = useWidth();
  const H = height;
  const pad = { l: 40, r: 44, t: 22, b: 28 };
  const n = series.length;
  const max = niceMax(Math.max(1, ...series.map((d) => d.weight)) * 1.1);
  const x = (i) => pad.l + (n <= 1 ? (W - pad.l - pad.r) / 2 : (i * (W - pad.l - pad.r)) / (n - 1));
  const y = (v) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  const ticks = [0, max / 2, max];
  const path = series.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.weight).toFixed(1)}`).join(' ');

  return (
    <div className="relative" ref={ref}>
      <svg className="font-stat" viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label="분기별 포트폴리오 비중 추이">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth="1" />
            <text x={pad.l - 6} y={y(t) + 4} fontSize="11" textAnchor="end" fill={MUTED}>
              {t}%
            </text>
          </g>
        ))}
        {n > 1 && <path d={path} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
        {series.map((d, i) => (
          <g key={d.quarter}>
            <circle cx={x(i)} cy={y(d.weight)} r={hover === i ? 6 : 4.5} fill={color} stroke="#fff" strokeWidth="2" />
            <text x={x(i)} y={H - 8} fontSize="11" textAnchor="middle" fill={MUTED}>
              {shortQ(d.quarter)}
            </text>
            {/* 넓은 히트 영역 */}
            <rect x={x(i) - Math.max(16, (W - pad.l - pad.r) / Math.max(n - 1, 1) / 2)} y={pad.t} width={Math.max(32, (W - pad.l - pad.r) / Math.max(n - 1, 1))} height={H - pad.t - pad.b} fill="transparent" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onTouchStart={() => setHover(i)} />
          </g>
        ))}
        {n > 0 && (
          <text x={x(n - 1)} y={y(series[n - 1].weight) - 12} fontSize="12" fontWeight="800" textAnchor="middle" fill={INK}>
            {series[n - 1].weight.toFixed(2)}%
          </text>
        )}
      </svg>
      {hover !== null && series[hover] && (
        <Tooltip leftPct={(x(hover) / W) * 100} topPct={(y(series[hover].weight) / H) * 100}>
          <div>{series[hover].quarter}</div>
          <div>비중 {series[hover].weight.toFixed(2)}%</div>
        </Tooltip>
      )}
      <DataTable rows={series} columns={[{ key: 'quarter', label: '분기' }, { key: 'weight', label: '비중', format: (v) => `${v.toFixed(2)}%` }]} />
    </div>
  );
}

const CODE_LABEL = { NEW: '신규', SOLD: '전량매도', MERGED: '합병', SPUNOFF: '분사' };

/** 분기별 보유 주식 수 증감률(%) 막대 — 증가 코랄 레드 / 감소 스카이 블루 (0 기준선) */
export function ShareChangeBars({ data, height = 210 }) {
  const [hover, setHover] = useState(null);
  const [ref, W] = useWidth();
  const H = height;
  const pad = { l: 40, r: 12, t: 22, b: 42 };
  const vals = data.map((d) => d.changePct ?? 0);
  const lim = Math.max(10, ...vals.map((v) => Math.abs(Math.max(-150, Math.min(150, v))))) * 1.15;
  const n = data.length;
  const band = (W - pad.l - pad.r) / Math.max(n, 1);
  const bw = Math.max(8, Math.min(44, band * 0.62, band - 2)); // 막대 간 최소 2px 간격
  const y = (v) => pad.t + ((lim - Math.max(-lim, Math.min(lim, v))) / (2 * lim)) * (H - pad.t - pad.b);
  const zero = y(0);

  return (
    <div className="relative" ref={ref}>
      <svg className="font-stat" viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label="분기별 보유 주식 수 증감률">
        <line x1={pad.l} x2={W - pad.r} y1={zero} y2={zero} stroke="#CBD5E1" strokeWidth="1" />
        <text x={pad.l - 6} y={zero + 4} fontSize="11" textAnchor="end" fill={MUTED}>
          0%
        </text>
        {data.map((d, i) => {
          const v = d.changePct;
          const cx = pad.l + band * i + band / 2;
          const label = CODE_LABEL[d.changeCode] || (v === null || v === undefined ? '–' : `${v > 0 ? '+' : ''}${v.toFixed(1)}%`);
          const display = d.changeCode === 'NEW' ? lim * 0.9 : d.changeCode === 'SOLD' ? -lim * 0.9 : v ?? 0;
          const up = display > 0;
          const top = Math.min(y(display), zero);
          const h = Math.max(Math.abs(y(display) - zero), display === 0 ? 0 : 2);
          const r = Math.min(4, h / 2, bw / 2);
          // 기준선 쪽은 각지고 바깥쪽 끝만 4px 라운드
          const path = up
            ? `M${cx - bw / 2},${zero} V${top + r} Q${cx - bw / 2},${top} ${cx - bw / 2 + r},${top} H${cx + bw / 2 - r} Q${cx + bw / 2},${top} ${cx + bw / 2},${top + r} V${zero} Z`
            : `M${cx - bw / 2},${zero} V${zero + h - r} Q${cx - bw / 2},${zero + h} ${cx - bw / 2 + r},${zero + h} H${cx + bw / 2 - r} Q${cx + bw / 2},${zero + h} ${cx + bw / 2},${zero + h - r} V${zero} Z`;
          return (
            <g key={d.quarter} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onTouchStart={() => setHover(i)}>
              {h > 0 && <path d={path} fill={up ? TRADE.up : TRADE.down} opacity={hover === null || hover === i ? 1 : 0.55} />}
              <text x={cx} y={up ? top - 5 : Math.min(zero + h + 13, H - pad.b + 12)} fontSize="11" fontWeight="700" textAnchor="middle" fill={INK}>
                {label}
              </text>
              <text x={cx} y={H - 8} fontSize="11" textAnchor="middle" fill={MUTED}>
                {shortQ(d.quarter)}
              </text>
              <rect x={cx - band / 2} y={pad.t} width={band} height={H - pad.t - pad.b} fill="transparent" />
            </g>
          );
        })}
      </svg>
      {hover !== null && data[hover] && (
        <Tooltip leftPct={((pad.l + band * hover + band / 2) / W) * 100} topPct={22}>
          <div>{data[hover].quarter}</div>
          <div>주식 수 {Number(data[hover].shares || 0).toLocaleString('en-US')}주</div>
        </Tooltip>
      )}
      <div className="flex gap-4 text-[11.5px] font-bold text-zinc-600 mt-1">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 border border-arcade-ink" style={{ background: TRADE.up }} /> 늘림(매수)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 border border-arcade-ink" style={{ background: TRADE.down }} /> 줄임(매도)
        </span>
      </div>
      <DataTable
        rows={data}
        columns={[
          { key: 'quarter', label: '분기' },
          { key: 'shares', label: '주식 수', format: (v) => Number(v || 0).toLocaleString('en-US') },
          { key: 'changePct', label: '증감', format: (v, r) => CODE_LABEL[r.changeCode] || (v === null || v === undefined ? '-' : `${v > 0 ? '+' : ''}${v.toFixed(1)}%`) },
        ]}
      />
    </div>
  );
}

/** Holding mix: 섹터 비중 가로 막대 (행마다 라벨이 있어 단일 색으로 크기만 표현) */
export function HoldingMixBars({ items, color = INK }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="space-y-2.5" aria-label="섹터 비중">
      {items.map((it) => (
        <li key={it.name} className="grid grid-cols-[88px_1fr_48px] items-center gap-3 text-[12.5px]" title={`${it.name} ${it.value}%`}>
          <span className="font-bold text-zinc-700 truncate">{it.name}</span>
          <span className="h-3 rounded-[2px] border border-arcade-ink bg-[#F4EFE3] overflow-hidden">
            <span className="block h-full" style={{ width: `${(it.value / max) * 100}%`, background: color }} />
          </span>
          <span className="text-right font-black font-stat text-zinc-900">{it.value}%</span>
        </li>
      ))}
    </ul>
  );
}
