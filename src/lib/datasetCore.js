// ─────────────────────────────────────────────────────────────
// 데이터셋 조립 (순수 함수 — React·Supabase·import.meta.env 없음)
// 브라우저(dataSource.js)와 빌드 때 검색용 페이지를 만드는 스크립트(scripts/prerender_seo.js)가 함께 쓴다.
// ─────────────────────────────────────────────────────────────
import { isBroadQuantOrIndex, styleTags } from '../data/guruStyles.js';
import { applyCorporateEvents } from './corporateEvents.js';
import { buildStockIndex, datasetQuarter, consensusHoldings, datasetLatestPeriod, datasetMainPeriod } from './consensus.js';

const GURU_SHARED_FIELDS = ['filing_url', 'quarter', 'period_of_report', 'synced_at', 'source'];
const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

/** v9: 스냅샷의 열 이름 + 값 배열 → 원래 행 객체 */
export function expandSnapshotRows(cols, rows) {
  if (!Array.isArray(cols) || !Array.isArray(rows)) return [];
  return rows.map((r) => Object.fromEntries(cols.map((c, i) => [c, r[i] ?? null])));
}

/** v15: v1 스냅샷을 정적 배포용 compact v2 포맷으로 압축한다 (SEC 보유 구루만 유지 + 반복 필드 추출) */
export function buildCompactSnapshot(v1Payload) {
  if (!v1Payload || v1Payload.version !== 1 || !Array.isArray(v1Payload.gurus) || !Array.isArray(v1Payload.holdingCols) || !Array.isArray(v1Payload.holdings)) {
    throw new Error('유효한 version 1 스냅샷이 아닙니다');
  }
  const rawRows = expandSnapshotRows(v1Payload.holdingCols, v1Payload.holdings);
  const sharedCols = GURU_SHARED_FIELDS.filter((c) => v1Payload.holdingCols.includes(c));
  const compactCols = v1Payload.holdingCols.filter((c) => !sharedCols.includes(c));

  const activeGuruIds = new Set(rawRows.map((r) => r.guru_id).filter(Boolean));
  const gurus = v1Payload.gurus.filter((g) => activeGuruIds.has(g.id));
  const guruMap = new Map(gurus.map((g) => [g.id, g]));

  const rowsByGuru = new Map();
  for (const row of rawRows) {
    if (!row.guru_id) continue;
    let list = rowsByGuru.get(row.guru_id);
    if (!list) {
      list = [];
      rowsByGuru.set(row.guru_id, list);
    }
    list.push(row);
  }

  const guruDefaults = {};
  for (const [guruId, list] of rowsByGuru) {
    const guru = guruMap.get(guruId);
    for (const col of sharedCols) {
      const counts = new Map();
      for (const r of list) {
        const val = r[col] ?? null;
        counts.set(val, (counts.get(val) || 0) + 1);
      }
      const guruVal = guru?.[col] ?? null;
      let bestVal = null;
      let bestCount = -1;
      for (const [val, cnt] of counts) {
        if (cnt > bestCount || (cnt === bestCount && val === guruVal)) {
          bestVal = val;
          bestCount = cnt;
        }
      }
      if (bestVal !== guruVal) {
        (guruDefaults[guruId] ||= {})[col] = bestVal;
      }
    }
  }

  const holdingOverrides = {};
  const holdings = rawRows.map((row, idx) => {
    const tuple = compactCols.map((c) => row[c] ?? null);
    while (tuple.length && tuple[tuple.length - 1] === null) tuple.pop();

    const guru = guruMap.get(row.guru_id);
    const gd = guruDefaults[row.guru_id];
    for (const col of sharedCols) {
      const defVal = gd && hasOwn(gd, col) ? gd[col] : (guru?.[col] ?? null);
      const actualVal = row[col] ?? null;
      if (actualVal !== defVal) {
        (holdingOverrides[idx] ||= {})[col] = actualVal;
      }
    }
    return tuple;
  });

  const out = {
    version: 2,
    ...(v1Payload.builtAt !== undefined ? { builtAt: v1Payload.builtAt } : {}),
    ...(v1Payload.lastRun !== undefined ? { lastRun: v1Payload.lastRun } : {}),
    gurus,
    sharedCols,
    guruDefaults,
    holdingCols: compactCols,
    holdings,
  };
  if (Object.keys(holdingOverrides).length) out.holdingOverrides = holdingOverrides;
  return out;
}

/** v15: version 1 · version 2 스냅샷을 모두 mapGuruRow/mapHoldingRow 호환 행 객체로 복원 */
export function expandCompactSnapshot(p) {
  if (!p || !Array.isArray(p.gurus) || !p.gurus.length || !Array.isArray(p.holdingCols) || !Array.isArray(p.holdings) || !p.holdings.length) {
    return null;
  }
  if (p.version === 1) {
    const holdings = expandSnapshotRows(p.holdingCols, p.holdings);
    if (!holdings.length) return null;
    return { gurus: p.gurus, holdings, lastSyncedAt: p.lastRun?.finished_at || null };
  }
  if (p.version === 2) {
    if (!Array.isArray(p.sharedCols) || !p.guruDefaults || typeof p.guruDefaults !== 'object' || Array.isArray(p.guruDefaults)) {
      return null;
    }
    const guruMap = new Map(p.gurus.map((g) => [g.id, g]));
    const overrides = p.holdingOverrides && typeof p.holdingOverrides === 'object' ? p.holdingOverrides : {};
    const baseRows = expandSnapshotRows(p.holdingCols, p.holdings);
    if (!baseRows.length) return null;
    const holdings = baseRows.map((row, idx) => {
      const g = guruMap.get(row.guru_id);
      const gd = p.guruDefaults[row.guru_id];
      const ov = overrides[idx] || overrides[String(idx)];
      const full = { ...row };
      for (const c of p.sharedCols) {
        if (ov && hasOwn(ov, c)) {
          full[c] = ov[c] ?? null;
        } else if (gd && hasOwn(gd, c)) {
          full[c] = gd[c] ?? null;
        } else {
          full[c] = g?.[c] ?? null;
        }
      }
      return full;
    });
    return { gurus: p.gurus, holdings, lastSyncedAt: p.lastRun?.finished_at || null };
  }
  return null;
}

export function finalizeDataset({ gurus: rawGurus, holdings: rawHoldings, lastSyncedAt = null }, source, error = null) {
  // v7: SEC 공식 공시가 있으면 사이트 전체를 SEC 13F 기관만으로 구성한다.
  //   옛 Dataroma 행·구루(SEC 행 없음)는 데이터셋 단계에서 통째로 빼서 어떤 화면에도 나오지 않게 한다.
  const isSec = rawHoldings.some((h) => h.source === 'sec');
  // v33: 인수·합병·분사로 바뀐 종목은 매매와 떼어 놓는다. 모든 화면이 이 데이터셋을 쓰므로 여기서 한 번만 한다
  const holdings = applyCorporateEvents(isSec ? rawHoldings.filter((h) => h.source === 'sec') : rawHoldings);
  const holdingsByGuru = {};
  for (const h of holdings) (holdingsByGuru[h.guruId] ||= []).push(h);
  // v22: 대부분이 신고한 분기보다 이전 자료에 멈춘 구루는 모두 isStale 로 본다 (DB 의 is_stale 은 2분기 이상 지난 경우만).
  //   한 분기만 늦어도 그 매매를 "이번 분기" 집계에 섞지 않기 위해서다.
  const mainPeriod = datasetMainPeriod(rawGurus.filter((g) => holdingsByGuru[g.id]?.length));
  const isBehind = (g) => Boolean(g.isStale || (mainPeriod && g.periodOfReport && g.periodOfReport < mainPeriod));
  const gurus = rawGurus
    .filter((g) => !isSec || holdingsByGuru[g.id]?.length)
    .map((g) => ({ ...g, isStale: isBehind(g), isLegacy: false, isBroad: isBroadQuantOrIndex(g), styleTags: styleTags(g) }));
  const gurusById = Object.fromEntries(gurus.map((g) => [g.id, g]));
  const dataset = {
    status: 'ready',
    source, // 'live' | 'fallback'
    error,
    gurus: gurus.filter((g) => holdingsByGuru[g.id]?.length),
    allGurus: gurus,
    gurusById,
    holdings,
    holdingsByGuru,
    stocks: buildStockIndex(holdings, { gurusById }), // 검색·종목 상세용 (기관 포함 전체 현물)
    consensusStocks: buildStockIndex(consensusHoldings(holdings, gurusById)), // 구루 컨센서스용 (초대형 퀀트 제외)
    broadCount: gurus.filter((g) => g.isBroad && holdingsByGuru[g.id]?.length).length,
    isSec,
    latestPeriod: datasetLatestPeriod(gurus),
    npsId: gurus.find((g) => g.id === 'nps' && holdingsByGuru.nps?.length) ? 'nps' : null,
    quarter: datasetQuarter(gurus, holdings),
    lastSyncedAt: lastSyncedAt || gurus.map((g) => g.lastSyncedAt).filter(Boolean).sort().pop() || null,
  };
  let cachedBroadStocks;
  Object.defineProperty(dataset, 'consensusStocksWithBroad', {
    enumerable: true,
    configurable: true,
    get() {
      if (!cachedBroadStocks) {
        cachedBroadStocks = buildStockIndex(consensusHoldings(holdings, gurusById, { includeBroad: true })); // 토글: 초대형 퀀트 포함
      }
      return cachedBroadStocks;
    },
  });
  return dataset;
}

