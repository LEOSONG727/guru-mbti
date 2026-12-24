// ─────────────────────────────────────────────────────────────
// v23 13F 팩폭 심사 (순수 모듈) — /match 에 넣은 내 종목을 거장 4곳의 실제 13F와 견준다
//
//   * 거장이 한 말처럼 꾸미지 않는다. 모든 문장은 공시 숫자에서 나온 사실이고, 말하는 쪽은 사이트다.
//   * 입력한 종목은 화면 안에서만 쓴다 (guruMatch.js 와 같은 원칙).
// ─────────────────────────────────────────────────────────────
import { guruPeriodLabel, guruWeights, matchKey, userWeights } from './guruMatch.js';
import { getStockMeta } from '../data/koreanStockMeta.js';
import { eulReul, iGa } from './krFormat.js';

export const JUDGE_IDS = ['warren-buffett', 'cathie-wood', 'stanley-druckenmiller', 'nps'];
const BACKUP_IDS = ['bill-ackman', 'david-tepper', 'howard-marks', 'li-lu'];

const r1 = (n) => Math.round(n * 10) / 10;
const label = (key) => String(getStockMeta(key)?.nameKr || key).replace(/ [A-C]$/, '');

export const VERDICTS = {
  pass: { key: 'pass', label: '통과', color: '#15803D', soft: '#F0FDF4' },
  hold: { key: 'hold', label: '보류', color: '#B45309', soft: '#FFFBEB' },
  fail: { key: 'fail', label: '탈락', color: '#BE123C', soft: '#FFF1F2' },
};

/** 한 종목에 대한 이번 분기 움직임 (같은 회사 주식은 비중 큰 쪽) */
function moveOf(holdings, key) {
  const rows = (holdings || []).filter((h) => (h.positionType || 'STOCK') === 'STOCK' && matchKey(h.ticker) === key);
  const main = [...rows].sort((a, b) => (b.weight || 0) - (a.weight || 0))[0];
  if (!main) return null;
  return { kind: main.kind, pct: main.pct == null ? null : Math.round(Number(main.pct)) };
}

// 같은 말이 네 번 나오지 않게 심사석마다 다르게 끝맺는다
const BOLDER = ['배짱은 내가 한 수 위예요.', '몰빵 지수는 내가 압승이에요.', '이 정도면 확신을 넘어 직진이에요.', '분산 투자 교과서가 울고 있어요.'];
const STRANGER = ['완전히 다른 게임을 하고 있어요.', '서로 모르는 사이예요.', '같은 시장이 맞나 싶어요.', '마주칠 일이 없겠어요.'];
const NOTABLE = { sell: 5, reduce: 4, new: 3, add: 2 };

function judge(data, guru, mine, seat) {
  const holdings = data.holdingsByGuru[guru.id] || [];
  const theirs = guruWeights(holdings);
  const picks = [...mine].sort((a, b) => b[1] - a[1]);
  const shared = picks.filter(([k]) => theirs.has(k));
  const overlap = shared.reduce((s, [k, w]) => s + Math.min(w, theirs.get(k).weight), 0);
  const notable = (k) => {
    const m = moveOf(holdings, k);
    if (!m) return 0;
    return (m.kind === 'add' || m.kind === 'reduce') && !(m.pct >= 5) ? 1 : NOTABLE[m.kind] || 1;
  };
  // 비중이 같은 종목이 여럿이면 이 거장의 기록 중 가장 얘깃거리가 되는 종목을 고른다
  const topPicks = picks.filter(([, w]) => Math.abs(w - picks[0][1]) < 0.01);
  const [favKey, favWeight] = [...topPicks].sort((a, b) => notable(b[0]) - notable(a[0]))[0];
  const fav = topPicks.length === 1 && picks.length > 1 ? `내 1순위 ${label(favKey)}` : `내가 담은 ${label(favKey)}`;
  const favMove = moveOf(holdings, favKey);
  const name = guru.nameKr;
  const q = guruPeriodLabel(guru).replace(/^\d+년 /, ''); // '3분기' — 공시 기준 분기를 밝힌다
  const n = picks.length;
  let line;
  let sub;

  // 1) 내 대표 종목에 대한 공시 기록이 가장 할 말이 많다
  if (favMove?.kind === 'sell') line = `${eulReul(fav)} ${q}에 전부 팔았어요.`;
  else if (favMove?.kind === 'reduce' && favMove.pct >= 5) line = `${eulReul(fav)} ${q}에 ${favMove.pct}% 줄였어요.`;
  else if (favMove?.kind === 'new') line = `${eulReul(fav)} ${q}에 새로 샀어요.`;
  else if (favMove?.kind === 'add' && favMove.pct >= 5) line = `${eulReul(fav)} ${q}에 ${favMove.pct}% 더 샀어요.`;
  else if (theirs.has(favKey)) line = `${iGa(fav)} 이곳에도 있어요. 비중은 ${r1(theirs.get(favKey).weight)}%예요.`;
  else if (!shared.length) line = n === 1 ? `${iGa(fav)} 13F에 한 주도 없어요.` : `내 ${n}종목 중 여기에 있는 종목은 0개예요.`;
  else line = `${iGa(fav)} 이곳에는 한 주도 없어요.`;

  // 2) 겹침 · 집중도 비교
  const theirTop = [...theirs.values()].sort((a, b) => b.weight - a.weight)[0];
  if (!shared.length) sub = `${name}의 1위는 ${label(matchKey(theirTop.tickers[0]))} ${r1(theirTop.weight)}%. ${STRANGER[seat % 4]}`;
  else if (favWeight >= 50 && n >= 2) sub = `내 1순위 비중은 ${Math.round(favWeight)}%, 이곳은 1위도 ${r1(theirTop.weight)}%예요. ${favWeight > theirTop.weight ? BOLDER[seat % 4] : '집중력까지 닮았어요.'}`;
  else sub = `${n}종목 중 ${shared.length}개가 겹치고, 돈으로 따지면 ${Math.round(overlap)}%가 같은 곳에 있어요.`;

  let score = Math.min(100, overlap * 1.6 + (shared.length / n) * 40);
  if (favMove?.kind === 'sell') score -= 25;
  else if (favMove?.kind === 'reduce' && favMove.pct >= 5) score -= 12;
  else if (favMove?.kind === 'new' || (favMove?.kind === 'add' && favMove.pct >= 5)) score += 12;
  score = Math.max(0, Math.min(100, Math.round(score)));
  const verdict = score >= 55 ? VERDICTS.pass : score >= 25 ? VERDICTS.hold : VERDICTS.fail;
  return { guru, line, sub, score, verdict, overlap: r1(overlap), sharedCount: shared.length, period: guruPeriodLabel(guru) };
}

const TITLES = [
  [4, '월가 만장일치 포트폴리오', '네 곳 모두 고개를 끄덕일 만한 구성이에요.'],
  [3, '거의 월가 사람', '한 곳만 설득하면 돼요.'],
  [2, '반반 갈린 문제작', '편드는 곳과 고개를 젓는 곳이 정확히 나뉘었어요.'],
  [1, '소신파 투자자', '한 곳만 내 편이에요. 외롭지만 이유가 있다면 괜찮아요.'],
  [0, '나만의 길을 걷는 자', '네 곳 중 아무도 통과를 주지 않았어요. 역발상이거나, 다시 볼 때거나.'],
];

/**
 * @param picks [{ ticker, level }] (/match 입력)
 * @returns {{ judges, passCount, title, summary, average } | null}
 */
export function roastPortfolio(data, picks) {
  if (data?.status !== 'ready' || !picks?.length) return null;
  const mine = userWeights(picks);
  if (!mine.size) return null;
  const usable = (id) => data.gurusById?.[id] && !data.gurusById[id].isStale && guruWeights(data.holdingsByGuru?.[id]).size > 0; // 옵션·미확인 종목뿐이면 견줄 것이 없다
  const ids = [...JUDGE_IDS, ...BACKUP_IDS].filter(usable).slice(0, 4);
  if (ids.length < 2) return null;
  const judges = ids.map((id, seat) => judge(data, data.gurusById[id], mine, seat));
  const passCount = judges.filter((j) => j.verdict.key === 'pass').length;
  const [, title, summary] = TITLES.find(([k]) => passCount >= k);
  return { judges, passCount, title, summary, average: Math.round(judges.reduce((s, j) => s + j.score, 0) / judges.length) };
}

/** 공유 글에는 종목 이름을 넣지 않는다 */
export function roastShareText(r) {
  const marks = r.judges.map((j) => `${j.guru.nameKr} ${j.verdict.label}`).join(' · ');
  return `내 포트폴리오 13F 팩폭 심사 결과: "${r.title}"\n${marks}\n네 종목도 심사받아 볼래?`;
}
