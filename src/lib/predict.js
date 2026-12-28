// ─────────────────────────────────────────────────────────────
// v23 13F 예측 게임 (순수 모듈 — 화면·동기화 스크립트·테스트 공용)
//
//   * 한 시즌 = 한 분기. 문제 5개 + 동점 문제 1개. 답은 그 분기 SEC 13F 공시로만 정한다.
//   * 문제는 시즌을 열 때 한 번 만들어 고정한다 (predict_seasons 테이블, 첫 시즌은 data/predictSeasons.js).
//     그 뒤 정정 공시로 데이터가 바뀌어도 문제와 보기는 그대로다.
//   * 마감은 13F 마감일 11일 전 23:59(한국 시간). 문제에 나온 기관이 공시를 내기 전에 닫는다.
//   * 채점은 문제에 나온 기관이 모두 공시하면. 마감 7일 뒤까지도 안 나온 문제는 모두 정답으로 친다.
// ─────────────────────────────────────────────────────────────
import { datasetMainPeriod, isStock, periodQuarter, quarterLabelKr, rankTopBuys } from './consensus.js';
import { getStockMeta } from '../data/koreanStockMeta.js';
import { isUnmappedCusip, josa } from './krFormat.js';
import { isGoneKind } from './activity.js';
import { matchKey } from './guruMatch.js';
import { addDays, filingDeadline, quarterEndAfter } from './season.js';
import { buildShareUrl } from './share.js';
import { PREDICT_PATH } from './gamesMeta.js';

export const OTHER = 'OTHER';
export const POINTS_PER_QUESTION = 20;
export const CLOSE_DAYS_BEFORE = 11;
export const VOID_DAYS_AFTER = 7;
/** 주식 수가 이만큼(%) 넘게 바뀌어야 늘림·줄임으로 본다 */
export const ACTION_THRESHOLD_PCT = 1;

export const ACTION_CHOICES = [
  { key: 'up', label: '더 샀다' },
  { key: 'same', label: '거의 그대로' },
  { key: 'down', label: '일부 팔았다' },
  { key: 'exit', label: '전부 팔았다' },
];
export const COUNT_CHOICES = [
  { key: '0', label: '0개' },
  { key: '1', label: '1개' },
  { key: '2', label: '2개' },
  { key: '3+', label: '3개 이상' },
];

/** '2026-12-31' → '2026Q4' */
export const seasonIdOf = (period) => String(periodQuarter(period) || '').replace('-', '');
/** '2026Q4' → '2026년 4분기' */
export const seasonLabel = (id) => quarterLabelKr(String(id || '').replace(/^(\d{4})Q/, '$1-Q'));
const shortQuarter = (id) => `${String(id || '').slice(-1)}분기`;

/** 같은 회사끼리 합쳤으니 '알파벳 A' 가 아니라 '알파벳' */
const nameKr = (key, fallback) => String(getStockMeta(key)?.nameKr || fallback || key).replace(/ [A-C]$/, '');
const guruName = (data, id) => data.gurusById?.[id]?.nameKr || id;
/** '워런 버핏' → '버핏' (카드에 쓰는 짧은 이름) */
const familyName = (data, id) => guruName(data, id).split(' ').pop();

/** 한 기관의 현물을 같은 회사끼리 합친다 → [{ key, name, weight, shares, prevShares, isNew, pct }] */
export function companyRows(holdings) {
  const map = new Map();
  for (const h of holdings || []) {
    if (!isStock(h) || isUnmappedCusip(h.ticker)) continue;
    const key = matchKey(h.ticker);
    const cur = map.get(key) || { key, name: nameKr(key, h.companyName), weight: 0, rows: [] };
    cur.weight += Math.max(0, Number(h.weight) || 0);
    cur.rows.push(h);
    map.set(key, cur);
  }
  return [...map.values()]
    .map((c) => {
      const held = c.rows.filter((h) => !isGoneKind(h.kind));
      return { ...c, held: held.length > 0, isNew: held.length > 0 && c.rows.every((h) => h.kind === 'new'), action: actionOf(c.rows) };
    })
    .sort((a, b) => b.weight - a.weight);
}

function actionOf(rows) {
  const held = rows.filter((h) => !isGoneKind(h.kind));
  if (!held.length) return 'exit';
  // 같은 회사 주식이 여러 종류면 비중이 가장 큰 쪽의 움직임을 본다
  const main = [...held].sort((a, b) => (b.weight || 0) - (a.weight || 0))[0];
  const pct = Math.abs(Number(main.pct) || 0);
  if (main.kind === 'new') return 'up';
  if (main.kind === 'add') return pct > ACTION_THRESHOLD_PCT || main.pct == null ? 'up' : 'same';
  if (main.kind === 'reduce') return pct > ACTION_THRESHOLD_PCT || main.pct == null ? 'down' : 'same';
  return 'same';
}

const topConsensusBuys = (data) => rankTopBuys((data.consensusStocks || []).filter((s) => !isUnmappedCusip(s.ticker)), 50);

// ── 문제 만들기 ───────────────────────────────────────────────
/** 자기 회사 주식처럼 사고팔 일이 없는 종목 */
const NOT_ASKED = { 'bill-ackman': new Set(['PS']) };
const OUTSIZED_WEIGHT = 20;

/** 물어볼 종목: 비중 20%가 넘는 1위가 있으면 그 종목, 없으면 지난 분기에 가장 크게 움직인 종목 */
function actionTarget(data, guruId) {
  const rows = companyRows(data.holdingsByGuru?.[guruId]).filter((c) => c.held && !NOT_ASKED[guruId]?.has(c.key));
  if (!rows.length || rows[0].weight >= OUTSIZED_WEIGHT) return rows[0] || null;
  const moved = (c) => c.weight * Math.min(100, Math.max(0, ...c.rows.map((h) => (h.kind === 'add' || h.kind === 'reduce' ? Number(h.pct) || 0 : 0))));
  return rows.slice(0, 10).sort((a, b) => moved(b) - moved(a) || b.weight - a.weight)[0];
}

const LAST_ACTION = { up: '더 샀어요', same: '거의 그대로 뒀어요', down: '일부 팔았어요', exit: '전부 팔았어요' };

/**
 * 가장 최근 분기 데이터로 다음 분기 문제를 만든다.
 * @returns {{ id, period, questions, tiebreak, opensAt, closesAt, deadline } | null}
 */
export function buildPredictSeason(data, { now = new Date() } = {}) {
  if (data?.status !== 'ready' || !data.latestPeriod) return null;
  const base = data.latestPeriod;
  const period = quarterEndAfter(base);
  const id = seasonIdOf(period);
  const q = shortQuarter(id);
  const lastQ = shortQuarter(seasonIdOf(base));
  const isCurrent = (gid) => data.gurusById?.[gid]?.periodOfReport === base && data.holdingsByGuru?.[gid]?.length;
  const questions = [];
  const push = (x) => x && questions.push({ id: `q${questions.length + 1}`, ...x });

  if (isCurrent('warren-buffett')) {
    const news = companyRows(data.holdingsByGuru['warren-buffett']).filter((c) => c.isNew);
    push({
      type: 'new_count',
      guruId: 'warren-buffett',
      short: `${familyName(data, 'warren-buffett')}의 새 종목`,
      title: `${josa(guruName(data, 'warren-buffett'), '은', '는')} ${q}에 새 종목을 몇 개 샀을까?`,
      hint: news.length ? `${lastQ}에는 새로 산 종목이 ${news.length}개였어요 (${news.slice(0, 2).map((c) => c.name).join(', ')}).` : `${lastQ}에는 새로 산 종목이 없었어요.`,
      choices: COUNT_CHOICES,
    });
  }
  if (isCurrent('nps')) {
    const top = companyRows(data.holdingsByGuru.nps).filter((c) => c.held).slice(0, 3);
    push({
      type: 'top_holding',
      guruId: 'nps',
      short: `${familyName(data, 'nps')} 1위 종목`,
      title: `${q} 말, 국민연금이 가장 크게 담은 미국주식은?`,
      hint: `${lastQ} 말에는 ${top.map((c, i) => `${i + 1}위 ${c.name} ${Math.round(c.weight * 10) / 10}%`).join(', ')}였어요.`,
      choices: [...top.map((c) => ({ key: c.key, label: c.name })), { key: OTHER, label: '다른 종목' }],
    });
  }
  for (const gid of ['stanley-druckenmiller', 'bill-ackman', 'david-tepper']) {
    if (questions.length >= 4 || !isCurrent(gid)) continue;
    const top = actionTarget(data, gid);
    if (!top) continue;
    push({
      type: 'action',
      guruId: gid,
      ticker: top.key,
      short: `${familyName(data, gid)}의 ${top.name}`,
      title: `${josa(guruName(data, gid), '은', '는')} ${q}에 ${josa(top.name, '을', '를')} 어떻게 했을까?`,
      hint: `${lastQ}에는 ${LAST_ACTION[top.action]}. ${lastQ} 말 비중은 ${Math.round(top.weight * 10) / 10}%예요. 주식 수가 1% 넘게 바뀌어야 늘림·줄임으로 봐요.`,
      choices: ACTION_CHOICES,
    });
  }
  {
    const top = topConsensusBuys(data).slice(0, 3);
    if (top.length === 3) {
      push({
        type: 'top_buy',
        short: '거장 최다 매수',
        title: `${q}에 가장 많은 거장이 산 종목은?`,
        hint: `${lastQ}에는 ${top.map((s) => `${s.nameKr || s.companyName} ${s.buyCount}곳`).join(', ')} 순이었어요. 초대형 퀀트와 연기금은 빼고 세요. 공동 1위는 모두 정답이에요.`,
        choices: [...top.map((s) => ({ key: s.ticker, label: s.nameKr || s.companyName })), { key: OTHER, label: '다른 종목' }],
      });
    }
  }
  if (questions.length < 3) return null;

  const total = Number(data.gurusById?.['warren-buffett']?.portfolioValueUsd) || 0;
  const eok = Math.round(total / 1e8 / 10) * 10; // 억 달러, 10단위
  const deadline = filingDeadline(period);
  return {
    id,
    period,
    questions,
    tiebreak: {
      guruId: 'warren-buffett',
      title: `동점 문제: ${q} 말 버크셔 해서웨이 13F 총액은 몇 억 달러?`,
      hint: `${lastQ} 말에는 ${eok.toLocaleString('en-US')}억 달러였어요. 점수가 같으면 더 가깝게 맞힌 사람이 위예요.`,
      min: Math.round((eok * 0.7) / 10) * 10,
      max: Math.round((eok * 1.3) / 10) * 10,
      step: 10,
      base: eok,
    },
    opensAt: now.toISOString(),
    closesAt: `${addDays(deadline, -CLOSE_DAYS_BEFORE)}T23:59:59+09:00`,
    deadline,
  };
}

// ── 채점 ─────────────────────────────────────────────────────
/**
 * 공시 데이터로 답을 정한다. 아직 공시 전이면 null. today = 한국 날짜 'YYYY-MM-DD'
 * answers[q.id] = 정답 key 배열 (공동 1위면 여러 개)
 */
export function resolveSeason(season, data, { today = null } = {}) {
  const out = { answers: {}, tiebreak: null, resolved: 0, total: season?.questions?.length || 0, complete: false };
  if (!season || data?.status !== 'ready') return out;
  const filed = (gid) => data.gurusById?.[gid]?.periodOfReport === season.period && data.holdingsByGuru?.[gid]?.length;
  for (const q of season.questions) {
    let ans = null;
    if (q.type === 'top_buy') {
      // 거장들이 거의 다 낸 뒤에야 1위가 정해진다: 13F 마감이 지나고, 집계 기준 분기가 이번 시즌일 때
      if (today && today > filingDeadline(season.period) && datasetMainPeriod(data.gurus) === season.period) {
        const top = topConsensusBuys(data);
        const best = top.filter((s) => s.buyCount === top[0]?.buyCount).map((s) => s.ticker);
        ans = toChoiceKeys(q, best);
      }
    } else if (filed(q.guruId)) {
      const rows = companyRows(data.holdingsByGuru[q.guruId]);
      if (q.type === 'new_count') {
        const n = rows.filter((c) => c.isNew).length;
        ans = [n >= 3 ? '3+' : String(n)];
      } else if (q.type === 'top_holding') {
        ans = toChoiceKeys(q, [rows.find((c) => c.held)?.key].filter(Boolean));
      } else if (q.type === 'action') {
        ans = [rows.find((c) => c.key === q.ticker)?.action || 'exit'];
      }
    }
    out.answers[q.id] = ans?.length ? ans : null;
    if (out.answers[q.id]) out.resolved += 1;
  }
  if (filed(season.tiebreak?.guruId)) out.tiebreak = Math.round((Number(data.gurusById[season.tiebreak.guruId].portfolioValueUsd) || 0) / 1e8);
  out.complete = out.resolved === out.total && out.tiebreak !== null;
  return out;
}

function toChoiceKeys(q, tickers) {
  const known = new Set(q.choices.map((c) => c.key));
  return [...new Set(tickers.map((t) => (known.has(t) ? t : OTHER)))];
}

/** 이제 채점을 확정해도 되는지 (다 나왔거나, 13F 마감이 지난 지 7일이 넘었거나) */
export function canFinalize(season, resolved, today) {
  return Boolean(resolved?.complete || (today && season && today >= addDays(filingDeadline(season.period), VOID_DAYS_AFTER)));
}

/**
 * 내 답 채점. answers 값이 null 이면 아직 모름, 확정(final) 뒤의 null 은 모두 정답.
 * @returns {{ rows: [{ id, pick, answer, state: 'hit'|'miss'|'wait'|'void' }], hits, points, max, waiting }}
 */
export function gradePicks(season, picks, answers = {}, { final = false } = {}) {
  const rows = season.questions.map((q) => {
    const answer = answers?.[q.id] || null;
    const pick = picks?.[q.id] ?? null;
    const state = !answer ? (final ? 'void' : 'wait') : answer.includes(pick) ? 'hit' : 'miss';
    return { id: q.id, pick, answer, state };
  });
  const hits = rows.filter((r) => r.state === 'hit' || r.state === 'void').length;
  return { rows, hits, points: Math.round((100 * hits) / rows.length), max: 100, waiting: rows.filter((r) => r.state === 'wait').length };
}

/** 'open' 받는 중 · 'locked' 마감, 공시 기다리는 중 · 'graded' 채점 끝 */
export function seasonPhase(season, now = new Date()) {
  if (!season) return 'none';
  if (season.status === 'graded') return 'graded';
  return now.getTime() < new Date(season.closesAt).getTime() ? 'open' : 'locked';
}

export function timeLeft(iso, now = new Date()) {
  const ms = Math.max(0, new Date(iso).getTime() - now.getTime());
  return { ms, days: Math.floor(ms / 86400000), hours: Math.floor(ms / 3600000) % 24, minutes: Math.floor(ms / 60000) % 60 };
}

/** 예측 게임 카드 배지: 마감 60일 전부터 D-day, 마감 뒤 채점 중, 채점이 끝나면 결과 */
export function predictBadge(season, clock) {
  const phase = seasonPhase(season, clock);
  if (phase === 'locked') return 'GRADING';
  if (phase === 'graded') return 'RESULT';
  const { days } = timeLeft(season.closesAt, clock);
  return days < 60 ? `D-${days}` : 'PREDICT';
}

/** DB 행 → 앱 모델 */
export function mapSeasonRow(r) {
  if (!r?.id || !Array.isArray(r.questions) || !r.questions.length) return null;
  return {
    id: r.id,
    period: r.period,
    questions: r.questions,
    tiebreak: r.tiebreak,
    opensAt: r.opens_at,
    closesAt: r.closes_at,
    deadline: filingDeadline(r.period),
    status: r.status,
    answers: r.answers || null,
    tiebreakAnswer: r.tiebreak_answer == null ? null : Number(r.tiebreak_answer),
  };
}

// ── 친구에게 도전장: 내 답을 숫자 몇 개로 줄여 주소에 넣는다 ─────
/** { q1:'0', q2:'NVDA', … } → '01230' (보기 순번). 하나라도 비면 null */
export function encodePicks(season, picks) {
  const digits = season.questions.map((q) => q.choices.findIndex((c) => c.key === picks?.[q.id]));
  return digits.some((d) => d < 0 || d > 9) ? null : digits.join('');
}
export function decodePicks(season, code) {
  const s = String(code || '');
  if (!season || !/^\d+$/.test(s) || s.length !== season.questions.length) return null;
  const out = {};
  for (const [i, q] of season.questions.entries()) {
    const c = q.choices[Number(s[i])];
    if (!c) return null;
    out[q.id] = c.key;
  }
  return out;
}
/** 친구와 같은 답 수 */
export const samePicks = (season, a, b) => season.questions.filter((q) => a?.[q.id] && a[q.id] === b?.[q.id]).length;

// ── 별명: 직접 쓰지 않고 골라 쓴다 (순위표에 이상한 말이 올라오지 않고, 이름도 받지 않는다) ──
export const NICK_A = ['침착한', '대담한', '끈질긴', '여유로운', '날카로운', '신중한', '부지런한', '유쾌한', '용감한', '꼼꼼한', '느긋한', '재빠른', '든든한', '엉뚱한', '새벽의', '전설의', '떠오르는', '숨은', '행복한', '배고픈'];
export const NICK_B = ['황소', '곰', '여우', '부엉이', '고래', '다람쥐', '거북이', '독수리', '수달', '고양이', '펭귄', '너구리', '호랑이', '두더지', '비둘기', '악어', '돌고래', '치타', '올빼미', '햄스터'];
const NICK_RE = /^(\d{1,2})-(\d{1,2})-(\d{4})$/;
export function randomNick(rand = Math.random) {
  const pick = (n) => Math.floor(rand() * n);
  return `${pick(NICK_A.length)}-${pick(NICK_B.length)}-${String(pick(10000)).padStart(4, '0')}`;
}
/** '3-1-0427' → '여유로운 곰 0427' */
export function nickLabel(nick) {
  const m = String(nick || '').match(NICK_RE);
  if (!m) return '이름 없는 플레이어';
  const a = NICK_A[Number(m[1])];
  const b = NICK_B[Number(m[2])];
  return a && b ? `${a} ${b} ${m[3]}` : '이름 없는 플레이어';
}

// ── 공유 ───────────────────────────────────────────────
export function predictShareUrl(season, picks, source = 'copy_link') {
  const code = season && picks ? encodePicks(season, picks) : null;
  return buildShareUrl(code ? `${PREDICT_PATH}?vs=${season.id}.${code}` : PREDICT_PATH, { source, medium: 'share', campaign: 'predict', content: season ? season.id.toLowerCase() : '' });
}
/** ?vs=2026Q4.01230 → 이번 시즌이면 친구의 답, 아니면 null */
export function challengeFromQuery(season, raw) {
  const [id, code] = String(raw || '').split('.');
  return season && id === season.id ? decodePicks(season, code) : null;
}
export function predictShareText(season, picks, grade = null) {
  const q = shortQuarter(season.id);
  if (grade && !grade.waiting) return `${q} 13F 예측 게임, 나는 ${grade.hits}/${season.questions.length}개 맞혔어. 너는 몇 개나 맞힐까?`;
  const first = season.questions[0];
  const label = first?.choices.find((c) => c.key === picks?.[first.id])?.label;
  return `월가 거장들의 ${q} 매매를 예측했어.${label ? ` 버핏의 새 종목은 "${label}"에 걸었는데,` : ''} 너랑 나 중에 누가 더 많이 맞힐까?`;
}
