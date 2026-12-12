// ─────────────────────────────────────────────────────────────
// v6 성향(1차) × 이번 분기 액션(2차) 중첩 필터 · 액션 피드
// 두 필터는 AND 로 겹친다. 액션 필터는 현물(STOCK) 매매만 본다.
// ─────────────────────────────────────────────────────────────
import { styleTags, ACTION_FILTERS, CONCENTRATED_TOP5, STYLE_FILTERS, isBroadQuantOrIndex } from '../data/guruStyles.js';
import { getStockMeta } from '../data/koreanStockMeta.js';

const isStock = (h) => (h.positionType || 'STOCK') === 'STOCK';
const actionDef = (key) => ACTION_FILTERS.find((a) => a.key === key) || ACTION_FILTERS[0];
export const styleDef = (key) => STYLE_FILTERS.find((s) => s.key === key) || STYLE_FILTERS[0];
export const actionLabel = (key) => actionDef(key).label;

/** 1차: 성향·유형 */
export function matchesStyle(guru, styleKey, { latestPeriod = null } = {}) {
  if (!guru) return false;
  switch (styleKey) {
    case 'all':
    case undefined:
    case null:
      return true;
    case 'latest':
      return !guru.isLegacy && Boolean(guru.filingDate) && (!latestPeriod || guru.periodOfReport === latestPeriod);
    case 'concentrated':
      return Number(guru.top5Weight) >= CONCENTRATED_TOP5;
    default:
      return styleTags(guru).includes(styleKey);
  }
}

/** 2차: 이번 분기 액션 — 'all' 은 유지 포함 전체, 나머지는 현물 매매만 (HOLD 제외) */
export function matchesAction(h, actionKey) {
  const def = actionDef(actionKey);
  if (!def.kinds) return true;
  return isStock(h) && def.kinds.includes(h.kind);
}

/** 정렬: latest(제출일 최신) · value(운용 규모) */
export function sortGurus(gurus, sortKey = 'latest') {
  const byValue = (a, b) => (b.portfolioValueUsd || 0) - (a.portfolioValueUsd || 0);
  const list = [...gurus];
  if (sortKey === 'value') return list.sort((a, b) => a.isLegacy - b.isLegacy || byValue(a, b));
  return list.sort((a, b) => a.isLegacy - b.isLegacy || a.isStale - b.isStale || String(b.filingDate || '').localeCompare(String(a.filingDate || '')) || byValue(a, b));
}

/**
 * 도감 카드 뷰: 성향 × 액션 교집합.
 * 액션 필터가 걸리면 해당 액션이 1건 이상인 구루만 남기고, 카드 종목 리스트도 그 액션으로 좁힌다.
 * @returns [{ guru, holdings }]
 */
export function filterDex(data, { style = 'all', action = 'all', sort = 'latest' } = {}) {
  const gurus = sortGurus(
    data.gurus.filter((g) => matchesStyle(g, style, { latestPeriod: data.latestPeriod }) && (action === 'all' || (!g.isLegacy && !g.isStale))), // 이번 분기 액션은 최신 공시만
    style === 'latest' ? 'latest' : sort,
  );
  const out = [];
  for (const g of gurus) {
    const all = data.holdingsByGuru[g.id] || [];
    if (action === 'all') {
      out.push({ guru: g, holdings: all });
      continue;
    }
    const matched = all.filter((h) => matchesAction(h, action));
    if (matched.length) out.push({ guru: g, holdings: matched });
  }
  return out;
}

/** 직전 분기 비중(%) — 현물 직전 총액 기준 */
export function prevWeightOf(h, guru) {
  const prevTotal = Number(guru?.prevPortfolioValueUsd);
  if (!prevTotal || !h.prevValueUsd) return h.kind === 'new' ? 0 : null;
  return (h.prevValueUsd / prevTotal) * 100;
}

/**
 * 이번 분기 액션 피드: 성향 × 액션 조건의 모든 매수·매도 내역 (HOLD 는 항상 제외)
 * sort: 'latest'(제출일 최신 → 비중 변화) | 'delta'(비중 변화 절댓값 큰 순)
 */
export function buildActionFeed(data, { style = 'all', action = 'action', sort = 'latest' } = {}) {
  const effective = action === 'all' ? 'action' : action;
  const items = [];
  for (const g of data.gurus) {
    if (g.isLegacy || g.isStale || !matchesStyle(g, style, { latestPeriod: data.latestPeriod })) continue; // 이번 분기 액션: stale(2분기 이상 지난 공시) 제외
    for (const h of data.holdingsByGuru[g.id] || []) {
      if (!matchesAction(h, effective)) continue;
      const prevW = prevWeightOf(h, g);
      const weightDelta = prevW === null ? null : Math.round((Number(h.weight || 0) - prevW) * 100) / 100;
      items.push({
        id: `${g.id}:${h.ticker}:${h.positionType || 'STOCK'}`,
        guru: g,
        holding: h,
        ticker: h.ticker,
        name: getStockMeta(h.ticker)?.nameKr || h.companyName || h.ticker,
        kind: h.kind,
        weight: Number(h.weight || 0),
        weightDelta,
        valueUsd: h.kind === 'sell' ? h.prevValueUsd ?? null : h.valueUsd ?? null,
        filingDate: g.filingDate || null,
      });
    }
  }
  const absDelta = (x) => Math.abs(x.weightDelta ?? 0);
  if (sort === 'delta') items.sort((a, b) => absDelta(b) - absDelta(a) || String(b.filingDate || '').localeCompare(String(a.filingDate || '')));
  else items.sort((a, b) => String(b.filingDate || '').localeCompare(String(a.filingDate || '')) || absDelta(b) - absDelta(a));
  return items;
}

/** 최신 13F 업데이트 타임라인 (제출일 최신 n곳) */
export function latestFilings(gurus, n = 5) {
  return sortGurus(gurus.filter((g) => !g.isLegacy && g.filingDate), 'latest').slice(0, n);
}

/** 컨센서스 참여 여부: 기관·stale·레거시 제외, 초대형 퀀트·인덱스형은 토글로만 포함 */
export function inConsensus(guru, { includeBroad = false } = {}) {
  if (!guru || guru.category === 'institution' || guru.isStale || guru.isLegacy) return false;
  return includeBroad || !isBroadQuantOrIndex(guru);
}
