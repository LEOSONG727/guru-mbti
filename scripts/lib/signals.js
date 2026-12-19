// ─────────────────────────────────────────────────────────────
// v18 LIVE SIGNAL 수집 · 정제 파이프라인 (순수 함수 + fetch 주입 가능)
//
// Track A: SEC EDGAR Form 13D/13G (5%+ 지분 변동) · Form 4 (내부자 거래)
// Track B: Google News RSS (스타 구루 20명 X · 방송 · 인터뷰 · 주주서한 기사)
// Track C: Gemini AI (노이즈 필터 · 한국어 1~2줄 요약 · 티커 추출 · 스탠스 태깅)
//          API 키가 없거나 실패해도 규칙 기반 한국어 fallback 으로 안전하게 완료된다.
// ─────────────────────────────────────────────────────────────
import crypto from 'node:crypto';
import { SEC_GURUS } from '../sec_gurus_cik.js';
import { createSecClient, DEFAULT_SEC_UA } from './sec/client.js';
import { KOREAN_STOCK_META, normalizeTicker } from '../../src/data/koreanStockMeta.js';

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

const SEC_BY_ID = new Map(SEC_GURUS.map((g) => [g.id, g]));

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

// 긴 별칭 우선 매칭 (예: "마이크로소프트" > "MS")
const COMPANY_MATCH_LIST = (() => {
  const entries = [];
  for (const meta of Object.values(KOREAN_STOCK_META)) {
    const terms = [meta.nameKr, ...(meta.aliases || [])].filter((t) => typeof t === 'string' && t.trim().length >= 2);
    for (const term of terms) {
      entries.push({ ticker: meta.ticker, term: term.trim(), lower: term.trim().toLowerCase() });
    }
  }
  entries.sort((a, b) => b.term.length - a.term.length);
  return entries;
})();

const ENGLISH_NAME_TO_TICKER = [
  [/\bapple\b/i, 'AAPL'],
  [/\bmicrosoft\b/i, 'MSFT'],
  [/\bnvidia\b/i, 'NVDA'],
  [/\bamazon\b/i, 'AMZN'],
  [/\balphabet\b|\bgoogle\b/i, 'GOOGL'],
  [/\bmeta platforms?\b|\bfacebook\b/i, 'META'],
  [/\btesla\b/i, 'TSLA'],
  [/\bberkshire hathaway\b/i, 'BRK.B'],
  [/\bbroadcom\b/i, 'AVGO'],
  [/\btsmc\b|\btaiwan semiconductor\b/i, 'TSM'],
  [/\bnetflix\b/i, 'NFLX'],
  [/\bpalantir\b/i, 'PLTR'],
  [/\bamd\b|\badvanced micro\b/i, 'AMD'],
  [/\bintel\b/i, 'INTC'],
  [/\balibaba\b/i, 'BABA'],
  [/\bcoinbase\b/i, 'COIN'],
  [/\bmicron\b/i, 'MU'],
  [/\bqualcomm\b/i, 'QCOM'],
  [/\buber\b/i, 'UBER'],
  [/\bnike\b/i, 'NKE'],
  [/\bstarbucks\b/i, 'SBUX'],
  [/\bchipotle\b/i, 'CMG'],
  [/\boccidental\b/i, 'OXY'],
  [/\bbank of america\b/i, 'BAC'],
  [/\bjpmorgan\b|\bjp morgan\b/i, 'JPM'],
  [/\bcoca[- ]cola\b/i, 'KO'],
  [/\bcostco\b/i, 'COST'],
  [/\bwalmart\b/i, 'WMT'],
  [/\bdisney\b/i, 'DIS'],
  [/\bboeing\b/i, 'BA'],
  [/\boracle\b/i, 'ORCL'],
  [/\bsalesforce\b/i, 'CRM'],
  [/\bspotify\b/i, 'SPOT'],
  [/\bshopify\b/i, 'SHOP'],
  [/\brobinhood\b/i, 'HOOD'],
  [/\bfannie mae\b/i, 'FNMA'],
  [/\bfreddie mac\b/i, 'FMCC'],
  [/\blennar\b/i, 'LEN'],
  [/\bcapital one\b/i, 'COF'],
  [/\bel[i]?\s*lilly\b/i, 'LLY'],
  [/\bunitedhealth\b/i, 'UNH'],
  [/\bhoward hughes\b/i, 'HHH'],
];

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

/** Bing News apiclick URL → 원문 퍼블리셔 직링크 추출 (실패 시 원본 반환) */
export function unwrapBingNewsUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  try {
    const u = new URL(s);
    if (/(^|\.)bing\.com$/i.test(u.hostname) && u.pathname.includes('/news/apiclick')) {
      const target = u.searchParams.get('url');
      if (target && /^https?:\/\//i.test(target)) return target;
    }
  } catch {
    /* ignore invalid URL */
  }
  return s;
}

/** Bing News RSS XML → [{ title, description, link, pubDate, publishedAt, sourceName }] */
export function parseBingNewsRss(xml) {
  const src = String(xml || '');
  const items = [];
  const itemRe = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let m;
  while ((m = itemRe.exec(src)) !== null) {
    const block = m[1];
    const tag = (name) => {
      const r = new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)<\\/${name}>`, 'i').exec(block);
      return r ? cleanXmlText(r[1]) : '';
    };
    const title = tag('title');
    const description = tag('description');
    const link = unwrapBingNewsUrl(tag('link'));
    const pubDate = tag('pubDate');
    const sourceName = tag('News:Source') || tag('source') || 'News';
    const parsedDate = pubDate ? new Date(pubDate) : null;
    const publishedAt = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : null;
    if (!title || !link || !/^https?:\/\//i.test(link)) continue;
    items.push({ title, description, link, pubDate, publishedAt, sourceName });
  }
  return items;
}

/** Google News RSS XML → [{ title, link, pubDate, publishedAt, sourceName }] */
export function parseGoogleNewsRss(xml) {
  const src = String(xml || '');
  const items = [];
  const itemRe = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let m;
  while ((m = itemRe.exec(src)) !== null) {
    const block = m[1];
    const tag = (name) => {
      const r = new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)<\\/${name}>`, 'i').exec(block);
      return r ? cleanXmlText(r[1]) : '';
    };
    let title = tag('title');
    const link = tag('link');
    const pubDate = tag('pubDate');
    let sourceName = tag('source');
    if (sourceName && title.endsWith(` - ${sourceName}`)) {
      title = title.slice(0, -(sourceName.length + 3)).trim();
    } else if (!sourceName) {
      const idx = title.lastIndexOf(' - ');
      if (idx > 20 && title.length - idx < 45) {
        sourceName = title.slice(idx + 3).trim();
        title = title.slice(0, idx).trim();
      }
    }
    const parsedDate = pubDate ? new Date(pubDate) : null;
    const publishedAt = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : null;
    if (!title || !link || !/^https?:\/\//i.test(link)) continue;
    items.push({ title, link, pubDate, publishedAt, sourceName: sourceName || 'News' });
  }
  return items;
}

/** 텍스트에서 언급된 미국 주식 티커 추출 (최대 4개) */
export function extractTickersFromText(text, max = 4) {
  const src = String(text || '');
  if (!src) return [];
  const found = [];
  const add = (tk) => {
    const norm = normalizeTicker(tk);
    if (!isValidSignalTicker(norm)) return;
    if (!found.includes(norm)) found.push(norm);
  };

  // 1) $NVDA, $BRK.B
  for (const m of src.matchAll(/\$([A-Z]{1,5}(?:\.[A-Z])?)\b/g)) {
    add(m[1]);
    if (found.length >= max) return found;
  }
  // 2) (NASDAQ: NVDA), (NYSE: OXY)
  for (const m of src.matchAll(/\b(?:NASDAQ|NYSE|AMEX|NYSEARCA)\s*:\s*([A-Z]{1,5}(?:[.-][A-Z])?)\b/gi)) {
    add(m[1].toUpperCase());
    if (found.length >= max) return found;
  }
  // 3) 영문 주요 기업명
  for (const [re, tk] of ENGLISH_NAME_TO_TICKER) {
    if (re.test(src)) {
      add(tk);
      if (found.length >= max) return found;
    }
  }
  // 4) 한글 종목명/별칭 사전
  const lower = src.toLowerCase();
  for (const entry of COMPANY_MATCH_LIST) {
    if (lower.includes(entry.lower)) {
      add(entry.ticker);
      if (found.length >= max) return found;
    }
  }
  return found;
}

const SEC_FORM_RULES = [
  { match: /^(?:SC 13D|SCHEDULE 13D)(?:\/A)?$/i, type: 'sec_13d', label: '13D 지분 공시' },
  { match: /^(?:SC 13G|SCHEDULE 13G)(?:\/A)?$/i, type: 'sec_13d', label: '13G 대량 보유 공시' },
  { match: /^4(?:\/A)?$/i, type: 'sec_form4', label: 'Form 4 내부자 거래' },
];

function classifySecForm(form) {
  const f = String(form || '').trim().toUpperCase();
  return SEC_FORM_RULES.find((r) => r.match.test(f)) || null;
}

/** Track A: SEC EDGAR submissions API 에서 최근 13D/13G · Form 4 속보 수집 */
export async function fetchSecRealTimeSignals(
  gurus = SIGNAL_GURUS,
  { secClient, maxAgeDays = 45, perGuruLimit = 3, now = new Date(), logger = console } = {},
) {
  if (!secClient) throw new Error('secClient is required');
  const cutoffMs = now.getTime() - maxAgeDays * 86400 * 1000;
  const results = [];

  for (const g of gurus) {
    try {
      const cik = String(g.cik || '').padStart(10, '0');
      const intCik = String(Number(cik));
      const sub = await secClient.getJson(`https://data.sec.gov/submissions/CIK${cik}.json`);
      const recent = sub?.filings?.recent;
      if (!recent || !Array.isArray(recent.form)) continue;

      let count = 0;
      for (let i = 0; i < recent.form.length && count < perGuruLimit; i += 1) {
        const rule = classifySecForm(recent.form[i]);
        if (!rule) continue;
        const filingDate = recent.filingDate?.[i];
        const acc = recent.accessionNumber?.[i];
        const doc = recent.primaryDocument?.[i] || '';
        if (!filingDate || !acc) continue;
        const dt = new Date(`${filingDate}T12:00:00Z`);
        if (Number.isNaN(dt.getTime()) || dt.getTime() < cutoffMs) continue;

        const accNoDash = String(acc).replace(/-/g, '');
        const cleanDoc = String(doc).replace(/^xsl[^/]+\//i, '');
        const url = cleanDoc
          ? `https://www.sec.gov/Archives/edgar/data/${intCik}/${accNoDash}/${cleanDoc}`
          : `https://www.sec.gov/Archives/edgar/data/${intCik}/${accNoDash}/${acc}-index.htm`;
        const formName = String(recent.form[i]).trim();
        const isAmend = formName.endsWith('/A');
        const formKr = rule.type === 'sec_13d'
          ? (formName.includes('13G') ? `13G 대량 보유 공시${isAmend ? '(정정)' : ''}` : `13D 5%+ 지분 공시${isAmend ? '(정정)' : ''}`)
          : `Form 4 내부자 거래 공시${isAmend ? '(정정)' : ''}`;

        results.push({
          id: `sec:${cik}:${acc}`,
          guruId: g.id,
          guruNameKr: g.nameKr,
          guruNameEn: g.nameEn,
          firm: g.firm,
          rawType: rule.type,
          form: formName,
          sourceName: `SEC EDGAR (${formName})`,
          rawTitle: `${g.nameEn} filed SEC ${formName} (${formKr})`,
          rawSummary: `${g.nameKr}(${g.firm})가 ${filingDate} 미국 SEC에 ${formName} 공시를 제출했습니다.`,
          url,
          publishedAt: dt.toISOString(),
          tickers: [],
        });
        count += 1;
      }
    } catch (err) {
      logger.warn?.(`[signals:sec] ${g.id} 실패: ${err.message}`);
    }
  }
  return results;
}

function shortHash(str) {
  return crypto.createHash('sha1').update(String(str || '')).digest('hex').slice(0, 12);
}

/** Track B: Bing News RSS 우선 수집(클라우드 IP 안정) → 실패/빈 결과 시 Google News RSS fallback */
export async function fetchGuruNewsSignals(
  gurus = SIGNAL_GURUS,
  { fetchImpl = globalThis.fetch, maxAgeDays = 14, perGuruLimit = 3, delayMs = 150, now = new Date(), logger = console } = {},
) {
  const cutoffMs = now.getTime() - maxAgeDays * 86400 * 1000;
  const seenTitles = new Set();
  const seenLinks = new Set();
  const results = [];
  const headers = { 'User-Agent': 'Mozilla/5.0 (compatible; 13FArcadeBot/1.0; +https://13farcade.com)' };

  const fetchOneRss = async (url, parser, label) => {
    try {
      const res = await fetchImpl(url, {
        headers,
        signal: AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined,
      });
      if (!res || !res.ok) {
        logger.warn?.(`[signals:rss] ${label} HTTP ${res?.status ?? 'ERR'}`);
        return [];
      }
      const xml = await res.text();
      return parser(xml);
    } catch (err) {
      logger.warn?.(`[signals:rss] ${label} 실패: ${err.message}`);
      return [];
    }
  };

  for (let gi = 0; gi < gurus.length; gi += 1) {
    const g = gurus[gi];
    if (gi > 0 && delayMs > 0) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
    const q = `(${g.query}) (stock OR portfolio OR bet OR short OR interview OR CNBC)`;
    const bingUrl = `https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss&mkt=en-US`;
    let parsed = await fetchOneRss(bingUrl, parseBingNewsRss, `${g.id}:bing`);

    if (!parsed.length) {
      const gq = `(${g.query}) (stock OR portfolio OR bet OR short OR stake OR interview OR CNBC OR tweet OR X OR letter OR memo)`;
      const googleUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(gq)}&hl=en-US&gl=US&ceid=US:en`;
      parsed = await fetchOneRss(googleUrl, parseGoogleNewsRss, `${g.id}:google`);
    }

    let count = 0;
    for (const it of parsed) {
      if (count >= perGuruLimit) break;
      if (!it.publishedAt) continue;
      const ts = Date.parse(it.publishedAt);
      if (Number.isNaN(ts) || ts < cutoffMs) continue;
      const normTitle = it.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      if (!normTitle || seenTitles.has(normTitle) || seenLinks.has(it.link)) continue;
      seenTitles.add(normTitle);
      seenLinks.add(it.link);

      const snippet = it.description || '';
      results.push({
        id: `news:${g.id}:${shortHash(it.title + '|' + it.publishedAt.slice(0, 10))}`,
        guruId: g.id,
        guruNameKr: g.nameKr,
        guruNameEn: g.nameEn,
        firm: g.firm,
        rawType: inferNewsType(`${it.title} ${snippet}`, it.sourceName),
        sourceName: it.sourceName,
        rawTitle: it.title,
        rawSummary: snippet,
        url: it.link,
        publishedAt: it.publishedAt,
        tickers: extractTickersFromText(`${it.title} ${snippet}`),
      });
      count += 1;
    }
  }
  return results;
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

function clipText(str, maxLen) {
  const s = String(str || '').replace(/\s+/g, ' ').trim();
  if (s.length <= maxLen) return s;
  return `${s.slice(0, maxLen - 1).trim()}…`;
}

/** Gemini 키 미설정·실패 시 규칙 기반 한국어 fallback */
export function buildFallbackSignal(raw) {
  const isSec = raw.rawType === 'sec_13d' || raw.rawType === 'sec_form4';
  const form = raw.form || '';
  const type = SIGNAL_TYPES.includes(raw.rawType) ? raw.rawType : inferNewsType(raw.rawTitle, raw.sourceName);
  const tickers = Array.isArray(raw.tickers) && raw.tickers.length
    ? raw.tickers.filter(isValidSignalTicker).slice(0, 4)
    : extractTickersFromText(raw.rawTitle);

  if (isSec) {
    const is13g = form.toUpperCase().includes('13G');
    const isAmend = form.toUpperCase().endsWith('/A');
    const dateStr = String(raw.publishedAt || '').slice(0, 10);
    const kindKr = type === 'sec_13d'
      ? (is13g ? `13G 대량 보유${isAmend ? ' 정정' : ''}` : `13D 5%+ 지분${isAmend ? ' 정정' : ''}`)
      : `Form 4 내부자 거래${isAmend ? ' 정정' : ''}`;
    return {
      id: raw.id,
      guruId: raw.guruId,
      guruNameKr: raw.guruNameKr,
      type,
      stance: 'neutral',
      titleKr: clipText(`${raw.guruNameKr} · SEC ${kindKr} 공시`, 45),
      summaryKr: clipText(`${raw.guruNameKr}(${raw.firm})가 ${dateStr} SEC EDGAR에 ${form} 공시를 제출했습니다. 원문에서 대상 종목과 지분 변동을 확인하세요.`, 140),
      tickers,
      sourceName: raw.sourceName,
      url: raw.url,
      publishedAt: raw.publishedAt,
      aiSummarized: false,
    };
  }

  const stance = inferStance(raw.rawTitle);
  const typeLabel = type === 'x_post' ? 'X 발언' : type === 'interview' ? '방송·인터뷰' : type === 'letter' ? '서한·메모' : '시장 소식';
  return {
    id: raw.id,
    guruId: raw.guruId,
    guruNameKr: raw.guruNameKr,
    type,
    stance,
    titleKr: clipText(`${raw.guruNameKr} ${typeLabel} · ${raw.rawTitle}`, 45),
    summaryKr: clipText(`${raw.sourceName} 보도: ${raw.rawTitle}. 원문 기사에서 상세 발언과 맥락을 확인할 수 있습니다.`, 140),
    tickers,
    sourceName: raw.sourceName,
    url: raw.url,
    publishedAt: raw.publishedAt,
    aiSummarized: false,
  };
}

function buildGeminiPrompt(batch) {
  const payload = batch.map((it, idx) => ({
    idx,
    guru: `${it.guruNameKr} (${it.guruNameEn}, ${it.firm})`,
    rawType: it.rawType,
    source: it.sourceName,
    date: String(it.publishedAt || '').slice(0, 10),
    title: it.rawTitle,
    ...(it.rawSummary ? { snippet: clipText(it.rawSummary, 220) } : {}),
    hintTickers: it.tickers || [],
  }));
  return [
    'You are a Korean financial editor for 13F ARCADE.',
    'Analyze each item about a famous Wall Street investor and output a strict JSON array.',
    'Rules:',
    '- Return JSON array only, same indices `idx` as input.',
    '- `relevant`: true ONLY if genuinely about stock positions, short bets, portfolio moves, macro market outlook, shareholder letters/memos, SEC 13D/13G/Form 4 filings, or investing interviews/X posts. Set false for unrelated politics, celebrity gossip, sports, or generic clickbait listicles.',
    '- `titleKr`: concise original Korean headline (<= 42 chars). Do NOT copy English sentences verbatim.',
    '- `summaryKr`: 1-2 factual original Korean sentences (<= 130 chars). Neutral tone, NO investment advice, NO fabricated numbers not present in the input.',
    '- `tickers`: up to 4 uppercase US stock tickers explicitly mentioned or clearly implied (e.g. ["NVDA","TSLA"]). Return [] if none.',
    '- `stance`: "bullish" | "bearish" | "neutral".',
    '- `type`: "sec_13d" | "sec_form4" | "x_post" | "interview" | "letter" | "news". (Preserve sec_13d / sec_form4 for SEC filings.)',
    'Schema: [{"idx":0,"relevant":true,"titleKr":"...","summaryKr":"...","tickers":["NVDA"],"stance":"bullish","type":"interview"}]',
    `Items:\n${JSON.stringify(payload)}`,
  ].join('\n');
}

function parseGeminiJsonArray(text) {
  const raw = String(text || '').trim();
  const fenced = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const parsed = JSON.parse(fenced);
  return Array.isArray(parsed) ? parsed : [];
}

/** Track C: Gemini AI 배치 정제 및 한국어 요약 (실패 시 fallback) */
export async function summarizeSignalsWithGemini(
  rawItems,
  {
    apiKey = '',
    fetchImpl = globalThis.fetch,
    model = 'gemini-2.5-flash',
    fallbackModel = 'gemini-2.0-flash',
    batchSize = 12,
    logger = console,
  } = {},
) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) return [];
  const key = String(apiKey || '').trim();
  if (!key) return rawItems.map(buildFallbackSignal);

  const out = [];
  const modelsToTry = model === fallbackModel ? [model] : [model, fallbackModel];

  for (let start = 0; start < rawItems.length; start += batchSize) {
    const batch = rawItems.slice(start, start + batchSize);
    const prompt = buildGeminiPrompt(batch);
    let parsed = null;

    for (const mdl of modelsToTry) {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(mdl)}:generateContent?key=${encodeURIComponent(key)}`;
        const res = await fetchImpl(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
          }),
          signal: AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined,
        });
        if (!res.ok) {
          logger.warn?.(`[signals:gemini] ${mdl} HTTP ${res.status}`);
          if (res.status === 404 || res.status === 400) continue;
          break;
        }
        const json = await res.json();
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        parsed = parseGeminiJsonArray(text);
        break;
      } catch (err) {
        logger.warn?.(`[signals:gemini] ${mdl} 실패: ${err.message}`);
      }
    }

    if (!parsed) {
      out.push(...batch.map(buildFallbackSignal));
      continue;
    }

    const byIdx = new Map();
    for (const row of parsed) {
      if (row && typeof row.idx === 'number') byIdx.set(row.idx, row);
    }

    for (let i = 0; i < batch.length; i += 1) {
      const raw = batch[i];
      const ai = byIdx.get(i);
      if (!ai) {
        out.push(buildFallbackSignal(raw));
        continue;
      }
      if (ai.relevant === false && raw.rawType !== 'sec_13d' && raw.rawType !== 'sec_form4') {
        continue;
      }
      const isSec = raw.rawType === 'sec_13d' || raw.rawType === 'sec_form4';
      const tickers = [
        ...(Array.isArray(ai.tickers) ? ai.tickers : []),
        ...(Array.isArray(raw.tickers) ? raw.tickers : []),
      ]
        .map(normalizeTicker)
        .filter((t, idx, arr) => isValidSignalTicker(t) && arr.indexOf(t) === idx)
        .slice(0, 4);

      const type = isSec
        ? raw.rawType
        : SIGNAL_TYPES.includes(ai.type)
          ? ai.type
          : raw.rawType;
      const stance = SIGNAL_STANCES.includes(ai.stance) ? ai.stance : 'neutral';
      const titleKr = clipText(ai.titleKr || buildFallbackSignal(raw).titleKr, 48);
      const summaryKr = clipText(ai.summaryKr || buildFallbackSignal(raw).summaryKr, 150);

      out.push({
        id: raw.id,
        guruId: raw.guruId,
        guruNameKr: raw.guruNameKr,
        type,
        stance,
        titleKr,
        summaryKr,
        tickers,
        sourceName: raw.sourceName,
        url: raw.url,
        publishedAt: raw.publishedAt,
        aiSummarized: true,
      });
    }
  }
  return out;
}

/** 기존 시그널과 신규 시그널 병합 (중복 제거 · 기간 만료 정리 · 최신순 정렬) */
export function mergeSignals(existingSignals = [], incomingSignals = [], { maxAgeDays = 60, maxItems = 60, now = new Date() } = {}) {
  const cutoffMs = now.getTime() - maxAgeDays * 86400 * 1000;
  const map = new Map();

  for (const it of existingSignals || []) {
    if (!it || !it.id) continue;
    map.set(it.id, it);
  }
  for (const it of incomingSignals || []) {
    if (!it || !it.id) continue;
    const prev = map.get(it.id);
    if (prev && prev.aiSummarized && !it.aiSummarized) continue;
    map.set(it.id, it);
  }

  return Array.from(map.values())
    .filter((it) => {
      const ts = Date.parse(it.publishedAt || '');
      return !Number.isNaN(ts) && ts >= cutoffMs;
    })
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .slice(0, maxItems);
}

/** 전체 오케스트레이터: Track A(SEC) + Track B(RSS) + Track C(Gemini) + 병합 */
export async function syncSignals({
  existingData = null,
  gurus = SIGNAL_GURUS,
  apiKey = '',
  secUserAgent = DEFAULT_SEC_UA,
  fetchImpl = globalThis.fetch,
  delayMs = 150,
  now = new Date(),
  logger = console,
} = {}) {
  const hasApiKey = Boolean(String(apiKey || '').trim());
  const existing = Array.isArray(existingData?.signals) ? existingData.signals : [];
  const existingAiIds = new Set(existing.filter((s) => s && s.aiSummarized).map((s) => s.id));
  const guruById = new Map(gurus.map((g) => [g.id, g]));

  const secClient = createSecClient({ fetchImpl, userAgent: secUserAgent, logger });
  const [secRaw, newsRaw] = await Promise.all([
    fetchSecRealTimeSignals(gurus, { secClient, maxAgeDays: 45, perGuruLimit: 2, now, logger }),
    fetchGuruNewsSignals(gurus, { fetchImpl, maxAgeDays: 14, perGuruLimit: 2, delayMs, now, logger }),
  ]);

  const combinedRaw = [...secRaw, ...newsRaw];
  const combinedIds = new Set(combinedRaw.map((r) => r.id));

  // 이미 AI 요약된 id 는 재호출 생략 (Gemini 할당량 절약)
  const needsProcess = combinedRaw.filter((r) => !existingAiIds.has(r.id));

  // API 키가 있을 때는 기존 aiSummarized=false 항목도 백필 큐에 넣어 AI 요약/노이즈 필터 적용
  if (hasApiKey) {
    for (const s of existing) {
      if (!s || !s.id || s.aiSummarized || combinedIds.has(s.id)) continue;
      const g = guruById.get(s.guruId) || SEC_BY_ID.get(s.guruId);
      needsProcess.push({
        id: s.id,
        guruId: s.guruId,
        guruNameKr: s.guruNameKr || g?.nameKr || s.guruId,
        guruNameEn: g?.nameEn || s.guruId,
        firm: g?.firm || '',
        rawType: s.type || 'news',
        sourceName: s.sourceName || 'News',
        rawTitle: s.titleKr || '',
        rawSummary: s.summaryKr || '',
        url: s.url || '',
        publishedAt: s.publishedAt || now.toISOString(),
        tickers: Array.isArray(s.tickers) ? s.tickers : [],
      });
    }
  }

  const processed = await summarizeSignalsWithGemini(needsProcess, {
    apiKey,
    fetchImpl,
    logger,
  });

  // API 키가 있을 때는 백필에서 relevant:false 로 탈락한 기존 non-AI 항목이 남지 않도록 AI 완료분만 유지
  const baseExisting = hasApiKey ? existing.filter((s) => s && s.aiSummarized) : existing;
  const merged = mergeSignals(baseExisting, processed, { maxAgeDays: 60, maxItems: 60, now });
  const aiCount = merged.filter((s) => s.aiSummarized).length;

  return {
    version: 1,
    updatedAt: now.toISOString(),
    stats: {
      secFetched: secRaw.length,
      newsFetched: newsRaw.length,
      processed: processed.length,
      total: merged.length,
      aiSummarized: aiCount,
    },
    signals: merged,
  };
}
