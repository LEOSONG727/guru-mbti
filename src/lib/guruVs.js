// ─────────────────────────────────────────────────────────────
// v16 구루 VS 구루 아케이드 대결 (순수 모듈 — DOM · 네트워크 미사용)
// ─────────────────────────────────────────────────────────────
import { isStock, guruPortfolioStats } from './consensus.js';
import { isBuyKind, isSellKind, KIND } from './activity.js';
import { matchKey } from './guruMatch.js';
import { getStockMeta, normalizeTicker, sectorOf } from '../data/koreanStockMeta.js';
import { isUnmappedCusip, josa } from './krFormat.js';
import { round1OrZero as round1 } from './numberFormat.js';

const GURU_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const POPULAR_MATCHUPS = [
  {
    slug: 'warren-buffett-vs-cathie-wood',
    a: 'warren-buffett',
    b: 'cathie-wood',
    title: '가치의 제왕 vs 파괴적 혁신',
    tagline: '오마하의 현인 워런 버핏과 혁신 기술주 대장 캐시 우드의 정반대 포트폴리오 맞대결',
  },
  {
    slug: 'nps-vs-warren-buffett',
    a: 'nps',
    b: 'warren-buffett',
    title: '국민연금 vs 워런 버핏',
    tagline: '대한민국 국민연금의 미국주식 바스켓과 버핏의 초집중 가치 포트폴리오 비교',
  },
  {
    slug: 'michael-burry-vs-stanley-druckenmiller',
    a: 'michael-burry',
    b: 'stanley-druckenmiller',
    title: '빅쇼트 vs 매크로 전설',
    tagline: '역발상 승부사 마이클 버리와 전설의 매크로 트레이더 드러켄밀러의 포지션 대결',
  },
  {
    slug: 'nps-vs-kic',
    a: 'nps',
    b: 'kic',
    title: '한국 대표 연기금·국부펀드 더비',
    tagline: '국민연금(NPS)과 한국투자공사(KIC)의 미국 상장주식 비중 및 매매 비교',
  },
  {
    slug: 'warren-buffett-vs-bill-ackman',
    a: 'warren-buffett',
    b: 'bill-ackman',
    title: '정통 가치 vs 행동주의 스나이퍼',
    tagline: '초장기 보유 워런 버핏과 소수 종목 집중 행동주의 빌 애크먼의 선택',
  },
  {
    slug: 'ray-dalio-vs-howard-marks',
    a: 'ray-dalio',
    b: 'howard-marks',
    title: '올웨더 거장 vs 사이클 대가',
    tagline: '브리지워터 레이 달리오와 오크트리 하워드 막스의 거시·분산 전략 비교',
  },
  {
    slug: 'cathie-wood-vs-michael-burry',
    a: 'cathie-wood',
    b: 'michael-burry',
    title: '혁신 낙관론 vs 역발상 비관론',
    tagline: '미래 성장주 몰빵 캐시 우드와 밸류에이션 경계론자 마이클 버리의 극과 극 대결',
  },
  {
    slug: 'stanley-druckenmiller-vs-philippe-laffont',
    a: 'stanley-druckenmiller',
    b: 'philippe-laffont',
    title: '매크로 황제 vs AI 테크 타이거',
    tagline: '거시 흐름의 드러켄밀러와 코아튜 테크 투자자 필리프 라퐁의 AI 시대 픽 비교',
  },
  {
    slug: 'bill-gates-vs-warren-buffett',
    a: 'bill-gates',
    b: 'warren-buffett',
    title: '절친 재단 vs 버크셔 해서웨이',
    tagline: '오랜 친구 빌 게이츠 재단 신탁과 워런 버핏의 핵심 미국주식 교집합',
  },
  {
    slug: 'chase-coleman-vs-brad-gerstner',
    a: 'chase-coleman',
    b: 'brad-gerstner',
    title: '타이거 글로벌 vs 알티미터',
    tagline: '소프트웨어·클라우드 대표 성장 펀드 체이스 콜먼과 브래드 거스트너의 테크 승부',
  },
  {
    slug: 'warren-buffett-vs-terry-smith',
    a: 'warren-buffett',
    b: 'terry-smith',
    title: '미국 오마하 vs 영국 펀드스미스',
    tagline: '해자 투자 원조 워런 버핏과 "영국의 버핏" 테리 스미스의 퀄리티 종목 대결',
  },
  {
    slug: 'warren-buffett-vs-li-lu',
    a: 'warren-buffett',
    b: 'li-lu',
    title: '버핏 vs 멍거의 후계자 리 루',
    tagline: '버크셔 해서웨이와 찰리 멍거가 믿고 맡긴 히말라야 캐피탈 리 루의 집중 포트폴리오',
  },
  {
    slug: 'david-tepper-vs-bill-ackman',
    a: 'david-tepper',
    b: 'bill-ackman',
    title: '위기 사냥꾼 vs 집중 행동주의',
    tagline: '아팔루사 데이비드 테퍼와 퍼싱스퀘어 빌 애크먼의 과감한 베팅 비교',
  },
  {
    slug: 'george-soros-vs-ray-dalio',
    a: 'george-soros',
    b: 'ray-dalio',
    title: '재귀성 매크로 vs 올웨더 분산',
    tagline: '월가 매크로 투자의 양대 산맥 조지 소로스와 레이 달리오의 현물 포지션 대결',
  },
  {
    slug: 'seth-klarman-vs-howard-marks',
    a: 'seth-klarman',
    b: 'howard-marks',
    title: '안전마진 vs 2차적 사고',
    tagline: '보수적 가치투자의 교과서 세스 클라만과 신용 사이클 대가 하워드 막스 비교',
  },
  {
    slug: 'ken-fisher-vs-nps',
    a: 'ken-fisher',
    b: 'nps',
    title: '글로벌 대형 성장 vs 국민연금',
    tagline: '대형 분산 포트폴리오 피셔 애셋과 국민연금(NPS)의 상위 비중 종목 비교',
  },
  {
    slug: 'citadel-vs-renaissance',
    a: 'citadel',
    b: 'renaissance',
    title: '멀티스트래티지 vs 전설의 퀀트',
    tagline: '켄 그리핀의 시타델과 짐 사이먼스의 르네상스 테크놀로지스 상위 종목 맞대결',
  },
  {
    slug: 'millennium-vs-point72',
    a: 'millennium',
    b: 'point72',
    title: '멀티매니저 헤지펀드 더비',
    tagline: '잉글랜더의 밀레니엄과 스티브 코헨의 포인트72 최신 13F 포지션 비교',
  },
  {
    slug: 'saudi-pif-vs-temasek',
    a: 'saudi-pif',
    b: 'temasek',
    title: '중동 오일머니 vs 싱가포르 국부펀드',
    tagline: '사우디 PIF와 싱가포르 테마섹의 미국 빅테크·성장주 투자 방향성 비교',
  },
  {
    slug: 'baillie-gifford-vs-cathie-wood',
    a: 'baillie-gifford',
    b: 'cathie-wood',
    title: '유럽 장기 성장 vs 미국 혁신 테마',
    tagline: '테슬라·엔비디아 초기 투자자 베일리 기포드와 아크 인베스트 캐시 우드의 성장주 대결',
  },
];

/** 'warren-buffett-vs-cathie-wood' → 'warren-buffett-vs-cathie-wood' */
export function buildVsSlug(idA, idB) {
  const a = String(idA || '').trim().toLowerCase();
  const b = String(idB || '').trim().toLowerCase();
  if (!a || !b) return '';
  return `${a}-vs-${b}`;
}

/**
 * '<idA>-vs-<idB>' 파싱. 구루 ID에 하이픈이 포함되므로 반드시 '-vs-' 구분자로 분리한다.
 * @returns {{ a: string, b: string } | null}
 */
export function parseVsPair(slug) {
  const raw = String(slug || '').trim().toLowerCase();
  if (!raw) return null;
  const parts = raw.split('-vs-');
  if (parts.length !== 2) return null;
  const [a, b] = parts;
  if (!GURU_ID_RE.test(a) || !GURU_ID_RE.test(b)) return null;
  return { a, b };
}

const KIND_PRIORITY = { [KIND.NEW]: 4, [KIND.SELL]: 3, [KIND.ADD]: 2, [KIND.REDUCE]: 1, [KIND.HOLD]: 0 };

function buildHoldingsMap(holdings) {
  const map = new Map();
  for (const h of holdings || []) {
    if (!isStock(h)) continue;
    const rawTicker = normalizeTicker(h.ticker);
    if (!rawTicker || isUnmappedCusip(rawTicker)) continue;
    const key = matchKey(rawTicker);
    const w = Number(h.weight) || 0;
    const kind = h.kind || KIND.HOLD;
    const prev = map.get(key);
    if (!prev) {
      const meta = getStockMeta(rawTicker) || getStockMeta(key);
      map.set(key, {
        key,
        ticker: rawTicker,
        companyName: h.companyName || meta?.nameKr || rawTicker,
        nameKr: meta?.nameKr || null,
        sector: meta?.sector || sectorOf(rawTicker),
        weight: w,
        valueUsd: Number(h.valueUsd) || 0,
        prevValueUsd: Number(h.prevValueUsd) || 0,
        kind,
        pct: h.pct ?? null,
      });
    } else {
      prev.weight += w;
      prev.valueUsd += Number(h.valueUsd) || 0;
      prev.prevValueUsd += Number(h.prevValueUsd) || 0;
      if ((KIND_PRIORITY[kind] ?? 0) > (KIND_PRIORITY[prev.kind] ?? 0)) {
        prev.kind = kind;
        prev.pct = h.pct ?? prev.pct;
      }
      if (rawTicker === key) prev.ticker = rawTicker;
    }
  }
  return map;
}

function summarizeGuruStats(guru, holdings) {
  const pStats = guruPortfolioStats(holdings || []);
  const topSector = pStats.sectorMix[0]?.name || '기타';
  const topSectorWeight = pStats.sectorMix[0]?.value ?? 0;
  return {
    aum: Number(guru?.portfolioValueUsd) || pStats.totalValueUsd || 0,
    holdingsCount: guru?.holdingsCount ?? pStats.count,
    liveCount: pStats.count,
    top5Weight: guru?.top5Weight !== null && guru?.top5Weight !== undefined ? Number(guru.top5Weight) : pStats.top5Weight,
    topSector,
    topSectorWeight,
    buyCount: pStats.buys,
    sellCount: pStats.sells,
    newCount: pStats.news,
    exitCount: pStats.exits,
    sectorMix: pStats.sectorMix,
  };
}

function buildVerdict({ guruA, guruB, statsA, statsB, overlapPct, shared, conflicts }) {
  const nameA = guruA.nameKr || guruA.nameEn || guruA.id;
  const nameB = guruB.nameKr || guruB.nameEn || guruB.id;
  if (guruA.id === guruB.id) {
    return `${nameA}의 동일 포트폴리오입니다. 다른 구루를 선택해 맞대결을 시작해 보세요.`;
  }
  if (conflicts.length > 0) {
    const topC = conflicts[0];
    const cName = topC.nameKr || topC.ticker;
    return `공통 보유 ${shared.length}종목(겹침 ${overlapPct}%), 매매 충돌 ${conflicts.length}종목! 특히 ${cName}(${topC.ticker})에서 방향이 정반대로 갈렸습니다.`;
  }
  if (overlapPct >= 40) {
    const lead = shared[0] ? `${shared[0].nameKr || shared[0].ticker}` : '핵심 대형주';
    return `포트폴리오 겹침 ${overlapPct}%! ${lead} 등 ${shared.length}개 공통 보유 종목에서 강하게 통하는 매치업입니다.`;
  }
  if (shared.length > 0) {
    return `공통 보유 ${shared.length}종목(겹침 ${overlapPct}%). ${josa(`${nameA}(${statsA.topSector})`, '과', '와')} ${nameB}(${statsB.topSector})의 주력 섹터 대비가 뚜렷합니다.`;
  }
  return `단 1종목도 겹치지 않는 완벽한 평행선! ${nameA}(${statsA.topSector}) vs ${nameB}(${statsB.topSector})의 극과 극 승부입니다.`;
}

/**
 * 두 구루의 13F 포트폴리오 정면 비교
 * @returns {object | null}
 */
export function compareGurus(data, idA, idB) {
  if (!data || data.status !== 'ready') return null;
  const guruA = data.gurusById?.[idA];
  const guruB = data.gurusById?.[idB];
  if (!guruA || !guruB) return null;

  const holdingsA = data.holdingsByGuru?.[guruA.id] || [];
  const holdingsB = data.holdingsByGuru?.[guruB.id] || [];
  const statsA = summarizeGuruStats(guruA, holdingsA);
  const statsB = summarizeGuruStats(guruB, holdingsB);

  const mapA = buildHoldingsMap(holdingsA);
  const mapB = buildHoldingsMap(holdingsB);
  const allKeys = new Set([...mapA.keys(), ...mapB.keys()]);

  const shared = [];
  const conflicts = [];
  // 기준 분기가 다르면 한쪽 매수·다른 쪽 매도가 같은 때의 일이 아니므로 충돌로 세지 않는다
  const samePeriod = !guruA.periodOfReport || !guruB.periodOfReport || guruA.periodOfReport === guruB.periodOfReport;
  const onlyAAll = [];
  const onlyBAll = [];
  let overlapSum = 0;

  for (const key of allKeys) {
    const a = mapA.get(key);
    const b = mapB.get(key);
    const wA = a?.weight || 0;
    const wB = b?.weight || 0;
    const ref = a || b;

    if (wA > 0 && wB > 0) {
      const minW = Math.min(wA, wB);
      overlapSum += minW;
      shared.push({
        ticker: ref.ticker,
        nameKr: ref.nameKr,
        companyName: ref.companyName,
        sector: ref.sector,
        weightA: round1(wA),
        weightB: round1(wB),
        combinedWeight: round1(wA + wB),
        minWeight: round1(minW),
        kindA: a.kind,
        kindB: b.kind,
        pctA: a.pct,
        pctB: b.pct,
      });
    } else if (wA > 0 && wB === 0) {
      onlyAAll.push({
        ticker: a.ticker,
        nameKr: a.nameKr,
        companyName: a.companyName,
        sector: a.sector,
        weight: round1(wA),
        kind: a.kind,
        pct: a.pct,
      });
    } else if (wB > 0 && wA === 0) {
      onlyBAll.push({
        ticker: b.ticker,
        nameKr: b.nameKr,
        companyName: b.companyName,
        sector: b.sector,
        weight: round1(wB),
        kind: b.kind,
        pct: b.pct,
      });
    }

    if (samePeriod && a && b) {
      const aBuy = isBuyKind(a.kind);
      const bBuy = isBuyKind(b.kind);
      const aSell = isSellKind(a.kind);
      const bSell = isSellKind(b.kind);
      if ((aBuy && bSell) || (bBuy && aSell)) {
        conflicts.push({
          ticker: ref.ticker,
          nameKr: ref.nameKr,
          companyName: ref.companyName,
          sector: ref.sector,
          direction: aBuy ? 'A_BUY_B_SELL' : 'B_BUY_A_SELL',
          weightA: round1(wA),
          weightB: round1(wB),
          kindA: a.kind,
          kindB: b.kind,
          pctA: a.pct,
          pctB: b.pct,
          impact: wA + wB + (a.prevValueUsd + b.prevValueUsd > 0 ? 0.5 : 0),
        });
      }
    }
  }

  shared.sort((x, y) => y.combinedWeight - x.combinedWeight || y.minWeight - x.minWeight || x.ticker.localeCompare(y.ticker));
  conflicts.sort((x, y) => y.impact - x.impact || x.ticker.localeCompare(y.ticker));
  onlyAAll.sort((x, y) => y.weight - x.weight || x.ticker.localeCompare(y.ticker));
  onlyBAll.sort((x, y) => y.weight - x.weight || x.ticker.localeCompare(y.ticker));

  const overlapPct = round1(Math.min(100, overlapSum));
  const onlyA = onlyAAll.slice(0, 8);
  const onlyB = onlyBAll.slice(0, 8);
  const verdict = buildVerdict({ guruA, guruB, statsA, statsB, overlapPct, shared, conflicts });

  return {
    slug: buildVsSlug(guruA.id, guruB.id),
    guruA,
    guruB,
    samePeriod,
    statsA,
    statsB,
    overlapPct,
    shared,
    conflicts,
    onlyA,
    onlyB,
    onlyACount: onlyAAll.length,
    onlyBCount: onlyBAll.length,
    verdict,
  };
}
