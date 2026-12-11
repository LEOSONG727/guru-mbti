// ─────────────────────────────────────────────────────────────
// 구루 투자성향(MBTI) 분류기 — 단일 진실 공급원
// scripts/classify_gurus.js (Node) 와 프론트엔드(구루 상세 배지)가 같은 코드를 공유한다.
// 순수 함수만 포함 (import.meta.env / DOM / fs 사용 금지)
// ─────────────────────────────────────────────────────────────

// 유명 거장 수동 큐레이션 분류 (계산값보다 우선)
export const SPECIAL_GURU_MAP = {
  'warren-buffett': 'FCVS', 'li-lu': 'FCVS', 'mohnish-pabrai': 'FCVS', 'guy-spier': 'FCVS',
  'chuck-akre': 'FCVS', 'benjamin-graham': 'FCVA', 'walter-schloss': 'FCVA',
  'bill-ackman': 'FCGS', 'terry-smith': 'FCGS', 'christopher-hohn': 'FCGS', 'nelson-peltz': 'FCGS',
  'peter-lynch': 'FCGA', 'joel-greenblatt': 'FTVS', 'david-einhorn': 'FTVA', 'daniel-loeb': 'FTVA',
  'cathie-wood': 'FTGS', 'chase-coleman': 'FTGS', 'philip-fisher': 'FTGA', 'ken-fisher': 'FTGA',
  'howard-marks': 'MCVS', 'prem-watsa': 'MCVS', 'ray-dalio': 'MCVA', 'stanley-druckenmiller': 'MCGS',
  'george-soros': 'MCGA', 'seth-klarman': 'MTVS', 'jeremy-grantham': 'MTVA', 'paul-tudor-jones': 'MTGS',
  'carl-icahn': 'FCGS', 'bill-gates': 'FCGA', 'meryl-witmer': 'FCVS', 'glenn-greenberg': 'FCVS',
  'thomas-russo': 'FCVA', 'john-paulson': 'MCVS', 'stephen-mandel': 'FTGS', 'donald-yacktman': 'FCVA',
  'robert-karr': 'FTGS', 'alex-roepers': 'FCGS', 'mario-gabelli': 'FCVA', 'wallace-weitz': 'FCVA',
  'tom-gayner': 'FCVS', 'paul-singer': 'MCGS', 'jeffrey-ubben': 'FCGS',
  'david-tepper': 'MTGS', 'michael-burry': 'FCVS', 'chamath-palihapitiya': 'FTGS', 'bill-miller': 'FTGA',
};

export const TECH_GROWTH_TICKERS = new Set([
  'AAPL', 'MSFT', 'NVDA', 'GOOGL', 'GOOG', 'AMZN', 'META', 'TSLA', 'NFLX', 'AMD', 'AVGO', 'TSM', 'ASML',
  'QCOM', 'INTC', 'ADBE', 'CRM', 'NOW', 'ORCL', 'PANW', 'MU', 'AMAT', 'LRCX', 'KLAC',
  'PDD', 'MELI', 'SHOP', 'UBER', 'SQ', 'XYZ', 'PYPL', 'SE', 'COIN', 'HOOD', 'SNOW', 'PLTR', 'NET', 'DDOG', 'MDB',
  'CRSP', 'MRNA', 'BNTX', 'ILMN', 'ISRG', 'VRTX', 'AMGN', 'REGN', 'LLY', 'NVO',
  'CSCO', 'TXN', 'INTU', 'ADI', 'SNPS', 'CDNS', 'WDAY',
]);

export const MACRO_ETF_FINANCIAL_TICKERS = new Set([
  'SPY', 'IVV', 'QQQ', 'DIA', 'IWM', 'VOO', 'VEA', 'VWO', 'EEM', 'GLD', 'SLV', 'GDX', 'OIH', 'XLE', 'XLF', 'XLU', 'KRE',
  'OXY', 'CVX', 'XOM', 'COP', 'MPC', 'PSX', 'WMB', 'SLB', 'HAL',
  'BAC', 'JPM', 'WFC', 'C', 'MS', 'GS', 'BRK.B', 'BRK.A', 'CB', 'PGR', 'ALL', 'SCHW', 'AXP', 'V', 'MA',
  'BLK', 'MET', 'PRU', 'AIG', 'COF', 'USB', 'PNC', 'TFC', 'FITB', 'HBAN',
]);

export const INDEX_ETF_TICKERS = new Set(['SPY', 'IVV', 'QQQ', 'VOO', 'IWM', 'XLF', 'XLE']);

// 분류 임계값 (문서화 목적: README / 상세 배지에 노출)
export const THRESHOLDS = {
  focusedMaxHoldings: 22, // 이 미만이면 집중(S)
  focusedTop5: 48,        // 상위5 비중 합이 이 이상이면 집중(S)
  growthRatio: 0.35,      // 테크·성장 비중 ≥ 35% → G
  macroRatio: 0.40,       // 매크로·금융·ETF 비중 ≥ 40% → M
  macroEtfCount: 2,       // 지수 ETF 2개 이상 → M
  trendGrowth: 0.30,
  trendMacro: 0.30,
};

const toNum = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/**
 * 보유 종목으로부터 4축 근거 수치를 계산한다.
 * weight <= 0 인 행(전량 매도 기록)은 제외한다.
 */
export function computeMbtiMetrics(holdings = []) {
  // 옵션(Put/Call)은 명목가치라 성향 계산에서 제외 — 현물만
  const live = holdings.filter((h) => toNum(h.weight) > 0 && (h.positionType || h.position_type || 'STOCK') === 'STOCK');
  const sorted = [...live].sort((a, b) => toNum(b.weight) - toNum(a.weight));
  const holdingsCount = sorted.length;
  const totalWeight = sorted.reduce((s, h) => s + toNum(h.weight), 0) || 1;
  const top5Weight = sorted.slice(0, 5).reduce((s, h) => s + toNum(h.weight), 0);

  let tech = 0;
  let macro = 0;
  let etfCount = 0;
  for (const h of sorted) {
    const t = String(h.ticker || '').toUpperCase();
    const w = toNum(h.weight);
    if (TECH_GROWTH_TICKERS.has(t)) tech += w;
    if (MACRO_ETF_FINANCIAL_TICKERS.has(t)) macro += w;
    if (INDEX_ETF_TICKERS.has(t)) etfCount += 1;
  }
  const techRatio = tech / totalWeight;
  const macroRatio = macro / totalWeight;

  const SA = holdingsCount < THRESHOLDS.focusedMaxHoldings || top5Weight >= THRESHOLDS.focusedTop5 ? 'S' : 'A';
  const GV = techRatio >= THRESHOLDS.growthRatio ? 'G' : 'V';
  const MF = macroRatio >= THRESHOLDS.macroRatio || etfCount >= THRESHOLDS.macroEtfCount ? 'M' : 'F';
  const TC =
    (GV === 'G' && techRatio >= THRESHOLDS.trendGrowth) || (MF === 'M' && macroRatio >= THRESHOLDS.trendMacro)
      ? 'T'
      : 'C';

  return {
    holdingsCount,
    top5Weight: round1(top5Weight),
    techRatio: round3(techRatio),
    macroRatio: round3(macroRatio),
    etfCount,
    axes: { MF, TC, GV, SA },
    code: holdingsCount === 0 ? null : `${MF}${TC}${GV}${SA}`,
  };
}

/** 최종 분류: 수동 큐레이션 > 계산값 > 기본값(FCVS) */
export function classifyGuru(guruId, holdings = []) {
  const metrics = computeMbtiMetrics(holdings);
  if (SPECIAL_GURU_MAP[guruId]) {
    return { code: SPECIAL_GURU_MAP[guruId], source: 'manual', metrics };
  }
  if (metrics.code) return { code: metrics.code, source: 'computed', metrics };
  return { code: 'FCVS', source: 'default', metrics };
}

function round1(n) {
  return Math.round(n * 10) / 10;
}
function round3(n) {
  return Math.round(n * 1000) / 1000;
}
