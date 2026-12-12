// ─────────────────────────────────────────────────────────────
// 구루 데이터 단일 로더: Supabase 우선 → 실패/미설정 시에만 샘플 fallback
// ─────────────────────────────────────────────────────────────
import { isBroadQuantOrIndex, styleTags } from '../data/guruStyles.js';
import { useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../utils/supabase';
import { mapGuruRow, mapHoldingRow, mapQuarterRow, latestSnapshotOnly, buildStockIndex, datasetQuarter, consensusHoldings, datasetLatestPeriod } from './consensus.js';
import { loadFallbackDataset } from './fallbackDataset.js';

const PAGE = 1000; // PostgREST 기본 max-rows

async function selectAll(client, table) {
  const out = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await client.from(table).select('*').order('id').range(from, from + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...data);
    if (data.length < PAGE) return out;
  }
}

export async function fetchLiveDataset(client) {
  const [guruRows, holdingRows] = await Promise.all([selectAll(client, 'gurus'), selectAll(client, 'guru_portfolios')]);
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

export function finalizeDataset({ gurus: rawGurus, holdings, lastSyncedAt = null }, source, error = null) {
  const holdingsByGuru = {};
  for (const h of holdings) (holdingsByGuru[h.guruId] ||= []).push(h);
  // SEC 공식 공시가 하나라도 있으면, SEC 행이 없는 구루는 '구 데이터'(Dataroma 레거시)로 표시
  const isSec = holdings.some((h) => h.source === 'sec');
  const secGuruIds = new Set(holdings.filter((h) => h.source === 'sec').map((h) => h.guruId));
  const gurus = rawGurus.map((g) => ({ ...g, isLegacy: isSec && !secGuruIds.has(g.id), isBroad: isBroadQuantOrIndex(g), styleTags: styleTags(g) }));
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
