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
  dna: Icons.Dna, home: Icons.Home, trophy: Icons.Trophy, medal: Icons.Medal,
};

export function Icon({ name, size = 20, className = '', strokeWidth = 2, style }) {
  const Comp = ICON_MAP[name] || Icons.HelpCircle;
  return <Comp size={size} className={className} strokeWidth={strokeWidth} style={style} />;
}

// 구루 아바타 (Wikipedia 썸네일 → 이니셜 fallback)
const wikiCache = {};
const AVATAR_COLORS = ['#334155', '#15803D', '#2563EB', '#D97706', '#E11D48', '#0F766E', '#7C2D12', '#1E3A8A'];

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

// 한국식 매매 시맨틱: 매수 = 코랄 레드/연분홍, 매도 = 스카이 블루/연파랑
const ACTIVITY_STYLE = {
  new: 'text-white bg-rose-600 border-rose-600',
  add: 'text-rose-700 bg-rose-50 border-rose-200',
  reduce: 'text-sky-700 bg-sky-50 border-sky-200',
  sell: 'text-white bg-sky-700 border-sky-700',
  hold: 'text-slate-500 bg-slate-50 border-slate-200',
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
    <span className="inline-flex items-center gap-1 text-[10.5px] font-bold px-1.5 py-0.5 rounded-md whitespace-nowrap text-zinc-800" style={{ background: `${c}1F` }}>
      <span className="w-2 h-2 rounded-[2px] border border-[#18181B]" style={{ background: c }} />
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
      className="inline-flex items-center gap-1 text-[10.5px] font-black px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap"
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

// ── v3: 옵션 포지션 배지 · SEC 신뢰 배지 ─────────────────────
const POSITION_STYLE = {
  PUT: { label: '풋옵션(하락 베팅)', cls: 'text-sky-700 bg-sky-50 border-sky-300 border-dashed' },
  CALL: { label: '콜옵션(상승 베팅)', cls: 'text-rose-700 bg-rose-50 border-rose-300 border-dashed' },
};

export function PositionTypeBadge({ type }) {
  const s = POSITION_STYLE[type];
  if (!s) return null;
  return <span className={`inline-flex items-center whitespace-nowrap text-[11px] font-extrabold px-2 py-0.5 rounded-lg border ${s.cls}`}>{s.label}</span>;
}

const SEC_13F_FEED = 'https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=13F-HR';

/** "SEC 공식 13F 기준 (기준일 YYYY-MM-DD / 공시 원문 보기 ↗)" + 초보자 안내 툴팁 */
export function SecTrustBadge({ periodOfReport, filingUrl, filingDate, compact = false }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] font-semibold text-slate-600">
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-extrabold">
        <Icon name="shield-check" size={12} /> SEC 공식 13F 기준
      </span>
      <span>
        (기준일 {periodOfReport || '-'}
        {!compact && filingDate ? ` · 제출 ${filingDate}` : ''} /{' '}
        <a href={filingUrl || SEC_13F_FEED} target="_blank" rel="noopener noreferrer" className="text-indigo-600 hover:underline" onClick={(e) => e.stopPropagation()}>
          공시 원문 보기 ↗
        </a>
        )
      </span>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        onBlur={() => setOpen(false)}
        aria-label="13F 공시 안내"
        aria-expanded={open}
        className="text-slate-400 hover:text-slate-600"
        title="13F는 분기 종료 후 최대 45일 뒤 공시됩니다"
      >
        <Icon name="info" size={14} />
      </button>
      {open && (
        <span role="tooltip" className="absolute left-0 top-full mt-1.5 z-30 w-[280px] rounded-xl bg-slate-900 text-white text-[12px] font-medium leading-relaxed p-3 shadow-xl">
          13F는 분기 종료 후 <b>최대 45일 뒤</b> 공시됩니다. 지금 보이는 보유 종목은 기준일 시점의 스냅샷이며, 그 이후 매매는 반영되지 않습니다. 미국 상장 주식·옵션의 롱 포지션만 포함되고 공매도·현금·해외 주식은 빠집니다.
        </span>
      )}
    </span>
  );
}

// ── v4: 구루 도감 ─────────────────────────────────────────────
export function FamilyChip({ family, size = 'sm' }) {
  if (!family) return null;
  return (
    <span
      className={`inline-flex items-center gap-1 font-extrabold rounded-full whitespace-nowrap ${size === 'lg' ? 'text-[12px] px-2.5 py-1' : 'text-[10.5px] px-2 py-0.5'}`}
      style={{ background: family.soft, color: family.color, boxShadow: `inset 0 0 0 1px ${family.ring}` }}
    >
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: family.color }} />
      {family.label}
    </span>
  );
}

export function LegacyBadge() {
  return (
    <span className="inline-flex items-center text-[10.5px] font-extrabold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200 whitespace-nowrap" title="SEC 공식 공시가 아닌 예전 Dataroma 수집 데이터 — 컨센서스 집계에서 제외">
      구 데이터
    </span>
  );
}

export function StaleBadge({ period }) {
  return (
    <span className="inline-flex items-center text-[10.5px] font-extrabold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap" title={`최근 분기 13F 미제출 · 마지막 기준일 ${period || '-'}`}>
      최근 공시 없음
    </span>
  );
}

const STREAK_STYLE = {
  buying: 'text-rose-700 bg-rose-50 border-rose-200',
  selling: 'text-sky-700 bg-sky-50 border-sky-200',
  holding: 'text-slate-700 bg-slate-100 border-slate-200',
};
export function StreakBadge({ type, count }) {
  const label = type === 'buying' ? `${count}분기 연속 매수` : type === 'selling' ? `${count}분기 연속 매도` : `${count}분기 보유`;
  return <span className={`inline-flex items-center text-[11px] font-extrabold px-2 py-0.5 rounded-lg border whitespace-nowrap ${STREAK_STYLE[type]}`}>{label}</span>;
}
