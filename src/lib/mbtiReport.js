// ─────────────────────────────────────────────────────────────
// v7 투자 DNA 결과 리포트 — 4축 스탯 · 강점/함정 · 닮은 거장 · 이번 분기 픽 · 반대 성향 거장
// 거장은 모두 SEC 13F 46곳 안에서 고른다 (초상 /portraits/<id>.png 와 1:1).
// ─────────────────────────────────────────────────────────────
import { buildStockIndex, rankTopBuys } from './consensus.js';
import { isUnmappedCusip } from './krFormat.js';
import { styleTags } from '../data/guruStyles.js';
import { guruFamily } from './guruFamily.js';

/** 유형 → 성향 컬러 (M=매크로 주황, G=성장 파랑, 그 외=가치 초록) */
export const typeFamily = (code) => guruFamily({ mbtiType: code });

/** 4축 (사용자에게 보이는 순서 · 라벨) — 왼쪽 글자 vs 오른쪽 글자 */
export const AXES = [
  { key: 'MF', left: { letter: 'M', label: '거시' }, right: { letter: 'F', label: '종목' }, title: '시장을 보는 눈' },
  { key: 'TC', left: { letter: 'T', label: '추세' }, right: { letter: 'C', label: '역발상' }, title: '흐름에 대한 태도' },
  { key: 'GV', left: { letter: 'G', label: '성장' }, right: { letter: 'V', label: '가치' }, title: '좋은 주식의 기준' },
  { key: 'SA', left: { letter: 'S', label: '집중' }, right: { letter: 'A', label: '분산' }, title: '포트폴리오 모양' },
];
const OPP = { M: 'F', F: 'M', T: 'C', C: 'T', G: 'V', V: 'G', S: 'A', A: 'S' };
const QUESTIONS_PER_AXIS = 3;

/** 유형별 롤모델 거장 (SEC 46곳 중, 16유형 모두 다른 사람) */
export const ROLE_MODEL = {
  FCVS: { id: 'warren-buffett', nameKr: '워런 버핏', firm: 'Berkshire Hathaway' },
  FCVA: { id: 'donald-yacktman', nameKr: '도널드 잭트먼', firm: 'Yacktman Asset Management' },
  FCGS: { id: 'bill-ackman', nameKr: '빌 애크먼', firm: 'Pershing Square' },
  FCGA: { id: 'terry-smith', nameKr: '테리 스미스', firm: 'Fundsmith' },
  FTVS: { id: 'joel-greenblatt', nameKr: '조엘 그린블라트', firm: 'Gotham Asset Management' },
  FTVA: { id: 'renaissance', nameKr: '르네상스 테크놀로지스', firm: 'Renaissance Technologies' },
  FTGS: { id: 'cathie-wood', nameKr: '캐시 우드', firm: 'ARK Investment Management' },
  FTGA: { id: 'ken-fisher', nameKr: '켄 피셔', firm: 'Fisher Asset Management' },
  MCVS: { id: 'howard-marks', nameKr: '하워드 막스', firm: 'Oaktree Capital Management' },
  MCVA: { id: 'ray-dalio', nameKr: '레이 달리오', firm: 'Bridgewater Associates' },
  MCGS: { id: 'stanley-druckenmiller', nameKr: '스탠리 드러켄밀러', firm: 'Duquesne Family Office' },
  MCGA: { id: 'george-soros', nameKr: '조지 소로스', firm: 'Soros Fund Management' },
  MTVS: { id: 'seth-klarman', nameKr: '세스 클라만', firm: 'Baupost Group' },
  MTVA: { id: 'temasek', nameKr: '테마섹', firm: 'Temasek Holdings' },
  MTGS: { id: 'david-tepper', nameKr: '데이비드 테퍼', firm: 'Appaloosa' },
  MTGA: { id: 'nps', nameKr: '국민연금', firm: '국민연금공단 (NPS)' },
};

export const isValidCode = (code) => /^[MF][TC][GV][SA]$/.test(String(code || ''));
export const oppositeCode = (code) => [...String(code)].map((c) => OPP[c] || c).join('');
const distance = (a, b) => [...a].filter((c, i) => c !== b[i]).length;

/**
 * 4축 점수 → 스탯 바
 * scores: { M, F, T, C, G, V, S, A } (축마다 3문항 응답 수). 없으면(예전 결과 복원) 유형 글자 쪽 2:1 로 추정.
 * @returns [{ ...axis, leftCount, rightCount, winner, winnerLabel, pct, estimated }]
 */
export function axisStats(code, scores = {}) {
  const has = AXES.every((a) => Number.isFinite(scores?.[a.left.letter]) && Number.isFinite(scores?.[a.right.letter]) && scores[a.left.letter] + scores[a.right.letter] > 0);
  return AXES.map((a, i) => {
    const letter = String(code)[i];
    const l = has ? scores[a.left.letter] : letter === a.left.letter ? 2 : 1;
    const r = has ? scores[a.right.letter] : letter === a.right.letter ? 2 : 1;
    const total = l + r || QUESTIONS_PER_AXIS;
    const winner = letter === a.left.letter ? 'left' : 'right';
    const winCount = winner === 'left' ? l : r;
    return {
      ...a,
      leftCount: l,
      rightCount: r,
      total,
      winner,
      winnerLetter: letter,
      winnerLabel: winner === 'left' ? a.left.label : a.right.label,
      pct: Math.round((winCount / total) * 100),
      leftPct: Math.round((l / total) * 100),
      estimated: !has,
    };
  });
}

/** 글자별 강점 · 함정 (짧고 실천 가능한 문장) */
export const LETTER_INSIGHTS = {
  M: {
    keyword: '타이밍',
    strength: '금리·환율·경기 사이클 같은 큰 흐름의 변화를 남보다 먼저 포트폴리오에 반영합니다.',
    pitfall: '거시 전망이 빗나가면 좋은 기업까지 한꺼번에 팔아 버리는 타이밍 매매에 빠지기 쉽습니다.',
  },
  F: {
    keyword: '역풍',
    strength: '재무제표와 사업 구조를 직접 확인해 "무엇을 왜 샀는지" 설명할 수 있습니다.',
    pitfall: '기업만 보다가 금리 급등·경기 침체 같은 시장 전체의 역풍을 과소평가할 수 있습니다.',
  },
  T: {
    keyword: '고점',
    strength: '시장이 이미 인정한 흐름에 올라타 상승 구간을 길게 누립니다.',
    pitfall: '고점 근처에서 뒤늦게 사고 급락 때 함께 팔아 손실을 키우는 패턴을 조심하세요.',
  },
  C: {
    keyword: '칼날',
    strength: '모두가 두려워할 때 싸게 사는 용기가 있어 장기 수익의 출발점이 좋습니다.',
    pitfall: '"충분히 싸다"는 이유만으로 떨어지는 칼날을 너무 일찍 잡을 수 있습니다.',
  },
  G: {
    keyword: '밸류에이션',
    strength: '매출과 이익이 빠르게 커지는 기업을 일찍 알아보고 복리 성장을 누립니다.',
    pitfall: '성장 기대가 꺾이면 높은 밸류에이션이 한 번에 무너질 수 있으니 가격도 함께 보세요.',
  },
  V: {
    keyword: '가치 함정',
    strength: '내재가치보다 싸게 사는 원칙 덕분에 하락장에서 손실 방어력이 좋습니다.',
    pitfall: '싼 데는 이유가 있는 가치 함정(Value Trap)에 오래 묶일 수 있습니다.',
  },
  S: {
    keyword: '비중',
    strength: '확신 있는 소수 종목에 크게 걸어, 맞았을 때 수익 기여가 큽니다.',
    pitfall: '한두 종목이 틀리면 계좌 전체가 흔들리니 종목당 비중 상한을 미리 정해 두세요.',
  },
  A: {
    keyword: '평균',
    strength: '여러 종목에 나눠 담아 한 번의 실수가 계좌 전체를 망치지 않습니다.',
    pitfall: '너무 잘게 나누면 시장 평균과 비슷해져 분석한 만큼의 초과수익이 줄어듭니다.',
  },
};

/**
 * 강점 2줄 + 함정 2줄 — 내 답변에서 가장 뚜렷한 두 축 기준 (동점이면 축 순서)
 * typeWeakness 가 있으면 유형 고유 함정을 첫 줄로 쓴다.
 */
export function insightsFor(code, scores, typeWeakness = null) {
  const ranked = axisStats(code, scores)
    .map((s, i) => ({ s, i }))
    .sort((a, b) => b.s.pct - a.s.pct || a.i - b.i)
    .map(({ s }) => s.winnerLetter);
  const strengths = ranked.slice(0, 2).map((l) => LETTER_INSIGHTS[l].strength);
  // 유형 고유 함정과 같은 얘기(예: 가치 함정)를 두 번 하지 않도록, 겹치지 않는 축의 함정을 고른다
  const overlaps = (l) => Boolean(typeWeakness) && String(typeWeakness).includes(LETTER_INSIGHTS[l].keyword);
  const axisPitfalls = ranked.filter((l) => !overlaps(l)).map((l) => LETTER_INSIGHTS[l].pitfall);
  const pitfalls = [typeWeakness, ...axisPitfalls].filter(Boolean).slice(0, 2);
  return { strengths, pitfalls, dominant: ranked.slice(0, 2) };
}

/** 롤모델 거장 (데이터셋에 있으면 실데이터, 없으면 정적 이름) */
export function roleModelFor(code, data) {
  const rm = ROLE_MODEL[code] || ROLE_MODEL.FCVS;
  const live = data?.gurusById?.[rm.id];
  return live ? { ...live, firmName: live.firmName || rm.firm } : { id: rm.id, nameKr: rm.nameKr, firmName: rm.firm };
}

/** 정반대 성향(4축 모두 반대) 거장 */
export function oppositeGuruFor(code, data) {
  const opp = oppositeCode(code);
  return { code: opp, guru: roleModelFor(opp, data) };
}

const popularity = (g) => (styleTags(g).includes('popular') ? 2 : 0) + (styleTags(g).includes('master') ? 1 : 0);

/**
 * 나와 닮은 거장: 같은 유형 → (모자라면) 1축만 다른 유형. 최신 공시가 있는 곳만.
 * @returns [{ guru, match: 'same' | 'near', diffAxis }]
 */
export function similarGurus(data, code, n = 6) {
  if (data?.status !== 'ready') return [];
  const pool = data.gurus.filter((g) => !g.isStale && isValidCode(g.mbtiType));
  const order = (a, b) => popularity(b) - popularity(a) || (b.portfolioValueUsd || 0) - (a.portfolioValueUsd || 0);
  const same = pool.filter((g) => g.mbtiType === code).sort(order).map((g) => ({ guru: g, match: 'same', diffAxis: null }));
  if (same.length >= n) return same.slice(0, n);
  const near = pool
    .filter((g) => distance(g.mbtiType, code) === 1)
    .sort(order)
    .map((g) => {
      const i = [...code].findIndex((c, k) => c !== g.mbtiType[k]);
      return { guru: g, match: 'near', diffAxis: AXES[i] };
    });
  return [...same, ...near].slice(0, n);
}

/**
 * 닮은 거장들이 이번 분기에 새로 사거나 늘린 종목 TOP n (현물 기준)
 * @returns StockAgg[] (rankTopBuys 순서: 매수 구루 수 → 신규 수 → 비중)
 */
export function quarterPicks(data, guruIds, n = 5) {
  if (data?.status !== 'ready' || !guruIds.length) return [];
  const set = new Set(guruIds);
  const rows = data.holdings.filter((h) => set.has(h.guruId) && (h.positionType || 'STOCK') === 'STOCK' && !isUnmappedCusip(h.ticker));
  const conviction = (s) => Math.max(0, ...s.holders.filter((h) => h.kind === 'new' || h.kind === 'add').map((h) => h.weight || 0));
  // 같이 산 거장 수 → 가장 크게 담은 비중(확신) → 신규 여부 순
  return rankTopBuys(buildStockIndex(rows), 999)
    .sort((a, b) => b.buyCount - a.buyCount || conviction(b) - conviction(a) || b.newCount - a.newCount)
    .slice(0, n);
}
