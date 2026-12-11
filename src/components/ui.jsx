// 공용 UI 원자 컴포넌트 (아이콘·아바타·배지)
import React, { useEffect, useState } from 'react';
import * as Icons from 'lucide-react';
import { activityLabel } from '../lib/activity.js';
import { sectorColor } from '../data/koreanStockMeta.js';
import { TYPES } from '../data/mbtiData.js';

const ICON_MAP = {
  globe: Icons.Globe, building: Icons.Building, newspaper: Icons.Newspaper, 'file-text': Icons.FileText,
  'trending-up': Icons.TrendingUp, 'trending-down': Icons.TrendingDown, calculator: Icons.Calculator, shield: Icons.Shield,
  flame: Icons.Flame, users: Icons.Users, 'user-minus': Icons.UserMinus, zap: Icons.Zap, scissors: Icons.Scissors,
  rocket: Icons.Rocket, anchor: Icons.Anchor, sparkles: Icons.Sparkles, gem: Icons.Gem, 'line-chart': Icons.LineChart,
  scale: Icons.Scale, target: Icons.Target, layers: Icons.Layers, crosshair: Icons.Crosshair, 'pie-chart': Icons.PieChart,
  'x-circle': Icons.XCircle, 'alert-triangle': Icons.AlertTriangle, 'chevron-left': Icons.ChevronLeft,
  'chevron-right': Icons.ChevronRight, 'chevron-down': Icons.ChevronDown, 'chevron-up': Icons.ChevronUp, lock: Icons.Lock,
  check: Icons.Check, crown: Icons.Crown, 'rotate-ccw': Icons.RotateCcw, 'arrow-right': Icons.ArrowRight,
  'play-circle': Icons.PlayCircle, star: Icons.Star, 'shield-check': Icons.ShieldCheck, 'external-link': Icons.ExternalLink,
  user: Icons.User, 'log-out': Icons.LogOut, info: Icons.Info, 'help-circle': Icons.HelpCircle, mail: Icons.Mail,
  key: Icons.Key, bookmark: Icons.Bookmark, bell: Icons.Bell, smartphone: Icons.Smartphone, 'share-2': Icons.Share2,
  download: Icons.Download, search: Icons.Search, clock: Icons.Clock, 'bar-chart': Icons.BarChart3, list: Icons.List,
  database: Icons.Database, x: Icons.X, 'arrow-up-right': Icons.ArrowUpRight, 'arrow-down-right': Icons.ArrowDownRight,
  dna: Icons.Dna, home: Icons.Home,
};

export function Icon({ name, size = 20, className = '', strokeWidth = 2, style }) {
  const Comp = ICON_MAP[name] || Icons.HelpCircle;
  return <Comp size={size} className={className} strokeWidth={strokeWidth} style={style} />;
}

// 구루 아바타 (Wikipedia 썸네일 → 이니셜 fallback)
const wikiCache = {};
const AVATAR_COLORS = ['#4F46E5', '#7C3AED', '#0891B2', '#059669', '#DC2626', '#D97706', '#BE185D', '#0F766E'];

export function GuruAvatar({ guru, size = 48, className = '', fetchPhoto = true }) {
  const nameEn = guru?.nameEn || '';
  const [imgUrl, setImgUrl] = useState(guru?.photoUrl || (wikiCache[nameEn] !== 'FAILED' ? wikiCache[nameEn] : null) || null);
  const [failed, setFailed] = useState(wikiCache[nameEn] === 'FAILED');

  useEffect(() => {
    if (!fetchPhoto || !nameEn || imgUrl || failed) return;
    let alive = true;
    fetch(`https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(nameEn)}&prop=pageimages&pithumbsize=200&format=json&origin=*`)
      .then((r) => r.json())
      .then((data) => {
        const page = data.query?.pages && Object.values(data.query.pages)[0];
        const url = page?.thumbnail?.source;
        wikiCache[nameEn] = url || 'FAILED';
        if (!alive) return;
        if (url) setImgUrl(url);
        else setFailed(true);
      })
      .catch(() => {
        wikiCache[nameEn] = 'FAILED';
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [nameEn, fetchPhoto, imgUrl, failed]);

  if (imgUrl && !failed) {
    return (
      <img
        src={imgUrl}
        alt={guru?.nameKr || nameEn}
        className={`object-cover object-top shrink-0 ${className}`}
        style={{ width: size, height: size, borderRadius: '50%' }}
        onError={() => setFailed(true)}
      />
    );
  }
  const initials = (guru?.nameKr || guru?.nameEn || '?')[0];
  const bg = AVATAR_COLORS[(nameEn.charCodeAt(0) || 0) % AVATAR_COLORS.length];
  return (
    <div
      className={`flex items-center justify-center font-extrabold text-white shrink-0 ${className}`}
      style={{ width: size, height: size, borderRadius: '50%', background: bg, fontSize: Math.floor(size * 0.4) }}
    >
      {initials}
    </div>
  );
}

const ACTIVITY_STYLE = {
  new: 'text-blue-700 bg-blue-50 border-blue-200/60',
  add: 'text-emerald-700 bg-emerald-50 border-emerald-200/60',
  reduce: 'text-rose-600 bg-rose-50 border-rose-200/60',
  sell: 'text-white bg-rose-600 border-rose-600',
  hold: 'text-slate-500 bg-slate-50 border-slate-200/60',
};

export function ActivityBadge({ kind = 'hold', pct = null, size = 'sm' }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap font-extrabold border rounded-lg ${ACTIVITY_STYLE[kind] || ACTIVITY_STYLE.hold} ${
        size === 'lg' ? 'text-[13px] px-3 py-1' : 'text-[11px] px-2 py-0.5'
      }`}
    >
      {activityLabel(kind, pct)}
    </span>
  );
}

export function SectorBadge({ sector }) {
  if (!sector) return null;
  const c = sectorColor(sector);
  return (
    <span className="inline-flex items-center gap-1 text-[10.5px] font-bold px-1.5 py-0.5 rounded-md whitespace-nowrap" style={{ background: `${c}18`, color: c }}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: c }} />
      {sector}
    </span>
  );
}

export function MbtiBadge({ code, withName = false, onClick }) {
  if (!code) return null;
  const t = TYPES[code];
  const Tag = onClick ? 'button' : 'span';
  return (
    <Tag
      onClick={onClick}
      className="inline-flex items-center gap-1 text-[10.5px] font-black px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-100 whitespace-nowrap"
      title={t?.name}
    >
      {t?.emoji && <span>{t.emoji}</span>}
      <span className="font-mono">{code}</span>
      {withName && t && <span className="font-bold">· {t.name}</span>}
    </Tag>
  );
}

export function TickerBox({ ticker, size = 40 }) {
  const fs = ticker.length > 4 ? 10 : 11.5;
  return (
    <div
      className="rounded-xl bg-slate-900 text-white flex items-center justify-center font-black font-mono shrink-0"
      style={{ width: size, height: size, fontSize: fs }}
    >
      {ticker}
    </div>
  );
}
