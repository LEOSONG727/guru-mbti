// v23 13F 따라사기 타임머신 (/timemachine?team=warren-buffett.5~cathie-wood.2&mode=instant&range=6m&seed=100)
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './ui.jsx';
import { LoadingBlock } from './SharedViews.jsx';
import { PortraitFrame } from './Portrait.jsx';
import { ShareBar } from './ShareBar.jsx';
import { localPortraitUrl } from '../data/guruPortraits.js';
import {
  DEFAULT_SEED, MAX_TEAM, MAX_UNITS, MODES, RANGES, SEEDS, decodeTeam, runTimeMachine, signedPct, teamWeights, timeMachineQuery, timeMachineRanking,
  timeMachineShareText, timeMachineShareUrl, useTimeMachine, wonKr,
} from '../lib/timeMachine.js';
import { TIMEMACHINE_PAGE_META, TIMEMACHINE_PATH } from '../lib/gamesMeta.js';
import { FEATURED_GURU_ORDER, searchName } from '../lib/seo.js';
import { dateKr } from '../lib/season.js';
import { track } from '../lib/events.js';
import { josa } from '../lib/krFormat.js';
import { SITE_HOST } from '../lib/site.js';
import { useCountUp } from '../lib/useCountUp.js';

// 색 검증: dataviz validate_palette.js 통과 (흰 배경, 3색)
const SERIES = {
  team: { color: '#E11D48', label: '내 팀' },
  spy: { color: '#0369A1', label: 'S&P500 (SPY)' },
  qqq: { color: '#D97706', label: '나스닥100 (QQQ)' },
};
const PRESETS = [
  { label: '버핏만', team: [['warren-buffett', 1]] },
  { label: '국민연금만', team: [['nps', 1]] },
  { label: '드림팀 버핏 5 · 드러켄밀러 3 · 우드 2', team: [['warren-buffett', 5], ['stanley-druckenmiller', 3], ['cathie-wood', 2]] },
];
const toTeam = (list, known) => list.filter(([id]) => known[id]).map(([id, units]) => ({ id, units }));

function useWidth(fallback = 640) {
  const ref = useRef(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    if (!ref.current || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function niceTicks(lo, hi) {
  const span = Math.max(4, hi - lo);
  const step = [2, 5, 10, 20, 25, 50, 100, 200].find((s) => span / s <= 5) || 500;
  const out = [];
  for (let t = Math.floor(lo / step) * step; t <= Math.ceil(hi / step) * step + 1e-9; t += step) out.push(t);
  return out;
}

function ReturnChart({ result }) {
  const [ref, W] = useWidth();
  const [hover, setHover] = useState(null);
  const H = 280;
  const pad = { l: 46, r: 14, t: 16, b: 30 };
  const keys = ['team', 'spy', 'qqq'];
  const pct = (v) => v - 100;
  const all = keys.flatMap((k) => result[k].map(pct));
  const ticks = niceTicks(Math.min(0, ...all), Math.max(0, ...all));
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const n = result.dates.length;
  const x = (i) => pad.l + (i * (W - pad.l - pad.r)) / (n - 1);
  const y = (v) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
  const months = result.dates.map((d, i) => ({ i, m: d.slice(0, 7), label: `${Number(d.slice(5, 7))}월` })).filter((d, i, a) => i > 0 && a[i - 1].m !== d.m);
  const every = Math.max(1, Math.ceil(months.length / Math.max(3, Math.floor(W / 90))));
  const pick = (clientX, el) => {
    const r = el.getBoundingClientRect();
    const px = ((clientX - r.left) / r.width) * W;
    setHover(Math.max(0, Math.min(n - 1, Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (n - 1)))));
  };
  const h = hover;
  return (
    <div ref={ref} className="relative">
      <ul className="flex flex-wrap gap-x-4 gap-y-1 mb-2 text-[12.5px] font-bold text-zinc-800" aria-label="범례">
        {keys.map((k) => (
          <li key={k} className="inline-flex items-center gap-1.5">
            <span className="w-5 h-[4px] rounded-full" style={{ background: SERIES[k].color }} aria-hidden="true" />
            {SERIES[k].label}
          </li>
        ))}
      </ul>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        height={H}
        role="img"
        aria-label={`수익률 추이. 내 팀 ${signedPct(result.ret)}, S&P500 ${signedPct(result.spyRet)}, 나스닥100 ${signedPct(result.qqqRet)}`}
        className="font-stat touch-pan-y"
        tabIndex={0}
        onPointerMove={(e) => pick(e.clientX, e.currentTarget)}
        onPointerDown={(e) => pick(e.clientX, e.currentTarget)}
        onPointerLeave={() => setHover(null)}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          e.preventDefault();
          setHover((v) => Math.max(0, Math.min(n - 1, (v ?? n - 1) + (e.key === 'ArrowLeft' ? -1 : 1))));
        }}
        onBlur={() => setHover(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? '#71717A' : '#E7E0D0'} strokeWidth="1" />
            <text x={pad.l - 7} y={y(t) + 4} fontSize="11" textAnchor="end" fill="#52525B">
              {t > 0 ? '+' : ''}
              {t}%
            </text>
          </g>
        ))}
        {months
          .filter((_, i) => i % every === 0)
          .map((m) => (
            <text key={m.m} x={x(m.i)} y={H - 9} fontSize="11" textAnchor="middle" fill="#52525B">
              {m.label}
            </text>
          ))}
        {h !== null && <line x1={x(h)} x2={x(h)} y1={pad.t} y2={H - pad.b} stroke="#A1A1AA" strokeWidth="1" />}
        {[...keys].reverse().map((k) => (
          <path key={k} d={result[k].map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(pct(v)).toFixed(1)}`).join('')} fill="none" stroke={SERIES[k].color} strokeWidth={k === 'team' ? 3 : 2} strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {keys.map((k) => {
          const i = h ?? n - 1;
          return <circle key={k} cx={x(i)} cy={y(pct(result[k][i]))} r={k === 'team' ? 5.5 : 4} fill={SERIES[k].color} stroke="#fff" strokeWidth="2" />;
        })}
      </svg>
      {h !== null && (
        <div className="absolute pointer-events-none z-10 top-8 rounded-md bg-arcade-ink text-white px-3 py-2 text-[12px] space-y-0.5" style={x(h) > W / 2 ? { right: `${100 - (x(h) / W) * 100 + 2}%` } : { left: `${(x(h) / W) * 100 + 2}%` }}>
          <div className="font-stat text-zinc-300">{result.dates[h].replaceAll('-', '.')}</div>
          {keys.map((k) => (
            <div key={k} className="flex items-center gap-2 whitespace-nowrap">
              <span className="w-3 h-[3px] rounded-full" style={{ background: k === 'team' ? '#FB7185' : k === 'spy' ? '#7DD3FC' : '#FBBF24' }} />
              <b className="font-stat">{signedPct(pct(result[k][h]))}</b>
              <span className="text-zinc-300">{SERIES[k].label}</span>
            </div>
          ))}
        </div>
      )}
      <details className="mt-2 text-[12.5px]">
        <summary className="cursor-pointer font-bold text-zinc-700 select-none">표로 보기 (4주 간격)</summary>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full text-left font-stat">
            <thead>
              <tr className="text-zinc-600">
                <th className="py-1 pr-3">날짜</th>
                {keys.map((k) => (
                  <th key={k} className="py-1 pr-3">
                    {SERIES[k].label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.dates.map((d, i) =>
                (n - 1 - i) % 4 === 0 ? (
                  <tr key={d} className="border-t border-dashed border-zinc-300 text-zinc-900">
                    <td className="py-1 pr-3">{d}</td>
                    {keys.map((k) => (
                      <td key={k} className="py-1 pr-3">
                        {signedPct(pct(result[k][i]))}
                      </td>
                    ))}
                  </tr>
                ) : null,
              )}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

function Chips({ label, options, value, onChange, testId }) {
  return (
    <div className="space-y-1.5">
      <div className="text-[12.5px] font-extrabold text-zinc-700">{label}</div>
      <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
        {options.map((o) => (
          <button key={o.key} type="button" aria-pressed={value === o.key} onClick={() => onChange(o.key)} className={`arcade-btn h-11 px-3.5 text-[13.5px] ${value === o.key ? 'bg-arcade-ink text-arcade-gold' : 'bg-white text-zinc-900'}`} data-testid={`${testId}-${o.key}`}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function TeamBuilder({ team, setTeam, options, gurusById }) {
  const weights = teamWeights(team);
  const add = (id) => id && setTeam([...team, { id, units: Math.max(1, Math.round(team.reduce((s, t) => s + t.units, 0) / team.length)) }].slice(0, MAX_TEAM));
  const bump = (id, d) => setTeam(team.map((t) => (t.id === id ? { ...t, units: Math.max(1, Math.min(MAX_UNITS, t.units + d)) } : t)));
  return (
    <div className="space-y-2.5">
      <div className="text-[12.5px] font-extrabold text-zinc-700">
        따라 살 거장 <span className="font-stat">({team.length}/{MAX_TEAM})</span>
      </div>
      <ul className="space-y-2" data-testid="tm-team">
        {weights.map((t) => {
          const g = gurusById[t.id];
          const name = searchName(g);
          return (
            <li key={t.id} className="flex items-center gap-3 p-2 rounded-lg bg-white border-2 border-arcade-ink">
              <PortraitFrame guru={g} size={44} bounce={false} />
              <span className="flex-1 min-w-0">
                <span className="block text-[14.5px] font-black text-zinc-900 truncate">{name}</span>
                <span className="block h-2 mt-1 rounded-sm bg-zinc-200 overflow-hidden" aria-hidden="true">
                  <span className="block h-full bg-arcade-rose" style={{ width: `${t.pct}%` }} />
                </span>
              </span>
              <span className="font-stat w-11 text-right text-[15px] font-black text-zinc-900">{Math.round(t.pct)}%</span>
              {team.length > 1 && (
                <span className="flex items-center gap-1.5">
                  <button type="button" onClick={() => bump(t.id, -1)} disabled={t.units <= 1} className="arcade-btn w-9 h-9 bg-white text-[18px] disabled:opacity-40" aria-label={`${name} 비중 줄이기`}>
                    −
                  </button>
                  <button type="button" onClick={() => bump(t.id, 1)} disabled={t.units >= MAX_UNITS} className="arcade-btn w-9 h-9 bg-white text-[18px] disabled:opacity-40" aria-label={`${name} 비중 늘리기`}>
                    +
                  </button>
                  <button type="button" onClick={() => setTeam(team.filter((x) => x.id !== t.id))} className="w-8 h-9 grid place-items-center text-zinc-600 hover:text-zinc-900" aria-label={`${name} 빼기`}>
                    <Icon name="x" size={16} />
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap gap-2">
        <select value="" onChange={(e) => (team.length >= MAX_TEAM ? setTeam([{ id: e.target.value, units: 1 }]) : add(e.target.value))} className="h-11 px-3 rounded-lg bg-arcade-gold border-2 border-arcade-ink text-[13.5px] font-extrabold text-zinc-900 max-w-full" aria-label={team.length >= MAX_TEAM ? '다른 거장으로 새로 시작' : '거장 더하기'} data-testid="tm-add">
          <option value="" disabled>
            {team.length >= MAX_TEAM ? '다른 거장으로 새로 시작' : '+ 거장 더하기'}
          </option>
          {options
            .filter((g) => !team.some((t) => t.id === g.id))
            .map((g) => (
              <option key={g.id} value={g.id}>
                {searchName(g)}
              </option>
            ))}
        </select>
      </div>
    </div>
  );
}

export function TimeMachineView({ data, query = {}, tm: injected = null }) {
  const loaded = useTimeMachine();
  const tm = injected || loaded;
  const ready = data?.status === 'ready' && tm.status === 'ready';
  const [state, setState] = useState(() => ({
    team: decodeTeam(query.team),
    mode: MODES[query.mode] ? query.mode : 'filed',
    range: RANGES.some((r) => r.key === query.range) ? query.range : '1y',
    seed: SEEDS.some((s) => s.key === query.seed) ? query.seed : DEFAULT_SEED,
  }));
  const resultRef = useRef(null);
  useEffect(() => {
    track('tm_open', { once: true });
  }, []);

  const known = useMemo(() => (ready ? Object.fromEntries(Object.keys(tm.gurus).filter((id) => data.gurusById[id]).map((id) => [id, true])) : {}), [ready, tm, data]);
  const options = useMemo(() => {
    const rank = (id) => (FEATURED_GURU_ORDER.includes(id) ? FEATURED_GURU_ORDER.indexOf(id) : 99);
    return Object.keys(known).map((id) => data.gurusById[id]).sort((a, b) => rank(a.id) - rank(b.id) || searchName(a).localeCompare(searchName(b), 'ko'));
  }, [known, data]);
  const team = useMemo(() => {
    const valid = state.team.filter((t) => known[t.id]);
    return valid.length ? valid : toTeam([['warren-buffett', 1]], known).length ? toTeam([['warren-buffett', 1]], known) : options.slice(0, 1).map((g) => ({ id: g.id, units: 1 }));
  }, [state.team, known, options]);
  const view = useMemo(() => ({ ...state, team }), [state, team]);
  const result = useMemo(() => (ready && team.length ? runTimeMachine(tm, view) : null), [ready, tm, view, team]);
  const ranking = useMemo(() => (ready ? timeMachineRanking(tm, state.range).filter((r) => known[r.id]) : []), [ready, tm, state.range, known]);
  const shown = useCountUp(result?.finalWon || 0, 700);

  // 고른 값이 주소에 남아 새로고침·복사해도 같은 화면이 열린다
  function update(patch) {
    const next = { ...view, ...patch };
    setState(next);
    try {
      window.history.replaceState(null, '', `${TIMEMACHINE_PATH}?${timeMachineQuery(next)}`);
    } catch {
      /* 주소를 못 바꿔도 계산은 된다 */
    }
  }

  if (data?.status === 'loading' || tm.status === 'loading') return <LoadingBlock />;
  const header = (
    <header className="text-center space-y-3">
      <span className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-arcade-ink text-white">
        <span className="font-arcade text-[11px] text-arcade-gold">TIME MACHINE</span>
        <span className="text-[12px] font-bold">실제 13F 공시로 계산</span>
      </span>
      <h1 className="text-[30px] sm:text-[44px] font-black text-zinc-900 leading-[1.15] break-keep">
        1년 전부터
        <br className="sm:hidden" /> 버핏을 따라 샀다면?
      </h1>
      <p className="text-[15px] font-semibold text-zinc-700 break-keep">13F가 공개될 때마다 그대로 따라 샀을 때 내 계좌를 계산해요. 45일 늦은 공시, 정말 손해일까요?</p>
    </header>
  );
  if (!ready || !result) {
    return (
      <div className="w-full max-w-[980px] mx-auto px-4 py-7 md:py-10 space-y-6" data-testid="tm-view">
        {header}
        <div className="arcade-card p-6 text-center space-y-3" data-testid="tm-unavailable">
          <p className="text-[16px] font-black text-zinc-900 break-keep">오늘 계산이 아직 준비되지 않았어요</p>
          <p className="text-[13.5px] font-semibold text-zinc-700 break-keep">미국 장이 끝난 뒤 하루 한 번 새로 계산해요. 그동안 거장 순위를 둘러보세요.</p>
          <a href="/ranking" className="arcade-btn h-11 px-5 bg-arcade-gold text-zinc-900 text-[13.5px]">
            거장 순위 보기
          </a>
        </div>
      </div>
    );
  }

  const names = team.map((t) => searchName(data.gurusById[t.id]));
  const beat = Math.round((result.ret - result.spyRet) * 10) / 10;
  const last = result.dates[result.dates.length - 1];
  const rangeLabel = RANGES.find((r) => r.key === view.range).label;
  const seedLabel = SEEDS.find((s) => s.key === view.seed).label;
  // v26: 고른 기간 안에서 갈아탄 날만 (첫날 산 것은 갈아탄 게 아니다)
  const switches = (tm.gurus[team[0].id].steps || []).filter((s) => s.traded > result.dates[0]);
  const lateGood = result.delayCost > 0;

  const story = () => ({
    accent: '#18181B',
    onAccent: '#FDE68A',
    kicker: '13F TIME MACHINE',
    code: rangeLabel,
    blocks: [
      { type: 'portraits', items: team.map((t) => ({ src: localPortraitUrl(t.id), label: searchName(data.gurusById[t.id]).split(' ').pop(), sub: team.length > 1 ? `${Math.round(teamWeights(team).find((x) => x.id === t.id).pct)}%` : null, bg: '#FEF3C7' })) },
      { type: 'text', text: `${rangeLabel} 전 ${seedLabel}으로 따라 샀다면`, size: 42, weight: 800, color: '#52525B' },
      { type: 'big', value: signedPct(result.ret), size: 190, color: '#18181B' },
      { type: 'pill', text: wonKr(result.finalWon) },
      { type: 'chart', h: 260, series: [{ values: result.team, color: SERIES.team.color, main: true }, { values: result.spy, color: SERIES.spy.color }, { values: result.qqq, color: SERIES.qqq.color }] },
      { type: 'rows', rowH: 70, items: [{ label: 'S&P500', value: signedPct(result.spyRet), swatch: SERIES.spy.color }, { label: '나스닥100', value: signedPct(result.qqqRet), swatch: SERIES.qqq.color }] },
    ],
    cta: '너는 누구를 따라 살래?',
    url: `${SITE_HOST}/timemachine`,
  });

  return (
    <div className="w-full max-w-[980px] mx-auto px-4 py-7 md:py-10 space-y-6" data-testid="tm-view">
      {header}

      <section className="arcade-card p-4 sm:p-6 space-y-5" aria-label="조건 고르기">
        <div className="flex flex-wrap gap-2" role="group" aria-label="빠른 선택">
          {PRESETS.map((p) => {
            const t = toTeam(p.team, known);
            return t.length === p.team.length ? (
              <button key={p.label} type="button" onClick={() => update({ team: t })} className="arcade-btn min-h-[40px] py-1.5 px-3.5 bg-arcade-cream text-zinc-900 text-[13px] text-left">
                {p.label}
              </button>
            ) : null;
          })}
        </div>
        <div className="grid md:grid-cols-2 gap-5">
          <TeamBuilder team={team} setTeam={(t) => update({ team: t })} options={options} gurusById={data.gurusById} />
          <div className="space-y-4">
            <Chips label="넣은 돈" options={SEEDS} value={view.seed} onChange={(seed) => update({ seed })} testId="tm-seed" />
            <Chips label="기간" options={RANGES} value={view.range} onChange={(range) => update({ range })} testId="tm-range" />
          </div>
        </div>
      </section>

      <section ref={resultRef} className="arcade-card overflow-hidden" data-testid="tm-result">
        <div className="arcade-bar">
          <span className="font-arcade text-[11px] text-arcade-gold">RESULT</span>
          <span className="text-[13px] font-black truncate">{names.join(' + ')}</span>
        </div>
        <div className="p-5 sm:p-7 space-y-6">
          <div className="text-center space-y-2" aria-live="polite">
            <p className="text-[14px] font-bold text-zinc-700 break-keep">
              {rangeLabel} 전 {seedLabel} → 지금
            </p>
            <p className="text-[36px] sm:text-[52px] leading-tight font-black text-zinc-900 break-keep" data-testid="tm-final">
              {wonKr(shown)}
            </p>
            <p className="inline-flex flex-wrap justify-center gap-2 text-[14px] font-black">
              <span className={`px-2.5 py-1 rounded border-2 border-arcade-ink ${result.ret >= 0 ? 'bg-[#FFE4E6] text-[#9F1239]' : 'bg-[#E0F2FE] text-[#075985]'}`} data-testid="tm-return">
                {signedPct(result.ret)}
              </span>
              <span className="px-2.5 py-1 rounded border-2 border-arcade-ink bg-arcade-gold text-zinc-900" data-testid="tm-vs-spy">
                {beat === 0 ? 'S&P500과 같아요' : beat > 0 ? `S&P500보다 ${beat}%p 더 벌었어요` : `S&P500보다 ${Math.abs(beat)}%p 뒤처졌어요`}
              </span>
            </p>
          </div>
          <ReturnChart result={result} />
          <div className="rounded-lg border-2 border-arcade-ink bg-arcade-cream p-4 space-y-3" data-testid="tm-delay">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="언제 따라 살지">
              {Object.values(MODES).map((m) => (
                <button key={m.key} type="button" aria-pressed={view.mode === m.key} onClick={() => update({ mode: m.key })} className={`arcade-btn h-11 px-3.5 text-[13px] ${view.mode === m.key ? 'bg-arcade-ink text-arcade-gold' : 'bg-white text-zinc-900'}`} data-testid={`tm-mode-${m.key}`}>
                  {m.label}
                </button>
              ))}
            </div>
            <p className="text-[14.5px] font-bold text-zinc-800 leading-relaxed break-keep">
              공시를 보고 따라 사면 <b className="font-black text-zinc-900">{signedPct(result.filedRet)}</b>, 분기 말에 바로 샀다면 <b className="font-black text-zinc-900">{signedPct(result.instantRet)}</b>.{' '}
              {Math.abs(result.delayCost) < 0.1 ? '이번에는 차이가 거의 없었어요.' : lateGood ? `이번에는 늦게 산 쪽이 ${result.delayCost}%p 더 나았어요.` : `45일 늦은 공시의 값은 ${Math.abs(result.delayCost)}%p였어요.`}
            </p>
            {view.mode === 'instant' && <p className="text-[12.5px] font-semibold text-zinc-700 break-keep">분기 말에는 공시가 나오지 않아서 실제로는 따라 할 수 없는 가정이에요.</p>}
          </div>
          <dl className="grid grid-cols-3 gap-2 sm:gap-3 text-center">
            {[
              ['S&P500', signedPct(result.spyRet)],
              ['나스닥100', signedPct(result.qqqRet)],
              ['가장 크게 빠진 때', signedPct(result.drawdown)],
            ].map(([k, v]) => (
              <div key={k} className="arcade-inset px-2 py-3">
                <dt className="text-[11.5px] sm:text-[12.5px] font-bold text-zinc-700 break-keep">{k}</dt>
                <dd className="font-stat text-[17px] sm:text-[20px] font-black text-zinc-900">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <ShareBar
        testId="tm-share"
        primary="결과 보내기"
        title="13F 따라사기 타임머신"
        text={timeMachineShareText({ names, result, range: view.range })}
        url={(source) => timeMachineShareUrl(view, source)}
        kakao={{ title: `${josa(names.join('+'), '을', '를')} ${rangeLabel} 전부터 따라 샀다면? ${signedPct(result.ret)}`, description: `${seedLabel} → ${wonKr(result.finalWon)} · S&P500 ${signedPct(result.spyRet)}`, imageUrl: TIMEMACHINE_PAGE_META.image, buttonTitle: '나도 돌려 보기' }}
        story={{ filename: '13f-timemachine.png', spec: story }}
        onShare={(channel) => track('tm_share', { channel })}
      />

      <section className="arcade-card overflow-hidden" data-testid="tm-ranking">
        <div className="arcade-bar">
          <span className="font-arcade text-[11px] text-arcade-gold">COPYCAT RANKING</span>
          <h2 className="text-[13px] font-black">{rangeLabel} 따라 사기 순위</h2>
        </div>
        <p className="px-4 sm:px-5 py-2.5 text-[12.5px] font-bold text-zinc-700 border-b-2 border-arcade-ink bg-arcade-cream break-keep">
          공시를 보고 따라 샀을 때 수익률이에요. {ranking.length}곳 중 {ranking.filter((r) => r.beatSpy).length}곳이 S&P500({signedPct(result.spyRet)})을 이겼어요. 누르면 위에서 바로 계산해요.
        </p>
        <ol>
          {ranking.map((r) => (
            <li key={r.id} className="border-b border-dashed border-zinc-300 last:border-0">
              <button
                type="button"
                onClick={() => {
                  update({ team: [{ id: r.id, units: 1 }] });
                  resultRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
                }}
                className={`w-full flex items-center gap-3 px-4 sm:px-5 py-2.5 text-left hover:bg-arcade-paper ${team.some((t) => t.id === r.id) ? 'bg-arcade-gold' : ''}`}
              >
                <span className="font-arcade w-6 text-[13px] text-zinc-700 shrink-0">{r.rank}</span>
                <PortraitFrame guru={data.gurusById[r.id]} size={38} bounce={false} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-extrabold text-zinc-900 truncate">{searchName(data.gurusById[r.id])}</span>
                  <span className="block text-[11.5px] font-semibold text-zinc-700 truncate">분기 말에 샀다면 {signedPct(r.instant)}{r.coverage < 95 && ` · 13F의 ${r.coverage}% 반영`}</span>
                </span>
                <span className="font-stat text-[16px] font-black text-zinc-900 shrink-0">{signedPct(r.ret)}</span>
              </button>
            </li>
          ))}
        </ol>
      </section>

      <section className="arcade-card p-5 sm:p-6 space-y-3 text-[13.5px] font-semibold text-zinc-700 leading-relaxed break-keep" data-testid="tm-method">
        <h2 className="text-[16px] font-black text-zinc-900">이렇게 계산했어요</h2>
        <ul className="list-disc pl-5 space-y-2">
          <li>지금 보유 종목을 거꾸로 돌린 값이 아니에요. 지난 1년 동안 실제로 공시된 분기별 13F 보유 내역을 순서대로 따라 샀어요.</li>
          <li>
            공시가 나온 다음 거래일 종가에 비중대로 사고, 다음 공시까지 그대로 들고 있어요.
            {switches.length > 0 && ` ${josa(searchName(data.gurusById[team[0].id]), '은', '는')} ${switches.map((s) => dateKr(s.traded)).join(', ')}에 갈아탔어요.`}
          </li>
          <li>주가는 배당과 주식 분할을 반영한 종가예요. 달러 기준 수익률을 원화 금액에 그대로 곱했고, 환율·세금·수수료는 넣지 않았어요.</li>
          <li>13F의 주식만 따라 샀어요. 콜·풋 옵션, 인수·상장폐지로 가격을 구하지 못한 종목, 비중이 아주 작은 종목은 뺐어요. 13F 비중의 95%보다 적게 담은 곳은 순위에 몇 %를 반영했는지 적었고, 70%보다 적으면 싣지 않아요. 현금·채권·해외 주식·공매도는 13F에 나오지 않아 거장의 실제 수익률과 달라요. 옵션이 절반을 넘는 곳은 싣지 않아요.</li>
          <li>{dateKr(last, { withYear: true })} 종가 기준이에요. 과거 수익률은 미래를 보장하지 않고, 특정 종목이나 기관을 따라 사라는 권유가 아니에요.</li>
        </ul>
      </section>
    </div>
  );
}

export default TimeMachineView;
