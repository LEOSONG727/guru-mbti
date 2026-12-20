// ─────────────────────────────────────────────────────────────
// v16 관심 종목·구루 등록 토글 버튼 (.arcade-btn)
// ─────────────────────────────────────────────────────────────
import React from 'react';
import { normalizeTicker } from '../data/koreanStockMeta.js';
import { useWatchlist } from '../lib/watchlist.js';

export function WatchlistButton({ kind = 'ticker', id, label, compact = false }) {
  const { tickers, gurus, toggleTicker, toggleGuru } = useWatchlist();
  if (!id) return null;

  const isGuru = kind === 'guru';
  const normId = isGuru ? String(id).trim().toLowerCase() : normalizeTicker(id);
  if (!normId) return null;

  const watched = isGuru ? gurus.includes(normId) : tickers.includes(normId);
  const titleText = label
    ? `${label} ${watched ? '관심 해제' : '관심 등록'}`
    : watched
      ? '관심 해제'
      : '관심 등록';

  function onToggle(e) {
    e.stopPropagation();
    if (isGuru) toggleGuru(normId);
    else toggleTicker(normId);
  }

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={watched}
      title={titleText}
      data-testid={`watchlist-btn-${kind}-${normId}`}
      className={`arcade-btn whitespace-nowrap ${
        compact ? 'h-8 px-2.5 text-[11.5px]' : 'h-9 px-3.5 text-[12.5px]'
      } ${watched ? 'bg-arcade-ink text-arcade-gold' : 'bg-white text-zinc-800'}`}
    >
      <span aria-hidden="true">{watched ? '★' : '⭐'}</span>
      <span>{watched ? '관심 중' : '관심 등록'}</span>
    </button>
  );
}
