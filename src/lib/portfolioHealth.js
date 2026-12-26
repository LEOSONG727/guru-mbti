// ─────────────────────────────────────────────────────────────
// v16 내 포트폴리오 건강검진 (Feature ⑩)
//   * 보유 종목별 거장 컨센서스 온도계 (hot_buy / buy / mixed / sell_warning / no_holders)
//   * 거장 매도 우위 경고 종목
//   * 국민연금(NPS) 겹침 비율 · 공통 종목
//   * 내 섹터 비중 vs 비-퀀트 거장 평균 섹터 비중 비교 + 진단 피드백
// ─────────────────────────────────────────────────────────────
import { isBroadQuantOrIndex } from '../data/guruStyles.js';
import { getStockMeta, normalizeTicker, sectorOf } from '../data/koreanStockMeta.js';
import { isBuyKind, isSellKind } from './activity.js';
import { isStock } from './consensus.js';
import { guruWeights, matchKey, pickLabel, portfolioOverlap, userWeights } from './guruMatch.js';
import { isUnmappedCusip } from './krFormat.js';
import { round1, round2 } from './numberFormat.js';
import { splitFactor } from './splitAdjust.js';


function priceEntry(priceMap, ticker) {
  if (!priceMap || !ticker) return null;
  const map = priceMap.prices && typeof priceMap.prices === 'object' ? priceMap.prices : priceMap;
  return map[ticker] ?? map[matchKey(ticker)] ?? null;
}

function resolvePrice(priceMap, ticker) {
  const entry = priceEntry(priceMap, ticker);
  if (typeof entry === 'number') return Number.isFinite(entry) && entry > 0 ? entry : null;
  const p = Number(entry?.p ?? entry?.price ?? entry?.currentPrice);
  return Number.isFinite(p) && p > 0 ? p : null;
}

function isActiveNonBroadGuru(g) {
  if (!g || g.category === 'institution' || g.isStale || g.isLegacy) return false;
  if (g.isBroad || isBroadQuantOrIndex(g)) return false;
  return true;
}

function buildConsensusByKey(data) {
  const perKeyGuru = new Map();
  const activeGurus = (data?.gurus || []).filter(isActiveNonBroadGuru);

  for (const g of activeGurus) {
    const rows = data?.holdingsByGuru?.[g.id] || [];
    for (const h of rows) {
      if (!isStock(h)) continue;
      const t = normalizeTicker(h.ticker);
      if (!t || isUnmappedCusip(t)) continue;
      const k = matchKey(t);
      let gMap = perKeyGuru.get(k);
      if (!gMap) {
        gMap = new Map();
        perKeyGuru.set(k, gMap);
      }
      const entry = gMap.get(g.id) || { held: false, buy: false, sell: false, prices: [] };
      if (Number(h.weight) > 0) {
        entry.held = true;
        if (Number(h.reportedPrice) > 0) entry.prices.push(Number(h.reportedPrice));
      }
      if (isBuyKind(h.kind)) entry.buy = true;
      if (isSellKind(h.kind)) entry.sell = true;
      gMap.set(g.id, entry);
    }
  }

  const out = new Map();
  for (const [k, gMap] of perKeyGuru) {
    let holderCount = 0;
    let buyCount = 0;
    let sellCount = 0;
    let priceSum = 0;
    let priceCount = 0;
    for (const e of gMap.values()) {
      if (e.held) holderCount += 1;
      if (e.buy) buyCount += 1;
      if (e.sell) sellCount += 1;
      for (const p of e.prices) {
        priceSum += p;
        priceCount += 1;
      }
    }
    out.set(k, {
      holderCount,
      buyCount,
      sellCount,
      reportedPrice: priceCount > 0 ? priceSum / priceCount : null,
    });
  }

  if (out.size === 0 && Array.isArray(data?.consensusStocks)) {
    for (const s of data.consensusStocks) {
      const k = matchKey(s.ticker);
      if (!k) continue;
      const prev = out.get(k) || { holderCount: 0, buyCount: 0, sellCount: 0, reportedPrice: null };
      prev.holderCount += s.holderCount || 0;
      prev.buyCount += s.buyCount || 0;
      prev.sellCount += s.sellCount || 0;
      out.set(k, prev);
    }
  }

  return out;
}

function classifyThermometer({ holderCount, buyCount, sellCount }) {
  if (holderCount === 0 && buyCount === 0 && sellCount === 0) return 'no_holders';
  if (sellCount > buyCount || (sellCount >= 3 && buyCount <= sellCount)) return 'sell_warning';
  if (buyCount > 0 && sellCount > 0) {
    if (buyCount >= sellCount * 2 && buyCount - sellCount >= 3) return 'hot_buy';
    return 'mixed';
  }
  if (buyCount >= 3) return 'hot_buy';
  return 'buy';
}

function computeSectorBreakdown(data, userMap) {
  const userSectors = new Map();
  const stockByKey = new Map();
  for (const s of data?.stocks || []) {
    const k = matchKey(s.ticker);
    if (k && !stockByKey.has(k)) stockByKey.set(k, s);
  }

  for (const [key, w] of userMap) {
    const sec = getStockMeta(key)?.sector || stockByKey.get(key)?.sector || sectorOf(key);
    userSectors.set(sec, (userSectors.get(sec) || 0) + w);
  }

  const guruSectorSum = new Map();
  let guruCount = 0;
  for (const g of (data?.gurus || []).filter(isActiveNonBroadGuru)) {
    const live = (data?.holdingsByGuru?.[g.id] || []).filter((h) => isStock(h) && Number(h.weight) > 0);
    if (!live.length) continue;
    const raw = new Map();
    let total = 0;
    for (const h of live) {
      const sec = getStockMeta(h.ticker)?.sector || sectorOf(h.ticker);
      const w = Number(h.weight) || 0;
      raw.set(sec, (raw.get(sec) || 0) + w);
      total += w;
    }
    if (total <= 0) continue;
    guruCount += 1;
    for (const [sec, w] of raw) {
      guruSectorSum.set(sec, (guruSectorSum.get(sec) || 0) + (w / total) * 100);
    }
  }

  const allSectors = new Set([...userSectors.keys(), ...guruSectorSum.keys()]);
  return [...allSectors]
    .map((sector) => {
      const u = userSectors.get(sector) || 0;
      const gAvg = guruCount > 0 ? (guruSectorSum.get(sector) || 0) / guruCount : 0;
      return {
        sector,
        userPct: round1(u),
        guruAvgPct: round1(gAvg),
        diffPct: round1(u - gAvg),
      };
    })
    .filter((row) => row.userPct > 0 || row.guruAvgPct >= 2)
    .sort((a, b) => b.userPct - a.userPct || b.guruAvgPct - a.guruAvgPct || a.sector.localeCompare(b.sector));
}

function buildFeedback({ items, warnings, npsMatch, sectorBreakdown }) {
  const out = [];
  const userSectors = sectorBreakdown.filter((s) => s.userPct > 0);
  const topSec = userSectors[0];

  if (topSec) {
    if (topSec.userPct >= 60) {
      out.push(
        `${topSec.sector} 비중이 ${topSec.userPct}%로 집중도가 높아요 (거장 평균 ${topSec.guruAvgPct}%). 섹터 분산을 점검해 보세요.`,
      );
    } else if (topSec.diffPct >= 20) {
      out.push(
        `${topSec.sector} 비중이 ${topSec.userPct}%로 거장 평균(${topSec.guruAvgPct}%)보다 +${topSec.diffPct}%p 높아요.`,
      );
    } else if (userSectors.length >= 3) {
      out.push(`특정 섹터 편중 없이 ${userSectors.length}개 섹터에 비교적 고르게 분산돼 있어요.`);
    }
  }

  if (warnings.length > 0) {
    const names = warnings.slice(0, 3).map((w) => w.label).join(', ');
    out.push(`최근 13F에서 매도세가 우위인 종목이 ${warnings.length}개(${names}) 있어요. 비중 조절 배경을 확인해 보세요.`);
  }

  const hotBuys = items.filter((i) => i.status === 'hot_buy');
  if (hotBuys.length > 0) {
    const names = hotBuys.slice(0, 3).map((i) => i.label).join(', ');
    out.push(`거장 다수가 매수 중인 핵심 컨센서스 종목(${names})을 보유하고 있어요.`);
  }

  if (npsMatch.hasNpsData) {
    if (npsMatch.sharedTickers.length > 0) {
      out.push(
        `국민연금(NPS)과 ${npsMatch.sharedTickers.length}개 종목(${npsMatch.sharedTickers.slice(0, 3).join(', ')})이 겹치며 포트폴리오 겹침은 ${npsMatch.overlapPct}%예요.`,
      );
    } else {
      out.push('국민연금(NPS)의 최신 미국 13F 상위 보유 종목과는 겹치는 종목이 없어요.');
    }
  }

  return out;
}

/**
 * 보유 종목 목록에 대한 거장 컨센서스·경고·국민연금 겹침·섹터 균형 건강검진
 * @param data     finalizeDataset() 결과
 * @param picks    [{ ticker, level }]
 * @param priceMap useMarketPrices() 결과 또는 { [ticker]: { p } }
 */
export function analyzePortfolioHealth(data, picks, priceMap = null) {
  const userMap = userWeights(picks);
  const empty = {
    items: [],
    warnings: [],
    npsMatch: { overlapPct: 0, sharedTickers: [], sharedCount: 0, hasNpsData: false },
    sectorBreakdown: [],
    feedback: [],
  };
  if (!userMap.size || data?.status !== 'ready') return empty;

  const displayByKey = new Map();
  for (const p of picks || []) {
    const t = normalizeTicker(p?.ticker);
    const k = matchKey(t);
    if (k && !displayByKey.has(k)) displayByKey.set(k, t);
  }

  const consensusByKey = buildConsensusByKey(data);

  const items = [];
  for (const [key, userWeight] of userMap) {
    const ticker = displayByKey.get(key) || key;
    const stats = consensusByKey.get(key) || { holderCount: 0, buyCount: 0, sellCount: 0, reportedPrice: null };
    const status = classifyThermometer(stats);
    const currentPrice = resolvePrice(priceMap, ticker) ?? resolvePrice(priceMap, key);
    const split = splitFactor(priceEntry(priceMap, ticker) ?? priceEntry(priceMap, key), data?.latestPeriod);
    const reportedPrice = stats.reportedPrice ? round2(stats.reportedPrice / split) : null;

    let discountPct = null;
    if (currentPrice && reportedPrice) {
      const diff = round1(((currentPrice - reportedPrice) / reportedPrice) * 100);
      if (diff < 0 && diff >= -75) discountPct = diff;
    }

    items.push({
      key,
      ticker,
      label: pickLabel(ticker, data.stocks),
      sector: getStockMeta(key)?.sector || sectorOf(key),
      userWeight: round1(userWeight),
      buyCount: stats.buyCount,
      sellCount: stats.sellCount,
      holderCount: stats.holderCount,
      status,
      currentPrice,
      reportedPrice,
      discountPct,
    });
  }

  const warnings = items.filter((item) => item.sellCount > item.buyCount || item.sellCount >= 3);

  const npsHoldings = data?.holdingsByGuru?.nps || [];
  const npsMap = guruWeights(npsHoldings);
  let npsMatch = { overlapPct: 0, sharedTickers: [], sharedCount: 0, hasNpsData: false };
  if (npsMap.size > 0) {
    const { score, overlap } = portfolioOverlap(userMap, npsMap);
    npsMatch = {
      overlapPct: score,
      sharedTickers: overlap.map((o) => o.key),
      sharedCount: overlap.length,
      hasNpsData: true,
    };
  }

  const sectorBreakdown = computeSectorBreakdown(data, userMap);
  const feedback = buildFeedback({ items, warnings, npsMatch, sectorBreakdown });

  return {
    items,
    warnings,
    npsMatch,
    sectorBreakdown,
    feedback,
  };
}
