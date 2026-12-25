// v27: 분기 기록·종목 추이 파일 불러오기 (필요한 화면에서만, 한 번 받은 것은 다시 받지 않는다)
import { useEffect, useState } from 'react';
import { ARCHIVE_GURUS, normalizeGuruArchive, normalizeQuarterIndex, normalizeStockHistory } from './quarters.js';

const cache = new Map();
export const resetHistoryCache = () => cache.clear();

/** @returns {Promise<object|null>} 못 받으면 null (다음에 다시 시도) */
export function loadHistoryFile(url, normalize, fetchImpl = globalThis.fetch) {
  if (!cache.has(url)) {
    const job = Promise.resolve()
      .then(() => fetchImpl(url))
      .then((res) => (res?.ok ? res.json() : null))
      .then((json) => normalize(json))
      .catch(() => null)
      .then((value) => {
        if (!value) cache.delete(url);
        return value;
      });
    cache.set(url, job);
  }
  return cache.get(url);
}

/** @returns {{ status: 'loading'|'ready'|'unavailable', value }} */
function useHistoryFile(url, normalize) {
  const [state, setState] = useState({ url: null, value: null });
  useEffect(() => {
    if (!url) return undefined;
    let alive = true;
    loadHistoryFile(url, normalize).then((value) => alive && setState({ url, value }));
    return () => {
      alive = false;
    };
  }, [url, normalize]);
  if (!url) return { status: 'unavailable', value: null };
  if (state.url !== url) return { status: 'loading', value: null };
  return { status: state.value ? 'ready' : 'unavailable', value: state.value };
}

export const useGuruArchive = (id) => useHistoryFile(ARCHIVE_GURUS.includes(id) ? `/data/quarters/${id}.json` : null, normalizeGuruArchive);
export const useQuarterIndex = () => useHistoryFile('/data/quarters/index.json', normalizeQuarterIndex);
export const useStockHistory = () => useHistoryFile('/data/stock-history.json', normalizeStockHistory);
