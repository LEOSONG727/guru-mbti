// ─────────────────────────────────────────────────────────────
// v14 13F 공시 시즌 특집 (/season) — 순수 함수 (브라우저·빌드 스크립트·테스트 공용)
//
//   * 이번 시즌 분기 = 추적 기관의 최신 공시 기준일. 새 분기가 끝났는데 아직 아무도 안 냈으면 그 새 분기.
//   * 제출 현황: 추적 기관마다 이번 분기 공시를 냈는지 · 언제 냈는지.
//   * 순위: 이번 분기 공시를 낸 구루만 모아 "가장 많이 산 종목 / 가장 많이 판 종목" (컨센서스와 같은 규칙:
//     기관·초대형 퀀트·오래된 공시 제외, 현물만). 아직 아무도 안 냈으면 지난 분기 순위를 보여 준다.
//   * 13F 는 분기 말 보유 기준이고 분기 말 뒤 45일 안에 나온다 → 화면에 기준일·공시일을 항상 붙인다.
// ─────────────────────────────────────────────────────────────
import { consensusHoldings, buildStockIndex, rankTopBuys, rankTopSells, periodQuarter, quarterLabelKr, isStock } from './consensus.js';
import { SITE_URL } from './site.js';
// seo.js 도 이 파일을 불러온다 (순환). 아래 값들은 함수 안에서만 쓰므로 괜찮다 — 모듈을 읽는 시점에 부르지 않는다.
import { STATIC_PAGES, seoTitle } from './seo.js';

export const SEASON_PATH = '/season';
export const SEASON_SEARCH_TITLE = '13F 공시 시즌 · 월가 거장들이 가장 많이 산 미국주식 TOP10';
export const FILING_DEADLINE_DAYS = 45;
export const SEASON_TOP_N = 10;
/** 동기화가 매일 도는 기간 (.github/workflows/sync-sec-13f.yml 의 매일 일정과 맞춘다) */
export const DAILY_SYNC_MONTHS = [2, 5, 8, 11];
export const DAILY_SYNC_LAST_DAY = 20;

const DAY = 86400000;
const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const toUtc = (iso) => {
  const m = String(iso || '').match(ISO_RE);
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
};
const fromUtc = (t) => new Date(t).toISOString().slice(0, 10);

export function addDays(iso, n) {
  const t = toUtc(iso);
  return Number.isNaN(t) ? null : fromUtc(t + n * DAY);
}

/** 두 날짜 사이 일수 (b - a) */
export function daysBetween(a, b) {
  const ta = toUtc(a);
  const tb = toUtc(b);
  return Number.isNaN(ta) || Number.isNaN(tb) ? null : Math.round((tb - ta) / DAY);
}

/** 한국 시간 기준 오늘 날짜 'YYYY-MM-DD' */
export function todayKst(now = new Date()) {
  return fromUtc(now.getTime() + 9 * 3600000);
}

/** '2026-09-30' → '2026-12-31' (다음 분기 말) */
export function quarterEndAfter(period) {
  const m = String(period || '').match(ISO_RE);
  if (!m) return null;
  let y = Number(m[1]);
  let q = Math.ceil(Number(m[2]) / 3) + 1;
  if (q > 4) {
    q = 1;
    y += 1;
  }
  return fromUtc(Date.UTC(y, q * 3, 0));
}

/** '2026-12-31' → '2026-09-30' (직전 분기 말) */
export function quarterEndBefore(period) {
  const m = String(period || '').match(ISO_RE);
  if (!m) return null;
  let y = Number(m[1]);
  let q = Math.ceil(Number(m[2]) / 3) - 1;
  if (q < 1) {
    q = 4;
    y -= 1;
  }
  return fromUtc(Date.UTC(y, q * 3, 0));
}

function nthWeekday(year, month, weekday, n) {
  // month 1~12, weekday 0=일, n>0 = n번째, n=-1 = 마지막
  if (n > 0) {
    const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    return fromUtc(Date.UTC(year, month - 1, 1 + ((weekday - first + 7) % 7) + (n - 1) * 7));
  }
  const lastDate = new Date(Date.UTC(year, month, 0));
  const back = (lastDate.getUTCDay() - weekday + 7) % 7;
  return fromUtc(lastDate.getTime() - back * DAY);
}

function observed(iso) {
  const d = new Date(toUtc(iso)).getUTCDay();
  if (d === 6) return addDays(iso, -1);
  if (d === 0) return addDays(iso, 1);
  return iso;
}

/** 미국 연방 공휴일 (SEC 휴무). 13F 마감일 근처(2·5·8·11월 중순)에 걸릴 수 있는 날 위주로 전부 넣었다 */
export function usFederalHolidays(year) {
  const p = (m, d) => `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return new Set([
    observed(p(1, 1)),
    nthWeekday(year, 1, 1, 3), // 마틴 루서 킹
    nthWeekday(year, 2, 1, 3), // 대통령의 날
    nthWeekday(year, 5, 1, -1), // 메모리얼 데이
    observed(p(6, 19)),
    observed(p(7, 4)),
    nthWeekday(year, 9, 1, 1), // 노동절
    nthWeekday(year, 10, 1, 2), // 콜럼버스 데이
    observed(p(11, 11)),
    nthWeekday(year, 11, 4, 4), // 추수감사절
    observed(p(12, 25)),
  ]);
}

/** 13F 제출 마감일: 분기 말 + 45일, 주말·미국 공휴일이면 다음 영업일 */
export function filingDeadline(period) {
  let d = addDays(period, FILING_DEADLINE_DAYS);
  if (!d) return null;
  for (let i = 0; i < 10; i += 1) {
    const wd = new Date(toUtc(d)).getUTCDay();
    if (wd !== 0 && wd !== 6 && !usFederalHolidays(Number(d.slice(0, 4))).has(d)) break;
    d = addDays(d, 1);
  }
  return d;
}

/**
 * 오늘(한국 날짜)이 매일 동기화 기간인지. 워크플로 일정은 UTC 1~20일 22:47 이라
 * 한국 아침으로는 2~21일 07:47 에 돈다.
 */
export function isDailySyncDay(today) {
  const m = String(today || '').match(ISO_RE);
  if (!m || !DAILY_SYNC_MONTHS.includes(Number(m[2]))) return false;
  const d = Number(m[3]);
  return d >= 2 && d <= DAILY_SYNC_LAST_DAY + 1;
}

/** '2027-02-16' → '2월 16일', 해가 다르면 '2027년 2월 16일' */
export function dateKr(iso, { withYear = false } = {}) {
  const m = String(iso || '').match(ISO_RE);
  if (!m) return '';
  const md = `${Number(m[2])}월 ${Number(m[3])}일`;
  return withYear ? `${m[1]}년 ${md}` : md;
}

export function dDayLabel(days) {
  if (days == null) return '';
  if (days > 0) return `D-${days}`;
  if (days === 0) return 'D-DAY';
  return `마감 ${-days}일 지남`;
}

const guruName = (g) => g?.nameKr || g?.nameEn || g?.id || '';

/**
 * @param data finalizeDataset() 결과
 * @returns 시즌 요약 (data 가 준비 전이면 null)
 */
export function buildSeason(data, { now = new Date(), limit = SEASON_TOP_N } = {}) {
  if (!data || data.status !== 'ready') return null;
  const today = todayKst(now);
  const tracked = (data.allGurus || data.gurus || []).filter((g) => (data.holdingsByGuru?.[g.id] || []).length);
  const latest = tracked.map((g) => g.periodOfReport).filter(Boolean).sort().pop() || null;
  if (!latest) return null;

  // 새 분기가 끝났는데 아직 아무도 공시하지 않았으면 그 분기가 "이번 시즌"
  const nextEnd = quarterEndAfter(latest);
  const targetPeriod = nextEnd && today > nextEnd ? nextEnd : latest;
  const prevPeriod = quarterEndBefore(targetPeriod);
  const deadline = filingDeadline(targetPeriod);
  const daysLeft = daysBetween(today, deadline);

  const rows = tracked.map((g) => {
    const p = g.periodOfReport || null;
    const status = p && p >= targetPeriod ? 'filed' : p && p >= prevPeriod ? 'waiting' : 'behind';
    return { id: g.id, name: guruName(g), firmName: g.firmName || null, category: g.category, period: p, filingDate: g.filingDate || null, status };
  });
  const filed = rows.filter((r) => r.status === 'filed').sort((a, b) => (b.filingDate || '').localeCompare(a.filingDate || '') || a.name.localeCompare(b.name));
  const waiting = rows.filter((r) => r.status === 'waiting').sort((a, b) => a.name.localeCompare(b.name));
  const behind = rows.filter((r) => r.status === 'behind').sort((a, b) => a.name.localeCompare(b.name));
  const expected = filed.length + waiting.length;

  let phase;
  if (!filed.length) phase = 'waiting';
  else if (daysLeft != null && daysLeft >= 0 && filed.length < expected) phase = 'live';
  else phase = 'final';

  // 순위: 이번 분기를 낸 구루가 있으면 이번 분기, 없으면 지난 분기
  const rankPeriod = filed.length ? targetPeriod : latest;
  const gurusById = data.gurusById || {};
  const inRank = consensusHoldings(data.holdings || [], gurusById).filter((h) => isStock(h) && gurusById[h.guruId]?.periodOfReport === rankPeriod);
  const stocks = buildStockIndex(inRank);
  const rankGuruIds = new Set(inRank.map((h) => h.guruId));

  const next = phase === 'final' && targetPeriod === latest ? quarterEndAfter(targetPeriod) : null;
  const nextDeadline = next ? filingDeadline(next) : null;

  return {
    today,
    targetPeriod,
    targetQuarter: periodQuarter(targetPeriod),
    targetLabel: quarterLabelKr(periodQuarter(targetPeriod)),
    deadline,
    daysLeft,
    phase,
    trackedCount: rows.length,
    filedCount: filed.length,
    expectedCount: expected,
    filed,
    waiting,
    behind,
    lastFilingDate: filed[0]?.filingDate || null,
    rankPeriod,
    rankLabel: quarterLabelKr(periodQuarter(rankPeriod)),
    rankIsPrevious: rankPeriod !== targetPeriod,
    rankGuruCount: rankGuruIds.size,
    topBuys: rankTopBuys(stocks, limit),
    topSells: rankTopSells(stocks, limit),
    next: next ? { period: next, label: quarterLabelKr(periodQuarter(next)), deadline: nextDeadline, daysLeft: daysBetween(today, nextDeadline) } : null,
    dailySync: isDailySyncDay(today),
    lastSyncedAt: data.lastSyncedAt || null,
  };
}

/** 한 종목에서 이번 분기 산(또는 판) 구루 이름 */
export function moverNames(stock, side, gurusById = {}) {
  const want = side === 'sell' ? ['reduce', 'sell'] : ['new', 'add'];
  return (stock?.holders || [])
    .filter((h) => want.includes(h.kind))
    .sort((a, b) => (a.kind === b.kind ? b.weight - a.weight : want.indexOf(a.kind) - want.indexOf(b.kind)))
    .map((h) => guruName(gurusById[h.guruId]) || h.guruId);
}

// ── 공유 ────────────────────────────────────────────────────
export const SEASON_SHARE_CAMPAIGN = 'season_share';
const SHARE_SOURCES = { x: 'x', native: 'share_sheet', copy: 'copy_link' };
export const SEASON_OG_IMAGE_VERSION = 1;
export const seasonOgImageUrl = (siteUrl = SITE_URL) => `${siteUrl}/og/season.png?v=${SEASON_OG_IMAGE_VERSION}`;

/** https://13farcade.com/season?utm_source=x&utm_medium=share&utm_campaign=season_share&utm_content=2026q4 */
export function seasonShareUrl(season, source = 'copy', siteUrl = SITE_URL) {
  const qs = new URLSearchParams({ utm_source: SHARE_SOURCES[source] || SHARE_SOURCES.copy, utm_medium: 'share', utm_campaign: SEASON_SHARE_CAMPAIGN });
  const q = season?.targetQuarter;
  if (q) qs.set('utm_content', q.replace('-', '').toLowerCase());
  return `${siteUrl}${SEASON_PATH}?${qs.toString()}`;
}

/** 공유 글. 지금 화면의 순위 상위 3개 + 제출 현황을 넣는다 (주소는 따로 붙음) */
export function seasonShareText(season) {
  if (!season) return '13F 공시 시즌: 월가 구루들이 가장 많이 산 종목 TOP10';
  const top = season.topBuys.slice(0, 3).map((s, i) => `${i + 1}위 ${s.ticker}`).join(' · ');
  const status =
    season.phase === 'live'
      ? `지금까지 ${season.trackedCount}곳 중 ${season.filedCount}곳 공시`
      : season.phase === 'waiting'
        ? `${season.targetLabel} 공시 대기 중 (마감 ${dateKr(season.deadline)})`
        : `${season.trackedCount}곳 중 ${season.filedCount}곳 공시 완료`;
  return `${season.rankLabel} 13F, 월가 구루들이 가장 많이 산 종목${top ? `\n${top}` : ''}\n${status} #13F`;
}

export function seasonXIntentUrl(season, siteUrl = SITE_URL) {
  const enc = encodeURIComponent;
  return `https://x.com/intent/post?text=${enc(seasonShareText(season))}&url=${enc(seasonShareUrl(season, 'x', siteUrl))}`;
}

/** 검색·공유 미리보기 문구. season 이 없으면(데이터 없이 빌드) 고정 문구 */
export function seasonMeta(season, siteUrl = SITE_URL) {
  const base = {
    ...STATIC_PAGES.season,
    image: seasonOgImageUrl(siteUrl),
    imageAlt: '13F 공시 시즌 · 이번 분기 월가 구루들이 가장 많이 산 종목 TOP10 · 13farcade.com',
  };
  if (!season) return base;
  const top = season.topBuys.slice(0, 3).map((s) => s.ticker).join('·');
  return {
    ...base,
    // 검색 제목 형식은 seo.js seoTitle → '… TOP10 (2026년 3분기 13F) | 13F ARCADE'
    title: seoTitle(SEASON_SEARCH_TITLE, season.rankLabel),
    description: `${season.targetLabel} 13F 공시 ${season.trackedCount}곳 중 ${season.filedCount}곳 제출 (마감 ${dateKr(season.deadline, { withYear: true })}).${top ? ` 가장 많이 산 종목 ${top}.` : ''} 공시가 나오는 대로 순위를 갱신합니다. 투자 권유 아님.`,
  };
}
