// ─────────────────────────────────────────────────────────────
// 구루 데이터 단일 로더: Supabase 우선 → 실패/미설정 시에만 샘플 fallback
// ─────────────────────────────────────────────────────────────
import { isBroadQuantOrIndex, styleTags } from '../data/guruStyles.js';
import { useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../utils/supabase';
import { mapGuruRow, mapHoldingRow, mapQuarterRow, latestSnapshotOnly, buildStockIndex, datasetQuarter, consensusHoldings, datasetLatestPeriod } from './consensus.js';
import { loadFallbackDataset } from './fallbackDataset.js';

const PAGE = 1000; // PostgREST 기본 max-rows

async function selectAll(client, table, eq = null) {
  const out = [];
  for (let from = 0; ; from += PAGE) {
    let q = client.from(table).select('*');
    if (eq) q = q.eq(eq[0], eq[1]);
    const { data, error } = await q.order('id').range(from, from + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...data);
    if (data.length < PAGE) return out;
  }
}

/** v9: 스냅샷의 열 이름 + 값 배열 → 원래 행 객체 */
export function expandSnapshotRows(cols, rows) {
  if (!Array.isArray(cols) || !Array.isArray(rows)) return [];
  return rows.map((r) => Object.fromEntries(cols.map((c, i) => [c, r[i] ?? null])));
}

/**
 * v9: 동기화 때 만들어 둔 스냅샷(dataset_snapshots) 한 건으로 화면 데이터를 받는다.
 * 없거나 형식이 맞지 않으면 null → 기존 방식(테이블 전체 조회)으로 내려간다.
 */
export async function fetchSnapshotDataset(client) {
  const { data, error } = await client.from('dataset_snapshots').select('payload').eq('id', 'latest').maybeSingle();
  if (error || !data?.payload) return null;
  const p = data.payload;
  const holdingRows = expandSnapshotRows(p.holdingCols, p.holdings);
  if (p.version !== 1 || !Array.isArray(p.gurus) || !p.gurus.length || !holdingRows.length) return null;
  return {
    gurus: p.gurus.map(mapGuruRow),
    holdings: latestSnapshotOnly(holdingRows.map(mapHoldingRow)),
    lastSyncedAt: p.lastRun?.finished_at || null,
  };
}

export async function fetchLiveDataset(client) {
  try {
    const snap = await fetchSnapshotDataset(client);
    if (snap) return snap;
  } catch (err) {
    console.warn('[data] 스냅샷 로드 실패, 테이블 전체 조회로 대체:', err);
  }
  return fetchLiveTables(client);
}

/** 스냅샷이 없을 때: 테이블을 1,000행씩 나눠 받는 기존 방식 */
export async function fetchLiveTables(client) {
  // v7: SEC 공식 13F 행만 받는다 (DB 에 남아 있는 옛 Dataroma 행은 내려받지도, 보여주지도 않음)
  const [guruRows, holdingRows] = await Promise.all([selectAll(client, 'gurus'), selectAll(client, 'guru_portfolios', ['source', 'sec'])]);
  if (!guruRows.length || !holdingRows.length) throw new Error('Supabase 에 구루/포트폴리오 데이터가 없습니다 (동기화 전).');
  let lastRun = null;
  try {
    const { data } = await client.from('sync_runs').select('finished_at, quarter').eq('status', 'success').order('finished_at', { ascending: false }).limit(1);
    lastRun = data?.[0] || null;
  } catch {
    /* 마이그레이션 전이면 무시 */
  }
  return {
    gurus: guruRows.map(mapGuruRow),
    holdings: latestSnapshotOnly(holdingRows.map(mapHoldingRow)),
    lastSyncedAt: lastRun?.finished_at || null,
  };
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

export async function loadGuruDataset({ client = supabase, configured = isSupabaseConfigured } = {}) {
  if (configured && client) {
    try {
      return finalizeDataset(await fetchLiveDataset(client), 'live');
    } catch (err) {
      console.error('[data] Supabase 로드 실패, 샘플 데이터로 대체:', err);
      return finalizeDataset(await loadFallbackDataset(), 'fallback', err.message || String(err));
    }
  }
  return finalizeDataset(await loadFallbackDataset(), 'fallback', 'Supabase 환경변수(VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)가 설정되지 않았습니다.');
}

// ── React 훅 (앱 전체에서 1회만 로드) ────────────────────────
let promise = null;
let resolved = null;

export function getGuruDataset() {
  if (!promise) {
    promise = loadGuruDataset().then((d) => {
      resolved = d;
      return d;
    });
  }
  return promise;
}

export function useGuruDataset() {
  const [data, setData] = useState(resolved || { status: 'loading' });
  useEffect(() => {
    if (resolved) return undefined;
    let alive = true;
    getGuruDataset().then((d) => alive && setData(d));
    return () => {
      alive = false;
    };
  }, []);
  return data;
}

// ── v4: 구루 × 종목 분기 히스토리 (필요할 때만 조회) ──────────
export async function fetchGuruTickerHistory(guruId, ticker, { client = supabase, configured = isSupabaseConfigured } = {}) {
  if (!configured || !client) return { status: 'unavailable', rows: [] };
  const { data, error } = await client
    .from('guru_quarterly_holdings')
    .select('*')
    .eq('guru_id', guruId)
    .eq('ticker', ticker)
    .order('period_of_report', { ascending: true });
  if (error) return { status: 'error', error: error.message, rows: [] };
  return { status: 'ready', rows: data.map(mapQuarterRow) };
}

export function useGuruTickerHistory(guruId, ticker) {
  const [state, setState] = useState({ status: 'loading', rows: [] });
  useEffect(() => {
    let alive = true;
    setState({ status: 'loading', rows: [] });
    fetchGuruTickerHistory(guruId, ticker).then((r) => alive && setState(r));
    return () => {
      alive = false;
    };
  }, [guruId, ticker]);
  return state;
}
