// ─────────────────────────────────────────────────────────────
// v16 로컬 관심 종목·구루 워치리스트 (localStorage 'arcade.watchlist.v1')
//   * 서버 저장 없이 브라우저에만 저장한다.
//   * 최대 종목 20개, 구루 12명까지 저장한다.
//   * 변경 시 'arcade:watchlistchange' 이벤트를 발생시켜 마운트된 모든 컴포넌트를 동기화한다.
// ─────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react';
import { normalizeTicker } from '../data/koreanStockMeta.js';

export const WATCHLIST_KEY = 'arcade.watchlist.v1';
export const WATCHLIST_EVENT = 'arcade:watchlistchange';
export const MAX_WATCH_TICKERS = 20;
export const MAX_WATCH_GURUS = 12;

const TICKER_RE = /^[A-Z][A-Z0-9.-]{0,11}$/;
const GURU_ID_RE = /^[a-z0-9][a-z0-9-]{0,79}$/;

function getStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) return globalThis.localStorage;
  } catch {
    return null;
  }
  return null;
}

function normalizeWatchTicker(raw) {
  if (typeof raw !== 'string') return '';
  const t = normalizeTicker(raw);
  return TICKER_RE.test(t) ? t : '';
}

function normalizeWatchGuru(raw) {
  if (typeof raw !== 'string') return '';
  const id = raw.trim().toLowerCase();
  return GURU_ID_RE.test(id) ? id : '';
}

function sanitizeList(raw, normalizeFn, max) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    const clean = normalizeFn(item);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= max) break;
  }
  return out;
}

export function readWatchlist() {
  const storage = getStorage();
  if (!storage) return { tickers: [], gurus: [] };
  try {
    const raw = storage.getItem(WATCHLIST_KEY);
    if (!raw) return { tickers: [], gurus: [] };
    const parsed = JSON.parse(raw);
    return {
      tickers: sanitizeList(parsed?.tickers, normalizeWatchTicker, MAX_WATCH_TICKERS),
      gurus: sanitizeList(parsed?.gurus, normalizeWatchGuru, MAX_WATCH_GURUS),
    };
  } catch {
    return { tickers: [], gurus: [] };
  }
}

function writeWatchlist(next) {
  const clean = {
    tickers: sanitizeList(next?.tickers, normalizeWatchTicker, MAX_WATCH_TICKERS),
    gurus: sanitizeList(next?.gurus, normalizeWatchGuru, MAX_WATCH_GURUS),
  };
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(WATCHLIST_KEY, JSON.stringify(clean));
    } catch {
      // ignore quota/security errors
    }
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      window.dispatchEvent(new Event(WATCHLIST_EVENT));
    } catch {
      // ignore dispatch failures
    }
  }
  return clean;
}

export function toggleWatchTicker(ticker) {
  const t = normalizeWatchTicker(ticker);
  const cur = readWatchlist();
  if (!t) return cur;
  const exists = cur.tickers.includes(t);
  const tickers = exists
    ? cur.tickers.filter((x) => x !== t)
    : cur.tickers.length >= MAX_WATCH_TICKERS
      ? cur.tickers
      : [...cur.tickers, t];
  return writeWatchlist({ ...cur, tickers });
}

export function toggleWatchGuru(guruId) {
  const id = normalizeWatchGuru(guruId);
  const cur = readWatchlist();
  if (!id) return cur;
  const exists = cur.gurus.includes(id);
  const gurus = exists
    ? cur.gurus.filter((x) => x !== id)
    : cur.gurus.length >= MAX_WATCH_GURUS
      ? cur.gurus
      : [...cur.gurus, id];
  return writeWatchlist({ ...cur, gurus });
}

export function saveWatchTickers(tickers) {
  const cur = readWatchlist();
  return writeWatchlist({
    ...cur,
    tickers: sanitizeList(tickers, normalizeWatchTicker, MAX_WATCH_TICKERS),
  });
}

export function useWatchlist() {
  const [state, setState] = useState(() => readWatchlist());

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const sync = () => setState(readWatchlist());
    const onStorage = (e) => {
      if (!e || e.key === null || e.key === WATCHLIST_KEY) sync();
    };
    window.addEventListener(WATCHLIST_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(WATCHLIST_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return {
    tickers: state.tickers,
    gurus: state.gurus,
    toggleTicker: toggleWatchTicker,
    toggleGuru: toggleWatchGuru,
    saveTickers: saveWatchTickers,
  };
}
