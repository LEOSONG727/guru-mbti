// ─────────────────────────────────────────────────────────────
// LIVE SIGNAL 공용: 대상 구루 목록 · 티커 검사 · XML 정리 · 짧은 문구 도구
// ─────────────────────────────────────────────────────────────
import crypto from 'node:crypto';
import { SEC_GURUS } from '../../sec_gurus_cik.js';
import { normalizeTicker } from '../../../src/data/koreanStockMeta.js';
import { findTickersInText } from '../../../src/lib/signalTickers.js';

export const SIGNAL_TYPES = ['sec_13d', 'sec_form4', 'x_post', 'interview', 'letter', 'news'];
export const SIGNAL_STANCES = ['bullish', 'bearish', 'neutral'];

const SIGNAL_GURU_IDS = [
  'warren-buffett',
  'michael-burry',
  'bill-ackman',
  'stanley-druckenmiller',
  'ray-dalio',
  'cathie-wood',
  'howard-marks',
  'david-tepper',
  'daniel-loeb',
  'carl-icahn',
  'paul-singer',
  'seth-klarman',
  'terry-smith',
  'mohnish-pabrai',
  'li-lu',
  'brad-gerstner',
  'philippe-laffont',
  'chase-coleman',
  'ken-fisher',
  'citadel',
];

const QUERY_OVERRIDES = {
  'warren-buffett': '"Warren Buffett" OR "Berkshire Hathaway"',
  'michael-burry': '"Michael Burry" OR "Scion Asset"',
  'bill-ackman': '"Bill Ackman" OR "Pershing Square"',
  'stanley-druckenmiller': '"Stanley Druckenmiller" OR "Duquesne"',
  'ray-dalio': '"Ray Dalio" OR "Bridgewater"',
  'cathie-wood': '"Cathie Wood" OR "ARK Invest"',
  'howard-marks': '"Howard Marks" OR "Oaktree"',
  'david-tepper': '"David Tepper" OR "Appaloosa"',
  'daniel-loeb': '"Dan Loeb" OR "Daniel Loeb" OR "Third Point"',
  'carl-icahn': '"Carl Icahn"',
  'paul-singer': '"Paul Singer" OR "Elliott Management"',
  'seth-klarman': '"Seth Klarman" OR "Baupost"',
  'terry-smith': '"Terry Smith" Fundsmith',
  'mohnish-pabrai': '"Mohnish Pabrai"',
  'li-lu': '"Li Lu" "Himalaya Capital"',
  'brad-gerstner': '"Brad Gerstner" OR "Altimeter"',
  'philippe-laffont': '"Philippe Laffont" OR "Coatue"',
  'chase-coleman': '"Chase Coleman" OR "Tiger Global"',
  'ken-fisher': '"Ken Fisher" "Fisher Investments"',
  citadel: '"Ken Griffin" Citadel',
};

export const SEC_BY_ID = new Map(SEC_GURUS.map((g) => [g.id, g]));

export const SIGNAL_GURUS = SIGNAL_GURU_IDS.map((id) => {
  const g = SEC_BY_ID.get(id);
  if (!g) return null;
  return {
    id: g.id,
    cik: g.cik,
    nameEn: g.nameEn,
    nameKr: g.nameKr,
    firm: g.firm,
    query: QUERY_OVERRIDES[id] || `"${g.nameEn}"`,
  };
}).filter(Boolean);

const TICKER_STOPWORDS = new Set([
  'SEC', 'CEO', 'CFO', 'CTO', 'COO', 'USA', 'USD', 'FED', 'CPI', 'PPI', 'GDP', 'IPO', 'ETF',
  'AI', 'ML', 'US', 'UK', 'EU', 'CNBC', 'WSJ', 'FT', 'NYT', 'CNN', 'BBC', 'API', 'GPU',
  'FOR', 'AND', 'THE', 'ARE', 'NOT', 'BUT', 'ALL', 'NEW', 'NOW', 'HOW', 'WHY', 'WHO', 'HIS',
  'HER', 'ITS', 'OUT', 'OFF', 'TOP', 'BIG', 'LOW', 'ONE', 'TWO', 'Q1', 'Q2', 'Q3', 'Q4',
  'EPS', 'ROE', 'PER', 'PBR', 'BPS', 'YOY', 'QOQ', 'ATH', 'FOMC', 'NYSE', 'NASDAQ', 'AMEX',
  'ARK', 'ARKK', 'HOLD', 'BUY', 'SELL', 'PUT', 'CALL', 'PUTS', 'CALLS', 'LONG', 'SHORT',
  'S&P', 'SPX', 'DOW', 'IRS', 'FDA', 'FTC', 'DOJ', 'EV', 'VR', 'AR', 'PE', 'VC', 'M&A',
  'MEMO', 'POST', 'LIVE', 'NEWS', 'DATA', 'TECH', 'BANK', 'FUND', 'CASH', 'DEBT', 'BOND',
  'BONDS', 'RATE', 'RATES', 'HEDGE', 'STOCK', 'VALUE', 'MACRO', 'TWEET', 'VOICE', 'NOTE',
  'A', 'I', 'X', 'S', 'B', 'C', 'D', 'G', 'J', 'K', 'M', 'N', 'P', 'R', 'T', 'U', 'W', 'Y', 'Z',
]);

const VALID_TICKER_RE = /^[A-Z]{1,5}(?:\.[A-Z])?$/;

export function isValidSignalTicker(t) {
  const norm = normalizeTicker(t);
  return VALID_TICKER_RE.test(norm) && !TICKER_STOPWORDS.has(norm);
}

/** HTML 엔티티 디코딩 + CDATA 제거 */
export function cleanXmlText(raw) {
  return String(raw || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
    .replace(/\s+/g, ' ')
    .trim();
}

/** 텍스트에서 언급된 미국 주식 티커 추출 (최대 4개, 단어 경계 지킴 — src/lib/signalTickers.js 공용) */
export function extractTickersFromText(text, max = 4) {
  return findTickersInText(text, { max, isValid: isValidSignalTicker });
}

export function shortHash(str) {
  return crypto.createHash('sha1').update(String(str || '')).digest('hex').slice(0, 12);
}

export function inferNewsType(title, sourceName = '') {
  const s = `${title || ''} ${sourceName || ''}`.toLowerCase();
  if (/\b(tweet|twitter|x post|posted on x|on x\b|social media)\b/.test(s)) return 'x_post';
  if (/\b(cnbc|bloomberg tv|interview|podcast|says on|tells|warns on|appearance|tv|squawk)\b/.test(s)) return 'interview';
  if (/\b(letter|memo|shareholder letter|annual letter|quarterly letter)\b/.test(s)) return 'letter';
  return 'news';
}

export function inferStance(text) {
  const s = String(text || '').toLowerCase();
  const bull = /\b(bullish|buys|bought|boosts|raises stake|adds|new stake|bets on|doubles down|likes|loves|optimistic|rally|surge|upside)\b/.test(s);
  const bear = /\b(bearish|short|shorts|puts|warns|warning|crash|bubble|sells|sold|dumps|cuts stake|exits|exited|overvalued|bubble|bubble warning|recession)\b/.test(s);
  if (bear && !bull) return 'bearish';
  if (bull && !bear) return 'bullish';
  return 'neutral';
}

export function clipText(str, maxLen) {
  const s = String(str || '').replace(/\s+/g, ' ').trim();
  if (s.length <= maxLen) return s;
  return `${s.slice(0, maxLen - 1).trim()}…`;
}

