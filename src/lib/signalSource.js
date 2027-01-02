// ─────────────────────────────────────────────────────────────
// v18 구루 실시간 발언 · 속보(/data/signals.json) 싱글톤 로더 & 13F 매칭 유틸
// ─────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react';
import { getStockMeta, normalizeTicker } from '../data/koreanStockMeta.js';
import { OWN_FIRM_TICKERS, sanitizeSignal } from './signalTickers.js';

const UNAVAILABLE = Object.freeze({
  status: 'unavailable',
  updatedAt: null,
  signals: [],
});

let defaultPromise = null;
let defaultResolved = null;
const customCache = new WeakMap();

export const SIGNAL_TYPE_META = Object.freeze({
  sec_13d: { label: 'SEC 13D/G', short: '13D', cls: 'bg-arcade-ink text-arcade-gold border-arcade-ink', group: 'sec' },
  sec_form4: { label: 'SEC Form 4', short: 'FORM 4', cls: 'bg-arcade-ink text-white border-arcade-ink', group: 'sec' },
  x_post: { label: 'X 발언', short: 'X POST', cls: 'bg-arcade-sky-soft text-arcade-sky border-arcade-sky', group: 'voice' },
  interview: { label: '방송·인터뷰', short: 'ON AIR', cls: 'bg-arcade-rose-soft text-rose-700 border-arcade-rose', group: 'voice' },
  letter: { label: '서한·메모', short: 'MEMO', cls: 'bg-[#FEF3C7] text-[#92400E] border-[#92400E]', group: 'voice' },
  news: { label: '속보·보도', short: 'NEWS', cls: 'bg-arcade-cream text-zinc-700 border-zinc-400', group: 'voice' },
});

export const STANCE_META = Object.freeze({
  bullish: { label: '강세', cls: 'bg-arcade-green-soft text-emerald-700 border-arcade-green' },
  bearish: { label: '약세', cls: 'bg-arcade-rose-soft text-rose-700 border-arcade-rose' },
  neutral: { label: '중립', cls: 'bg-white text-zinc-600 border-zinc-300' },
});

export function resetGuruSignalsCache() {
  defaultPromise = null;
  defaultResolved = null;
}

export function normalizeSignalPayload(payload) {
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.signals)) {
    return UNAVAILABLE;
  }
  // v18.2: 근거 없는 종목 태그·단위 빠진 금액은 화면에 내기 전에 정리한다 (예전에 저장된 항목 포함)
  const clean = payload.signals.filter((s) => s && typeof s === 'object' && s.id && s.url && s.titleKr).map((s) => sanitizeSignal(s));
  return {
    status: 'ready',
    updatedAt: typeof payload.updatedAt === 'string' ? payload.updatedAt : null,
    signals: clean,
  };
}

async function fetchSignalsOnce(fetchImpl) {
  if (typeof fetchImpl !== 'function') return UNAVAILABLE;
  try {
    const res = await fetchImpl('/data/signals.json');
    if (!res || !res.ok) return UNAVAILABLE;
    const json = await res.json();
    return normalizeSignalPayload(json);
  } catch (err) {
    console.warn('[data] /data/signals.json 불러오기 실패:', err?.message || err);
    return UNAVAILABLE;
  }
}

export async function loadGuruSignals(fetchImpl = globalThis.fetch) {
  const isDefault = fetchImpl === globalThis.fetch;
  if (isDefault) {
    if (typeof window === 'undefined') return UNAVAILABLE;
    if (defaultResolved) return defaultResolved;
    if (!defaultPromise) {
      defaultPromise = fetchSignalsOnce(fetchImpl).then((res) => {
        defaultResolved = res;
        return res;
      });
    }
    return defaultPromise;
  }

  if (typeof fetchImpl !== 'function') return UNAVAILABLE;
  let cached = customCache.get(fetchImpl);
  if (!cached) {
    cached = fetchSignalsOnce(fetchImpl);
    customCache.set(fetchImpl, cached);
  }
  return cached;
}

export function useGuruSignals() {
  const [state, setState] = useState(
    () =>
      defaultResolved || {
        status: typeof window === 'undefined' ? 'unavailable' : 'loading',
        updatedAt: null,
        signals: [],
      },
  );

  useEffect(() => {
    let active = true;
    loadGuruSignals().then((res) => {
      if (active) setState(res);
    });
    return () => {
      active = false;
    };
  }, []);

  return state;
}

/**
 * v34: 새 소식만 고른다. 이미 공시된 13F 매매를 다시 쓴 기사(from13F)는 뺀다.
 * onePerGuru 면 한 사람의 같은 이야기가 나란히 서지 않게 구루마다 최신 한 건만 쓴다.
 */
export function freshSignals(signals, limit = 5, { onePerGuru = false } = {}) {
  if (!Array.isArray(signals)) return [];
  const seen = new Set();
  const out = [];
  for (const s of signals) {
    if (!s || s.from13F || (onePerGuru && seen.has(s.guruId))) continue;
    seen.add(s.guruId);
    out.push(s);
    if (out.length === limit) break;
  }
  return out;
}

/** v34: 지난 공시를 다시 쓴 기사의 이름표. 그 구루의 공시가 기사보다 먼저 나왔을 때만 분기를 적는다 */
export function recapLabel(signal, guru) {
  const quarter = String(guru?.periodOfReport || '').match(/^\d{4}-(03|06|09|12)/)?.[1];
  const known = quarter && !guru.isStale && guru.filingDate && String(guru.filingDate).slice(0, 10) <= String(signal?.publishedAt || '').slice(0, 10);
  return known ? `${Number(quarter) / 3}분기 13F 기사` : '지난 13F 기사';
}

export function signalsForGuru(signals, guruId, limit = 5) {
  if (!Array.isArray(signals) || !guruId) return [];
  return freshSignals(signals.filter((s) => s && s.guruId === guruId), limit);
}

export function signalsForTicker(signals, ticker, limit = 5) {
  if (!Array.isArray(signals) || !ticker) return [];
  const norm = normalizeTicker(ticker);
  return signals
    .filter((s) => Array.isArray(s?.tickers) && s.tickers.some((t) => normalizeTicker(t) === norm))
    .slice(0, limit);
}

/** 0.05% 같은 작은 비중이 "0.0%"로 보이지 않게 */
export const weightLabel = (w) => (Number(w) > 0 && Number(w) < 0.1 ? '0.1% 미만' : `${Number(w).toFixed(1)}%`);

/**
 * "말 vs 실제 13F 행동" 대비:
 * 시그널에서 언급된 각 티커가 해당 구루의 최신 13F 포트폴리오에 실제 어떻게 들어 있는지 계산한다.
 */
export function matchSignalTo13F(signal, data) {
  const tickers = Array.isArray(signal?.tickers) ? signal.tickers : [];
  if (!tickers.length) return [];
  const holdings = data?.holdingsByGuru?.[signal.guruId] || [];
  const hasHoldingsData = holdings.length > 0;

  const own = OWN_FIRM_TICKERS[signal.guruId] || [];
  const matches = tickers.map((rawTicker) => {
    const ticker = normalizeTicker(rawTicker);
    const meta = getStockMeta(ticker);
    const nameKr = meta?.nameKr || ticker;
    if (!hasHoldingsData) {
      return { ticker, nameKr, holdingStatus: 'unknown', label: '13F 확인', weight: null, kind: null };
    }

    const matching = holdings.filter((h) => normalizeTicker(h.ticker) === ticker);
    const stockLive = matching.find((h) => (h.positionType || 'STOCK') === 'STOCK' && Number(h.weight) > 0);
    const stockSold = matching.find((h) => (h.positionType || 'STOCK') === 'STOCK' && h.kind === 'sell');
    const optPut = matching.find((h) => h.positionType === 'PUT' && Number(h.weight) > 0);
    const optCall = matching.find((h) => h.positionType === 'CALL' && Number(h.weight) > 0);

    if (stockLive) {
      const w = Number(stockLive.weight);
      if (stockLive.kind === 'new') {
        return { ticker, nameKr, holdingStatus: 'new', label: `13F 신규 ${weightLabel(w)}`, weight: w, kind: 'new' };
      }
      return { ticker, nameKr, holdingStatus: 'held', label: `13F 보유 ${weightLabel(w)}`, weight: w, kind: stockLive.kind || 'hold' };
    }
    if (optPut) {
      return { ticker, nameKr, holdingStatus: 'put', label: '13F 풋옵션', weight: Number(optPut.weight), kind: optPut.kind || null };
    }
    if (optCall) {
      return { ticker, nameKr, holdingStatus: 'call', label: '13F 콜옵션', weight: Number(optCall.weight), kind: optCall.kind || null };
    }
    if (stockSold) {
      return { ticker, nameKr, holdingStatus: 'sold', label: '13F 전량 매도', weight: 0, kind: 'sell' };
    }
    return { ticker, nameKr, holdingStatus: 'none', label: '최신 13F 미보유', weight: 0, kind: null };
  });
  // v34: 버핏 소식의 버크셔처럼 자기 회사는 13F 에 없는 것이 당연하다 → '미보유'라고 적지 않는다
  return matches.filter((m) => m.holdingStatus !== 'none' || !own.includes(m.ticker));
}

export function formatSignalDate(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}
