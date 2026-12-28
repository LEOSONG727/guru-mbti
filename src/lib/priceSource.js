// ─────────────────────────────────────────────────────────────
// v16 일일 주가 스냅샷(/data/prices.json) 싱글톤 로더 & React 훅
// ─────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react';

const UNAVAILABLE = Object.freeze({
  status: 'unavailable',
  updatedAt: null,
  benchmarks: {},
  prices: {},
});

let defaultPromise = null;
let defaultResolved = null;
const customCache = new WeakMap();

export function resetMarketPricesCache() {
  defaultPromise = null;
  defaultResolved = null;
}

function normalizePricePayload(payload) {
  if (!payload || typeof payload !== 'object' || !payload.prices || typeof payload.prices !== 'object' || Array.isArray(payload.prices)) {
    return UNAVAILABLE;
  }
  return {
    status: 'ready',
    updatedAt: typeof payload.updatedAt === 'string' ? payload.updatedAt : null,
    benchmarks: payload.benchmarks && typeof payload.benchmarks === 'object' && !Array.isArray(payload.benchmarks) ? payload.benchmarks : {},
    prices: payload.prices,
  };
}

async function fetchPricesOnce(fetchImpl) {
  if (typeof fetchImpl !== 'function') return UNAVAILABLE;
  try {
    const res = await fetchImpl('/data/prices.json');
    if (!res || !res.ok) return UNAVAILABLE;
    const json = await res.json();
    return normalizePricePayload(json);
  } catch (err) {
    console.warn('[data] /data/prices.json 불러오기 실패:', err?.message || err);
    return UNAVAILABLE;
  }
}

/**
 * `/data/prices.json` 싱글톤 로더.
 * 비브라우저(SSR/프리렌더) 또는 네트워크/파싱 오류 시 예외 없이 `{ status: 'unavailable', ... }` 반환.
 */
export async function loadMarketPrices(fetchImpl = globalThis.fetch) {
  const isDefault = fetchImpl === globalThis.fetch;
  if (isDefault) {
    if (typeof window === 'undefined') return UNAVAILABLE;
    if (defaultResolved) return defaultResolved;
    if (!defaultPromise) {
      defaultPromise = fetchPricesOnce(fetchImpl).then((res) => {
        defaultResolved = res;
        return res;
      });
    }
    return defaultPromise;
  }

  if (typeof fetchImpl !== 'function') return UNAVAILABLE;
  let cached = customCache.get(fetchImpl);
  if (!cached) {
    cached = fetchPricesOnce(fetchImpl);
    customCache.set(fetchImpl, cached);
  }
  return cached;
}

export function useMarketPrices() {
  const [state, setState] = useState(
    () =>
      defaultResolved || {
        status: typeof window === 'undefined' ? 'unavailable' : 'loading',
        updatedAt: null,
        benchmarks: {},
        prices: {},
      },
  );

  useEffect(() => {
    if (defaultResolved) {
      setState(defaultResolved); // v32: 첫 렌더와 effect 사이에 도착한 경우 (dataSource.js 와 같다)
      return undefined;
    }
    let alive = true;
    loadMarketPrices().then((d) => {
      if (alive) setState(d);
    });
    return () => {
      alive = false;
    };
  }, []);

  return state;
}
