// ─────────────────────────────────────────────────────────────
// v27 분기 기록실 — 지난 분기 13F 를 분기마다 한 쪽씩 남긴다 (순수 함수: 화면·빌드·테스트 공용)
//
//   /guru/<id>/2026q2  거장 한 곳의 그 분기 포트폴리오 (ARCHIVE_GURUS 만)
//   /quarters          모든 분기 목록, /quarters/2026q2 그 분기에 거장들이 가장 많이 사고판 종목
//
//   * 최신 분기는 /guru/<id> 와 /consensus 가 맡는다. 같은 내용이 두 주소에 생기지 않게 지난 분기만 만든다.
//   * DB 는 최근 6개 분기만 남기므로 기록은 public/data/quarters/*.json 에 쌓는다 (scripts/sync_history.js).
//   * 새 분기가 들어오면 그 전 분기 페이지가 저절로 하나씩 늘어난다.
// ─────────────────────────────────────────────────────────────
import { getStockMeta } from '../data/koreanStockMeta.js';
import { isBroadQuantOrIndex } from '../data/guruStyles.js';
import { isStock, periodQuarter, quarterLabelKr } from './consensus.js';
import { eunNeun, formatUsdKr, isUnmappedCusip } from './krFormat.js';
import { SITE_NAME, STATIC_PAGES, clip, fmtWeight, guruPath, nameWithAliases, searchName } from './seo.js';

export const QUARTERS_PATH = '/quarters';
export const ARCHIVE_VERSION = 1;
/** 기록을 남기는 거장: 한국에서 많이 찾는 순서대로 10곳 */
export const ARCHIVE_GURUS = [
  'warren-buffett', 'nps', 'kic', 'cathie-wood', 'michael-burry',
  'bill-ackman', 'stanley-druckenmiller', 'ray-dalio', 'george-soros', 'bill-gates',
];

const SLUG_RE = /^(\d{4})q([1-4])$/;
const QUARTER_END = ['03-31', '06-30', '09-30', '12-31'];

/** '2026-06-30' → '2026q2' (분기 말이 아니면 null) */
export function periodToSlug(period) {
  const m = String(period || '').match(/^(\d{4})-(\d{2}-\d{2})$/);
  const i = m ? QUARTER_END.indexOf(m[2]) : -1;
  return i === -1 ? null : `${m[1]}q${i + 1}`;
}
/** '2026q2' → '2026-06-30' (대문자도 받는다. 모양이 다르면 null) */
export function slugToPeriod(slug) {
  const m = String(slug || '').toLowerCase().match(SLUG_RE);
  return m ? `${m[1]}-${QUARTER_END[Number(m[2]) - 1]}` : null;
}
export const periodLabel = (period) => quarterLabelKr(periodQuarter(period));
export const isArchiveGuru = (id) => ARCHIVE_GURUS.includes(id);
export const guruQuarterPath = (guruId, period) => `${guruPath(guruId)}/${periodToSlug(period)}`;
export const marketQuarterPath = (period) => `${QUARTERS_PATH}/${periodToSlug(period)}`;

/** 저장된 이름보다 한글 이름을 먼저. CUSIP 그대로인 종목은 회사 이름만 */
export function tickerLabel(ticker, companyName, { short = false } = {}) {
  const kr = getStockMeta(ticker)?.nameKr;
  if (isUnmappedCusip(ticker)) return companyName || ticker;
  if (short) return kr || ticker;
  return kr ? `${kr} (${ticker})` : `${companyName || ticker} (${ticker})`;
}

// ── 파일 검사 ────────────────────────────────────────────────
const validPeriods = (quarters) => Object.fromEntries(Object.entries(quarters || {}).filter(([p, q]) => periodToSlug(p) && q && typeof q === 'object'));

/** public/data/quarters/<id>.json. 모양이 다르면 null */
export function normalizeGuruArchive(raw) {
  if (!raw || raw.version !== ARCHIVE_VERSION || !raw.guruId) return null;
  const quarters = Object.fromEntries(Object.entries(validPeriods(raw.quarters)).filter(([, q]) => Array.isArray(q.rows) && q.rows.length));
  return Object.keys(quarters).length ? { ...raw, quarters } : null;
}
/** public/data/quarters/index.json */
export function normalizeQuarterIndex(raw) {
  if (!raw || raw.version !== ARCHIVE_VERSION) return null;
  const quarters = Object.fromEntries(Object.entries(validPeriods(raw.quarters)).filter(([, q]) => Array.isArray(q.held)));
  return Object.keys(quarters).length ? { ...raw, quarters } : null;
}

/** 지금 분기보다 앞선 기록만, 최신 먼저 */
export function pastPeriods(archive, currentPeriod) {
  return Object.keys(archive?.quarters || {})
    .filter((p) => !currentPeriod || p < currentPeriod)
    .sort((a, b) => b.localeCompare(a));
}
/** 사이트의 '이번 분기'('2026-Q3')를 분기 말 날짜로 */
export const mainPeriod = (data) => slugToPeriod(String(data?.quarter || '').replace('-', ''));

// ── 거장 × 분기 ──────────────────────────────────────────────
const holding = ([ticker, companyName, weight, valueUsd, code, pct]) => ({ ticker, companyName, weight, valueUsd, code: code || null, pct: pct ?? null });

/**
 * 한 분기 화면에 필요한 것 전부.
 * @param current 지금 보유 내역 (data.holdingsByGuru[id]) — "그 뒤 어떻게 됐나"를 비교한다
 */
export function guruQuarterView(archive, period, { guru, current = [] } = {}) {
  const q = archive?.quarters?.[period];
  if (!q || !guru) return null;
  const periods = Object.keys(archive.quarters).sort();
  const i = periods.indexOf(period);
  const rows = q.rows.map(holding);
  const now = new Map();
  for (const h of current) if (isStock(h) && h.weight > 0) now.set(h.ticker, (now.get(h.ticker) || 0) + h.weight);
  const currentPeriod = guru.periodOfReport || null;
  return {
    guruId: archive.guruId,
    period,
    label: periodLabel(period),
    filed: q.filed || null,
    url: q.url || null,
    total: q.total || 0,
    count: q.count || rows.length,
    options: q.options || 0,
    opts: (q.opts || []).map(([ticker, companyName, type, valueUsd]) => ({ ticker, companyName, type, valueUsd })),
    counts: q.counts || null, // 가장 오래된 분기는 비교할 직전 분기가 없어 null
    rows,
    bought: (q.bought || []).map(([ticker, companyName, weight]) => ({ ticker, companyName, weight })),
    added: (q.added || []).map(([ticker, companyName, pct, weight]) => ({ ticker, companyName, pct, weight })),
    cut: (q.cut || []).map(([ticker, companyName, pct, weight]) => ({ ticker, companyName, pct, weight })),
    sold: (q.sold || []).map(([ticker, companyName]) => ({ ticker, companyName })),
    merged: (q.merged || []).map(([ticker, companyName]) => ({ ticker, companyName })), // v33: 인수·합병으로 사라진 종목 (매도 아님)
    prev: i > 0 ? periods[i - 1] : null,
    next: i < periods.length - 1 && (!currentPeriod || periods[i + 1] < currentPeriod) ? periods[i + 1] : null,
    currentPeriod,
    later: now.size && currentPeriod && currentPeriod > period
      ? rows.slice(0, 10).map((h) => ({ ...h, nowWeight: now.get(h.ticker) || 0 }))
      : [],
  };
}

export const OPTION_LABEL = { PUT: '풋옵션(하락에 거는 쪽)', CALL: '콜옵션(상승에 거는 쪽)' };
/** 아주 작은 비중도 0% 로 보이지 않게 */
export const weightText = (w) => (w >= 0.1 ? fmtWeight(w) : w >= 0.005 ? `${Number(w).toFixed(2)}%` : '0.01% 미만');

const names = (list, n = 3) => list.slice(0, n).map((h) => tickerLabel(h.ticker, h.companyName, { short: true })).join('·');

/** 화면과 검색용 페이지에 같이 쓰는 문장 (공시 숫자로만 만든다) */
export function guruQuarterSentences(v, guru) {
  const name = searchName(guru);
  const top = v.rows[0];
  const top5 = v.rows.slice(0, 5).reduce((s, h) => s + h.weight, 0);
  const out = [
    `${eunNeun(name)} ${v.label} 말 기준 미국주식 ${v.count.toLocaleString('en-US')}종목, ${formatUsdKr(v.total)}어치를 들고 있다고 SEC에 신고했습니다. 비중이 가장 큰 종목은 ${tickerLabel(top.ticker, top.companyName, { short: true })}(${fmtWeight(top.weight)})${v.rows.length > 5 ? `이고, 상위 5종목이 ${fmtWeight(top5)}를 차지했습니다` : '입니다'}.`,
  ];
  if (v.opts.length) out.push(`옵션은 ${v.options}건을 따로 신고했습니다. 가장 큰 것은 ${tickerLabel(v.opts[0].ticker, v.opts[0].companyName, { short: true })} ${v.opts[0].type === 'PUT' ? '풋옵션' : '콜옵션'}(명목 ${formatUsdKr(v.opts[0].valueUsd)})입니다.`);
  if (v.counts) {
    const parts = [];
    if (v.counts.new) parts.push(`${v.counts.new}종목을 새로 샀고(${names(v.bought)}${v.counts.new > 3 ? ' 등' : ''})`);
    if (v.counts.sold) parts.push(`${v.counts.sold}종목을 모두 팔았습니다(${names(v.sold)}${v.counts.sold > 3 ? ' 등' : ''})`);
    if (parts.length === 2) out.push(`이 분기에 ${parts.join(' ')}.`);
    else if (v.counts.new) out.push(`이 분기에 ${v.counts.new}종목을 새로 샀고(${names(v.bought)}${v.counts.new > 3 ? ' 등' : ''}), 모두 판 종목은 없었습니다.`);
    else if (v.counts.sold) out.push(`이 분기에 새로 산 종목은 없었고, ${parts[0]}.`);
    else out.push('이 분기에 새로 사거나 모두 판 종목은 없었습니다.');
    if (v.merged?.length) out.push(`인수·합병으로 사라진 ${v.counts.merged}종목(${names(v.merged)}${v.counts.merged > 3 ? ' 등' : ''})은 매도로 세지 않았습니다.`);
    if (v.added[0] || v.cut[0]) {
      const a = v.added[0] && `가장 크게 늘린 종목은 ${tickerLabel(v.added[0].ticker, v.added[0].companyName, { short: true })}(주식 수 +${fmtWeight(v.added[0].pct)})`;
      const c = v.cut[0] && `가장 크게 줄인 종목은 ${tickerLabel(v.cut[0].ticker, v.cut[0].companyName, { short: true })}(주식 수 -${fmtWeight(v.cut[0].pct)})`;
      out.push(`${[a, c].filter(Boolean).join(', ')}입니다.`);
    }
  }
  if (v.later.length) {
    const kept = v.later.filter((h) => h.nowWeight > 0);
    const gone = v.later.filter((h) => !(h.nowWeight > 0));
    out.push(
      !kept.length
        ? `당시 들고 있던 상위 종목은 ${periodLabel(v.currentPeriod)} 공시에 하나도 남아 있지 않습니다.`
        : gone.length
        ? `당시 상위 ${v.later.length}종목 가운데 ${periodLabel(v.currentPeriod)} 공시에도 남아 있는 것은 ${kept.length}종목입니다. 빠진 종목은 ${names(gone, 4)}${gone.length > 4 ? ' 등' : ''}입니다.`
        : `당시 상위 ${v.later.length}종목은 ${periodLabel(v.currentPeriod)} 공시에도 모두 남아 있습니다.`,
    );
  }
  return out;
}

/** 예) 워런 버핏 2026년 2분기 포트폴리오 · 애플 22%·아메리칸 익스프레스 17% (13F) | 13F ARCADE */
export function guruQuarterMeta(guru, v, { image = null } = {}) {
  const name = searchName(guru);
  if (!v) return { title: `기록을 찾을 수 없어요 | ${SITE_NAME}`, description: '이 분기의 13F 기록이 아직 없습니다.', path: null, index: false };
  const tops = v.rows.slice(0, 2).map((h) => `${tickerLabel(h.ticker, h.companyName, { short: true })} ${fmtWeight(h.weight)}`).join('·');
  const moves = v.counts ? ` 신규 매수 ${v.counts.new}·전량 매도 ${v.counts.sold}종목.` : '';
  const list = v.rows.slice(0, 5).map((h) => `${tickerLabel(h.ticker, h.companyName, { short: true })} ${fmtWeight(h.weight)}`).join(', ');
  return {
    title: `${name} ${v.label} 포트폴리오 · ${tops} (13F) | ${SITE_NAME}`,
    description: clip(`${nameWithAliases(guru)}의 ${v.label} SEC 13F 보유 종목 ${v.count.toLocaleString('en-US')}개: ${list}.${moves}`, 160),
    path: guruQuarterPath(guru.id, v.period),
    index: true,
    ...(image ? { image } : {}),
  };
}

// ── 분기 결산 ────────────────────────────────────────────────
export function marketQuarterView(index, period, currentPeriod = null) {
  const q = index?.quarters?.[period];
  if (!q) return null;
  const periods = Object.keys(index.quarters).filter((p) => !currentPeriod || p < currentPeriod).sort();
  const i = periods.indexOf(period);
  const row = ([ticker, companyName, n, m]) => ({ ticker, companyName, n, m: m || 0 });
  return {
    period,
    label: periodLabel(period),
    panel: q.panel,
    held: (q.held || []).map(row),
    bought: (q.bought || []).map(row),
    sold: (q.sold || []).map(row),
    gurus: Object.entries(q.gurus || {})
      .map(([id, [total, count, ticker, companyName, weight, nNew, nSold]]) => ({ id, total, count, ticker, companyName, weight, nNew, nSold }))
      .sort((a, b) => ARCHIVE_GURUS.indexOf(a.id) - ARCHIVE_GURUS.indexOf(b.id)),
    prev: i > 0 ? periods[i - 1] : null,
    next: i !== -1 && i < periods.length - 1 ? periods[i + 1] : null,
  };
}

export function marketQuarterSentences(v) {
  const out = [];
  const one = (h) => tickerLabel(h.ticker, h.companyName, { short: true });
  const [buy] = v.bought;
  const [sell] = v.sold;
  if (buy) out.push(`${v.label}에 거장 ${v.panel}곳이 가장 많이 산 종목은 ${one(buy)}입니다. ${buy.n}곳이 샀고, ${buy.m === buy.n ? '모두 새로 담았습니다' : buy.m ? `그중 새로 담은 곳은 ${buy.m}곳입니다` : '새로 담은 곳은 없습니다'}.`);
  if (sell) out.push(`가장 많이 판 종목은 ${one(sell)}입니다. ${sell.n}곳이 줄이거나 팔았고, ${sell.m ? `그중 전량 매도한 곳은 ${sell.m}곳입니다` : '전량 매도한 곳은 없습니다'}.`);
  if (v.held[0]) out.push(`분기 말에 가장 많은 거장이 들고 있던 종목은 ${v.held.slice(0, 3).map((h) => `${one(h)}(${h.n}곳)`).join(', ')} 순입니다.`);
  return out;
}

export function marketQuarterMeta(v, { image = null } = {}) {
  if (!v) return { title: `기록을 찾을 수 없어요 | ${SITE_NAME}`, description: STATIC_PAGES.quarters.description, path: null, index: false };
  const lead = v.bought[0] || v.held[0];
  const verb = v.bought[0] ? '가장 많이 산' : '가장 많이 들고 있던';
  const list = (v.bought.length ? v.bought : v.held).slice(0, 5).map((h) => tickerLabel(h.ticker, h.companyName, { short: true })).join(', ');
  return {
    title: `${v.label} 월가 거장 13F 결산 · ${verb} 미국주식 ${tickerLabel(lead.ticker, lead.companyName, { short: true })} | ${SITE_NAME}`,
    description: clip(`${v.label} 월가 거장 ${v.panel}곳이 ${verb} 종목: ${list}. 많이 판 종목과 버핏·국민연금 등 10곳의 그 분기 포트폴리오를 SEC 13F로 정리했습니다.`, 160),
    path: marketQuarterPath(v.period),
    index: true,
    ...(image ? { image } : {}),
  };
}

// ── 종목별 추이 ──────────────────────────────────────────────
/** public/data/stock-history.json */
export function normalizeStockHistory(raw) {
  if (!raw || raw.version !== ARCHIVE_VERSION || !Array.isArray(raw.periods) || raw.periods.length < 2 || !Array.isArray(raw.ids) || !raw.stocks) return null;
  return raw;
}

/**
 * 종목 하나의 분기별 추이 (과거 → 최신). 없으면 null
 * 같은 거장들만 세어야 숫자가 이어진다: 보여 주는 분기를 모두 신고했고 보유 종목을 전부 저장한 곳만 (초대형 퀀트 제외)
 */
export function stockTrend(history, ticker) {
  const s = history?.stocks?.[ticker];
  if (!s) return null;
  const at = (list, i) => (list?.[i] || []).map((k) => history.ids[k]).filter(Boolean);
  const quarters = history.periods.map((period, i) => ({
    period,
    label: periodLabel(period),
    holders: s.h[i] || 0,
    buys: s.b[i] ?? null,
    sells: s.s[i] ?? null,
    valueUsd: (s.v[i] || 0) * 1e6,
    entered: at(s.n, i),
    left: at(s.x, i),
  }));
  const last = quarters[quarters.length - 1];
  return { ticker, panel: history.panel, quarters, first: quarters[0], last, diff: last.holders - quarters[0].holders };
}

const guruNames = (ids, gurusById, n = 4) => {
  const list = ids.map((id) => (gurusById[id] ? searchName(gurusById[id]) : null)).filter(Boolean);
  return `${list.slice(0, n).join('·')}${list.length > n ? ` 외 ${list.length - n}곳` : ''}`;
};

export function stockTrendSentences(t, gurusById = {}, label = t?.ticker) {
  if (!t) return [];
  const { first, last } = t;
  const out = [
    t.diff === 0
      ? `${label} 보유 거장은 ${first.label}에도 ${last.label}에도 ${last.holders}곳입니다.`
      : `${label} 보유 거장은 ${first.label} ${first.holders}곳에서 ${last.label} ${last.holders}곳으로 ${Math.abs(t.diff)}곳 ${t.diff > 0 ? '늘었습니다' : '줄었습니다'}.`,
  ];
  // 가장 최근에 새로 담거나 모두 판 분기의 이름
  const lastIn = [...t.quarters].reverse().find((q) => q.entered.length);
  const lastOut = [...t.quarters].reverse().find((q) => q.left.length);
  if (lastIn) out.push(`가장 최근에 새로 담은 곳은 ${lastIn.label}의 ${guruNames(lastIn.entered, gurusById)}입니다.`);
  if (lastOut) out.push(`가장 최근에 모두 판 곳은 ${lastOut.label}의 ${guruNames(lastOut.left, gurusById)}입니다.`);
  const peak = t.quarters.reduce((a, q) => (q.holders > a.holders ? q : a), t.quarters[0]);
  if (peak.period !== last.period && peak.holders > last.holders && peak.period !== first.period) out.push(`가장 많았던 때는 ${peak.label}(${peak.holders}곳)입니다.`);
  return out;
}
export const TREND_NOTE = (panel) => `모든 분기를 신고한 거장·기관 ${panel}곳만 같은 기준으로 셌습니다. 상위 종목만 집계하는 초대형 퀀트는 빠져 위 보유 수와 다를 수 있습니다.`;

/** 추이 집계에 넣을 수 있는 거장인지 (상위 150종목만 저장하는 초대형 퀀트는 종목이 순위에서 밀려도 '매도'처럼 보인다) */
export const countsForTrend = (guru) => !isBroadQuantOrIndex(guru);
