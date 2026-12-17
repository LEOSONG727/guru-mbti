// ─────────────────────────────────────────────────────────────
// v14 한국 연기금·국부펀드 페이지 (/korea-funds)
//   "국민연금 미국주식", "한국투자공사 미국주식"을 찾는 사람이 들어오는 랜딩 페이지.
//   순수 함수 — 화면(KoreaFundsView)과 빌드 때 검색용 HTML(scripts/lib/seo/render.js koreaFundsBody)이 같은 계산·문구를 쓴다.
//
//   13F 는 분기 말 기준 보유 내역을 분기 종료 후 최대 45일 안에 내는 공시라, 모든 숫자 옆에
//   기준일(분기)과 제출일을 같이 보여 준다 (실시간 매매처럼 읽히지 않게). 매수·매도 권유 문구는 쓰지 않는다.
// ─────────────────────────────────────────────────────────────
import { isStock, periodQuarter, quarterLabelKr } from './consensus.js';
import { getStockMeta } from '../data/koreanStockMeta.js';
import { isUnmappedCusip } from './krFormat.js';
import { seoTitle } from './seo.js';

export const KOREA_FUNDS_PATH = '/korea-funds';
export const KOREA_FUNDS_ROUTE = 'korea-funds';

/** 이 페이지가 다루는 한국 기관 (scripts/sec_gurus_cik.js 의 id) */
export const KOREA_FUNDS = [
  {
    id: 'nps',
    short: '국민연금',
    full: '국민연금공단 (NPS)',
    cik: '0001608046',
    about: '국민 노후 자금을 굴리는 국민연금공단이 SEC에 직접 낸 13F입니다. 미국 상장주식 중 국민연금이 직접 운용하는 부분이 담겨요.',
  },
  {
    id: 'kic',
    short: '한국투자공사',
    full: '한국투자공사 (KIC)',
    cik: '0001441689',
    about: '정부와 한국은행이 맡긴 외화 자산을 해외에 투자하는 대한민국 국부펀드입니다. 미국 상장주식을 지수에 가깝게 폭넓게 담아요.',
  },
];

export const KOREA_FUNDS_SEARCH_TITLE = '국민연금·한국투자공사 미국주식 보유 종목';
export const KOREA_FUNDS_TITLE = `${KOREA_FUNDS_SEARCH_TITLE} (13F)`;
export const KOREA_FUNDS_DESCRIPTION =
  '국민연금과 한국투자공사(KIC)가 SEC에 낸 13F 공시로 본 미국 주식 보유 종목. 상위 종목, 이번 분기 신규 매수·전량 매도, 두 기관이 함께 담은 종목을 공시 기준일과 함께 정리했습니다.';

export const KOREA_FUNDS_FAQ = [
  [
    '국민연금 미국주식 보유 종목은 어디서 확인하나요?',
    '국민연금공단은 미국 증권거래위원회(SEC)에 분기마다 13F-HR 공시를 냅니다. 이 페이지는 그 원문 공시를 그대로 가져와 한국어 종목명과 비중으로 정리한 것이고, 각 기관 카드의 "공시 원문" 링크에서 SEC 원본을 볼 수 있어요.',
  ],
  [
    '지금 국민연금이 사고 있는 종목인가요?',
    '아니요. 13F는 분기 마지막 날 기준으로 들고 있던 종목을 분기가 끝나고 최대 45일 뒤에 공개하는 자료예요. 그 이후의 매매는 알 수 없고, 분기 중간에 샀다가 판 종목도 보이지 않습니다. 그래서 이 페이지는 숫자마다 기준일과 제출일을 함께 적어 둡니다.',
  ],
  [
    '언제 새 공시가 나오나요?',
    '보통 2월 중순(전년 4분기), 5월 중순(1분기), 8월 중순(2분기), 11월 중순(3분기)까지 제출됩니다. 13F ARCADE는 매주 월요일 오전 9시(한국 시간)에 SEC 공시를 확인해 새 분기를 반영해요.',
  ],
  [
    '한국투자공사(KIC)는 어떤 곳인가요?',
    '정부와 한국은행으로부터 외화 자산을 맡아 해외 주식·채권 등에 투자하는 대한민국 국부펀드입니다. 국민연금처럼 SEC에 13F를 직접 제출해 미국 상장주식 보유 내역이 공개돼요.',
  ],
  [
    '13F에 빠지는 것은 무엇인가요?',
    '13F에는 미국 상장주식과 옵션 등 일부 증권의 롱 포지션만 들어갑니다. 채권, 현금, 공매도, 미국 밖 주식, 비상장 투자는 빠지고, 외부 운용사에 맡긴 자금은 그 운용사의 13F에 잡힐 수 있어요. 기관 전체 자산이 아니라 일부라는 점을 함께 봐 주세요.',
  ],
];

const live = (holdings) => (holdings || []).filter((h) => isStock(h) && h.weight > 0).sort((a, b) => b.weight - a.weight);

/** 한글 종목명 (사전·데이터셋 순) — 없으면 영문 회사명 */
export function stockNameKr(h, stockByTicker = null) {
  return stockByTicker?.get?.(h.ticker)?.nameKr || getStockMeta(h.ticker)?.nameKr || h.companyName || h.ticker;
}

export const displayTicker = (t) => (isUnmappedCusip(t) ? null : t);

/** '2026-09-30' → '2026년 3분기' */
export const fundQuarterLabel = (g) => quarterLabelKr(periodQuarter(g?.periodOfReport) || g?.quarter);

/** '2026-11-14' → '2026.11.14' */
export function dotDate(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}.${m[2]}.${m[3]}` : null;
}

/**
 * 한 기관 요약
 * @returns null (데이터 없음) | { fund, guru, quarterLabel, period, filingDate, filingUrl, count, totalUsd, top, newBuys, exits, adds }
 */
export function fundSummary(data, fund, { top = 20, moves = 10 } = {}) {
  const guru = data?.gurusById?.[fund.id];
  const holdings = data?.holdingsByGuru?.[fund.id] || [];
  const held = live(holdings);
  if (!guru || !held.length) return null;
  const stocks = (holdings || []).filter(isStock);
  const byValue = (a, b) => (b.valueUsd || 0) - (a.valueUsd || 0);
  const heldTickers = new Set(held.map((h) => h.ticker));
  const nameKey = (h) => String(h.companyName || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const heldNames = new Set(held.map(nameKey).filter(Boolean));
  return {
    fund,
    guru,
    quarterLabel: fundQuarterLabel(guru),
    period: guru.periodOfReport || null,
    filingDate: guru.filingDate || null,
    filingUrl: guru.filingUrl || null,
    count: guru.holdingsCount ?? held.length,
    totalUsd: guru.portfolioValueUsd ?? held.reduce((s, h) => s + (h.valueUsd || 0), 0),
    top: held.slice(0, top),
    newBuys: stocks.filter((h) => h.kind === 'new' && h.weight > 0).sort(byValue).slice(0, moves),
    adds: stocks.filter((h) => h.kind === 'add' && h.weight > 0).sort(byValue).slice(0, moves),
    // 같은 종목이 공시에 두 줄(예: 다른 CUSIP·종류)로 잡히면 한 줄은 '신규', 한 줄은 '매도'로 보일 수 있다 — 아직 들고 있으면 매도로 치지 않는다
    exits: stocks.filter((h) => h.kind === 'sell' && !heldTickers.has(h.ticker) && !heldNames.has(nameKey(h))).sort((a, b) => (b.prevValueUsd || b.valueUsd || 0) - (a.prevValueUsd || a.valueUsd || 0)).slice(0, moves),
  };
}

/** 두 기관이 모두 들고 있는 종목 (두 비중의 합 순) */
export function sharedHoldings(data, ids = KOREA_FUNDS.map((f) => f.id), limit = 20) {
  const maps = ids.map((id) => new Map(live(data?.holdingsByGuru?.[id]).map((h) => [h.ticker, h])));
  if (maps.some((m) => m.size === 0)) return [];
  const [first, ...rest] = maps;
  return [...first.keys()]
    .filter((t) => !isUnmappedCusip(t) && rest.every((m) => m.has(t)))
    .map((t) => ({ ticker: t, companyName: first.get(t).companyName, byFund: Object.fromEntries(ids.map((id, i) => [id, maps[i].get(t)])) }))
    .sort((a, b) => ids.reduce((s, id) => s + b.byFund[id].weight, 0) - ids.reduce((s, id) => s + a.byFund[id].weight, 0))
    .slice(0, limit);
}

/** 페이지 제목·설명 — 데이터가 있으면 최신 분기를 제목에 넣는다 */
export function koreaFundsMeta(data = null) {
  const sums = data?.status === 'ready' ? KOREA_FUNDS.map((f) => fundSummary(data, f, { top: 5 })).filter(Boolean) : [];
  const periods = sums.map((s) => s.period).filter(Boolean).sort();
  const q = periods.length ? quarterLabelKr(periodQuarter(periods[periods.length - 1])) : null;
  // 검색 제목 형식은 seo.js seoTitle (분기가 있으면 '(2026년 3분기 13F)')
  const title = q ? seoTitle(KOREA_FUNDS_SEARCH_TITLE, q) : seoTitle(KOREA_FUNDS_TITLE);
  let description = KOREA_FUNDS_DESCRIPTION;
  const nps = sums.find((s) => s.fund.id === 'nps');
  if (nps) {
    const names = nps.top.slice(0, 4).map((h) => stockNameKr(h)).join('·');
    description = `국민연금 ${nps.quarterLabel} 13F(${dotDate(nps.filingDate) || '-'} 제출) 미국주식 ${nps.count}종목, 상위 ${names}. 한국투자공사(KIC)와 함께 담은 종목, 신규 매수·전량 매도까지 정리했습니다.`;
  }
  const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
  return { title, description: clip(description, 160), path: KOREA_FUNDS_PATH, index: true };
}
