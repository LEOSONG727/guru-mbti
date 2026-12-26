// ─────────────────────────────────────────────────────────────
// v16 ARCADE RADAR 엔진 (할인 픽 · 연속 매집/변심 · 풋/콜 옵션 · 섹터 머니 무브)
// ─────────────────────────────────────────────────────────────
import { consensusHoldings, isStock } from './consensus.js';
import { isBuyKind, isSellKind } from './activity.js';
import { getStockMeta, normalizeTicker, sectorColor } from '../data/koreanStockMeta.js';
import { isUnmappedCusip } from './krFormat.js';
import { round1, round2 } from './numberFormat.js';
import { splitFactor } from './splitAdjust.js';


function resolvePriceSource(priceSource) {
  if (!priceSource || typeof priceSource !== 'object') return { map: {}, benchmarks: {} };
  if (priceSource.prices && typeof priceSource.prices === 'object') {
    return { map: priceSource.prices, benchmarks: priceSource.benchmarks || {} };
  }
  return { map: priceSource, benchmarks: {} };
}

function getQuote(map, benchmarks, ticker) {
  const t = normalizeTicker(ticker);
  return map[t] || benchmarks[t] || null;
}

function getGurusById(data) {
  if (data?.gurusById && typeof data.gurusById === 'object') return data.gurusById;
  return Object.fromEntries((data?.gurus || []).map((g) => [g.id, g]));
}

function holdingReportedPrice(h) {
  const rep = Number(h.reportedPrice);
  if (Number.isFinite(rep) && rep > 0) return rep;
  const val = Number(h.valueUsd);
  const sh = Number(h.sharesHeld);
  if (Number.isFinite(val) && val > 0 && Number.isFinite(sh) && sh > 0) return val / sh;
  return null;
}

/**
 * 1) 거장보다 싼 주식: 13F 보고가(평균) 대비 현재가가 낮은 종목
 */
export function buildDiscountPicks(data, priceMap, { includeBroad = false, limit = 30, sort = 'discount' } = {}) {
  const gurusById = getGurusById(data);
  const pool = consensusHoldings(data?.holdings || [], gurusById, { includeBroad });
  const { map, benchmarks } = resolvePriceSource(priceMap);

  const byTicker = new Map();
  for (const h of pool) {
    if (Number(h.weight) <= 0) continue;
    const t = normalizeTicker(h.ticker);
    if (!t || isUnmappedCusip(t)) continue;
    const quote = getQuote(map, benchmarks, t);
    const currentPrice = Number(quote?.p);
    if (!Number.isFinite(currentPrice) || currentPrice <= 0) continue;

    let entry = byTicker.get(t);
    if (!entry) {
      const meta = getStockMeta(t);
      entry = {
        ticker: t,
        companyName: h.companyName || t,
        nameKr: meta?.nameKr || null,
        sector: meta?.sector || '기타',
        currentPrice: round2(currentPrice),
        d1: quote?.d1 ?? null,
        r1y: quote?.r1y ?? null,
        seenHolders: new Set(),
        seenBuyers: new Set(),
        gurus: [],
      };
      byTicker.set(t, entry);
    }

    entry.seenHolders.add(h.guruId);
    if (isBuyKind(h.kind)) entry.seenBuyers.add(h.guruId);

    const rep = holdingReportedPrice(h) / splitFactor(quote, data?.latestPeriod);
    if (!rep || rep <= 0) continue;
    const rawDiscount = ((currentPrice - rep) / rep) * 100;
    // 비현실적 이상치(-75% 초과 할인 또는 +300% 이상 괴리) 제외
    if (rawDiscount < -75 || rawDiscount > 300) continue;

    const g = gurusById[h.guruId];
    entry.gurus.push({
      guruId: h.guruId,
      nameKr: g?.nameKr || h.guruId,
      firmName: g?.firmName || '',
      kind: h.kind,
      weight: Number(h.weight || 0),
      reportedPrice: round2(rep),
      discountPct: round1(rawDiscount),
      periodOfReport: h.periodOfReport || g?.periodOfReport || null,
    });
  }

  const picks = [];
  for (const item of byTicker.values()) {
    if (!item.gurus.length) continue;
    const avgReported = item.gurus.reduce((s, g) => s + g.reportedPrice, 0) / item.gurus.length;
    if (!(avgReported > 0) || !(item.currentPrice < avgReported)) continue;
    const discountPct = round1(((item.currentPrice - avgReported) / avgReported) * 100);
    if (discountPct < -75 || discountPct >= 0) continue;

    item.gurus.sort((a, b) => Number(isBuyKind(b.kind)) - Number(isBuyKind(a.kind)) || b.weight - a.weight);
    picks.push({
      ticker: item.ticker,
      companyName: item.companyName,
      nameKr: item.nameKr,
      sector: item.sector,
      currentPrice: item.currentPrice,
      reportedPrice: round2(avgReported),
      discountPct,
      holderCount: item.seenHolders.size,
      buyCount: item.seenBuyers.size,
      d1: item.d1,
      r1y: item.r1y,
      gurus: item.gurus,
    });
  }

  if (sort === 'buyers') {
    picks.sort((a, b) => b.buyCount - a.buyCount || a.discountPct - b.discountPct || b.holderCount - a.holderCount || a.ticker.localeCompare(b.ticker));
  } else {
    picks.sort((a, b) => a.discountPct - b.discountPct || b.buyCount - a.buyCount || b.holderCount - a.holderCount || a.ticker.localeCompare(b.ticker));
  }
  return picks.slice(0, limit);
}

/**
 * 2) 연속 매집 · 장기 보유 후 변심 레이더
 */
export function buildStreakRadar(data, { includeBroad = false, limit = 25 } = {}) {
  const gurusById = getGurusById(data);
  const pool = consensusHoldings(data?.holdings || [], gurusById, { includeBroad });

  const accByTicker = new Map();
  const turnaroundSells = [];

  for (const h of pool) {
    const t = normalizeTicker(h.ticker);
    if (!t || isUnmappedCusip(t)) continue;
    const g = gurusById[h.guruId];
    const meta = getStockMeta(t);

    if (Number(h.weight) > 0 && Number(h.buyingStreak || 0) >= 2) {
      let row = accByTicker.get(t);
      if (!row) {
        row = {
          ticker: t,
          companyName: h.companyName || t,
          nameKr: meta?.nameKr || null,
          sector: meta?.sector || '기타',
          maxStreak: 0,
          weightSum: 0,
          gurus: [],
        };
        accByTicker.set(t, row);
      }
      const streak = Number(h.buyingStreak);
      if (streak > row.maxStreak) row.maxStreak = streak;
      row.weightSum += Number(h.weight || 0);
      row.gurus.push({
        guruId: h.guruId,
        nameKr: g?.nameKr || h.guruId,
        firmName: g?.firmName || '',
        buyingStreak: streak,
        holdingQuarters: Number(h.holdingQuarters || streak),
        weight: Number(h.weight || 0),
        kind: h.kind,
        pct: h.pct ?? null,
      });
    }

    if (Number(h.holdingQuarters || 0) >= 4 && (h.kind === 'reduce' || h.kind === 'sell')) {
      turnaroundSells.push({
        id: `${h.guruId}:${t}`,
        guruId: h.guruId,
        nameKr: g?.nameKr || h.guruId,
        firmName: g?.firmName || '',
        ticker: t,
        companyName: h.companyName || t,
        stockNameKr: meta?.nameKr || null,
        sector: meta?.sector || '기타',
        kind: h.kind,
        pct: h.pct ?? null,
        holdingQuarters: Number(h.holdingQuarters),
        firstHeldQuarter: h.firstHeldQuarter || null,
        weight: Number(h.weight || 0),
        prevValueUsd: Number(h.prevValueUsd || 0),
        valueUsd: Number(h.valueUsd || 0),
      });
    }
  }

  const accumulating = [...accByTicker.values()]
    .map((item) => {
      item.gurus.sort((a, b) => b.buyingStreak - a.buyingStreak || b.weight - a.weight);
      return {
        ticker: item.ticker,
        companyName: item.companyName,
        nameKr: item.nameKr,
        sector: item.sector,
        maxStreak: item.maxStreak,
        guruCount: item.gurus.length,
        avgWeight: round2(item.weightSum / item.gurus.length),
        gurus: item.gurus,
      };
    })
    .sort((a, b) => b.maxStreak - a.maxStreak || b.guruCount - a.guruCount || b.avgWeight - a.avgWeight || a.ticker.localeCompare(b.ticker))
    .slice(0, limit);

  turnaroundSells.sort(
    (a, b) =>
      b.holdingQuarters - a.holdingQuarters ||
      Math.max(b.prevValueUsd, b.valueUsd) - Math.max(a.prevValueUsd, a.valueUsd) ||
      b.weight - a.weight ||
      a.ticker.localeCompare(b.ticker),
  );

  return {
    accumulating,
    turnaroundSells: turnaroundSells.slice(0, limit),
  };
}

/**
 * 3) 풋/콜 옵션 레이더: 이번 분기를 신고한 SEC 구루 대상 PUT/CALL 포지션 집계
 */
export function buildOptionRadar(data, { limit = 20 } = {}) {
  const gurusById = getGurusById(data);
  const holdings = data?.holdings || [];
  const secOnly = holdings.some((h) => h.source === 'sec');

  const putMap = new Map();
  const callMap = new Map();
  let totalPuts = 0;
  let totalCalls = 0;
  let totalPutValueUsd = 0;
  let totalCallValueUsd = 0;

  for (const h of holdings) {
    if (isStock(h)) continue;
    const type = String(h.positionType || '').toUpperCase();
    if (type !== 'PUT' && type !== 'CALL') continue;
    if (h.kind === 'sell') continue;
    if (!(Number(h.weight) > 0 || Number(h.valueUsd) > 0)) continue;
    if (secOnly && h.source !== 'sec') continue;
    const g = gurusById[h.guruId];
    if (g?.isLegacy || g?.isStale) continue; // 지난 분기 자료에 멈춘 구루의 옵션은 지금 포지션이 아니다

    const t = normalizeTicker(h.ticker);
    if (!t || isUnmappedCusip(t)) continue;
    const val = Number(h.valueUsd || 0);

    if (type === 'PUT') {
      totalPuts += 1;
      totalPutValueUsd += val;
    } else {
      totalCalls += 1;
      totalCallValueUsd += val;
    }

    const target = type === 'PUT' ? putMap : callMap;
    let entry = target.get(t);
    if (!entry) {
      const meta = getStockMeta(t);
      entry = {
        ticker: t,
        companyName: h.companyName || t,
        nameKr: meta?.nameKr || null,
        sector: meta?.sector || '기타',
        positionType: type,
        totalValueUsd: 0,
        maxWeight: 0,
        byGuru: new Map(),
      };
      target.set(t, entry);
    }

    entry.totalValueUsd += val;
    const w = Number(h.weight || 0);
    if (w > entry.maxWeight) entry.maxWeight = w;

    const existingGuru = entry.byGuru.get(h.guruId);
    if (existingGuru) {
      existingGuru.valueUsd += val;
      existingGuru.weight += w;
    } else {
      entry.byGuru.set(h.guruId, {
        guruId: h.guruId,
        nameKr: g?.nameKr || h.guruId,
        firmName: g?.firmName || '',
        kind: h.kind,
        weight: w,
        valueUsd: val,
        pct: h.pct ?? null,
        isBroad: Boolean(g?.isBroad),
      });
    }
  }

  const finalize = (map) =>
    [...map.values()]
      .map((item) => {
        const gurus = [...item.byGuru.values()].sort((a, b) => b.valueUsd - a.valueUsd || b.weight - a.weight);
        return {
          ticker: item.ticker,
          companyName: item.companyName,
          nameKr: item.nameKr,
          sector: item.sector,
          positionType: item.positionType,
          guruCount: gurus.length,
          totalValueUsd: item.totalValueUsd,
          maxWeight: round2(item.maxWeight),
          gurus,
        };
      })
      .sort((a, b) => b.guruCount - a.guruCount || b.totalValueUsd - a.totalValueUsd || b.maxWeight - a.maxWeight || a.ticker.localeCompare(b.ticker))
      .slice(0, limit);

  return {
    puts: finalize(putMap),
    calls: finalize(callMap),
    totalPuts,
    totalCalls,
    totalPutValueUsd,
    totalCallValueUsd,
  };
}

/**
 * 4) 섹터 머니 무브: 섹터별 현재 평가액 vs 직전 평가액, 순매수/매도 주체, 대표 매수/매도 종목
 */
export function buildSectorMoneyMove(data, { includeBroad = false } = {}) {
  const gurusById = getGurusById(data);
  const pool = consensusHoldings(data?.holdings || [], gurusById, { includeBroad });

  const sectors = new Map();
  for (const h of pool) {
    const t = normalizeTicker(h.ticker);
    const meta = t ? getStockMeta(t) : null;
    const sector = meta?.sector || '기타';
    const g = gurusById[h.guruId];

    let s = sectors.get(sector);
    if (!s) {
      s = {
        sector,
        color: sectorColor(sector),
        currentValueUsd: 0,
        prevValueUsd: 0,
        comparableCurUsd: 0,
        comparablePrevUsd: 0,
        buyCount: 0,
        sellCount: 0,
        holdingCount: 0,
        tickers: new Map(),
      };
      sectors.set(sector, s);
    }

    const curVal = Number(h.valueUsd || 0);
    s.currentValueUsd += curVal;
    if (Number(h.weight) > 0) s.holdingCount += 1;
    if (isBuyKind(h.kind)) s.buyCount += 1;
    if (isSellKind(h.kind)) s.sellCount += 1;

    const hasComparablePrev =
      g?.prevPortfolioValueUsd !== null &&
      h.prevValueUsd !== null &&
      h.prevValueUsd !== undefined &&
      Number.isFinite(Number(h.prevValueUsd)) &&
      Number.isFinite(Number(h.valueUsd));

    const prevVal = hasComparablePrev ? Number(h.prevValueUsd) : 0;
    if (hasComparablePrev) {
      s.prevValueUsd += prevVal;
      s.comparableCurUsd += curVal;
      s.comparablePrevUsd += prevVal;
    }

    if (t && !isUnmappedCusip(t)) {
      let tk = s.tickers.get(t);
      if (!tk) {
        tk = {
          ticker: t,
          companyName: h.companyName || t,
          nameKr: meta?.nameKr || null,
          buyCount: 0,
          sellCount: 0,
          currentValueUsd: 0,
          prevValueUsd: 0,
          netDollarFlow: 0,
        };
        s.tickers.set(t, tk);
      }
      if (isBuyKind(h.kind)) tk.buyCount += 1;
      if (isSellKind(h.kind)) tk.sellCount += 1;
      tk.currentValueUsd += curVal;
      tk.prevValueUsd += prevVal;
      if (hasComparablePrev) tk.netDollarFlow += curVal - prevVal;
    }
  }

  return [...sectors.values()]
    .map((s) => {
      const netDeltaPct =
        s.comparablePrevUsd > 0 ? round1(((s.comparableCurUsd - s.comparablePrevUsd) / s.comparablePrevUsd) * 100) : null;
      const tickerList = [...s.tickers.values()];
      const topBought = tickerList
        .filter((x) => x.buyCount > 0)
        .sort((a, b) => b.buyCount - a.buyCount || b.netDollarFlow - a.netDollarFlow || b.currentValueUsd - a.currentValueUsd)
        .slice(0, 3);
      const topSold = tickerList
        .filter((x) => x.sellCount > 0)
        .sort((a, b) => b.sellCount - a.sellCount || a.netDollarFlow - b.netDollarFlow || b.prevValueUsd - a.prevValueUsd)
        .slice(0, 3);

      return {
        sector: s.sector,
        color: s.color,
        currentValueUsd: s.currentValueUsd,
        prevValueUsd: s.prevValueUsd,
        netValueDeltaUsd: s.comparableCurUsd - s.comparablePrevUsd,
        netDeltaPct,
        buyCount: s.buyCount,
        sellCount: s.sellCount,
        netBuyers: s.buyCount - s.sellCount,
        holdingCount: s.holdingCount,
        topBought,
        topSold,
      };
    })
    .sort((a, b) => (b.netDeltaPct ?? -9999) - (a.netDeltaPct ?? -9999) || b.netBuyers - a.netBuyers || b.currentValueUsd - a.currentValueUsd);
}
