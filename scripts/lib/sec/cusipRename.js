// ─────────────────────────────────────────────────────────────
// CUSIP 변경(회사 재편·지주사 전환·ADR→보통주 직상장 등) 보정 — 순수 함수
//
// 같은 종목이 분기 사이에 CUSIP 만 바뀌면(예: 엑슨모빌 30231G102 → 30233Q108)
// CUSIP 기준 비교에서는 옛 CUSIP 은 '전량 매도', 새 CUSIP 은 '신규 매수'로 잡힌다.
//
// 1단계 (티커): 티커가 같고(같은 positionType) 같은 분기에 함께 나온 적이 없는 CUSIP 들은
//   한 종목의 이름 변경으로 보고 하나로 묶는다.
// 2단계 (발행사명): 한쪽 CUSIP 의 티커를 OpenFIGI 가 못 찾은 경우(예: 테바 ADR 881624209 →
//   보통주 직상장 M8769Q102, 갈렉토→다모라 36322Q206 → G2646Y104) 13F 의 발행사명이 같고
//   주식 종류(보통주/우선주, 클래스)가 같으면 묶는다. 둘 다 티커가 확인됐는데 서로 다르면
//   (ETF 운용사의 다른 펀드, 클래스 A/C 등) 별개 증권이므로 묶지 않는다.
//
// 같은 분기에 둘 다 있으면 서로 다른 증권일 수 있으므로 어느 단계에서도 건드리지 않는다.
// 보통주와 우선주(예: 브루커 보통주 116794108 ↔ 6.375% 우선주 116794207)는 실제로 다른
// 증권이라 묶지 않는다. 대신 화면에 '(우선주)' 로 구분해 보여 준다 (preferredLabel).
// ─────────────────────────────────────────────────────────────

const PREFERRED_RE = /\b(PFD|PREF|PREFD|PREFERRED|PRF)\b/;
// 워런트·권리·유닛·채권·펀드 등은 발행사명만으로 묶지 않는다
const NON_EQUITY_TITLE_RE =
  /\b(WT|WTS|WARRANT|WARRANTS|RIGHT|RIGHTS|RTS|UNIT|UNITS|NOTE|NOTES|BOND|DEB|DEBT|ETF|ETN|FUND|FD|TRUST|TR|INDEX|IDX)\b|\*W\b|W EXP|EXP\s*\d/;
const FUND_NAME_RE = /\b(ETF|ETFS|FUND|FUNDS|TRUST|ISHARES|SPDR|PROSHARES|DIREXION|VANECK|INVESCO|WISDOMTREE|GLOBAL X|SELECT SECTOR|EXCHANGE TRADED|INDEX)\b/;
const NAME_SUFFIX_TOKENS = new Set([
  'INC', 'INCORPORATED', 'CORP', 'CORPORATION', 'CO', 'COMPANY', 'LTD', 'LIMITED', 'PLC', 'NV', 'SA', 'AG', 'SE', 'LP', 'LLC',
  'THE', 'NEW', 'ADR', 'ADS', 'SPONSORED', 'SPON', 'ORD', 'SHS',
]);
const NAME_ALIASES = { INDS: 'INDUSTRIES', INTL: 'INTERNATIONAL', PHARMACEUTICALS: 'PHARMACEUTICAL' };

/** 13F 발행사명 → 비교용 키. 'TEVA PHARMACEUTICAL INDS LTD' 와 'Teva Pharmaceutical Industries' 가 같아진다 */
export function normalizeIssuerName(name) {
  return String(name || '')
    .toUpperCase()
    .replace(/&/g, ' AND ')
    .replace(/[^A-Z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => NAME_ALIASES[t] || t)
    .filter((t) => !NAME_SUFFIX_TOKENS.has(t))
    .join(' ');
}

/** titleOfClass 가 우선주인가 ('6.375 PREF SER A', 'PFD CONV', 'DEP SHS PFD') */
export const isPreferredTitle = (title) => PREFERRED_RE.test(String(title || '').toUpperCase());

/** 종목명 뒤에 붙이는 구분 표시. 우선주면 ' (우선주)', 아니면 '' */
export const preferredLabel = (title) => (isPreferredTitle(title) ? ' (우선주)' : '');

/** 주식 종류: 'PREF[:시리즈]' / 'COMMON[:클래스]' / null(워런트·펀드 등은 이름으로 묶지 않음) */
export function shareClassOf(title, name) {
  const t = String(title || '').toUpperCase();
  if (FUND_NAME_RE.test(String(name || '').toUpperCase())) return null;
  if (isPreferredTitle(t)) {
    const ser = t.match(/\bSER(?:IES)?\s*([A-Z])\b/);
    return `PREF${ser ? `:${ser[1]}` : ''}`;
  }
  if (NON_EQUITY_TITLE_RE.test(t)) return null;
  const cls = t.match(/\b(?:CL|CLASS|SER|SERIES)\s*([A-Z])\b/);
  return `COMMON${cls ? `:${cls[1]}` : ''}`;
}

/** 발행 번호(7~8번째 자리)가 숫자인 CUSIP = 주식. 문자가 섞이면 채권 등 부채 증권 */
export const isEquityCusip = (cusip) => /^[0-9A-Z]{6}[0-9]{2}[0-9A-Z]$/.test(String(cusip || ''));

const minPeriod = (periods) => Math.min(...periods);

function hasOverlap(byCusip) {
  const seen = new Set();
  for (const periods of byCusip.values()) {
    for (const i of periods) {
      if (seen.has(i)) return true;
      seen.add(i);
    }
  }
  return false;
}

/** groupKeyOf(position) 로 묶은 그룹: Map<groupKey, Map<cusip, Set<periodIndex>>> */
function groupBy(loaded, groupKeyOf) {
  const groups = new Map();
  loaded.forEach((l, idx) => {
    for (const p of l.positions || []) {
      const gk = groupKeyOf(p);
      if (!gk) continue;
      if (!groups.has(gk)) groups.set(gk, new Map());
      const byCusip = groups.get(gk);
      if (!byCusip.has(p.cusip)) byCusip.set(p.cusip, new Set());
      byCusip.get(p.cusip).add(idx);
    }
  });
  return groups;
}

/** 1단계: 같은 티커 */
function renamesByTicker(loaded, tickerOf) {
  const groups = groupBy(loaded, (p) => {
    const ticker = tickerOf(p.cusip);
    return ticker ? `${ticker}|${p.positionType}` : null;
  });
  const renames = new Map();
  for (const byCusip of groups.values()) {
    if (byCusip.size < 2 || hasOverlap(byCusip)) continue;
    // 가장 최근 분기(인덱스가 가장 작은)에 나온 CUSIP 을 대표로
    const canonical = [...byCusip.entries()].sort((a, b) => minPeriod(a[1]) - minPeriod(b[1]))[0][0];
    for (const cusip of byCusip.keys()) if (cusip !== canonical) renames.set(cusip, canonical);
  }
  return renames;
}

/** 2단계: 티커 미확인 CUSIP 을 같은 발행사·같은 주식 종류의 CUSIP 과 묶는다 */
function renamesByIssuer(loaded, tickerOf) {
  // CUSIP 마다 가장 최근 공시의 발행사명·주식 종류 하나만 쓴다 (한 CUSIP 은 한 그룹에만)
  const identity = new Map();
  for (const l of loaded) {
    for (const p of l.positions || []) {
      const ik = `${p.cusip}|${p.positionType}`;
      if (identity.has(ik)) continue;
      const name = normalizeIssuerName(p.nameOfIssuer);
      // CUSIP 7~8번째(발행 번호)에 문자가 있으면 채권 등 부채 증권 (예: 블룸에너지 전환사채 093712AH0)
      const cls = isEquityCusip(p.cusip) ? shareClassOf(p.titleOfClass, p.nameOfIssuer) : null;
      identity.set(ik, name && cls ? `${name}|${cls}|${p.positionType}` : null);
    }
  }
  const groups = groupBy(loaded, (p) => identity.get(`${p.cusip}|${p.positionType}`));
  const renames = new Map();
  for (const byCusip of groups.values()) {
    if (byCusip.size < 2 || hasOverlap(byCusip)) continue;
    const cusips = [...byCusip.keys()];
    const tickers = new Set(cusips.map((c) => tickerOf(c)).filter(Boolean));
    if (tickers.size > 1) continue; // 서로 다른 티커 = 별개 증권
    if (cusips.every((c) => tickerOf(c))) continue; // 모두 같은 티커로 확인된 경우는 1단계 몫
    // 대표: 티커가 확인된 CUSIP 중 가장 최근 것, 없으면 가장 최근 것
    const ordered = [...byCusip.entries()].sort((a, b) => minPeriod(a[1]) - minPeriod(b[1])).map(([c]) => c);
    const canonical = ordered.find((c) => tickerOf(c)) || ordered[0];
    for (const cusip of cusips) if (cusip !== canonical) renames.set(cusip, canonical);
  }
  return renames;
}

/**
 * @param loaded    최신→과거 순 [{ period, positions:[{ key, cusip, positionType, nameOfIssuer?, titleOfClass?, ... }] }]
 * @param tickerOf  (cusip) => ticker | null
 * @returns Map<oldCusip, canonicalCusip>  (바꿀 것이 없으면 빈 Map)
 */
export function findCusipRenames(loaded, tickerOf) {
  const byTicker = renamesByTicker(loaded, tickerOf);
  const byIssuer = renamesByIssuer(applyCusipRenames(loaded, byTicker), tickerOf);
  const renames = new Map();
  for (const [from, to] of byTicker) renames.set(from, byIssuer.get(to) || to);
  for (const [from, to] of byIssuer) if (!renames.has(from)) renames.set(from, to);
  return renames;
}

/** loaded 의 포지션 CUSIP·key 를 대표 CUSIP 으로 바꾼 새 배열 (원본은 그대로) */
export function applyCusipRenames(loaded, renames) {
  if (!renames.size) return loaded;
  return loaded.map((l) => ({
    ...l,
    positions: (l.positions || []).map((p) => {
      const to = renames.get(p.cusip);
      return to ? { ...p, cusip: to, key: `${to}|${p.positionType}`, renamedFrom: p.cusip } : p;
    }),
  }));
}

/**
 * 묶은 종목 중 CUSIP 이 바뀐 분기에 주식 병합·분할(리버스 스플릿 등)이 있었으면 이전 분기 주식 수를
 * 새 단위로 환산한다. 그렇지 않으면 1:10 병합이 '90% 축소'로 보인다.
 * 판단: 바로 이웃한 두 분기에서 평가액은 거의 같고(0.6~1.67배) 주당 가격이 정수배(±15%)로 뛰었을 때만.
 * @param loaded applyCusipRenames 결과 (renamedFrom 이 붙은 포지션)
 * @returns { loaded, splits: [{ key, period, factor }] }
 */
export function adjustSplitShares(loaded) {
  const origOf = (p) => p.renamedFrom || p.cusip;
  const byKey = new Map(); // key → [{ idx, pos }] 최신→과거
  loaded.forEach((l, idx) => {
    for (const p of l.positions || []) {
      if (!byKey.has(p.key)) byKey.set(p.key, []);
      byKey.get(p.key).push({ idx, pos: p });
    }
  });
  const scale = new Map(); // `${idx}|${key}` → 곱할 배수
  const splits = [];
  for (const [key, seq] of byKey) {
    if (!seq.some((e) => e.pos.renamedFrom)) continue;
    let cumulative = 1;
    for (let k = 0; k < seq.length; k += 1) {
      const newer = seq[k - 1];
      const older = seq[k];
      if (newer && older.idx === newer.idx + 1 && origOf(older.pos) !== origOf(newer.pos)) {
        const factor = splitFactor(newer.pos, older.pos);
        if (factor !== 1) {
          cumulative *= factor;
          splits.push({ key, period: loaded[newer.idx].period, factor });
        }
      }
      if (cumulative !== 1) scale.set(`${older.idx}|${key}`, cumulative);
    }
  }
  if (!scale.size) return { loaded, splits };
  const adjusted = loaded.map((l, idx) => ({
    ...l,
    positions: (l.positions || []).map((p) => {
      const f = scale.get(`${idx}|${p.key}`);
      return f ? { ...p, shares: Math.round(p.shares * f), splitAdjusted: f } : p;
    }),
  }));
  return { loaded: adjusted, splits };
}

/** 새 분기 / 이전 분기 주식 수 배수 (분할·병합이 아니면 1). 예: 1:10 병합 → 0.1 */
export function splitFactor(newer, older) {
  if (!(newer?.shares > 0 && older?.shares > 0 && newer.value > 0 && older.value > 0)) return 1;
  const valueRatio = newer.value / older.value;
  if (valueRatio < 0.6 || valueRatio > 1 / 0.6) return 1;
  const priceRatio = newer.value / newer.shares / (older.value / older.shares);
  if (priceRatio < 1.8 && priceRatio > 1 / 1.8) return 1;
  const snapped = priceRatio >= 1 ? Math.round(priceRatio) : 1 / Math.round(1 / priceRatio);
  if (Math.abs(snapped - priceRatio) / priceRatio > 0.15) return 1;
  return 1 / snapped;
}
