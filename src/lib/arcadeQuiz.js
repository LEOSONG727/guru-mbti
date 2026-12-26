// ─────────────────────────────────────────────────────────────
// v16 30초 아케이드 퀴즈 (순수 모듈 — SEC 13F 데이터에서 문제 생성)
// ─────────────────────────────────────────────────────────────
import { buildStockIndex, isStock } from './consensus.js';
import { getStockMeta, normalizeTicker } from '../data/koreanStockMeta.js';
import { eulReul, eunNeun, isUnmappedCusip } from './krFormat.js';
import { round1OrZero as round1 } from './numberFormat.js';

const guruName = (g) => g?.nameKr || g?.nameEn || g?.id || '';
const stockLabel = (s) => {
  const kr = s?.nameKr || getStockMeta(s?.ticker)?.nameKr;
  return kr ? `${kr}(${s.ticker})` : `${s?.companyName || s?.ticker}(${s?.ticker})`;
};

function createRng(seed) {
  let a = (Number(seed) || 1) >>> 0;
  if (a === 0) a = 0x6d2b79f5;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, rng) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function liveGuruStocks(data, guruId) {
  return (data?.holdingsByGuru?.[guruId] || [])
    .filter((h) => isStock(h) && h.weight > 0 && !isUnmappedCusip(normalizeTicker(h.ticker)))
    .sort((a, b) => b.weight - a.weight);
}

function guruTop5Weight(data, guru) {
  if (guru?.top5Weight !== null && guru?.top5Weight !== undefined && Number.isFinite(Number(guru.top5Weight))) {
    return round1(guru.top5Weight);
  }
  const live = liveGuruStocks(data, guru.id);
  return round1(live.slice(0, 5).reduce((sum, h) => sum + Number(h.weight || 0), 0));
}

function getStockPool(data) {
  const base = data?.consensusStocks?.length ? data.consensusStocks : data?.stocks?.length ? data.stocks : buildStockIndex(data?.holdings || []);
  const clean = base.filter((s) => s.ticker && !isUnmappedCusip(s.ticker));
  if (clean.length >= 4) return clean;
  const fallback = (data?.stocks || []).filter((s) => s.ticker && !isUnmappedCusip(s.ticker));
  return fallback.length >= clean.length ? fallback : clean;
}

function makeChoices(correctLabel, distractorLabels, rng) {
  const distractors = [];
  const seen = new Set([correctLabel]);
  for (const label of distractorLabels) {
    if (!label || seen.has(label)) continue;
    seen.add(label);
    distractors.push(label);
    if (distractors.length === 3) break;
  }
  if (distractors.length < 3) return null;
  const combined = shuffle([correctLabel, ...distractors], rng);
  return {
    choices: combined,
    answerIndex: combined.indexOf(correctLabel),
  };
}

/** STAGE 1: TOP 3 보유 종목으로 구루 맞히기 */
function buildTop3Question(data, rng) {
  const allGurus = (data.gurus || []).filter((g) => !g.isLegacy && !g.isStale);
  if (allGurus.length < 4) return null;

  const preferred = allGurus.filter((g) => !g.isBroad && liveGuruStocks(data, g.id).length >= 3);
  const fallback = allGurus.filter((g) => liveGuruStocks(data, g.id).length >= 3);
  const candidates = shuffle(preferred.length ? preferred : fallback, rng);

  for (const target of candidates) {
    const top3 = liveGuruStocks(data, target.id).slice(0, 3);
    if (top3.length < 3) continue;
    const clueItems = top3.map((h) => {
      const tk = normalizeTicker(h.ticker);
      const kr = getStockMeta(tk)?.nameKr || h.companyName || tk;
      return `${kr}(${tk}) ${round1(h.weight)}%`;
    });
    const distractors = shuffle(
      allGurus.filter((g) => g.id !== target.id),
      rng,
    ).map(guruName);
    const packed = makeChoices(guruName(target), distractors, rng);
    if (!packed) continue;

    return {
      id: `q-top3-${target.id}`,
      stageLabel: 'TOP 3 추리',
      prompt: '아래 TOP 3 종목을 핵심 보유 중인 월가 거장·기관은 누구일까요?',
      clue: `상위 3종목: ${clueItems.join(' · ')}`,
      choices: packed.choices,
      answerIndex: packed.answerIndex,
      explanation: `${guruName(target)}(${target.firmName || target.id})의 13F 상위 3개 보유 종목은 ${clueItems.join(', ')}입니다.`,
    };
  }
  return null;
}

/** STAGE 2: 이번 분기 가장 많은 구루가 매수한 종목 */
function buildMostBoughtQuestion(data, rng) {
  const pool = getStockPool(data).filter((s) => s.holderCount > 0);
  if (pool.length < 4) return null;

  const buyers = shuffle(
    pool.filter((s) => s.buyCount > 0),
    rng,
  ).sort((a, b) => b.buyCount - a.buyCount);

  for (const winner of buyers) {
    const lower = shuffle(
      pool.filter((s) => s.ticker !== winner.ticker && s.buyCount < winner.buyCount),
      rng,
    );
    const packed = makeChoices(
      stockLabel(winner),
      lower.map(stockLabel),
      rng,
    );
    if (!packed) continue;

    const pickedLower = lower.slice(0, 3);
    const compareText = pickedLower.map((s) => `${s.ticker} ${s.buyCount}곳`).join(', ');
    return {
      id: `q-buy-${winner.ticker}`,
      stageLabel: '매수 컨센서스',
      prompt: '다음 4개 종목 중 이번 분기 가장 많은 구루가 매수(신규·추가)한 종목은?',
      clue: 'SEC 13F 공시 기준 신규 매수 + 비중 확대 구루 수 비교',
      choices: packed.choices,
      answerIndex: packed.answerIndex,
      explanation: `${eunNeun(stockLabel(winner))} 이번 분기 ${winner.buyCount}곳의 구루가 매수해 후보(${compareText})보다 앞섰습니다.`,
    };
  }
  return null;
}

/** STAGE 3: 상위 5종목 집중도(몰빵) 1위 맞히기 */
function buildConcentrationQuestion(data, rng) {
  const allGurus = (data.gurus || []).filter((g) => !g.isLegacy && !g.isStale && liveGuruStocks(data, g.id).length > 0);
  if (allGurus.length < 4) return null;

  const scored = shuffle(allGurus, rng).map((g) => ({ guru: g, top5: guruTop5Weight(data, g) }));
  scored.sort((a, b) => b.top5 - a.top5);

  // 최상위 그룹 중 아래 3명보다 확실히 높은 승자를 고른다
  for (let i = 0; i < Math.min(5, scored.length); i += 1) {
    const winner = scored[i];
    const lower = shuffle(
      scored.filter((x) => x.guru.id !== winner.guru.id && x.top5 < winner.top5 - 0.1),
      rng,
    );
    const packed = makeChoices(
      guruName(winner.guru),
      lower.map((x) => guruName(x.guru)),
      rng,
    );
    if (!packed) continue;
    const compareText = lower
      .slice(0, 3)
      .map((x) => `${guruName(x.guru)} ${x.top5.toFixed(1)}%`)
      .join(', ');

    return {
      id: `q-top5-${winner.guru.id}`,
      stageLabel: '집중도 대결',
      prompt: '다음 중 상위 5종목 집중도(TOP 5 비중)가 가장 높은 거장은 누구일까요?',
      clue: '포트폴리오에서 가장 비중이 큰 5개 종목의 합산 비율 기준',
      choices: packed.choices,
      answerIndex: packed.answerIndex,
      explanation: `${guruName(winner.guru)}의 상위 5종목 집중도는 ${winner.top5.toFixed(1)}%로 후보(${compareText}) 중 가장 높습니다.`,
    };
  }
  return null;
}

/** STAGE 4: 특정 종목에 가장 큰 비중을 실은 거장 */
function buildBiggestBelieverQuestion(data, rng) {
  const allGurus = (data.gurus || []).filter((g) => !g.isLegacy && !g.isStale);
  if (allGurus.length < 4) return null;

  const stocks = shuffle(
    (data.stocks?.length ? data.stocks : getStockPool(data)).filter((s) => s.ticker && !isUnmappedCusip(s.ticker) && s.holderCount >= 2),
    rng,
  ).sort((a, b) => b.holderCount - a.holderCount || b.maxWeight - a.maxWeight);

  for (const s of stocks) {
    const liveHolders = s.holders
      .filter((h) => h.weight > 0 && data.gurusById?.[h.guruId])
      .sort((a, b) => b.weight - a.weight);
    if (!liveHolders.length) continue;

    const top = liveHolders[0];
    const second = liveHolders[1];
    if (second && Math.abs(top.weight - second.weight) < 0.05) continue;

    const winner = data.gurusById[top.guruId];
    const otherHolders = liveHolders
      .slice(1)
      .filter((h) => h.weight < top.weight)
      .map((h) => data.gurusById[h.guruId]);
    const nonHolders = shuffle(
      allGurus.filter((g) => g.id !== winner.id && !liveHolders.some((h) => h.guruId === g.id)),
      rng,
    );
    const distractorGurus = [...shuffle(otherHolders, rng), ...nonHolders];
    const packed = makeChoices(guruName(winner), distractorGurus.map(guruName), rng);
    if (!packed) continue;

    return {
      id: `q-believer-${s.ticker}`,
      stageLabel: '최대 비중 승부사',
      prompt: `${stockLabel(s)}에 포트폴리오 비중을 가장 높게 실은 거장·기관은 누구일까요?`,
      clue: `${s.ticker} · 총 ${s.holderCount}곳 보유 중 (최대 비중 비교)`,
      choices: packed.choices,
      answerIndex: packed.answerIndex,
      explanation: `${eunNeun(guruName(winner))} ${eulReul(stockLabel(s))} 포트폴리오의 ${round1(top.weight)}% 비중으로 담아 후보 중 가장 높았습니다.`,
    };
  }
  return null;
}

/** STAGE 5: 특정 종목의 이번 분기 매수 vs 매도 컨센서스 판별 */
function buildConsensusDirectionQuestion(data, rng) {
  const pool = shuffle(
    getStockPool(data).filter((s) => s.holderCount > 0 && (s.buyCount + s.sellCount >= 1)),
    rng,
  ).sort((a, b) => b.buyCount + b.sellCount - (a.buyCount + a.sellCount));

  const OPT_BUY = '매수 우위 (매수 구루가 매도 구루보다 많음)';
  const OPT_SELL = '매도 우위 (매도 구루가 매수 구루보다 많음)';
  const OPT_TIE = '팽팽한 동률 (매수와 매도 구루 수 동일)';
  const OPT_HOLD = '매매 없음 (기존 보유만 유지)';

  for (const s of pool) {
    let correct = OPT_HOLD;
    if (s.buyCount > s.sellCount) correct = OPT_BUY;
    else if (s.sellCount > s.buyCount) correct = OPT_SELL;
    else if (s.buyCount > 0 && s.buyCount === s.sellCount) correct = OPT_TIE;

    const others = [OPT_BUY, OPT_SELL, OPT_TIE, OPT_HOLD].filter((o) => o !== correct);
    const packed = makeChoices(correct, others, rng);
    if (!packed) continue;

    return {
      id: `q-consensus-${s.ticker}`,
      stageLabel: '수급 판독기',
      prompt: `이번 분기 ${stockLabel(s)}에 대한 구루들의 전체 매매 흐름은 어느 쪽이었을까요?`,
      clue: `${stockLabel(s)} · 현재 ${s.holderCount}곳 보유 (신규·추가 vs 축소·청산 비교)`,
      choices: packed.choices,
      answerIndex: packed.answerIndex,
      explanation: `이번 분기 ${eunNeun(stockLabel(s))} 매수 ${s.buyCount}곳 vs 매도 ${s.sellCount}곳으로 "${correct.split(' (')[0]}" 흐름이었습니다.`,
    };
  }
  return null;
}

/**
 * SEC 13F 데이터 기반 5단계 아케이드 퀴즈 라운드 생성
 */
export function buildQuizRound(data, { seed = 1, count = 5 } = {}) {
  if (!data || data.status !== 'ready') return [];
  const rng = createRng(seed);
  const targetCount = Math.max(1, Number(count) || 5);

  const builders = [
    buildTop3Question,
    buildMostBoughtQuestion,
    buildConcentrationQuestion,
    buildBiggestBelieverQuestion,
    buildConsensusDirectionQuestion,
  ];

  const questions = [];
  const usedIds = new Set();

  for (const fn of builders) {
    if (questions.length >= targetCount) break;
    const q = fn(data, rng);
    if (q && !usedIds.has(q.id)) {
      usedIds.add(q.id);
      questions.push(q);
    }
  }

  // 혹시 특정 질문 생성이 데이터 부족으로 건너뛰어진 경우, 가능한 생성기로 보충
  let guard = 0;
  while (questions.length < targetCount && guard < 15) {
    const fn = builders[guard % builders.length];
    const q = fn(data, rng);
    if (q && !usedIds.has(q.id)) {
      usedIds.add(q.id);
      questions.push(q);
    }
    guard += 1;
  }

  return questions.slice(0, targetCount);
}

/**
 * 퀴즈 점수 → 아케이드 등급 카드
 * @returns {{ rank: 'S'|'A'|'B'|'C', title: string, badgeColor: string, summary: string }}
 */
export function quizGrade(score, total = 5) {
  const safeTotal = Math.max(1, Number(total) || 5);
  const safeScore = Math.max(0, Math.min(safeTotal, Number(score) || 0));
  const ratio = safeScore / safeTotal;

  if (ratio >= 0.9) {
    return {
      rank: 'S',
      title: '월가 레전드 13F 마스터',
      badgeColor: '#FDE68A',
      summary: '거장들의 핵심 보유 종목부터 수급 방향까지 완벽하게 꿰뚫고 있습니다!',
    };
  }
  if (ratio >= 0.7) {
    return {
      rank: 'A',
      title: '스마트 서학개미 에이스',
      badgeColor: '#E11D48',
      summary: '월가 주요 구루들의 포트폴리오 성향과 컨센서스 흐름을 잘 파악하고 있습니다.',
    };
  }
  if (ratio >= 0.4) {
    return {
      rank: 'B',
      title: '성장하는 13F 탐험가',
      badgeColor: '#0369A1',
      summary: '기초 감각은 충분해요! 레이더와 VS 대결에서 거장들의 움직임을 더 살펴보세요.',
    };
  }
  return {
    rank: 'C',
    title: '이제 막 눈뜬 13F 루키',
    badgeColor: '#52525B',
    summary: '좋은 출발입니다! 구루 도감과 컨센서스를 둘러보고 다시 도전해 보세요.',
  };
}
