// 로컬 개발 / Supabase 연결 실패 시에만 사용하는 최소 샘플 데이터셋.
// 정적 리포트 중 실제 종목이 명시된 구루만 사용하고, 성향 기반으로 지어낸 가짜 포트폴리오는 쓰지 않는다.
import { normalizeChange } from './activity.js';
import { normalizeTicker } from '../data/koreanStockMeta.js';

export function buildFallbackDataset(gurusList, guruReports) {
  const holdings = [];
  for (const [guruId, report] of Object.entries(guruReports)) {
    if (!report?.teaserTicker || !Array.isArray(report.premiumHoldings)) continue;
    for (const h of [report.teaserTicker, ...report.premiumHoldings]) {
      const { kind, pct } = normalizeChange(h.change, h.changePercent);
      holdings.push({
        guruId,
        ticker: normalizeTicker(h.ticker),
        companyName: h.name || h.ticker,
        weight: Number(h.weight) || 0,
        sharesHeld: h.sharesHeld ?? null,
        valueUsd: h.valueUsd ?? null,
        reportedPrice: h.reportedPrice ?? null,
        kind,
        pct,
        quarter: null,
        syncedAt: null,
      });
    }
  }
  const withData = new Set(holdings.map((h) => h.guruId));
  const gurus = gurusList
    .filter((g) => withData.has(g.id))
    .map((g) => ({
      id: g.id,
      nameEn: g.nameEn,
      nameKr: g.nameKr,
      firmName: g.firmName,
      mbtiType: g.mbtiType,
      description: g.description,
      quarter: null,
      portfolioDate: null,
      holdingsCount: null,
      portfolioValueUsd: null,
      lastSyncedAt: null,
    }));
  return { gurus, holdings };
}

export async function loadFallbackDataset() {
  const [{ GURUS_LIST }, { GURU_REPORTS }] = await Promise.all([
    import('../data/gurusList.js'),
    import('../data/guruReports.js'),
  ]);
  return buildFallbackDataset(GURUS_LIST, GURU_REPORTS);
}
