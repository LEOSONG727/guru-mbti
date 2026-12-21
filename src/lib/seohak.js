// ─────────────────────────────────────────────────────────────
// v19 서학개미 vs 월가 구루 (/seohak)
//   한국 개인투자자(서학개미)가 많이 가진·많이 산 미국주식을, 추적 중인 구루들의 최신 13F 보유와 나란히 본다.
//   순수 함수 — 화면(SeohakView)과 빌드 때 검색용 HTML(scripts/lib/seo/render.js seohakBody)이 같은 계산·문구를 쓴다.
//
//   서학개미 순위 출처: 한국예탁결제원 세이브로 수치를 인용한 언론 보도.
//     * 세이브로는 해외 접속을 막고, 예탁원 공공데이터는 상업적 이용이 금지라 자동 수집하지 않는다.
//     * 그래서 기사에 나온 종목 이름·순위만 적고(금액은 싣지 않음), 기사 날짜·기준일·링크를 함께 보여 준다.
//     * 기사에 순위가 안 나온 종목은 rank: null (화면에는 '상위권'으로 표시). 없는 순위를 지어내지 않는다.
//   갱신: 새 기사가 나오면 SEOHAK_LISTS 만 바꾸면 된다.
//
//   13F 는 분기 말 보유를 최대 45일 뒤에 공개하는 자료라 구루 쪽에는 분기를 붙인다. 투자 권유 문구는 쓰지 않는다.
// ─────────────────────────────────────────────────────────────
import { quarterLabelKr } from './consensus.js';
import { getStockMeta } from '../data/koreanStockMeta.js';
import { seoTitle } from './seo.js';

export const SEOHAK_PATH = '/seohak';
export const SEOHAK_ROUTE = 'seohak';

export const SEOHAK_SEARCH_TITLE = '서학개미 vs 월가 구루 · 한국인이 많이 산 미국주식, 구루도 들고 있을까';
export const SEOHAK_ORIGIN = '한국예탁결제원 증권정보포털(세이브로)';

/**
 * 서학개미 순위 (언론 보도 기준). tickers 는 13F 에서 찾을 티커들 (알파벳처럼 주식 종류가 둘이면 둘 다).
 * kind: 'stock' | 'etf' — ETF 는 구루 13F 에 잘 안 잡히는 게 정상이라 문구를 따로 쓴다.
 */
export const SEOHAK_LISTS = [
  {
    id: 'custody',
    stage: 'HOLD',
    title: '서학개미 보관액 상위 미국주식',
    measure: '보관금액(들고 있는 금액) 기준',
    asOf: '2026-10-05',
    asOfLabel: '2026년 10월 5일 기준',
    source: { outlet: '디지털타임스', publishedAt: '2026-10-07', title: '서학개미 미국 주식 보관액 2000억달러 재돌파…4개월 만에 반등', url: 'https://www.dt.co.kr/article/12087853' },
    note: '기사는 1~3위만 순위를 밝혔고, SOXL과 QQQ는 "상위권"으로만 적었어요.',
    items: [
      { rank: 1, name: '테슬라', tickers: ['TSLA'], kind: 'stock' },
      { rank: 2, name: '엔비디아', tickers: ['NVDA'], kind: 'stock' },
      { rank: 3, name: '알파벳', tickers: ['GOOGL', 'GOOG'], kind: 'stock' },
      { rank: null, name: '반도체 3배 레버리지 ETF (SOXL)', tickers: ['SOXL'], kind: 'etf' },
      { rank: null, name: '나스닥100 ETF (QQQ)', tickers: ['QQQ'], kind: 'etf' },
    ],
  },
  {
    id: 'netbuy',
    stage: 'BUY',
    title: '서학개미 11월 순매수 상위',
    measure: '2026년 11월 한 달 순매수(산 금액 − 판 금액) 기준',
    asOf: '2026-11-30',
    asOfLabel: '2026년 11월 1일~30일',
    source: { outlet: '디지털타임스', publishedAt: '2026-12-02', title: "미 증시 조정에도 '서학개미' 11월 7.3조 매수…올해 최대 규모", url: 'https://www.dt.co.kr/article/12098528' },
    note: '기사에 나온 1~4위만 옮겼어요.',
    items: [
      { rank: 1, name: '반도체 3배 레버리지 ETF (SOXL)', tickers: ['SOXL'], kind: 'etf' },
      { rank: 2, name: '엔비디아', tickers: ['NVDA'], kind: 'stock' },
      { rank: 3, name: '나스닥100 2배 레버리지 ETF (QLD)', tickers: ['QLD'], kind: 'etf' },
      { rank: 4, name: '알파벳', tickers: ['GOOGL', 'GOOG'], kind: 'stock' },
    ],
  },
];

export const SEOHAK_FAQ = [
  [
    '서학개미 순위는 어디서 나온 숫자인가요?',
    '한국예탁결제원 증권정보포털(세이브로)이 집계한 국내 투자자의 미국주식 보관·결제 수치를 인용한 언론 보도에서 종목 이름과 순위만 옮겼어요. 각 표 아래에 기사 날짜, 기준일, 원문 링크를 적어 두었고, 금액은 싣지 않았어요.',
  ],
  [
    '구루 쪽 숫자는 실시간인가요?',
    '아니요. 구루 보유는 미국 SEC 13F 공시로, 분기 마지막 날 들고 있던 종목을 분기가 끝나고 최대 45일 뒤에 공개하는 자료예요. 서학개미 순위와 기준일이 달라서, 같은 날의 모습을 비교한 것이 아니라는 점을 함께 봐 주세요.',
  ],
  [
    '구루가 들고 있지 않으면 안 좋은 종목인가요?',
    '그렇게 읽으면 안 돼요. 13F에는 미국 상장주식 롱 포지션만 들어가고, 레버리지 ETF처럼 기관이 잘 담지 않는 상품은 원래 잘 보이지 않아요. 이 페이지는 누가 무엇을 들고 있는지 보여 주는 정보일 뿐 투자 권유가 아니에요.',
  ],
  [
    '여기서 "구루"는 누구인가요?',
    '13F ARCADE가 추적하는 운용사·투자자 가운데 수천 종목을 기계적으로 담는 초대형 퀀트·인덱스형과 국민연금 같은 공적 기관을 뺀 곳이에요. 사이트의 구루 컨센서스와 같은 기준이에요.',
  ],
];

/** '2026-12-02' → '2026.12.02' */
export function dotDateKr(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}.${m[2]}.${m[3]}` : '-';
}

/** 순위 글자: 1 → '1위', null → '상위권' */
export const rankText = (rank) => (rank ? `${rank}위` : '상위권');

/** 구루 컨센서스에 들어가는 구루 수 (초대형 퀀트·기관 제외 — consensusStocks 와 같은 기준) */
export function consensusGuruCount(data) {
  const ids = new Set();
  for (const s of data?.consensusStocks || []) for (const h of s.holders || []) if (h.weight > 0) ids.add(h.guruId);
  return ids.size;
}

/**
 * 한 종목(여러 티커 가능)을 구루 쪽에서 찾는다.
 * @returns { holderCount, holders: [{ guru, weight, kind }], topWeight, ticker }
 */
export function guruSideFor(item, data) {
  const byTicker = new Map((data?.consensusStocks || []).map((s) => [s.ticker, s]));
  const best = new Map(); // guruId → { weight, kind } (주식 종류가 둘이면 비중을 더한다)
  for (const t of item.tickers) {
    const s = byTicker.get(t);
    for (const h of s?.holders || []) {
      if (!(h.weight > 0)) continue;
      const cur = best.get(h.guruId);
      if (cur) cur.weight += h.weight;
      else best.set(h.guruId, { weight: h.weight, kind: h.kind });
    }
  }
  const holders = [...best.entries()]
    .map(([guruId, v]) => ({ guru: data?.gurusById?.[guruId] || { id: guruId, nameKr: guruId }, weight: Math.round(v.weight * 100) / 100, kind: v.kind }))
    .sort((a, b) => b.weight - a.weight);
  return { ticker: item.tickers[0], holderCount: holders.length, holders, topWeight: holders[0]?.weight || 0 };
}

/**
 * 구루 쪽 판정 문구 (투자 권유 없이 사실만)
 *   many: 구루 컨센서스의 20% 이상 / some: 1곳 이상 / none: 0곳
 */
export function verdict(side, item, guruCount) {
  if (!side.holderCount) {
    return {
      tone: 'none',
      label: '구루 보유 없음',
      text: item.kind === 'etf' ? '13F에 기관이 레버리지·지수 ETF를 담는 경우가 드물어 구루 보유가 잡히지 않았어요.' : '추적 중인 구루 중 이 종목을 들고 있는 곳이 없어요.',
    };
  }
  const share = guruCount ? side.holderCount / guruCount : 0;
  if (share >= 0.2) return { tone: 'many', label: '구루도 많이 보유', text: `구루 ${guruCount}곳 중 ${side.holderCount}곳이 들고 있어요.` };
  return { tone: 'some', label: '일부 구루만 보유', text: `구루 ${guruCount}곳 중 ${side.holderCount}곳이 들고 있어요.` };
}

/** 서학개미 목록에 나온 모든 티커 */
export function seohakTickers(lists = SEOHAK_LISTS) {
  return new Set(lists.flatMap((l) => l.items.flatMap((i) => i.tickers)));
}

/** 한글 종목명 */
export function stockLabel(s) {
  return s?.nameKr || getStockMeta(s?.ticker)?.nameKr || s?.companyName || s?.ticker;
}

/** 구루는 많이 들고 있는데 서학개미 순위에는 없는 종목 (보유 구루 수 순) */
export function guruOnlyPicks(data, { limit = 10, lists = SEOHAK_LISTS } = {}) {
  const skip = seohakTickers(lists);
  return (data?.consensusStocks || [])
    .filter((s) => s.holderCount > 0 && !skip.has(s.ticker) && /^[A-Z][A-Z0-9.]{0,9}$/.test(s.ticker))
    .sort((a, b) => b.holderCount - a.holderCount || b.avgWeight - a.avgWeight || a.ticker.localeCompare(b.ticker))
    .slice(0, limit);
}

/** 페이지 전체 계산 (데이터가 없으면 서학개미 목록만) */
export function buildSeohak(data) {
  // 데이터가 아직 없으면(빌드 때 스냅샷 실패 등) '구루 보유 없음'으로 잘못 보이지 않게 구루 쪽을 비워 둔다
  const ready = data?.status === 'ready' && (data.consensusStocks || []).length > 0;
  const guruCount = ready ? consensusGuruCount(data) : 0;
  const lists = SEOHAK_LISTS.map((l) => ({
    ...l,
    rows: l.items.map((item) => {
      const side = ready ? guruSideFor(item, data) : { ticker: item.tickers[0], holderCount: 0, holders: [], topWeight: 0 };
      return { item, side, verdict: ready ? verdict(side, item, guruCount) : null };
    }),
  }));
  return {
    ready,
    guruCount,
    quarterLabel: ready ? quarterLabelKr(data.quarter) : null,
    lists,
    guruOnly: ready ? guruOnlyPicks(data) : [],
  };
}

/** 페이지 제목·설명 */
export function seohakMeta(data = null) {
  const built = data?.status === 'ready' ? buildSeohak(data) : null;
  const s = built?.ready ? built : null;
  const q = s?.quarterLabel && s.quarterLabel !== '최근 분기' ? s.quarterLabel : null;
  const title = seoTitle(SEOHAK_SEARCH_TITLE, q);
  const top = SEOHAK_LISTS[0].items.filter((i) => i.kind === 'stock').map((i) => i.name).join('·');
  let description = `서학개미가 많이 가진 미국주식(${top})과 많이 산 종목을 월가 구루들의 SEC 13F 보유와 나란히 비교했어요. 구루는 많이 담았는데 서학개미 순위엔 없는 종목까지. 투자 권유 아님.`;
  if (s) {
    const tsla = s.lists[0].rows.find((r) => r.item.tickers.includes('TSLA'));
    if (tsla) description = `서학개미 보관액 1위 테슬라, 월가 구루 ${s.guruCount}곳 중 ${tsla.side.holderCount}곳 보유 (${q || '최신'} 13F). 서학개미가 많이 가진·산 미국주식을 구루 보유와 나란히 비교했어요. 투자 권유 아님.`;
  }
  const clip = (t, n) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);
  return { title, description: clip(description, 160), path: SEOHAK_PATH, index: true };
}
