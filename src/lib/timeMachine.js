// ─────────────────────────────────────────────────────────────
// v23 따라사기 타임머신 — 화면 계산 (순수 함수 + /data/timemachine.json 로더)
//   데이터는 scripts/sync_timemachine.js 가 매일 만든다: 거장마다 1년치 주간 가치 (시작 100)
//     filed   = 공시 다음 거래일에 따라 산 경우 (실제로 가능)
//     instant = 분기 마지막 날 바로 따라 산 경우 (공시 전이라 불가능, 비교용)
// ─────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react';
import { buildShareUrl } from './share.js';
import { TIMEMACHINE_PATH } from './gamesMeta.js';

export const MAX_TEAM = 3;
export const MAX_UNITS = 9;
export const SEEDS = [
  { key: '100', won: 1_000_000, label: '100만 원' },
  { key: '1000', won: 10_000_000, label: '1,000만 원' },
  { key: '10000', won: 100_000_000, label: '1억 원' },
];
export const DEFAULT_SEED = '1000';
export const RANGES = [
  { key: '1y', label: '1년', weeks: null },
  { key: '6m', label: '6개월', weeks: 26 },
  { key: '3m', label: '3개월', weeks: 13 },
];
export const MODES = {
  filed: { key: 'filed', label: '공시 보고 따라 사기', short: '공시일 기준' },
  instant: { key: 'instant', label: '분기 말에 바로 사기', short: '분기 말 기준' },
};
const r1 = (n) => Math.round(n * 10) / 10;

// ── 로더 ─────────────────────────────────────────────────────
export function normalizeTimeMachine(p) {
  if (!p || p.version !== 1 || !Array.isArray(p.dates) || p.dates.length < 5 || !p.gurus || typeof p.gurus !== 'object') return null;
  const n = p.dates.length;
  const ok = (a) => Array.isArray(a) && a.length === n && a.every((x) => Number.isFinite(x) && x > 0);
  if (!ok(p.spy) || !ok(p.qqq)) return null;
  const gurus = Object.fromEntries(Object.entries(p.gurus).filter(([, g]) => ok(g?.filed) && ok(g?.instant)));
  return Object.keys(gurus).length ? { ...p, gurus } : null;
}

let promise = null;
let resolved = null;
export function resetTimeMachineCache() {
  promise = null;
  resolved = null;
}
export async function loadTimeMachine(fetchImpl = globalThis.fetch) {
  try {
    const res = await fetchImpl('/data/timemachine.json');
    const tm = res?.ok ? normalizeTimeMachine(await res.json()) : null;
    return tm ? { status: 'ready', ...tm } : { status: 'unavailable' };
  } catch {
    return { status: 'unavailable' };
  }
}
export function useTimeMachine(enabled = true) {
  const [state, setState] = useState(resolved || { status: 'loading' });
  useEffect(() => {
    if (!enabled) return undefined;
    if (resolved) {
      setState(resolved);
      return undefined;
    }
    let alive = true;
    promise ||= loadTimeMachine().then((d) => (resolved = d));
    promise.then((d) => alive && setState(d));
    return () => {
      alive = false;
    };
  }, [enabled]);
  return state;
}

// ── 계산 ─────────────────────────────────────────────────────
export function rangeStart(tm, rangeKey) {
  const weeks = RANGES.find((r) => r.key === rangeKey)?.weeks;
  return weeks ? Math.max(0, tm.dates.length - 1 - weeks) : 0;
}

/** 팀 [{ id, units }] → 비중 % (합 100) */
export function teamWeights(team) {
  const sum = team.reduce((s, t) => s + t.units, 0) || 1;
  return team.map((t) => ({ ...t, pct: (t.units / sum) * 100 }));
}

const rebased = (arr, from) => arr.slice(from).map((v) => (v / arr[from]) * 100);

/** 시작일에 비중대로 나눠 사고 그대로 둔 팀의 가치 (시작 100) */
export function teamCurve(tm, team, mode, from = 0) {
  const members = teamWeights(team).filter((t) => tm.gurus[t.id]);
  if (!members.length) return null;
  const curves = members.map((t) => rebased(tm.gurus[t.id][mode], from));
  return curves[0].map((_, i) => members.reduce((s, t, k) => s + (t.pct / 100) * curves[k][i], 0));
}

/** 가장 크게 물렸던 구간 (고점 대비 %, 0 이하) */
export function maxDrawdown(curve) {
  let peak = curve[0];
  let worst = 0;
  for (const v of curve) {
    peak = Math.max(peak, v);
    worst = Math.min(worst, (v / peak - 1) * 100);
  }
  return r1(worst);
}

const gain = (curve) => r1(curve[curve.length - 1] - 100);

/**
 * @returns {{ dates, team, spy, qqq, instant, ret, spyRet, qqqRet, instantRet, delayCost, drawdown, finalWon, profitWon } | null}
 */
export function runTimeMachine(tm, { team, mode = 'filed', range = '1y', seed = DEFAULT_SEED }) {
  if (tm?.status !== 'ready') return null;
  const from = rangeStart(tm, range);
  const curve = teamCurve(tm, team, mode, from);
  if (!curve) return null;
  const filed = gain(teamCurve(tm, team, 'filed', from));
  const instant = gain(teamCurve(tm, team, 'instant', from));
  const won = SEEDS.find((s) => s.key === seed)?.won || SEEDS[1].won;
  const spy = rebased(tm.spy, from);
  const qqq = rebased(tm.qqq, from);
  const finalWon = Math.round((won * curve[curve.length - 1]) / 100);
  return {
    dates: tm.dates.slice(from),
    team: curve,
    spy,
    qqq,
    ret: gain(curve),
    spyRet: gain(spy),
    qqqRet: gain(qqq),
    filedRet: filed,
    instantRet: instant,
    delayCost: r1(filed - instant), // 음수면 늦게 산 만큼 덜 벌었다
    drawdown: maxDrawdown(curve),
    seedWon: won,
    finalWon,
    profitWon: finalWon - won,
  };
}

/** 따라 사기 순위: 공시일 기준 수익률 큰 순 */
export function timeMachineRanking(tm, range = '1y') {
  if (tm?.status !== 'ready') return [];
  const from = rangeStart(tm, range);
  const spyRet = gain(rebased(tm.spy, from));
  return Object.entries(tm.gurus)
    .map(([id, g]) => {
      const filed = gain(rebased(g.filed, from));
      const instant = gain(rebased(g.instant, from));
      return { id, ret: filed, instant, delayCost: r1(filed - instant), beatSpy: filed > spyRet, coverage: g.coverage };
    })
    .sort((a, b) => b.ret - a.ret)
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

/** 12,345,678원 → '1,234만 원' · '1억 234만 원' */
export function wonKr(n) {
  const v = Math.round(Math.abs(n) / 10000);
  const sign = n < 0 ? '-' : '';
  const eok = Math.floor(v / 10000);
  const man = v % 10000;
  if (!eok) return `${sign}${man.toLocaleString('en-US')}만 원`;
  return `${sign}${eok}억${man ? ` ${man.toLocaleString('en-US')}만` : ''} 원`;
}
export const signedPct = (n) => `${n > 0 ? '+' : ''}${r1(n).toFixed(1)}%`;

// ── 주소 ─────────────────────────────────────────────────────
const ID_RE = /^[a-z0-9][a-z0-9-]{0,60}$/;
/** [{id,units}] → 'warren-buffett.5~cathie-wood.3' */
export const encodeTeam = (team) => team.map((t) => `${t.id}.${t.units}`).join('~');
export function decodeTeam(raw, known = null) {
  const out = [];
  for (const part of String(raw || '').split('~')) {
    const [id, u] = part.split('.');
    const units = Number(u);
    if (!ID_RE.test(id || '') || !Number.isInteger(units) || units < 1 || units > MAX_UNITS) continue;
    if ((known && !known[id]) || out.some((t) => t.id === id)) continue;
    out.push({ id, units });
    if (out.length >= MAX_TEAM) break;
  }
  return out;
}
export function timeMachineQuery({ team, mode, range, seed }) {
  const q = new URLSearchParams();
  q.set('team', encodeTeam(team));
  if (mode === 'instant') q.set('mode', 'instant');
  if (range && range !== '1y') q.set('range', range);
  if (seed && seed !== DEFAULT_SEED) q.set('seed', seed);
  return q.toString();
}
export function timeMachineShareUrl(state, source = 'copy_link') {
  return buildShareUrl(`${TIMEMACHINE_PATH}?${timeMachineQuery(state)}`, { source, medium: 'share', campaign: 'timemachine', content: state.team[0]?.id || '' });
}
export function timeMachineShareText({ names, result, range }) {
  const when = RANGES.find((r) => r.key === range)?.label || '1년';
  const who = names.length > 1 ? `${names.join('+')} 드림팀` : names[0];
  const vs = r1(result.ret - result.spyRet);
  return `${who} 13F를 ${when} 전부터 따라 샀다면? ${wonKr(result.seedWon)} → ${wonKr(result.finalWon)} (${signedPct(result.ret)}, S&P500 대비 ${vs > 0 ? '+' : ''}${vs}%p)`;
}
