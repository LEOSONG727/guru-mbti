// v27: 종목 화면과 검색용 페이지가 같이 쓰는 주가 요약 (StockSearchView 에서 옮김)
//   거장 추정 보고가 = 그 종목을 들고 있다고 신고한 거장들의 분기 말 단가(평가액 ÷ 주식 수) 평균
import { normalizeTicker } from '../data/koreanStockMeta.js';
import { isStock } from './consensus.js';
import { priceAsOf } from './priceDate.js';
import { splitFactor } from './splitAdjust.js';

const cache = new WeakMap();
/** 데이터셋 전체의 종목별 평균 보고가 { ticker: { sum, n } } — 한 번만 계산한다 */
function reportedAverages(data) {
  const key = data?.holdings;
  if (!key) return new Map();
  if (cache.has(key)) return cache.get(key);
  const out = new Map();
  for (const h of key) {
    if (!isStock(h) || !(Number(h.weight) > 0)) continue;
    if (data.gurusById?.[h.guruId]?.isStale) continue; // 지난 분기 말 가격은 평균에 섞지 않는다
    const rep = Number(h.reportedPrice) > 0 ? Number(h.reportedPrice) : Number(h.valueUsd) > 0 && Number(h.sharesHeld) > 0 ? Number(h.valueUsd) / Number(h.sharesHeld) : null;
    if (!rep || !Number.isFinite(rep)) continue;
    const t = normalizeTicker(h.ticker);
    const cur = out.get(t) || { sum: 0, n: 0 };
    cur.sum += rep;
    cur.n += 1;
    out.set(t, cur);
  }
  cache.set(key, out);
  return out;
}

export function resolvePriceSummary(ticker, data, prices) {
  const norm = normalizeTicker(ticker);
  const priceMap = prices?.prices && typeof prices.prices === 'object' ? prices.prices : prices;
  const rawEntry = priceMap?.[norm] || priceMap?.[ticker] || prices?.benchmarks?.[norm];
  const p = typeof rawEntry === 'number' ? rawEntry : Number(rawEntry?.p);
  const currentPrice = Number.isFinite(p) && p > 0 ? p : null;
  if (!currentPrice) return null;
  const rep = reportedAverages(data).get(norm);
  const split = splitFactor(rawEntry, data?.latestPeriod);
  const avgReported = rep ? rep.sum / rep.n / split : null;
  const rawDiff = avgReported ? Math.round(((currentPrice - avgReported) / avgReported) * 1000) / 10 : null;
  const diffPct = rawDiff !== null && rawDiff >= -75 && rawDiff <= 300 ? rawDiff : null;
  const r1y = rawEntry && typeof rawEntry === 'object' && Number.isFinite(Number(rawEntry.r1y)) ? Number(rawEntry.r1y) : null;
  return { currentPrice, asOf: priceAsOf(prices), avgReported: avgReported ? Math.round(avgReported * 100) / 100 : null, diffPct, r1y, split };
}
