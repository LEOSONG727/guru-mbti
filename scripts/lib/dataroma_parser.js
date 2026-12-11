// ─────────────────────────────────────────────────────────────
// Dataroma HTML 파서 + 데이터 무결성 가드 (순수 함수, 네트워크/DB 접근 없음)
// ─────────────────────────────────────────────────────────────
import * as cheerio from 'cheerio';
import { parseDataromaActivity, KIND, KIND_LABEL_KR } from '../../src/lib/activity.js';

/** 가드 위반 시 던지는 에러. 이 에러가 발생하면 DB 쓰기는 절대 시작되지 않는다. */
export class SyncGuardError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'SyncGuardError';
    this.details = details;
  }
}

export const DEFAULT_LIMITS = {
  minGurus: 20, // 매니저 목록이 이보다 적으면 중단
  minWeightSum: 50, // 한 구루의 비중 합계가 이보다 작으면 구조 변경 의심
  maxWeightSum: 105,
  maxInvalidTickerRatio: 0.2,
  minParsedVsStated: 0.5, // 페이지에 표기된 종목 수 대비 파싱 비율
};

// 기존 DB id 를 유지하기 위한 핵심 구루 매핑 (Dataroma 코드 → guru_id)
export const GURU_MAPPING = {
  'warren-buffett': 'BRK', 'li-lu': 'HC', 'mohnish-pabrai': 'PI', 'guy-spier': 'aq', 'chuck-akre': 'AC',
  'bill-ackman': 'psc', 'terry-smith': 'FS', 'christopher-hohn': 'tci', 'nelson-peltz': 'TF',
  'chase-coleman': 'TGM', 'seth-klarman': 'BAUPOST', 'david-einhorn': 'GLRE', 'daniel-loeb': 'tp',
  'bill-gates': 'GFT', 'glenn-greenberg': 'CCM', 'thomas-russo': 'GR', 'stephen-mandel': 'LPC',
  'donald-yacktman': 'YAM', 'alex-roepers': 'AIM', 'wallace-weitz': 'WIM', 'tom-gayner': 'MKL',
  'howard-marks': 'oc', 'prem-watsa': 'FFH', 'carl-icahn': 'ic', 'jeffrey-ubben': 'VA',
  'joel-greenblatt': 'GOTHAM', 'cathie-wood': 'ARK', 'ken-fisher': 'FI', 'ray-dalio': 'BD',
  'stanley-druckenmiller': 'DUQ', 'george-soros': 'SFM', 'jeremy-grantham': 'GMO',
  'paul-tudor-jones': 'TUDOR', 'meryl-witmer': 'EC', 'john-paulson': 'JPC', 'robert-karr': 'JOHO',
  'mario-gabelli': 'MG', 'paul-singer': 'EL',
};

const CODE_TO_ID = Object.fromEntries(
  Object.entries(GURU_MAPPING).map(([id, code]) => [code.toLowerCase(), id]),
);

const TICKER_RE = /^[A-Z0-9][A-Z0-9.\-/]{0,9}$/;

export function slugify(name) {
  return String(name)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

const cleanText = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const parseNum = (s) => {
  const cleaned = String(s ?? '').replace(/[$,%\s]/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
};

// ── 1. 매니저 목록 (home.php) ─────────────────────────────────
export function parseManagersHtml(html) {
  const $ = cheerio.load(html || '');
  const managers = [];
  const seen = new Set();

  $('a[href*="holdings.php?m="]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const query = href.split('?')[1] || '';
    const code = new URLSearchParams(query).get('m');
    if (!code || seen.has(code.toLowerCase())) return;

    const $a = $(el).clone();
    const updatedText = cleanText($a.find('span').text());
    $a.find('span').remove();
    let label = cleanText($a.text()).replace(/Updated\s+\d+\s+[A-Za-z]+\s+\d{4}/i, '').trim();
    if (!label) return;
    seen.add(code.toLowerCase());

    let nameEn = label;
    let firmName = label;
    if (label.includes(' - ')) {
      const parts = label.split(' - ');
      nameEn = parts[0].trim();
      firmName = parts.slice(1).join(' - ').trim();
    }
    const updated = (updatedText.match(/Updated\s+(.+)/i) || [])[1] || null;

    managers.push({
      id: CODE_TO_ID[code.toLowerCase()] || slugify(nameEn),
      code,
      nameEn,
      firmName,
      updated,
    });
  });

  return managers;
}

export function validateManagers(managers, limits = DEFAULT_LIMITS) {
  if (!Array.isArray(managers) || managers.length < limits.minGurus) {
    throw new SyncGuardError(
      `매니저 목록 파싱 결과가 비정상적으로 적습니다 (${managers?.length ?? 0}명 < ${limits.minGurus}명). Dataroma 구조 변경 또는 네트워크 오류로 판단하고 중단합니다.`,
      { count: managers?.length ?? 0 },
    );
  }
  const ids = new Set();
  for (const m of managers) {
    if (ids.has(m.id)) {
      // 동명이인/중복 slug 는 코드로 구분
      m.id = `${m.id}-${m.code.toLowerCase()}`;
    }
    ids.add(m.id);
  }
  return managers;
}

// ── 2. 보유 종목 (holdings.php?m=XXX) ─────────────────────────
export function parseHoldingsMeta($) {
  const text = cleanText(($('#p2').length ? $('#p2') : $('body')).text());
  const period = (text.match(/Period:\s*(Q[1-4]\s+\d{4})/i) || [])[1] || null;
  const portfolioDate = (text.match(/Portfolio date:\s*(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})/i) || [])[1] || null;
  const stockCountRaw = (text.match(/No\.?\s*of stocks:\s*([\d,]+)/i) || [])[1];
  const valueRaw = (text.match(/Portfolio value:\s*\$?\s*([\d,]+)/i) || [])[1];
  return {
    period,
    quarter: period ? period.replace(/^(Q[1-4])\s+(\d{4})$/i, '$2-$1').toUpperCase() : null, // "2025-Q3"
    portfolioDate,
    stockCount: stockCountRaw ? parseNum(stockCountRaw) : null,
    portfolioValue: valueRaw ? parseNum(valueRaw) : null,
  };
}

/**
 * holdings.php HTML → { meta, holdings }
 * - #grid 테이블이 없으면 SyncGuardError
 * - 행 순서는 비중 내림차순(Dataroma 기본)
 */
export function parseHoldingsHtml(html, { guruId = 'unknown' } = {}) {
  const $ = cheerio.load(html || '');
  const grid = $('table#grid');
  if (grid.length === 0) {
    throw new SyncGuardError(`[${guruId}] 보유 종목 테이블(table#grid)을 찾을 수 없습니다. HTML 구조 변경 의심.`, { guruId });
  }
  const meta = parseHoldingsMeta($);
  const rows = grid.find('tbody tr').length ? grid.find('tbody tr') : grid.find('tr');
  const holdings = [];

  rows.each((_, row) => {
    const cells = $(row).find('td');
    if (cells.length < 7) return;

    const stockCell = $(cells[1]);
    const href = stockCell.find('a').attr('href') || '';
    const symFromHref = new URLSearchParams(href.split('?')[1] || '').get('sym');
    const stockText = cleanText(stockCell.text());
    if (!stockText) return;

    let ticker = symFromHref || stockText;
    let companyName = stockText;
    if (stockText.includes(' - ')) {
      const parts = stockText.split(' - ');
      if (!symFromHref) ticker = parts[0];
      companyName = parts.slice(1).join(' - ').trim();
    }
    ticker = cleanText(ticker).toUpperCase();

    const weight = parseNum($(cells[2]).text());
    if (weight === null) return; // 헤더/구분 행

    const { kind, pct } = parseDataromaActivity($(cells[3]).text());
    holdings.push({
      ticker,
      company_name: companyName || ticker,
      weight,
      shares_held: parseNum($(cells[4]).text()),
      reported_price: parseNum($(cells[5]).text()),
      value_usd: parseNum($(cells[6]).text()),
      change_type: KIND_LABEL_KR[kind],
      change_percent: kind === KIND.NEW ? 100 : pct ?? 0,
    });
  });

  return { meta, holdings };
}

/** 한 구루의 파싱 결과 무결성 검사. 실패 시 SyncGuardError */
export function validateHoldings(guruId, parsed, limits = DEFAULT_LIMITS) {
  const { holdings = [], meta = {} } = parsed || {};
  if (holdings.length === 0) {
    throw new SyncGuardError(`[${guruId}] 보유 종목이 0건입니다. 빈 테이블/구조 변경 의심 — DB 덮어쓰기를 차단합니다.`, { guruId });
  }
  const weightSum = holdings.reduce((s, h) => s + (Number(h.weight) || 0), 0);
  if (weightSum < limits.minWeightSum || weightSum > limits.maxWeightSum) {
    throw new SyncGuardError(
      `[${guruId}] 비중 합계가 비정상입니다 (${weightSum.toFixed(1)}%). 열 순서 변경 의심.`,
      { guruId, weightSum },
    );
  }
  const invalid = holdings.filter((h) => !TICKER_RE.test(h.ticker)).length;
  if (invalid / holdings.length > limits.maxInvalidTickerRatio) {
    throw new SyncGuardError(`[${guruId}] 티커 형식 오류 비율이 높습니다 (${invalid}/${holdings.length}).`, { guruId, invalid });
  }
  if (meta.stockCount && holdings.length < meta.stockCount * limits.minParsedVsStated) {
    throw new SyncGuardError(
      `[${guruId}] 표기된 종목 수(${meta.stockCount}) 대비 파싱 결과(${holdings.length})가 너무 적습니다.`,
      { guruId },
    );
  }
  return true;
}

// ── 3. 최근 분기 전량 매도 (m_activity.php?m=XXX&typ=a) ────────
/**
 * 활동 페이지에서 "가장 최근 분기"의 Sell(전량 매도) 행만 추출한다.
 * 이 데이터는 보조 정보이므로 실패해도 동기화를 중단하지 않는다(호출부에서 경고 처리).
 */
export function parseActivityExitsHtml(html) {
  const $ = cheerio.load(html || '');
  const grid = $('table#grid');
  if (grid.length === 0) return { quarter: null, exits: [] };

  let currentQuarter = null;
  let firstQuarter = null;
  const exits = [];

  grid.find('tr').each((_, row) => {
    const cells = $(row).find('td');
    const rowText = cleanText($(row).text());
    const qMatch = rowText.match(/\b(Q[1-4])\s+(\d{4})\b/);
    if (cells.length <= 2 && qMatch) {
      currentQuarter = `${qMatch[2]}-${qMatch[1]}`;
      if (!firstQuarter) firstQuarter = currentQuarter;
      return;
    }
    if (!firstQuarter || currentQuarter !== firstQuarter || cells.length < 3) return;

    const { kind } = parseDataromaActivity($(cells[2]).text());
    if (kind !== KIND.SELL) return;
    const stockCell = $(cells[1]);
    const href = stockCell.find('a').attr('href') || '';
    const sym = new URLSearchParams(href.split('?')[1] || '').get('sym');
    const text = cleanText(stockCell.text());
    const [tickerPart, ...nameParts] = text.split(' - ');
    const ticker = cleanText(sym || tickerPart).toUpperCase();
    if (!TICKER_RE.test(ticker)) return;
    exits.push({ ticker, company_name: nameParts.join(' - ').trim() || ticker });
  });

  return { quarter: firstQuarter, exits };
}
