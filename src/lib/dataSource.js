// ─────────────────────────────────────────────────────────────
// 구루 데이터 단일 로더: Supabase 우선 → 실패/미설정 시에만 샘플 fallback
// ─────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../utils/supabase';
import { normalizeTicker, tickerVariants } from '../data/koreanStockMeta.js';
import { applyCorporateEventsToQuarters, relatedEventTickers } from './corporateEvents.js';
import { mapGuruRow, mapHoldingRow, mapQuarterRow, latestSnapshotOnly } from './consensus.js';
import { expandSnapshotRows, buildCompactSnapshot, expandCompactSnapshot, finalizeDataset } from './datasetCore.js';
import { loadFallbackDataset } from './fallbackDataset.js';

export { expandSnapshotRows, buildCompactSnapshot, expandCompactSnapshot, finalizeDataset };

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

/**
 * v9: 동기화 때 만들어 둔 스냅샷(dataset_snapshots) 한 건으로 화면 데이터를 받는다.
 * 없거나 형식이 맞지 않으면 null → 기존 방식(테이블 전체 조회)으로 내려간다.
 */
export async function fetchSnapshotDataset(client) {
  const { data, error } = await client.from('dataset_snapshots').select('payload').eq('id', 'latest').maybeSingle();
  if (error || !data?.payload) return null;
  const expanded = expandCompactSnapshot(data.payload);
  if (!expanded) return null;
  return {
    gurus: expanded.gurus.map(mapGuruRow),
    holdings: latestSnapshotOnly(expanded.holdings.map(mapHoldingRow)),
    lastSyncedAt: expanded.lastSyncedAt,
  };
}

/** v15: 정적 배포된 compact 스냅샷(/data/snapshot.json) 우선 로드 (실패 시 null → Supabase 폴백) */
export async function fetchStaticSnapshot(fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== 'function') return null;
  try {
    const res = await fetchImpl('/data/snapshot.json');
    if (!res || !res.ok) return null;
    const payload = await res.json();
    const expanded = expandCompactSnapshot(payload);
    if (!expanded) return null;
    return {
      gurus: expanded.gurus.map(mapGuruRow),
      holdings: latestSnapshotOnly(expanded.holdings.map(mapHoldingRow)),
      lastSyncedAt: expanded.lastSyncedAt,
    };
  } catch (err) {
    console.warn('[data] /data/snapshot.json 불러오기 실패 — Supabase 로 대체:', err?.message || err);
    return null;
  }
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

export async function loadGuruDataset({ client = supabase, configured = isSupabaseConfigured, fetchImpl = globalThis.fetch } = {}) {
  if (configured && client) {
    try {
      if (typeof window !== 'undefined' && client === supabase) {
        const staticSnap = await fetchStaticSnapshot(fetchImpl);
        if (staticSnap) return finalizeDataset(staticSnap, 'live');
      }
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
    if (resolved) {
      setData(resolved); // v32: 첫 렌더와 effect 사이에 도착한 데이터. 그냥 돌아가면 '불러오는 중'에서 영영 멈춘다
      return undefined;
    }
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
  // v33: 합병·분사로 바뀐 분기를 알아보려면 상대 종목의 행도 함께 있어야 한다
  const wanted = normalizeTicker(ticker);
  const related = relatedEventTickers(wanted);
  const { data, error } = await client
    .from('guru_quarterly_holdings')
    .select('*')
    .eq('guru_id', guruId)
    .in('ticker', [...tickerVariants(ticker), ...related])
    .order('period_of_report', { ascending: true });
  if (error) return { status: 'error', error: error.message, rows: [] };
  const rows = data.map(mapQuarterRow);
  if (!related.length) return { status: 'ready', rows };
  const byPeriod = new Map();
  for (const r of rows) byPeriod.set(r.period, [...(byPeriod.get(r.period) || []), r]);
  return { status: 'ready', rows: [...applyCorporateEventsToQuarters(byPeriod, guruId).values()].flat().filter((r) => r.ticker === wanted) };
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
