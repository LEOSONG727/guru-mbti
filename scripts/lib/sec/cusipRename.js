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
// CUSIP 이 바뀌면서 주식 병합이 있었던 경우의 주식 수 환산은 splits.js 가 한다.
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

// OpenFIGI 가 옛 CUSIP 에 아직 예전 티커를 주는 경우. 루시드(549498103)는 상장 전 스팩 티커 CCIV 로 나와
// 1:10 병합 뒤의 새 CUSIP(LCID)과 이어지지 않고 '전량 매도 + 신규 매수'로 보였다
// v31: SEC 원문과 한 줄씩 대조하다 더 찾은 것. 같은 회사인데 티커가 달라 '모두 팔고 새로 샀다'로 세고 있었다
//   듀폰 DWDP→DD (2026-06-24 1:3 병합), 토탈에너지스 ADR TTEN→보통주 TTE, 파이퍼 샌들러 PJC→PIPR,
//   인디비어 INDV→SUPN (2026-11-03 수퍼너스와 합병하며 티커 변경), 브룩필드 BAMAA→BN
const OLD_TICKERS = { CCIV: 'LCID', DWDP: 'DD', TTEN: 'TTE', PJC: 'PIPR', INDV: 'SUPN', BAMAA: 'BN' };
export const currentTicker = (ticker) => OLD_TICKERS[ticker] || ticker;

/**
 * v31: OpenFIGI 가 티커를 주지 않는 CUSIP 의 마지막 티커. 대부분 인수·상장폐지된 회사다.
 * 비워 두면 화면에 'G4474Y214' 같은 코드가 이름 자리에 나온다 (넬슨 펠츠의 야누스 헨더슨은 비중이 42% 였다).
 * 발행사명으로 확인한 보통주만 적는다. 우선주·유닛·워런트는 코드를 그대로 두고 이름 뒤에 표시를 붙인다 (securityLabel).
 */
export const LAST_TICKERS = Object.freeze({
  G4474Y214: 'JHG', '82983N108': 'STR', '530307305': 'LBRDK', '87161C501': 'SNV', '03770N101': 'APGE', '25401T603': 'DBRG',
  '71535D106': 'PSNL', '00091G104': 'ACVA', '09073M104': 'TECH', '670703107': 'NUVL', '487836108': 'K', '37890B100': 'GBTG',
  '126349109': 'CSGS', '554489104': 'VRE', '45826H109': 'ITGR', '567908108': 'HZO', G48833118: 'WFRD', '34385P108': 'LAB',
  '59267L107': 'MTSR', G5S37H101: 'MRX', '81761L102': 'SVC', '668074305': 'NWE', '773122106': 'RKLB', '25862V105': 'DV',
  '75120L209': 'RLYB', '53815P108': 'RAMP', G39108108: 'GTES', '11276H106': 'BIPC', '83089J108': 'SKYT', '89269P103': 'COOK',
  '60646V105': 'MCW', '004397105': 'ARAY', '124805102': 'CBZ', '695127100': 'PCRX', '918090101': 'UTZ', '75340L104': 'RPID',
  N3144W105: 'XPRO', '881624209': 'TEVA',
});

/**
 * v31: OpenFIGI 가 다른 나라 거래소의 티커를 준 CUSIP. 신고 단가와 그 티커의 주가가 맞지 않아 드러났다
 * (모니시 파브라이의 29% 종목 발라리스가 VAL 이 아니라 프랑스 백신 회사와 같은 VALN 으로 나왔다).
 * 대부분 미국 상장이 끝났거나 이름을 바꾼 회사다. 미국에서 쓰던(쓰는) 티커를 적는다.
 */
export const US_TICKERS = Object.freeze({
  G9460G101: 'VAL', // 발라리스 (2026-12-01 트랜스오션에 합병)
  '68634K106': 'ORLA', // 올라 마이닝 (OLA 는 토론토)
  '15677J108': 'DAY', // 데이포스
  G05320109: 'SUNB', // 애쉬테드 → 선벨트 렌탈스. 새 CUSIP 과 이어져야 '모두 팔고 새로 샀다'가 되지 않는다
  '62482R107': 'COOP', // 미스터 쿠퍼
  '12740C103': 'CADE', // 케이던스 뱅크
  G13311116: 'SLMT', // 브레라 → 솔메이트
  '586001109': 'SHCO', // 소호하우스
  '138103106': 'CTLP', // 캔털루프
  '71377E105': 'PHLT', // 퍼포먼트
  '23255M303': 'KRSA', // 코르사나
  '04635X102': 'ATXS', // 애스트리아
  '80013R206': 'SAND', // 샌드스톰 골드
  '66987E206': 'NG', // 노바골드
  '516806205': 'VTLE', // 바이털 에너지
  '15872M104': 'CHX', // 챔피언엑스
});

/** CUSIP 의 티커: 확인한 미국 티커 → OpenFIGI → 마지막 티커. 없으면 null */
export const tickerForCusip = (cusip, figiTicker) => currentTicker(US_TICKERS[cusip] || figiTicker || LAST_TICKERS[cusip] || null);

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

/**
 * v31: 이름만 보면 보통주로 오해할 증권의 표시. 알파벳 의무전환 우선주(DEP SHS RP1/20 A)가 '알파벳'으로만 나왔다.
 *   UNIT 은 만기 날짜가 붙은 것(지분 전환 유닛)만 본다. 'UNIT SER 1'(QQQ), 'COM UNIT'(파트너십)은 보통 지분이다
 */
export function securityLabel(title) {
  const t = String(title || '').toUpperCase();
  if (isPreferredTitle(t) || /\bDEP(?:OSITARY)?\b.*\b(?:RP|REP)?\s?1\/\d+/.test(t) || /\bDEP CM SR\b/.test(t)) return ' (우선주)';
  if (/^UNIT (?:0\d|1[0-2])\/\d{2}\/\d{4}/.test(t)) return ' (전환 유닛)';
  if (/\bWARRANTS?\b|\bWTS?\b|\*W\b|\bW EXP\b/.test(t)) return ' (워런트)';
  return '';
}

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
  for (const [gk, byCusip] of groups) {
    if (byCusip.size < 2 || hasOverlap(byCusip)) continue;
    const type = gk.slice(gk.lastIndexOf('|') + 1);
    // 가장 최근 분기(인덱스가 가장 작은)에 나온 CUSIP 을 대표로
    const canonical = [...byCusip.entries()].sort((a, b) => minPeriod(a[1]) - minPeriod(b[1]))[0][0];
    for (const cusip of byCusip.keys()) if (cusip !== canonical) renames.set(`${cusip}|${type}`, `${canonical}|${type}`);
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
  for (const [gk, byCusip] of groups) {
    if (byCusip.size < 2 || hasOverlap(byCusip)) continue;
    const cusips = [...byCusip.keys()];
    const tickers = new Set(cusips.map((c) => tickerOf(c)).filter(Boolean));
    if (tickers.size > 1) continue; // 서로 다른 티커 = 별개 증권
    if (cusips.every((c) => tickerOf(c))) continue; // 모두 같은 티커로 확인된 경우는 1단계 몫
    // 대표: 티커가 확인된 CUSIP 중 가장 최근 것, 없으면 가장 최근 것
    const ordered = [...byCusip.entries()].sort((a, b) => minPeriod(a[1]) - minPeriod(b[1])).map(([c]) => c);
    const canonical = ordered.find((c) => tickerOf(c)) || ordered[0];
    const type = gk.slice(gk.lastIndexOf('|') + 1);
    for (const cusip of cusips) if (cusip !== canonical) renames.set(`${cusip}|${type}`, `${canonical}|${type}`);
  }
  return renames;
}

/**
 * @param loaded    최신→과거 순 [{ period, positions:[{ key, cusip, positionType, nameOfIssuer?, titleOfClass?, ... }] }]
 * @param tickerOf  (cusip) => ticker | null
 * @returns Map<oldKey, canonicalKey>  key = `${cusip}|${positionType}` (바꿀 것이 없으면 빈 Map).
 *   현물과 옵션은 따로 판단한다. 콜옵션만 새 CUSIP 으로 넘어갔는데 현물까지 바꾸면 안 되기 때문
 */
export function findCusipRenames(loaded, tickerOf) {
  const byTicker = renamesByTicker(loaded, tickerOf);
  const byIssuer = renamesByIssuer(applyCusipRenames(loaded, byTicker), tickerOf);
  const renames = new Map();
  for (const [from, to] of byTicker) renames.set(from, byIssuer.get(to) || to);
  for (const [from, to] of byIssuer) if (!renames.has(from)) renames.set(from, to);
  return renames;
}

/**
 * v31: 한 거장에게서 확인된 CUSIP 변경을, 바뀌기 전에 이미 판 다른 거장에게도 적용한다.
 *   그래야 같은 종목이 기관마다 다른 티커·다른 주식 단위(병합 전/후)로 남지 않는다.
 *   새 CUSIP 도 함께 가진 거장은 건드리지 않는다 (서로 다른 증권일 수 있어 findCusipRenames 가 이미 판단했다).
 * @param perGuru  [{ loaded, renames }]
 * @returns Map[] perGuru 와 같은 순서
 */
export function shareRenames(perGuru) {
  const all = new Map();
  const conflict = new Set();
  for (const { renames } of perGuru) {
    for (const [from, to] of renames) {
      if (all.has(from) && all.get(from) !== to) conflict.add(from);
      all.set(from, to);
    }
  }
  // a→b, b→c 처럼 이어지면 끝까지 따라간다
  const resolve = (key) => {
    const seen = new Set([key]);
    let k = key;
    while (all.has(k) && !conflict.has(k) && !seen.has(all.get(k))) {
      k = all.get(k);
      seen.add(k);
    }
    return k;
  };
  return perGuru.map(({ loaded, renames }) => {
    const keys = new Set(loaded.flatMap((l) => (l.positions || []).map((p) => p.key)));
    const out = new Map(renames);
    for (const from of all.keys()) {
      if (out.has(from) || !keys.has(from) || conflict.has(from)) continue;
      const to = resolve(from);
      if (to !== from && !keys.has(to)) out.set(from, to);
    }
    return out;
  });
}

/** loaded 의 포지션 CUSIP·key 를 대표 CUSIP 으로 바꾼 새 배열 (원본은 그대로) */
export function applyCusipRenames(loaded, renames) {
  if (!renames.size) return loaded;
  return loaded.map((l) => ({
    ...l,
    positions: (l.positions || []).map((p) => {
      const to = renames.get(p.key);
      return to ? { ...p, cusip: to.slice(0, to.lastIndexOf('|')), key: to, renamedFrom: p.cusip } : p;
    }),
  }));
}
