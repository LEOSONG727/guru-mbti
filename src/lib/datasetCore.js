// ─────────────────────────────────────────────────────────────
// 데이터셋 조립 (순수 함수 — React·Supabase·import.meta.env 없음)
// 브라우저(dataSource.js)와 빌드 때 검색용 페이지를 만드는 스크립트(scripts/prerender_seo.js)가 함께 쓴다.
// ─────────────────────────────────────────────────────────────
import { isBroadQuantOrIndex, styleTags } from '../data/guruStyles.js';
import { buildStockIndex, datasetQuarter, consensusHoldings, datasetLatestPeriod } from './consensus.js';

/** v9: 스냅샷의 열 이름 + 값 배열 → 원래 행 객체 */
export function expandSnapshotRows(cols, rows) {
  if (!Array.isArray(cols) || !Array.isArray(rows)) return [];
  return rows.map((r) => Object.fromEntries(cols.map((c, i) => [c, r[i] ?? null])));
}

export function finalizeDataset({ gurus: rawGurus, holdings: rawHoldings, lastSyncedAt = null }, source, error = null) {
  // v7: SEC 공식 공시가 있으면 사이트 전체를 SEC 13F 기관만으로 구성한다.
  //   옛 Dataroma 행·구루(SEC 행 없음)는 데이터셋 단계에서 통째로 빼서 어떤 화면에도 나오지 않게 한다.
  const isSec = rawHoldings.some((h) => h.source === 'sec');
  const holdings = isSec ? rawHoldings.filter((h) => h.source === 'sec') : rawHoldings;
  const holdingsByGuru = {};
  for (const h of holdings) (holdingsByGuru[h.guruId] ||= []).push(h);
  const gurus = rawGurus
    .filter((g) => !isSec || holdingsByGuru[g.id]?.length)
    .map((g) => ({ ...g, isLegacy: false, isBroad: isBroadQuantOrIndex(g), styleTags: styleTags(g) }));
  const gurusById = Object.fromEntries(gurus.map((g) => [g.id, g]));
  return {
    status: 'ready',
    source, // 'live' | 'fallback'
    error,
    gurus: gurus.filter((g) => holdingsByGuru[g.id]?.length),
    allGurus: gurus,
    gurusById,
    holdings,
    holdingsByGuru,
    stocks: buildStockIndex(holdings), // 검색·종목 상세용 (기관 포함 전체 현물)
    consensusStocks: buildStockIndex(consensusHoldings(holdings, gurusById)), // 구루 컨센서스용 (초대형 퀀트 제외)
    consensusStocksWithBroad: buildStockIndex(consensusHoldings(holdings, gurusById, { includeBroad: true })), // 토글: 초대형 퀀트 포함
    broadCount: gurus.filter((g) => g.isBroad && holdingsByGuru[g.id]?.length).length,
    isSec,
    latestPeriod: datasetLatestPeriod(gurus),
    npsId: gurus.find((g) => g.id === 'nps' && holdingsByGuru.nps?.length) ? 'nps' : null,
    quarter: datasetQuarter(gurus, holdings),
    lastSyncedAt: lastSyncedAt || gurus.map((g) => g.lastSyncedAt).filter(Boolean).sort().pop() || null,
  };
}

