// v23 13F 예측 게임 (/predict · 친구 도전장은 /predict?vs=2026Q4.01230)
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './ui.jsx';
import { LoadingBlock } from './SharedViews.jsx';
import { ShareBar } from './ShareBar.jsx';
import { AlertSignup } from './AlertSignup.jsx';
import { supabase } from '../utils/supabase.js';
import { localPortraitUrl } from '../data/guruPortraits.js';
import {
  challengeFromQuery, gradePicks, nickLabel, predictShareText, predictShareUrl, randomNick, resolveSeason, samePicks, seasonLabel, seasonPhase, timeLeft,
} from '../lib/predict.js';
import { fallbackSeason, loadBoard, loadSeasons, loadStats, readPlayer, savePlayer, submitPicks } from '../lib/predictApi.js';
import { PREDICT_PAGE_META } from '../lib/gamesMeta.js';
import { track } from '../lib/events.js';
import { dateKr, todayKst } from '../lib/season.js';
import { SITE_HOST } from '../lib/site.js';
import { getStockMeta } from '../data/koreanStockMeta.js';

const KEYS = ['A', 'B', 'C', 'D', 'E'];
const eok = (n) => `${Number(n).toLocaleString('en-US')}억 달러`;
const labelOf = (q, key) => q.choices.find((c) => c.key === key)?.label || '-';
const MIN_CROWD = 10;

function answerText(q, answer) {
  if (!answer) return '';
  return answer.map((k) => labelOf(q, k) || getStockMeta(k)?.nameKr || k).join(' · ');
}

function closeText(season) {
  return `${dateKr(season.closesAt.slice(0, 10))} 밤 12시`;
}

function QuestionFace({ q, size = 64 }) {
  if (!q.guruId) {
    return (
      <span className="shrink-0 rounded-lg border-2 border-arcade-ink bg-arcade-gold grid place-items-center text-zinc-900" style={{ width: size, height: size }} aria-hidden="true">
        <Icon name="users" size={Math.round(size * 0.45)} />
      </span>
    );
  }
  return <img src={localPortraitUrl(q.guruId)} alt="" aria-hidden="true" width={size} height={size} className="shrink-0 rounded-lg object-cover object-top border-2 border-arcade-ink bg-arcade-cream" style={{ width: size, height: size }} />;
}

// ── 문제 풀기 ─────────────────────────────────────────────────
function PlayStages({ season, initial, onSubmit, busy, error, challenger }) {
  const total = season.questions.length + 1;
  const [stage, setStage] = useState(0);
  const [picks, setPicks] = useState(initial?.picks || {});
  const [tiebreak, setTiebreak] = useState(initial?.tiebreak ?? season.tiebreak.base);
  const headRef = useRef(null);
  const q = season.questions[stage];

  function go(next) {
    setStage(next);
    headRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }
  function choose(key) {
    setPicks((p) => ({ ...p, [q.id]: key }));
    setTimeout(() => go(stage + 1), 180);
  }
  const step = season.tiebreak.step || 10;
  const clamp = (v) => Math.min(season.tiebreak.max, Math.max(season.tiebreak.min, v));

  return (
    <section className="arcade-card overflow-hidden scroll-mt-32" ref={headRef} data-testid="predict-play">
      <div className="arcade-bar">
        <span className="font-arcade text-[11px] text-arcade-gold" data-testid="predict-stage">
          STAGE {stage + 1}/{total}
        </span>
        <div className="flex gap-1" aria-hidden="true">
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className="w-6 h-2.5 rounded-sm" style={{ background: i < stage ? '#FDE68A' : i === stage ? '#FFFFFF' : '#52525B' }} />
          ))}
        </div>
      </div>
      {challenger && (
        <p className="px-5 py-2.5 bg-arcade-gold border-b-2 border-arcade-ink text-[13px] font-extrabold text-zinc-900 break-keep">친구가 도전장을 보냈어요. 다 고르면 친구 답과 비교해 드려요.</p>
      )}
      {q ? (
        <div className="p-5 sm:p-7 space-y-5">
          <div className="flex items-start gap-4">
            <QuestionFace q={q} />
            <h2 className="flex-1 text-[20px] sm:text-[24px] font-black text-zinc-900 leading-snug break-keep" data-testid="predict-question">
              {q.title}
            </h2>
          </div>
          <div className="arcade-inset px-4 py-3 flex items-start gap-2.5">
            <span className="font-arcade text-[10px] px-2 py-0.5 rounded bg-arcade-ink text-arcade-gold shrink-0 mt-0.5">HINT</span>
            <p className="text-[13px] font-bold text-zinc-800 leading-relaxed break-keep">{q.hint}</p>
          </div>
          <div className="grid sm:grid-cols-2 gap-3" role="group" aria-label="보기">
            {q.choices.map((c, i) => {
              const on = picks[q.id] === c.key;
              return (
                <button key={c.key} type="button" onClick={() => choose(c.key)} aria-pressed={on} className={`arcade-btn !justify-start min-h-[56px] px-4 py-3 text-left text-[15px] ${on ? 'bg-arcade-gold' : 'bg-white'} text-zinc-900`} data-testid={`predict-choice-${i}`}>
                  <span className="font-arcade text-[11px] w-7 h-7 rounded border-2 border-arcade-ink bg-arcade-cream grid place-items-center shrink-0">{KEYS[i]}</span>
                  <span className="font-extrabold break-keep">{c.label}</span>
                </button>
              );
            })}
          </div>
          {(stage > 0 || picks[q.id]) && (
            <div className="flex justify-between">
              {stage > 0 ? (
                <button type="button" onClick={() => go(stage - 1)} className="text-[13px] font-bold text-zinc-700 inline-flex items-center gap-1 h-10">
                  <Icon name="chevron-left" size={15} /> 이전 문제
                </button>
              ) : (
                <span />
              )}
              {picks[q.id] && (
                <button type="button" onClick={() => go(stage + 1)} className="text-[13px] font-bold text-zinc-900 inline-flex items-center gap-1 h-10">
                  다음 문제 <Icon name="chevron-right" size={15} />
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="p-5 sm:p-7 space-y-6" data-testid="predict-tiebreak">
          <div className="flex items-start gap-4">
            <QuestionFace q={season.tiebreak} />
            <h2 className="flex-1 text-[20px] sm:text-[24px] font-black text-zinc-900 leading-snug break-keep">{season.tiebreak.title}</h2>
          </div>
          <p className="text-[13.5px] font-bold text-zinc-700 break-keep">{season.tiebreak.hint}</p>
          <div className="text-center space-y-4">
            <output htmlFor="predict-tb" className="block font-stat text-[34px] sm:text-[42px] font-black text-zinc-900">
              {eok(tiebreak)}
            </output>
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => setTiebreak((v) => clamp(v - step))} className="arcade-btn w-12 h-12 bg-white text-[22px] shrink-0" aria-label={`${step}억 달러 줄이기`}>
                −
              </button>
              <input id="predict-tb" type="range" min={season.tiebreak.min} max={season.tiebreak.max} step={step} value={tiebreak} onChange={(e) => setTiebreak(Number(e.target.value))} aria-label="버크셔 해서웨이 13F 총액 (억 달러)" className="flex-1 min-w-0 h-10 accent-[#E11D48]" />
              <button type="button" onClick={() => setTiebreak((v) => clamp(v + step))} className="arcade-btn w-12 h-12 bg-white text-[22px] shrink-0" aria-label={`${step}억 달러 늘리기`}>
                +
              </button>
            </div>
          </div>
          {error && (
            <p role="alert" className="text-[13.5px] font-bold text-[#BE123C] text-center break-keep">
              {error}
            </p>
          )}
          <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-3">
            <button type="button" onClick={() => go(stage - 1)} className="text-[13px] font-bold text-zinc-700 inline-flex items-center justify-center gap-1 h-10">
              <Icon name="chevron-left" size={15} /> 이전 문제
            </button>
            <button type="button" disabled={busy} onClick={() => onSubmit({ picks, tiebreak })} className="arcade-btn h-14 px-8 bg-arcade-rose text-white text-[16px] disabled:opacity-60" data-testid="predict-submit">
              <span className="font-arcade text-[13px]">LOCK IN</span> {busy ? '내는 중…' : '이대로 예측 내기'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

// ── 내 예측표 ─────────────────────────────────────────────────
const STATE_STYLE = {
  hit: ['정답', 'bg-[#DCFCE7] text-[#14532D]'],
  miss: ['땡', 'bg-[#FFE4E6] text-[#9F1239]'],
  void: ['모두 정답', 'bg-arcade-gold text-zinc-900'],
};

function Ticket({ season, entry, nick, grade, stats, friend, onNick }) {
  const crowd = stats?.participants >= MIN_CROWD ? stats : null;
  return (
    <section className="arcade-card overflow-hidden" data-testid="predict-ticket">
      <div className="arcade-bar">
        <span className="font-arcade text-[11px] text-arcade-gold">MY TICKET · {season.id}</span>
        <span className="text-[13px] font-black truncate" data-testid="predict-nick">
          {nickLabel(nick)}
        </span>
      </div>
      {onNick && (
        <div className="arcade-subbar !py-2">
          <span className="text-[12.5px] font-bold text-zinc-700 break-keep">순위표에는 이 별명으로 나와요.</span>
          <button type="button" onClick={onNick} className="arcade-btn h-9 px-3 bg-white text-zinc-900 text-[12.5px] shrink-0" data-testid="predict-reroll">
            <Icon name="rotate-ccw" size={13} /> 별명 바꾸기
          </button>
        </div>
      )}
      <ul>
        {season.questions.map((q) => {
          const row = grade?.rows.find((r) => r.id === q.id);
          const st = STATE_STYLE[row?.state];
          const dist = crowd?.picks?.[q.id];
          const pct = dist ? Math.round(((dist[entry.picks[q.id]] || 0) / crowd.participants) * 100) : null;
          const theirs = friend?.[q.id];
          return (
            <li key={q.id} className="flex items-center gap-3 px-4 sm:px-5 py-3 border-b border-dashed border-zinc-300">
              <QuestionFace q={q} size={44} />
              <div className="min-w-0 flex-1">
                <div className="text-[12.5px] font-bold text-zinc-600 break-keep">{q.short || q.title}</div>
                <div className="text-[15.5px] font-black text-zinc-900 break-keep">{labelOf(q, entry.picks[q.id])}</div>
                {theirs && (
                  <div className="text-[12.5px] font-bold text-zinc-700 break-keep">
                    친구는 {labelOf(q, theirs)} {theirs === entry.picks[q.id] ? '(같은 답)' : ''}
                  </div>
                )}
                {pct !== null && <div className="text-[12px] font-bold text-zinc-600">참가자 {pct}%가 같은 답</div>}
                {row?.answer && <div className="text-[12.5px] font-bold text-zinc-700 break-keep">답: {answerText(q, row.answer)}</div>}
              </div>
              {st && <span className={`shrink-0 text-[12px] font-black px-2 py-1 rounded border-2 border-arcade-ink ${st[1]}`}>{st[0]}</span>}
            </li>
          );
        })}
        <li className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 text-[13.5px] font-bold text-zinc-700">
          <span>동점 문제 · 버크셔 13F 총액</span>
          <span className="font-stat font-black text-zinc-900">{eok(entry.tiebreak)}</span>
        </li>
      </ul>
    </section>
  );
}

function Board({ board, season }) {
  if (!board?.top) return null;
  const me = board.me;
  return (
    <section className="arcade-card overflow-hidden" data-testid="predict-board">
      <div className="arcade-bar">
        <span className="font-arcade text-[11px] text-arcade-gold">HIGH SCORES · {season.id}</span>
        <span className="text-[13px] font-black">참가 {Number(board.participants || 0).toLocaleString('en-US')}명</span>
      </div>
      {board.top.length === 0 ? (
        <p className="px-5 py-8 text-center text-[13.5px] font-bold text-zinc-600">이번 시즌에는 참가자가 없었어요.</p>
      ) : (
        <ol>
          {board.top.map((r) => {
            const mine = me && me.rank === r.rank;
            return (
              <li key={r.rank} className={`flex items-center gap-3 px-4 sm:px-5 py-2.5 border-b border-dashed border-zinc-300 last:border-0 ${mine ? 'bg-arcade-gold' : ''}`}>
                <span className="font-arcade w-9 text-[14px] text-zinc-900">{r.rank}</span>
                <span className="flex-1 min-w-0 truncate text-[14px] font-extrabold text-zinc-900">
                  {nickLabel(r.nick)}
                  {mine && ' (나)'}
                </span>
                <span className="text-right">
                  <span className="block font-stat text-[15px] font-black text-zinc-900">{r.score}점</span>
                  {r.diff != null && <span className="block text-[11px] font-bold text-zinc-600">오차 {Number(r.diff).toLocaleString('en-US')}억</span>}
                </span>
              </li>
            );
          })}
          {me && !board.top.some((r) => r.rank === me.rank) && (
            <li className="flex items-center gap-3 px-4 sm:px-5 py-3 bg-arcade-gold border-t-2 border-arcade-ink">
              <span className="font-arcade w-9 text-[14px]">{me.rank}</span>
              <span className="flex-1 truncate text-[14px] font-extrabold text-zinc-900">{nickLabel(me.nick)} (나)</span>
              <span className="font-stat text-[15px] font-black">{me.score}점</span>
            </li>
          )}
        </ol>
      )}
    </section>
  );
}

function HowTo({ season }) {
  return (
    <section className="arcade-card p-5 sm:p-6 space-y-3">
      <h2 className="text-[16px] font-black text-zinc-900">채점은 이렇게 해요</h2>
      <ul className="space-y-2 text-[13.5px] font-semibold text-zinc-700 leading-relaxed break-keep list-disc pl-5">
        <li>답은 {seasonLabel(season.id)} 말 기준 SEC 13F 공시로만 정해요. 공시 마감은 {dateKr(season.deadline, { withYear: true })}이에요.</li>
        <li>한 문제에 20점, 모두 맞히면 100점이에요. 점수가 같으면 동점 문제를 더 가깝게 맞힌 사람이 위예요.</li>
        <li>마감 뒤 7일까지 공시로 확인되지 않는 문제는 모두 정답으로 쳐요.</li>
        <li>가입도 이름도 받지 않아요. 별명은 정해진 낱말로 만들어지고, 참가 기록은 이 브라우저로만 구분해요. 상금이나 상품은 없어요.</li>
      </ul>
    </section>
  );
}

export function PredictView({ data, vs = null, client = supabase, now = null }) {
  const clock = useMemo(() => now || new Date(), [now]);
  const [{ seasons, ready }, setSeasons] = useState({ seasons: [fallbackSeason()], ready: false });
  const [player, setPlayer] = useState(() => readPlayer());
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [stats, setStats] = useState(null);
  const [board, setBoard] = useState(null);

  useEffect(() => {
    let alive = true;
    track('predict_open', { once: true });
    loadSeasons(client).then((r) => alive && setSeasons({ seasons: r.seasons, ready: true }));
    return () => {
      alive = false;
    };
  }, [client]);

  // 지금 받는 시즌이 있으면 그 시즌, 없으면 가장 최근 시즌
  const season = seasons.find((s) => seasonPhase(s, clock) === 'open') || seasons[0];
  const lastGraded = seasons.find((s) => s.id !== season.id && s.status === 'graded') || null;
  const phase = seasonPhase(season, clock);
  const entry = player.entries[season.id] || null;
  const friend = useMemo(() => challengeFromQuery(season, vs), [season, vs]);
  const boardSeason = phase === 'graded' ? season : lastGraded;
  const boardId = boardSeason?.id || null;

  const refreshStats = useCallback(() => loadStats(client, season.id).then((s) => s && setStats(s)), [client, season.id]);
  useEffect(() => {
    if (ready) refreshStats();
  }, [ready, refreshStats]);
  useEffect(() => {
    if (!ready || !boardId) return undefined;
    let alive = true;
    loadBoard(client, boardId, player.token).then((b) => alive && setBoard(b));
    return () => {
      alive = false;
    };
  }, [ready, boardId, client, player.token]);
  useEffect(() => {
    if (friend) track('predict_challenge', { once: true });
  }, [friend]);

  // v25: 서버가 쉬는 동안 낸 답은 이 브라우저에만 있다. 다시 열었을 때 자동으로 보낸다 (전에는 순위표에서 조용히 빠졌다)
  const unsent = ready && phase === 'open' && entry?.synced === false ? entry : null;
  useEffect(() => {
    if (!unsent) return undefined;
    let alive = true;
    submitPicks(client, { season, token: player.token, nick: player.nick, picks: unsent.picks, tiebreak: unsent.tiebreak }).then((r) => {
      if (!alive || r.status !== 'ok') return;
      setPlayer((p) => {
        const next = { ...p, entries: { ...p.entries, [season.id]: { ...unsent, synced: true } } };
        savePlayer(next);
        return next;
      });
      refreshStats();
    });
    return () => {
      alive = false;
    };
    // 화면을 열 때 한 번만 (방금 실패한 답을 곧바로 되풀이해 보내지 않는다)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, season.id]);

  // 채점: 서버가 확정한 답이 있으면 그것, 없으면 화면이 가진 공시로 지금까지 나온 것만
  const live = useMemo(() => (phase === 'locked' ? resolveSeason(season, data, { today: todayKst(clock) }) : null), [phase, season, data, clock]);
  const grade = entry && phase !== 'open' ? gradePicks(season, entry.picks, season.answers || live?.answers, { final: phase === 'graded' }) : null;

  async function submit({ picks, tiebreak }) {
    setBusy(true);
    setError(null);
    const r = await submitPicks(client, { season, token: player.token, nick: player.nick, picks, tiebreak });
    setBusy(false);
    if (r.status === 'closed') return setError('방금 마감됐어요. 다음 시즌에 만나요.');
    if (r.status === 'busy') return setError('지금 참가자가 몰려 있어요. 잠시 뒤 다시 눌러 주세요.');
    if (r.status === 'invalid') return setError('답을 읽지 못했어요. 새로고침한 뒤 다시 골라 주세요.');
    const next = { ...player, entries: { ...player.entries, [season.id]: { picks, tiebreak, at: new Date().toISOString(), synced: r.status === 'ok' } } };
    savePlayer(next);
    setPlayer(next);
    setEditing(false);
    track('predict_submit');
    if (r.participants) setStats((s) => ({ ...(s || {}), participants: r.participants }));
    refreshStats();
    window.scrollTo?.({ top: 0 });
    return undefined;
  }

  // 별명은 마감 전까지 바꿀 수 있다. 이미 낸 답이 있으면 서버에도 같이 고친다
  async function reroll() {
    const next = { ...player, nick: randomNick() };
    savePlayer(next);
    setPlayer(next);
    if (entry && phase === 'open') await submitPicks(client, { season, token: next.token, nick: next.nick, picks: entry.picks, tiebreak: entry.tiebreak });
  }

  // v25: 서버에서 지금 시즌을 받기 전에 지난 시즌 문제를 잠깐 보여 주지 않는다
  if (!season || (!ready && phase !== 'open')) return <LoadingBlock />;
  const left = timeLeft(season.closesAt, clock);
  const q4 = seasonLabel(season.id);
  const playing = phase === 'open' && (!entry || editing);
  const shareable = entry && season;
  const people = stats?.participants >= MIN_CROWD ? stats.participants : null;

  const story = () => ({
    accent: '#E11D48',
    onAccent: '#FFFFFF',
    kicker: '13F PREDICT',
    code: season.id,
    blocks: [
      { type: 'text', text: grade && !grade.waiting ? `${season.questions.length}문제 중 ${grade.hits}개 적중` : '거장들의 다음 매매, 나는 이렇게 걸었다', size: 56, weight: 900 },
      { type: 'portraits', items: ['warren-buffett', 'nps', 'stanley-druckenmiller'].map((id, i) => ({ src: localPortraitUrl(id), label: ['버핏', '국민연금', '드러켄밀러'][i], bg: '#FEF3C7' })) },
      { type: 'rows', items: season.questions.map((q) => ({ label: q.short || q.title, value: labelOf(q, entry.picks[q.id]) })) },
      { type: 'pill', text: nickLabel(player.nick), size: 40 },
    ],
    cta: '나보다 많이 맞힐 수 있어?',
    url: `${SITE_HOST}/predict`,
  });

  return (
    <div className="w-full max-w-[860px] mx-auto px-4 py-7 md:py-10 space-y-6" data-testid="predict-view">
      <header className="text-center space-y-3">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-arcade-ink text-white">
            <span className="font-arcade text-[11px] text-arcade-gold">13F PREDICT</span>
            <span className="text-[12px] font-bold">{q4}</span>
          </span>
          <span className="px-3 py-1 rounded-md border-2 border-arcade-ink bg-arcade-gold text-[12px] font-black text-zinc-900" data-testid="predict-clock">
            {phase === 'open' ? (left.days > 0 ? `마감까지 ${left.days}일` : `마감까지 ${left.hours}시간 ${left.minutes}분`) : phase === 'locked' ? '마감 · 공시 기다리는 중' : '채점 완료'}
          </span>
        </div>
        <h1 className="text-[30px] sm:text-[44px] font-black text-zinc-900 leading-[1.15] break-keep">
          거장들의 다음 매매,
          <br className="sm:hidden" /> 맞혀 볼래요?
        </h1>
        <p className="text-[15px] font-semibold text-zinc-700 break-keep">
          {phase === 'open'
            ? `거장들은 이미 샀고, 공개는 2월이에요. 답을 먼저 걸어 두면 공시가 뜨는 대로 채점해 드려요.`.replace('2월', `${Number(season.deadline.slice(5, 7))}월`)
            : phase === 'locked'
              ? `13F 마감은 ${dateKr(season.deadline)}이에요. 공시가 나오는 대로 정답이 하나씩 열려요.`
              : `${q4} 공시로 채점을 마쳤어요.`}
        </p>
        {people && <p className="text-[13px] font-bold text-zinc-700">지금까지 {people.toLocaleString('en-US')}명 참가</p>}
      </header>

      {playing && <PlayStages key={season.id} season={season} initial={entry} onSubmit={submit} busy={busy} error={error} challenger={Boolean(friend)} />}

      {!playing && entry && (
        <>
          {phase === 'open' && (
            <div className="arcade-card p-5 bg-[#DCFCE7] text-center space-y-1" role="status" data-testid="predict-done">
              <p className="text-[18px] font-black text-zinc-900 break-keep">{entry.synced === false ? '예측을 이 브라우저에 저장했어요' : '예측을 받았어요!'}</p>
              <p className="text-[13.5px] font-semibold text-zinc-800 break-keep">
                {entry.synced === false ? '지금은 순위표에 올리지 못했어요. 공시가 나오면 여기서 채점해 드려요.' : `${closeText(season)}까지는 고칠 수 있어요.`}
              </p>
            </div>
          )}
          {grade && (
            <div className="arcade-card p-5 text-center space-y-1" data-testid="predict-score">
              <div className="font-arcade text-[11px] text-zinc-600">{grade.waiting ? 'LIVE SCORE' : 'FINAL SCORE'}</div>
              <p className="font-arcade text-[56px] leading-none text-zinc-900">
                {grade.hits}/{season.questions.length}
              </p>
              <p className="text-[14px] font-bold text-zinc-700">{grade.waiting ? `아직 ${grade.waiting}문제가 남았어요.` : `${grade.points}점`}</p>
            </div>
          )}
          {friend && (
            <p className="arcade-card p-4 bg-arcade-gold text-center text-[15px] font-black text-zinc-900 break-keep" data-testid="predict-friend">
              {samePicks(season, entry.picks, friend) === season.questions.length
                ? '친구와 답이 모두 같아요. 동점 문제가 승부를 가려요.'
                : `친구와 ${season.questions.length}문제 중 ${samePicks(season, entry.picks, friend)}개가 같아요. 누가 이길까요?`}
            </p>
          )}
          <Ticket season={season} entry={entry} nick={player.nick} grade={grade} stats={stats} friend={friend} onNick={phase === 'open' ? reroll : null} />
          {shareable && (
            <ShareBar
              testId="predict-share"
              primary={grade && !grade.waiting ? '결과 자랑하기' : '친구에게 도전장 보내기'}
              title="13F 예측 게임"
              text={predictShareText(season, entry.picks, grade)}
              url={(source) => predictShareUrl(season, entry.picks, source)}
              kakao={{ title: '거장들의 다음 매매, 누가 더 많이 맞힐까?', description: `${q4} 13F 예측 게임 · 5문제 · 1분`, imageUrl: PREDICT_PAGE_META.image, buttonTitle: '도전 받기' }}
              story={{ filename: `13f-predict-${season.id}.png`, spec: story }}
              onShare={(channel) => track('predict_share', { channel })}
            />
          )}
          {phase === 'open' && (
            <div className="text-center">
              <button type="button" onClick={() => setEditing(true)} className="text-[13.5px] font-bold text-zinc-800 underline h-10" data-testid="predict-edit">
                답 고치기
              </button>
            </div>
          )}
        </>
      )}

      {!playing && !entry && (
        <div className="arcade-card p-6 text-center space-y-3" data-testid="predict-missed">
          <p className="text-[17px] font-black text-zinc-900 break-keep">{phase === 'locked' ? '이번 시즌은 마감됐어요' : '다음 시즌을 준비하고 있어요'}</p>
          <p className="text-[13.5px] font-semibold text-zinc-700 break-keep">{phase === 'locked' ? '채점이 끝나면 다음 분기 문제가 바로 열려요.' : '새 분기 문제가 곧 열려요.'} 아래에서 메일을 신청해 두면 새 공시 소식을 받을 수 있어요.</p>
        </div>
      )}

      <Board board={board} season={boardSeason || season} />

      {!playing && <AlertSignup sourcePage="home" />}
      <HowTo season={season} />
    </div>
  );
}

export default PredictView;
