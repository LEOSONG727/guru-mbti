// 공용 UI 원자 컴포넌트 (아이콘·아바타·배지)
import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Anchor,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  BookOpen,
  Bookmark,
  Building,
  Calculator,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Crosshair,
  Crown,
  Database,
  Dna,
  Download,
  ExternalLink,
  FileText,
  Flame,
  Gem,
  Globe,
  HelpCircle,
  Home,
  Info,
  Key,
  Layers,
  LineChart,
  List,
  Lock,
  LogOut,
  Mail,
  Medal,
  Newspaper,
  PieChart,
  PlayCircle,
  Rocket,
  RotateCcw,
  Scale,
  Scissors,
  Search,
  Share2,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Target,
  TrendingDown,
  TrendingUp,
  Trophy,
  User,
  UserMinus,
  Users,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { activityLabel } from '../lib/activity.js';
import { periodQuarter, quarterLabelKr } from '../lib/consensus.js';
import { sectorColor } from '../data/koreanStockMeta.js';
import { TYPES } from '../data/mbtiData.js';

const ICON_MAP = {
  globe: Globe, building: Building, newspaper: Newspaper, 'file-text': FileText,
  'trending-up': TrendingUp, 'trending-down': TrendingDown, calculator: Calculator, shield: Shield,
  flame: Flame, users: Users, 'user-minus': UserMinus, zap: Zap, scissors: Scissors,
  rocket: Rocket, anchor: Anchor, sparkles: Sparkles, gem: Gem, 'line-chart': LineChart,
  scale: Scale, target: Target, layers: Layers, crosshair: Crosshair, 'pie-chart': PieChart,
  'x-circle': XCircle, 'alert-triangle': AlertTriangle, 'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight, 'chevron-down': ChevronDown, 'chevron-up': ChevronUp, lock: Lock,
  check: Check, calendar: CalendarDays, crown: Crown, 'rotate-ccw': RotateCcw, 'arrow-right': ArrowRight,
  'play-circle': PlayCircle, star: Star, 'shield-check': ShieldCheck, 'external-link': ExternalLink,
  user: User, 'log-out': LogOut, info: Info, 'help-circle': HelpCircle, mail: Mail,
  key: Key, bookmark: Bookmark, bell: Bell, smartphone: Smartphone, 'share-2': Share2,
  download: Download, search: Search, clock: Clock, 'bar-chart': BarChart3, list: List,
  database: Database, x: X, 'arrow-up-right': ArrowUpRight, 'arrow-down-right': ArrowDownRight,
  dna: Dna, home: Home, trophy: Trophy, medal: Medal, 'book-open': BookOpen,
};

export function Icon({ name, size = 20, className = '', strokeWidth = 2, style }) {
  const Comp = ICON_MAP[name] || HelpCircle;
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
  new: 'text-white bg-arcade-rose border-arcade-ink',
  add: 'text-rose-700 bg-arcade-rose-soft border-arcade-rose/50',
  reduce: 'text-arcade-sky bg-arcade-sky-soft border-arcade-sky/50',
  sell: 'text-white bg-arcade-sky border-arcade-ink',
  hold: 'text-zinc-600 bg-arcade-cream border-zinc-300',
  merged: 'text-amber-900 bg-amber-50 border-amber-400',
  spunoff: 'text-amber-900 bg-amber-50 border-amber-400',
};

export function ActivityBadge({ kind = 'hold', pct = null, size = 'sm' }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap font-extrabold font-stat border rounded-lg ${ACTIVITY_STYLE[kind] || ACTIVITY_STYLE.hold} ${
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
      <span className="w-2 h-2 rounded-[2px] border border-arcade-ink" style={{ background: c }} />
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
      className="inline-flex items-center gap-1 text-[10.5px] font-black px-2 py-0.5 rounded-md bg-arcade-cream text-zinc-900 border-2 border-arcade-ink whitespace-nowrap"
      title={t?.name}
    >
      {t?.emoji && <span>{t.emoji}</span>}
      <span className="font-arcade">{code}</span>
      {withName && t && <span className="font-bold">· {t.name}</span>}
    </Tag>
  );
}

export function TickerBox({ ticker, size = 40 }) {
  const fs = ticker.length > 4 ? 10 : 11.5;
  return (
    <div
      className="rounded-lg bg-arcade-ink text-arcade-gold border-2 border-arcade-ink flex items-center justify-center font-black font-stat shrink-0"
      style={{ width: size, height: size, fontSize: fs }}
    >
      {ticker}
    </div>
  );
}

// ── v3: 옵션 포지션 배지 · SEC 신뢰 배지 ─────────────────────
const POSITION_STYLE = {
  PUT: { label: '풋옵션', cls: 'text-arcade-sky bg-arcade-sky-soft border-arcade-sky border-dashed' },
  CALL: { label: '콜옵션', cls: 'text-rose-700 bg-arcade-rose-soft border-arcade-rose border-dashed' },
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
    <span className="relative inline-flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] font-semibold text-zinc-600">
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-arcade-green-soft text-emerald-700 border border-arcade-green/40 font-extrabold">
        <Icon name="shield-check" size={12} /> SEC 공식 13F 기준
      </span>
      <span className="font-stat">
        (기준일 {periodOfReport || '-'}
        {!compact && filingDate ? ` · 제출 ${filingDate}` : ''} /{' '}
        <a href={filingUrl || SEC_13F_FEED} target="_blank" rel="noopener noreferrer" className="text-zinc-900 font-bold underline decoration-arcade-ink/40 hover:decoration-arcade-ink" onClick={(e) => e.stopPropagation()}>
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
        className="text-zinc-500 hover:text-zinc-900"
        title="13F는 분기 종료 후 최대 45일 뒤 공시됩니다"
      >
        <Icon name="info" size={14} />
      </button>
      {open && (
        <span role="tooltip" className="absolute left-0 top-full mt-1.5 z-30 w-[280px] rounded-lg border-2 border-arcade-ink bg-arcade-ink text-white text-[12px] font-medium leading-relaxed p-3 shadow-[4px_4px_0_#18181B]">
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

export function StaleBadge({ period }) {
  const quarter = periodQuarter(period);
  return (
    <span className="inline-flex items-center text-[10.5px] font-extrabold px-2 py-0.5 rounded-full bg-arcade-gold/50 text-zinc-900 border border-arcade-ink/40 whitespace-nowrap" title={`이번 분기 13F 미확인 · 마지막 기준일 ${period || '-'}`}>
      {quarter ? `${quarterLabelKr(quarter)} 자료` : '최근 공시 없음'}
    </span>
  );
}

const STREAK_STYLE = {
  buying: 'text-rose-700 bg-arcade-rose-soft border-arcade-rose/50',
  selling: 'text-arcade-sky bg-arcade-sky-soft border-arcade-sky/50',
  holding: 'text-zinc-800 bg-arcade-cream border-zinc-300',
};
export function StreakBadge({ type, count }) {
  const label = type === 'buying' ? `${count}분기 연속 매수` : type === 'selling' ? `${count}분기 연속 매도` : `${count}분기 보유`;
  return <span className={`inline-flex items-center text-[11px] font-extrabold font-stat px-2 py-0.5 rounded-lg border whitespace-nowrap ${STREAK_STYLE[type]}`}>{label}</span>;
}
