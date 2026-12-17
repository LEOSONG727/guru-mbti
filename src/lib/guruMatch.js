// ─────────────────────────────────────────────────────────────
// v14 내 종목으로 닮은 구루 찾기 (순수 모듈 — window·document·네트워크를 쓰지 않는다)
//
//   * 방문자가 고른 미국 종목(1~10개, 비중은 조금·보통·많이) → 구루마다 "포트폴리오 겹침"을 계산한다.
//   * 겹침 = Σ min(내 비중 %, 구루 비중 %)  — ETF 겹침 비교에 쓰는 방식.
//       돈이 같은 곳에 얼마나 들어가 있는지라서, 두 포트폴리오가 똑같으면 100%, 하나도 안 겹치면 0%.
//       (코사인 유사도는 수백 종목에 대형주를 조금씩 담은 기관이 누구에게나 1등이 되어 버려 쓰지 않았다)
//   * 입력한 종목은 이 함수 안에서만 쓰고 어디에도 보내거나 저장하지 않는다 (화면 상태로만 존재).
//   * 같은 회사의 다른 주식(GOOG·GOOGL, BRK.A·BRK.B …)은 한 종목으로 합친다.
//   * 1등 후보는 거장(category guru) 중 최신 공시가 있는 곳만. 초대형 퀀트·인덱스형은 수천 종목이라 빼고,
//     국민연금 같은 기관은 따로 한 줄로 보여 준다.
// ─────────────────────────────────────────────────────────────
import { isStock, periodQuarter, quarterLabelKr } from './consensus.js';
import { getStockMeta, normalizeTicker } from '../data/koreanStockMeta.js';
import { isUnmappedCusip } from './krFormat.js';

export const MAX_PICKS = 10;

/** 비중 단계: 방문자는 퍼센트 대신 세 단계로 고른다 */
export const WEIGHT_LEVELS = [
  { key: 'low', label: '조금', value: 1 },
  { key: 'mid', label: '보통', value: 2 },
  { key: 'high', label: '많이', value: 3 },
];
const LEVEL_VALUE = Object.fromEntries(WEIGHT_LEVELS.map((l) => [l.key, l.value]));
export const DEFAULT_LEVEL = 'mid';

/** 다음 비중 단계 (버튼을 누를 때마다 보통 → 많이 → 조금 → 보통) */
export function nextLevel(key) {
  const order = ['mid', 'high', 'low'];
  const i = order.indexOf(key);
  return order[(i + 1) % order.length];
}

/** 같은 회사의 다른 주식 종류 → 한 종목으로 */
export const SHARE_CLASS_ALIASES = {
  GOOG: 'GOOGL',
  'BRK.A': 'BRK.B',
  FOXA: 'FOX',
  NWS: 'NWSA',
  UA: 'UAA',
  'BF.A': 'BF.B',
  LLYVA: 'LLYVK',
  LBTYK: 'LBTYA',
  LILA: 'LILAK',
};

export function matchKey(ticker) {
  const t = normalizeTicker(ticker);
  return SHARE_CLASS_ALIASES[t] || t;
}

const round1 = (n) => Math.round(n * 10) / 10;

/** 방문자 선택 [{ticker, level}] → Map(key → 비중 %), 합계 100 */
export function userWeights(picks) {
  const raw = new Map();
  for (const p of picks || []) {
    const k = matchKey(p?.ticker);
    if (!k) continue;
    raw.set(k, (raw.get(k) || 0) + (LEVEL_VALUE[p.level] || LEVEL_VALUE[DEFAULT_LEVEL]));
  }
  const total = [...raw.values()].reduce((a, b) => a + b, 0);
  return new Map([...raw].map(([k, v]) => [k, total ? (v / total) * 100 : 0]));
}

/** 구루 보유분 → Map(key → { weight %, tickers }) — 현물·보유 중인 것만 */
export function guruWeights(holdings) {
  const out = new Map();
  for (const h of holdings || []) {
    if (!isStock(h) || !(h.weight > 0)) continue;
    const t = normalizeTicker(h.ticker);
    if (!t || isUnmappedCusip(t)) continue;
    const k = matchKey(t);
    const cur = out.get(k) || { weight: 0, tickers: [], companyName: h.companyName || t };
    cur.weight += Number(h.weight) || 0;
    if (!cur.tickers.includes(t)) cur.tickers.push(t);
    out.set(k, cur);
  }
  return out;
}

/** 두 포트폴리오의 겹침 (%) 과 겹친 종목 */
export function portfolioOverlap(userMap, guruMap) {
  const overlap = [];
  let score = 0;
  for (const [k, u] of userMap) {
    const g = guruMap.get(k);
    if (!g) continue;
    const shared = Math.min(u, g.weight);
    score += shared;
    overlap.push({ key: k, userWeight: round1(u), guruWeight: round1(g.weight), shared: round1(shared), tickers: g.tickers });
  }
  overlap.sort((a, b) => b.shared - a.shared || b.guruWeight - a.guruWeight || a.key.localeCompare(b.key));
  return { score: round1(Math.min(100, score)), overlap };
}

/** 1등 후보가 되는 곳: 거장 · 최신 공시 · 초대형 퀀트 아님 */
export function matchPool(guru) {
  if (!guru || guru.isLegacy || guru.isStale || guru.isBroad) return null;
  return guru.category === 'institution' ? 'institution' : 'guru';
}

/** 겹침 정도 한마디 (공유 카드용) */
export function matchLevelLabel(score) {
  if (score >= 50) return '쌍둥이급';
  if (score >= 30) return '많이 닮음';
  if (score >= 15) return '꽤 닮음';
  if (score > 0) return '살짝 닮음';
  return '안 겹침';
}

export function guruPeriodLabel(guru) {
  return quarterLabelKr(periodQuarter(guru?.periodOfReport) || guru?.quarter);
}

/**
 * @param data   finalizeDataset() 결과
 * @param picks  [{ ticker, level }]
 * @returns {{ gurus, institutions, unmatched, userMap, eligibleCount }}
 *   gurus/institutions: [{ guru, score, overlap, heldCount, periodLabel }] 겹침 큰 순 (겹침 0 제외)
 *   unmatched: 어느 후보도 들고 있지 않은 내 종목 key
 */
export function matchGurus(data, picks, { limit = 5 } = {}) {
  const userMap = userWeights(picks);
  const empty = { gurus: [], institutions: [], unmatched: [...userMap.keys()], userMap, eligibleCount: 0 };
  if (!userMap.size || data?.status !== 'ready') return empty;

  const pools = { guru: [], institution: [] };
  const heldAnywhere = new Set();
  let eligibleCount = 0;
  for (const g of data.gurus || []) {
    const pool = matchPool(g);
    if (!pool) continue;
    const gm = guruWeights(data.holdingsByGuru?.[g.id]);
    if (!gm.size) continue;
    if (pool === 'guru') eligibleCount += 1;
    const { score, overlap } = portfolioOverlap(userMap, gm);
    for (const o of overlap) heldAnywhere.add(o.key);
    if (score <= 0) continue;
    pools[pool].push({ guru: g, score, overlap, heldCount: overlap.length, periodLabel: guruPeriodLabel(g) });
  }
  const rank = (a, b) => b.score - a.score || b.heldCount - a.heldCount || String(a.guru.nameKr || a.guru.id).localeCompare(String(b.guru.nameKr || b.guru.id));
  return {
    gurus: pools.guru.sort(rank).slice(0, limit),
    institutions: pools.institution.sort(rank).slice(0, 3),
    unmatched: [...userMap.keys()].filter((k) => !heldAnywhere.has(k)),
    userMap,
    eligibleCount,
  };
}

/** 표시용 종목 이름 (한글명 우선) */
export function pickLabel(ticker, stocks = null) {
  const t = normalizeTicker(ticker);
  const meta = getStockMeta(t) || getStockMeta(matchKey(t));
  if (meta?.nameKr) return meta.nameKr;
  const s = stocks?.find?.((x) => x.ticker === t);
  return s?.companyName || t;
}
