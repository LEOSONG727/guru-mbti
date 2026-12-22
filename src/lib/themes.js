// ─────────────────────────────────────────────────────────────
// v16 테마별 월가 픽 SEO 허브 (순수 모듈 — DOM · 네트워크 미사용)
// ─────────────────────────────────────────────────────────────
import { isStock } from './consensus.js';
import { isBuyKind, isSellKind, KIND } from './activity.js';
import { getStockMeta, normalizeTicker, sectorOf } from '../data/koreanStockMeta.js';
import { round1OrZero as round1, round2OrZero as round2 } from './numberFormat.js';


export const THEMES = [
  {
    slug: 'm7',
    code: 'MAG 7',
    title: '매그니피센트 7',
    subtitle: '미국 증시 시가총액과 AI 혁신을 이끄는 빅테크 7대장',
    description:
      '애플·마이크로소프트·엔비디아·알파벳·아마존·메타·테슬라까지, 서학개미 최선호 M7 종목에 대한 월가 거장들의 최신 SEC 13F 보유 비중과 매수·매도 방향을 한눈에 정리했습니다.',
    tickers: ['AAPL', 'MSFT', 'NVDA', 'GOOGL', 'GOOG', 'AMZN', 'META', 'TSLA'],
    faqs: [
      {
        q: '월가 구루들이 가장 많이 보유한 매그니피센트 7 종목은 무엇인가요?',
        a: '13F ARCADE가 추적하는 SEC 13F 기관 및 거장 기준으로 알파벳(GOOGL/GOOG), 마이크로소프트(MSFT), 아마존(AMZN), 애플(AAPL), 엔비디아(NVDA) 등이 상위권을 차지합니다. 상세 순위는 위 종목별 보유 구루 수에서 실시간으로 확인할 수 있습니다.',
      },
      {
        q: '매그니피센트 7 비중이 가장 높은 거장은 누구인가요?',
        a: '테크 성장주 펀드나 장기 복리형 운용사일수록 M7 비중이 높게 나타납니다. 이 페이지의 "테마 비중 TOP 거장" 카드에서 M7 합산 비중 순위를 바로 비교할 수 있습니다.',
      },
      {
        q: '알파벳 의결권주(GOOGL)와 무의결권주(GOOG)는 어떻게 집계되나요?',
        a: '기관마다 13F 공시 시 GOOGL과 GOOG를 나눠서 보고하거나 한쪽만 보유할 수 있어, 매그니피센트 7 테마에서는 두 티커를 모두 포함해 거장들의 실제 알파벳 포지션을 빠짐없이 집계합니다.',
      },
    ],
  },
  {
    slug: 'ai-semiconductor',
    code: 'AI · CHIP',
    title: 'AI · 반도체',
    subtitle: 'AI 가속기 · HBM · 파운드리 · 노광장비 · 데이터센터 핵심주',
    description:
      '엔비디아·브로드컴·TSMC·ASML·마이크론·팔란티어·아리스타 네트웍스 등 AI 연산과 반도체 공급망을 장악한 핵심 기업들에 대해 월가 거장들이 비중을 늘렸는지 줄였는지 확인하세요.',
    tickers: ['NVDA', 'AVGO', 'TSM', 'ASML', 'AMD', 'MU', 'QCOM', 'ARM', 'MRVL', 'ANET', 'AMAT', 'LRCX', 'KLAC', 'SNPS', 'CDNS', 'PLTR', 'SKHY'],
    faqs: [
      {
        q: 'AI·반도체 테마에서 거장들이 이번 분기 순매수한 대표 종목은?',
        a: '상단 순매수 흐름과 종목별 표에서 신규 매수(NEW)와 비중 확대(ADD) 구루가 매도 구루보다 많은 종목을 바로 확인할 수 있습니다.',
      },
      {
        q: '반도체 설계(팹리스)와 장비(ASML·AMAT) 중 어디에 거장 자금이 몰렸나요?',
        a: '종목별 보유 거장 수와 평균 비중을 비교하면 GPU·맞춤형 칩 설계사(NVDA·AVGO)와 독점 장비사(ASML·LRCX·KLAC)에 대한 기관 선호 차이를 한눈에 파악할 수 있습니다.',
      },
    ],
  },
  {
    slug: 'dividend',
    code: 'DIVIDEND',
    title: '월가 배당 · 가치주',
    subtitle: '탄탄한 현금흐름과 배당 성장 역사를 가진 방어적 가치주',
    description:
      '코카콜라·P&G·존슨앤드존슨·셰브론·옥시덴탈·리얼티 인컴·알트리아·버크셔 등 경기 변동 속에서도 배당과 안전마진을 중시하는 가치 투자 대가들의 핵심 보유 종목을 모았습니다.',
    tickers: ['KO', 'PG', 'PEP', 'JNJ', 'ABBV', 'MRK', 'XOM', 'CVX', 'OXY', 'MO', 'PM', 'O', 'MCD', 'WMT', 'COST', 'VZ', 'T', 'BRK.B'],
    faqs: [
      {
        q: '워런 버핏 같은 가치 투자자들이 선호하는 배당·가치주는 무엇인가요?',
        a: '코카콜라(KO), 옥시덴탈 페트롤리엄(OXY), 셰브론(CVX), 크로거·월마트 같은 필수소비·에너지·보험 가치주가 장기 보유 목록의 핵심을 이룹니다.',
      },
      {
        q: '13F 공시로 배당 수익률도 확인할 수 있나요?',
        a: 'SEC 13F 공시는 분기 말 보유 주식 수와 평가액만 의무 공시하므로 배당금 자체는 포함되지 않지만, 장기 보유 거장 수와 연속 매수 흐름을 통해 기관이 신뢰하는 배당 우량주를 선별할 수 있습니다.',
      },
    ],
  },
  {
    slug: 'bigtech-cloud',
    code: 'CLOUD · SAAS',
    title: '빅테크 · 클라우드',
    subtitle: '클라우드 인프라 · 엔터프라이즈 SaaS · 사이버보안 플랫폼',
    description:
      '마이크로소프트·아마존·오라클·세일즈포스·서비스나우·팔로알토·크라우드스트라이크·스노우플레이크 등 구독형 소프트웨어와 AI 클라우드 전환 수혜주에 대한 월가 픽을 분석합니다.',
    tickers: ['MSFT', 'AMZN', 'GOOGL', 'ORCL', 'CRM', 'NOW', 'ADBE', 'INTU', 'PANW', 'CRWD', 'NET', 'DDOG', 'SNOW', 'MDB', 'SHOP', 'WDAY', 'ZS'],
    faqs: [
      {
        q: '클라우드·SaaS 테마를 가장 크게 담은 운용사는 어디인가요?',
        a: '타이거 글로벌, 코아튜, 알티미터 등 테크 특화 헤지펀드들이 소프트웨어·클라우드 비중 상위권을 자주 차지합니다. 챔피언 구루 랭킹에서 확인해 보세요.',
      },
      {
        q: '전통 빅테크(MSFT·AMZN)와 고성장 보안·데이터 SaaS 중 선호도가 갈리나요?',
        a: '같은 테마 내에서도 대형 클라우드 3사(MSFT·AMZN·GOOGL)는 연기금·가치펀드까지 폭넓게 보유하는 반면, CRWD·SNOW·DDOG 등은 성장형 펀드 중심으로 매수·매도가 활발합니다.',
      },
    ],
  },
  {
    slug: 'finance-fintech',
    code: 'FINANCE',
    title: '금융 · 핀테크',
    subtitle: '월가 대형 은행 · 글로벌 결제망 · 대체투자 · 디지털 금융',
    description:
      '버크셔 해서웨이·JP모건·비자·마스터카드·아멕스·블랙록·KKR·무디스·코인베이스·누 홀딩스까지 월가 거장들이 장기 복리 자산으로 꼽는 금융·결제·핀테크 종목을 정리했습니다.',
    tickers: ['BRK.B', 'JPM', 'BAC', 'WFC', 'GS', 'MS', 'V', 'MA', 'AXP', 'COF', 'BLK', 'KKR', 'BX', 'SPGI', 'MCO', 'SCHW', 'PYPL', 'COIN', 'HOOD', 'NU'],
    faqs: [
      {
        q: '비자(V)와 마스터카드(MA) 같은 결제망 주식을 거장들이 좋아하는 이유는?',
        a: '카드 결제 네트워크와 신용평가사(MCO·SPGI)는 높은 영업이익률과 인플레이션 방어력을 갖춘 "복리 기계" 비즈니스로 분류되어 다수의 집중 가치 투자자들이 장기간 보유합니다.',
      },
      {
        q: '전통 은행주와 핀테크(COIN·HOOD·NU)의 투자자 성향 차이는?',
        a: 'JPM·BAC·AXP는 버핏 등 정통 가치 투자자 비중이 높은 반면, 코인베이스·로빈후드·누 홀딩스 등은 캐시 우드나 성장형 매크로 펀드의 매매 빈도가 높습니다.',
      },
    ],
  },
  {
    slug: 'healthcare-bio',
    code: 'BIO · MED',
    title: '헬스케어 · 바이오',
    subtitle: '비만·당뇨 치료제 · 글로벌 빅파마 · 수술로봇 · 생명과학',
    description:
      '일라이 릴리·노보 노디스크·유나이티드헬스·애브비·버텍스·인튜이티브 서지컬·써모피셔 등 헬스케어 혁신과 방어적 성장을 겸비한 종목의 구루 수급을 한눈에 보여줍니다.',
    tickers: ['LLY', 'NVO', 'UNH', 'JNJ', 'ABBV', 'MRK', 'AMGN', 'VRTX', 'REGN', 'ISRG', 'TMO', 'DHR', 'SYK', 'ABT', 'BSX', 'ELV', 'ZTS', 'ILMN'],
    faqs: [
      {
        q: '비만 치료제 대표주(LLY·NVO)에 대한 월가 거장들의 최근 움직임은?',
        a: '일라이 릴리(LLY)와 노보 노디스크(NVO)의 매수·매도 구루 수와 평균 포트폴리오 비중을 종목 표에서 바로 비교할 수 있습니다.',
      },
      {
        q: '헬스케어 섹터는 경기 방어주와 성장주 중 어느 쪽에 가깝나요?',
        a: '유나이티드헬스(UNH)·존슨앤드존슨(JNJ)처럼 현금흐름이 안정적인 방어주와, 인튜이티브 서지컬(ISRG)·버텍스(VRTX)처럼 독점 기술 기반의 성장주가 공존해 다양한 성향의 구루가 분산 투자합니다.',
      },
    ],
  },
];

export function getThemeDef(slug) {
  const key = String(slug || '').trim().toLowerCase();
  return THEMES.find((t) => t.slug === key) || null;
}

const KIND_PRIORITY = { [KIND.NEW]: 4, [KIND.SELL]: 3, [KIND.ADD]: 2, [KIND.REDUCE]: 1, [KIND.HOLD]: 0 };

/**
 * 특정 테마(slug)에 속한 종목들의 구루 보유·매수·매도 현황과 테마 비중 상위 구루를 집계한다.
 */
export function buildThemeReport(data, slug) {
  const theme = getThemeDef(slug);
  if (!theme) return null;

  const canonicalTickers = [];
  const seenThemeTk = new Set();
  for (const raw of theme.tickers) {
    const t = normalizeTicker(raw);
    if (!t || seenThemeTk.has(t)) continue;
    seenThemeTk.add(t);
    canonicalTickers.push(t);
  }
  const tickerSet = new Set(canonicalTickers);

  const stockMap = new Map();
  for (const t of canonicalTickers) {
    const meta = getStockMeta(t);
    stockMap.set(t, {
      ticker: t,
      nameKr: meta?.nameKr || null,
      companyName: meta?.nameKr || t,
      sector: meta?.sector || sectorOf(t),
      desc: meta?.desc || null,
      holders: [],
      holderCount: 0,
      buyCount: 0,
      newCount: 0,
      addCount: 0,
      sellCount: 0,
      reduceCount: 0,
      exitCount: 0,
      netFlow: 0,
      avgWeight: 0,
      maxWeight: 0,
    });
  }

  // 기존 data.stocks 의 영문 회사명 보완용 맵
  const dataStockByTicker = new Map((data?.stocks || []).map((s) => [normalizeTicker(s.ticker), s]));
  for (const t of canonicalTickers) {
    const ds = dataStockByTicker.get(t);
    if (ds) {
      const entry = stockMap.get(t);
      entry.companyName = ds.companyName || entry.companyName;
      entry.nameKr = entry.nameKr || ds.nameKr || null;
      entry.sector = entry.sector === '기타' ? ds.sector || '기타' : entry.sector;
    }
  }

  const championRows = [];
  const ready = data?.status === 'ready';
  const holdingsByGuru = data?.holdingsByGuru || {};
  const gurus = data?.gurus || [];

  if (ready && Object.keys(holdingsByGuru).length > 0) {
    for (const g of gurus) {
      if (g.isLegacy || g.isStale) continue; // 지난 분기 자료에 멈춘 구루는 테마 집계에서 뺀다
      const list = holdingsByGuru[g.id] || [];
      const guruThemeHoldings = new Map();
      for (const h of list) {
        if (!isStock(h)) continue;
        const t = normalizeTicker(h.ticker);
        if (!tickerSet.has(t)) continue;
        const cur = guruThemeHoldings.get(t);
        const w = Number(h.weight) || 0;
        const kind = h.kind || KIND.HOLD;
        if (!cur) {
          guruThemeHoldings.set(t, { ticker: t, weight: w, kind, pct: h.pct ?? null, valueUsd: Number(h.valueUsd) || 0 });
        } else {
          cur.weight += w;
          cur.valueUsd += Number(h.valueUsd) || 0;
          if ((KIND_PRIORITY[kind] ?? 0) > (KIND_PRIORITY[cur.kind] ?? 0)) {
            cur.kind = kind;
            cur.pct = h.pct ?? cur.pct;
          }
        }
      }

      if (!guruThemeHoldings.size) continue;

      let themeWeight = 0;
      const topPicks = [];
      for (const item of guruThemeHoldings.values()) {
        const sEntry = stockMap.get(item.ticker);
        if (sEntry) {
          sEntry.holders.push({ guruId: g.id, weight: item.weight, kind: item.kind, pct: item.pct });
        }
        if (item.weight > 0) {
          themeWeight += item.weight;
          topPicks.push({
            ticker: item.ticker,
            nameKr: sEntry?.nameKr || item.ticker,
            weight: round1(item.weight),
            kind: item.kind,
          });
        }
      }

      if (themeWeight > 0) {
        topPicks.sort((a, b) => b.weight - a.weight || a.ticker.localeCompare(b.ticker));
        championRows.push({
          guru: g,
          themeWeight: round1(themeWeight),
          matchedCount: topPicks.length,
          topPicks: topPicks.slice(0, 4),
        });
      }
    }
  } else if (ready && Array.isArray(data?.stocks)) {
    // holdingsByGuru가 비어 있는 최소 fixture fallback
    const guruAgg = new Map();
    for (const t of canonicalTickers) {
      const ds = dataStockByTicker.get(t);
      if (!ds?.holders) continue;
      const sEntry = stockMap.get(t);
      for (const h of ds.holders) {
        sEntry.holders.push({ guruId: h.guruId, weight: Number(h.weight) || 0, kind: h.kind || KIND.HOLD, pct: h.pct ?? null });
        if (h.weight > 0 && data.gurusById?.[h.guruId]) {
          const cur = guruAgg.get(h.guruId) || { guru: data.gurusById[h.guruId], themeWeight: 0, matchedCount: 0, topPicks: [] };
          cur.themeWeight += Number(h.weight) || 0;
          cur.matchedCount += 1;
          cur.topPicks.push({ ticker: t, nameKr: sEntry.nameKr || t, weight: round1(h.weight), kind: h.kind || KIND.HOLD });
          guruAgg.set(h.guruId, cur);
        }
      }
    }
    for (const row of guruAgg.values()) {
      row.themeWeight = round1(row.themeWeight);
      row.topPicks.sort((a, b) => b.weight - a.weight);
      row.topPicks = row.topPicks.slice(0, 4);
      championRows.push(row);
    }
  }

  const stocks = [...stockMap.values()].map((s) => {
    const live = s.holders.filter((x) => x.weight > 0);
    s.holders.sort((a, b) => b.weight - a.weight);
    const buyCount = s.holders.filter((x) => isBuyKind(x.kind)).length;
    const sellCount = s.holders.filter((x) => isSellKind(x.kind)).length;
    return {
      ...s,
      holderCount: live.length,
      buyCount,
      newCount: s.holders.filter((x) => x.kind === KIND.NEW).length,
      addCount: s.holders.filter((x) => x.kind === KIND.ADD).length,
      sellCount,
      reduceCount: s.holders.filter((x) => x.kind === KIND.REDUCE).length,
      exitCount: s.holders.filter((x) => x.kind === KIND.SELL).length,
      netFlow: buyCount - sellCount,
      avgWeight: live.length ? round2(live.reduce((sum, x) => sum + x.weight, 0) / live.length) : 0,
      maxWeight: live.length ? round2(Math.max(...live.map((x) => x.weight))) : 0,
    };
  });

  stocks.sort((a, b) => b.holderCount - a.holderCount || b.buyCount - a.buyCount || b.avgWeight - a.avgWeight || a.ticker.localeCompare(b.ticker));
  championRows.sort((a, b) => b.themeWeight - a.themeWeight || b.matchedCount - a.matchedCount || (b.guru.portfolioValueUsd || 0) - (a.guru.portfolioValueUsd || 0));

  const totalBuyCount = stocks.reduce((sum, s) => sum + s.buyCount, 0);
  const totalSellCount = stocks.reduce((sum, s) => sum + s.sellCount, 0);
  const activeTickerCount = stocks.filter((s) => s.holderCount > 0).length;
  const hottestBuy = [...stocks].filter((s) => s.buyCount > 0).sort((a, b) => b.netFlow - a.netFlow || b.buyCount - a.buyCount || b.holderCount - a.holderCount)[0] || null;

  return {
    theme,
    stocks,
    topGurus: championRows.slice(0, 12),
    summary: {
      tickerCount: stocks.length,
      activeTickerCount,
      totalBuyCount,
      totalSellCount,
      netFlow: totalBuyCount - totalSellCount,
      championGuruCount: championRows.length,
      topPick: stocks[0] || null,
      hottestBuy,
    },
  };
}
