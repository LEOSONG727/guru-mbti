// ─────────────────────────────────────────────────────────────
// v18.2 LIVE SIGNAL 종목 태그 · 요약 검증 (순수 함수 — 브라우저·빌드·수집 스크립트 공용)
//
// v18 은 종목 별칭을 소문자 부분 문자열로 찾아서 엉뚱한 종목이 붙었다.
//   "Klarman" → KLA(KLAC), "Fisher" → FIS, "devaluation" → ATI, "아이디어" → 디어(DE)
// 여기서는 단어 경계를 지키고, AI 가 붙인 티커도 기사·요약 안에 근거가 있을 때만 남긴다.
// ─────────────────────────────────────────────────────────────
import { KOREAN_STOCK_META, normalizeTicker } from '../data/koreanStockMeta.js';

const VALID_TICKER_RE = /^[A-Z]{1,5}(?:\.[A-Z])?$/;
const HANGUL_RE = /[가-힣]/;
const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** 영문 기사에서 흔한 회사 이름 → 티커 (단어 경계) */
export const ENGLISH_NAME_TO_TICKER = [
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
  [/\bAMD\b|\badvanced micro devices\b/i, 'AMD'],
  [/\bintel\b/i, 'INTC'],
  [/\balibaba\b/i, 'BABA'],
  [/\bcoinbase\b/i, 'COIN'],
  [/\bmicron\b/i, 'MU'],
  [/\bwestern digital\b/i, 'WDC'],
  [/\bsandisk\b/i, 'SNDK'],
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
  [/\beli\s*lilly\b/i, 'LLY'],
  [/\bunitedhealth\b/i, 'UNH'],
  [/\bhoward hughes\b/i, 'HHH'],
  [/\bdeere\b/i, 'DE'],
  [/\bcoreweave\b/i, 'CRWV'],
  [/\bjoby aviation\b/i, 'JOBY'],
  [/\bpalo alto networks\b/i, 'PANW'],
  [/\bcrowdstrike\b/i, 'CRWD'],
  [/\bspacex\b/i, 'SPCX'],
  [/\bsk hynix\b/i, 'SKHY'],
];

/** 한국어 기사·AI 요약에 자주 나오는데 종목 사전에 없는 이름 */
const EXTRA_KOREAN_NAMES = [
  ['패니매', 'FNMA'],
  ['프레디맥', 'FMCC'],
  ['코어위브', 'CRWV'],
  ['조비 에비에이션', 'JOBY'],
  ['조비 아비에이션', 'JOBY'],
  ['팔로알토 네트웍스', 'PANW'],
  ['크라우드스트라이크', 'CRWD'],
];

/**
 * 이름 하나를 찾는 정규식.
 * - 한글: 앞 글자가 한글·영숫자가 아닐 때만 (예: "아이디어"의 "디어"는 안 잡힘), 띄어쓰기는 있어도 없어도 됨
 * - 영문: 앞뒤가 영숫자가 아닐 때만. 전부 대문자인 약어(FIS, KLA, ATI)는 대소문자까지 같아야 함
 * - 두 글자 이하 영문 약어(MS, HP, BP, 3M 등)는 기사 본문에서 오인이 많아 쓰지 않는다
 */
function termRegex(term) {
  const t = String(term || '').trim();
  if (!t) return null;
  if (HANGUL_RE.test(t)) {
    const body = t
      .replace(/\s+/g, '')
      .split('')
      .map(escapeRe)
      .join('\\s*');
    return new RegExp(`(?<![가-힣A-Za-z0-9])${body}`);
  }
  if (t.length <= 2) return null;
  const isAcronym = t === t.toUpperCase();
  return new RegExp(`(?<![A-Za-z0-9])${escapeRe(t)}(?![A-Za-z0-9])`, isAcronym ? '' : 'i');
}

const NAME_MATCHERS = (() => {
  const out = [];
  const push = (ticker, term) => {
    const re = termRegex(term);
    if (re) out.push({ ticker, term: String(term).trim(), re });
  };
  for (const meta of Object.values(KOREAN_STOCK_META)) {
    for (const term of [meta.nameKr, ...(meta.aliases || [])]) {
      if (typeof term === 'string' && term.trim().length >= 2) push(meta.ticker, term);
    }
  }
  for (const [term, ticker] of EXTRA_KOREAN_NAMES) push(ticker, term);
  // 긴 이름 먼저 (예: "S&P500 ETF (SPDR)" > "SPDR")
  out.sort((a, b) => b.term.length - a.term.length);
  return out;
})();

export function isPlausibleTicker(t) {
  return VALID_TICKER_RE.test(String(t || ''));
}

/** 텍스트에서 근거가 분명한 미국 주식 티커만 찾는다 ($NVDA, (NYSE: OXY), 회사 이름) */
export function findTickersInText(text, { max = 4, isValid = isPlausibleTicker } = {}) {
  const src = String(text || '');
  const found = [];
  if (!src) return found;
  const add = (tk) => {
    const norm = normalizeTicker(tk);
    if (!isValid(norm) || found.includes(norm)) return;
    found.push(norm);
  };
  for (const m of src.matchAll(/\$([A-Z]{1,5}(?:\.[A-Z])?)\b/g)) add(m[1]);
  for (const m of src.matchAll(/\b(?:NASDAQ|NYSE|AMEX|NYSEARCA)\s*:\s*([A-Z]{1,5}(?:[.-][A-Z])?)\b/gi)) add(m[1].toUpperCase());
  for (const [re, tk] of ENGLISH_NAME_TO_TICKER) if (re.test(src)) add(tk);
  for (const { re, ticker } of NAME_MATCHERS) if (re.test(src)) add(ticker);
  return found.slice(0, max);
}

/** 이 티커가 주어진 글들 안에 실제로 언급됐는가 (AI 가 붙인 티커 검증용) */
export function tickerHasEvidence(ticker, texts = []) {
  const t = normalizeTicker(ticker);
  if (!isPlausibleTicker(t)) return false;
  const joined = (Array.isArray(texts) ? texts : [texts]).filter(Boolean).join(' \n ');
  if (!joined) return false;
  const lit = escapeRe(t);
  if (new RegExp(`\\$${lit}(?![A-Za-z0-9])`).test(joined)) return true;
  if (new RegExp(`\\(\\s*(?:(?:NASDAQ|NYSE|AMEX|NYSEARCA)\\s*:\\s*)?${lit}\\s*\\)`).test(joined)) return true;
  if (t.length >= 3 && new RegExp(`(?<![A-Za-z0-9])${lit}(?![A-Za-z0-9])`).test(joined)) return true;
  return findTickersInText(joined, { max: 50 }).includes(t);
}

// "5달러 규모 포트폴리오"처럼 단위(억·조)가 빠진 펀드 규모: AI 가 billion 을 옮기다 빠뜨린 숫자
const BARE_SIZE_RE = /(?<![\d.,억조만천])\d{1,3}(?:\.\d+)?\s*달러\s*(?:규모|짜리)(?:의)?\s*/g;

/** 요약에 믿기 어려운 금액(단위 빠진 규모)이 있는가 */
export function hasImplausibleAmount(text) {
  BARE_SIZE_RE.lastIndex = 0;
  return BARE_SIZE_RE.test(String(text || ''));
}

/** 단위가 빠진 규모 표현만 지운다 ("5달러 규모 포트폴리오의" → "포트폴리오의") */
export function stripImplausibleAmount(text) {
  return String(text || '')
    .replace(BARE_SIZE_RE, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** v34: AI 요약이 자주 틀리는 이름 → 사이트에서 쓰는 이름 (뜻이 하나뿐인 것만) */
const NAME_FIXES = [
  [/팰런티어|팰런티르|팔란티르/g, '팔란티어'],
  [/써드\s?포인트/g, '서드포인트'],
  [/코투 마이닝이(?=\s)/g, '코투 매니지먼트가'],
  [/코투 마이닝은(?=\s)/g, '코투 매니지먼트는'],
  [/코투 마이닝/g, '코투 매니지먼트'],
  [/대만반도체/g, 'TSMC'], // 붙여 쓴 것만: '대만 반도체 업계'는 회사 이름이 아니다
  [/가스 스테이션 체인/g, '주유소 체인'],
];

export function fixNames(text) {
  if (typeof text !== 'string') return text;
  return NAME_FIXES.reduce((s, [re, to]) => s.replace(re, to), text);
}

/**
 * 저장된 시그널 한 건을 화면에 내기 전에 정리한다.
 * - 티커: 제목·요약(·원문 제목)에 근거가 있는 것만 남기고, 하나도 없으면 한국어 제목·요약에서 다시 찾는다
 * - 요약: 단위가 빠진 금액을 지운다
 */
export function sanitizeSignal(sig, { extraTexts = [], max = 4 } = {}) {
  if (!sig || typeof sig !== 'object') return sig;
  const titleFixed = fixNames(sig.titleKr);
  const summaryFixed = fixNames(hasImplausibleAmount(sig.summaryKr) ? stripImplausibleAmount(sig.summaryKr) : sig.summaryKr);
  // 수집 때 원문으로 이미 확인한 티커(v18.2 이후)는 그대로 둔다
  if (sig.tickersVerified) return summaryFixed === sig.summaryKr && titleFixed === sig.titleKr ? sig : { ...sig, titleKr: titleFixed, summaryKr: summaryFixed };
  const texts = [sig.titleKr, sig.summaryKr, sig.issuerName, ...extraTexts].filter(Boolean);
  const given = Array.isArray(sig.tickers) ? sig.tickers.map(normalizeTicker).filter(isPlausibleTicker) : [];
  const kept = given.filter((t, i, arr) => arr.indexOf(t) === i && tickerHasEvidence(t, texts));
  // 한국어 제목·요약에 이름이 나온 종목도 더한다. 단, 구루 자신의 회사(버핏 → 버크셔)는 이름이 나와도 종목 신호가 아니다
  const own = new Set(OWN_FIRM_TICKERS[sig.guruId] || []);
  const found = findTickersInText([sig.titleKr, sig.summaryKr, sig.issuerName].filter(Boolean).join(' '), { max: 10 }).filter(
    (t) => !own.has(t) || normalizeTicker(sig.issuerTicker) === t,
  );
  let tickers = [...kept, ...found].filter((t, i, arr) => arr.indexOf(t) === i);
  if (tickers.includes('BRK.B')) tickers = tickers.filter((t) => t !== 'BRK.A');
  if (tickers.includes('GOOGL')) tickers = tickers.filter((t) => t !== 'GOOG');
  return { ...sig, tickers: tickers.slice(0, max), titleKr: titleFixed, summaryKr: summaryFixed };
}

/** 구루가 이끄는 상장사 (이름이 기사에 나와도 '그 종목을 사고판' 신호가 아님) */
export const OWN_FIRM_TICKERS = {
  'warren-buffett': ['BRK.A', 'BRK.B'],
  'carl-icahn': ['IEP'],
  'tom-gayner': ['MKL'],
  'prem-watsa': ['FFH'],
  'bill-ackman': ['PSH'],
  'howard-marks': ['BAM', 'BN'],
};
