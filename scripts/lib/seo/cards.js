// ─────────────────────────────────────────────────────────────
// v27 공유 카드에 적을 내용 (순수 함수). 그리는 일은 scripts/lib/ogcards.js
//   이름은 검색 표기(searchName), 숫자는 그 페이지에 나오는 값과 같은 것만 쓴다.
// ─────────────────────────────────────────────────────────────
import { isStock, periodQuarter, quarterLabelKr } from '../../../src/lib/consensus.js';
import { guruFamily } from '../../../src/lib/guruFamily.js';
import { formatUsdKr, reportedCount } from '../../../src/lib/krFormat.js';
import { periodToSlug, tickerLabel, weightText } from '../../../src/lib/quarters.js';
import { featuredHolders, guruQuarterLabel, searchName, searchTopic } from '../../../src/lib/seo.js';

const code = (q) => String(q || '').replace('-', ' ');
const short = (h) => tickerLabel(h.ticker, h.companyName, { short: true });
const weights = (list) => list.slice(0, 3).map((h) => ({ label: short(h), value: weightText(h.weight) }));
const make = (card) => ({ ...card, alt: [card.label, card.title, card.sub].filter(Boolean).join(' · ') });

export function guruCard(guru, holdings) {
  const live = (holdings || []).filter((h) => isStock(h) && h.weight > 0).sort((a, b) => b.weight - a.weight);
  const count = reportedCount(guru, live.length);
  const total = count.partial ? guru.portfolioValueUsd || 0 : live.reduce((s, h) => s + (h.valueUsd || 0), 0);
  return make({
    kind: 'guru',
    slug: guru.id,
    accent: guruFamily(guru).color,
    kicker: 'PORTFOLIO',
    code: code(periodQuarter(guru.periodOfReport) || guru.quarter),
    faces: [guru.id],
    label: `${guruQuarterLabel(guru)} 13F`,
    title: `${searchName(guru)} ${searchTopic(guru)}`,
    sub: live.length ? `미국주식 ${count.total.toLocaleString('en-US')}종목${total > 0 ? ` · ${formatUsdKr(total)}` : ''}` : guru.firmName || '',
    rows: weights(live),
  });
}

export function stockCard(stock, { gurusById, quarter }) {
  const holders = featuredHolders(stock).filter((x) => gurusById[x.guruId]);
  const n = (stock.holders || []).filter((x) => x.weight > 0).length;
  return make({
    kind: 'stock',
    slug: stock.ticker,
    accent: null,
    kicker: 'WHO OWNS IT?',
    code: stock.ticker,
    faces: holders.slice(0, 4).map((x) => x.guruId),
    label: `${quarter ? quarterLabelKr(quarter) : '최근 분기'} 13F`,
    title: `${stock.nameKr || stock.companyName || stock.ticker}, 거장 ${n}곳 보유`,
    sub: `이번 분기에 산 곳 ${stock.buyCount || 0} · 줄이거나 판 곳 ${stock.sellCount || 0}`,
    // 순위 숫자가 붙으므로 많이 찾는 순서가 아니라 비중 순서로 적는다
    rows: [...holders].sort((a, b) => b.weight - a.weight).slice(0, 3).map((x) => ({ label: searchName(gurusById[x.guruId]), value: weightText(x.weight) })),
  });
}

export function vsCard(matchup, data) {
  const [a, b] = [data.gurusById?.[matchup.a], data.gurusById?.[matchup.b]];
  return make({
    kind: 'vs',
    slug: matchup.slug,
    accent: '#E11D48',
    kicker: 'VS',
    code: code(data.quarter),
    faces: [matchup.a, matchup.b],
    label: '구루 VS 대결',
    title: matchup.title,
    sub: a && b ? `${searchName(a)} vs ${searchName(b)}` : '',
    rows: [],
  });
}

export function themeCard(theme, report, data) {
  const top = [...(report?.stocks || [])].filter((s) => s.holderCount > 0).sort((x, y) => y.holderCount - x.holderCount || x.ticker.localeCompare(y.ticker));
  return make({
    kind: 'themes',
    slug: theme.slug,
    accent: '#2563EB',
    kicker: 'THEME PICK',
    code: theme.code || code(data.quarter),
    faces: [],
    label: `${data.quarter ? quarterLabelKr(data.quarter) : '최근 분기'} 13F`,
    title: theme.title,
    sub: '가장 많은 거장이 들고 있는 종목',
    rows: top.slice(0, 3).map((s) => ({ label: s.nameKr || s.companyName, value: `${s.holderCount}곳` })),
  });
}

export function guruQuarterCard(guru, v) {
  return make({
    kind: 'quarter',
    slug: `${guru.id}-${periodToSlug(v.period)}`,
    accent: guruFamily(guru).color,
    kicker: 'ARCHIVE',
    code: code(periodQuarter(v.period)),
    faces: [guru.id],
    label: '지난 분기 13F 기록',
    title: `${searchName(guru)} ${v.label}`,
    sub: `미국주식 ${v.count.toLocaleString('en-US')}종목 · ${formatUsdKr(v.total)}`,
    rows: weights(v.rows),
  });
}

export function marketQuarterCard(v) {
  const list = v.bought.length ? v.bought : v.held;
  return make({
    kind: 'market',
    slug: periodToSlug(v.period),
    accent: null,
    kicker: 'QUARTER REPORT',
    code: code(periodQuarter(v.period)),
    faces: [],
    label: `${v.label} 13F 결산`,
    title: v.bought.length ? '월가 거장들이 가장 많이 산 미국주식' : '월가 거장들이 가장 많이 들고 있던 미국주식',
    sub: `추적하는 거장 ${v.panel}곳 기준`,
    rows: list.slice(0, 3).map((h) => ({ label: short(h), value: `${h.n}곳` })),
  });
}

/** v28 읽을거리 공유 카드: 짧은 제목과 본문에 나오는 숫자 세 개 */
export const ARTICLE_CARDS = {
  'copy-13f-one-year': { title: '거장 35곳을 1년 따라 샀다면', rows: [['S&P 500을 이긴 곳', '11곳'], ['가운데 수익률', '+5.6%'], ['원금을 잃은 곳', '12곳']] },
  '13f-45-days-late': { title: '45일 늦은 공시의 값은 얼마였을까', sub: '늦게 따라 사서 생긴 차이의 크기', rows: [['거의 안 바꾸는 12곳', '0.8%p'], ['중간 11곳', '2.4%p'], ['자주 바꾸는 12곳', '5.6%p']] },
  'burry-put-options-notional': { title: '버리의 9억 달러 풋옵션, 진짜 지출은', sub: '13F 금액과 본인이 밝힌 금액 비교', rows: [['13F에 적힌 금액', '9억 1,210만 달러'], ['버리가 밝힌 지출', '920만 달러']] },
  'national-pension-us-stocks': { title: '"국민연금이 샀다"는 뉴스의 함정', sub: '2025년 3분기 13F 기준', rows: [['한 분기에 늘린 종목', '495종목'], ['늘린 폭 가운데 값', '3.1%'], ['줄인 종목', '6종목']] },
  'berkshire-after-buffett': { title: '버핏이 물러난 뒤, 버크셔가 판 16종목', rows: [['2025년 12월', '42종목'], ['2026년 3월', '29종목'], ['상위 10종목 비중', '90.7%']] },
  'most-bought-stocks-after-filing': { title: '거장들이 많이 산 종목, 그 뒤 석 달', sub: '2025년 3분기 공시, 2026년 1~3월 수익률', rows: [['많이 산 10종목', '-13.4%'], ['많이 판 10종목', '-13.8%'], ['S&P 500', '-4.6%']] },
  'how-long-new-buys-last': { title: '거장의 신규 매수는 얼마나 오래 갈까', rows: [['1분기 뒤', '61%'], ['2분기 뒤', '45%'], ['4분기 뒤', '26%']] },
  'concentrated-vs-diversified': { title: '집중 투자가 정말 더 벌었을까', sub: '공시대로 1년 따라 산 결과 (가운데 값)', rows: [['집중 투자 13곳', '+1.1%'], ['분산 투자 15곳', '+6.1%'], ['S&P 500 ETF', '+8.4%']] },
  'hedge-funds-you-should-not-copy': { title: '시타델 공시의 80%는 주식이 아니다', sub: '신고 금액에서 주식이 차지하는 몫', rows: [['시타델', '주식 20%'], ['밀레니엄', '주식 44%'], ['포인트72', '주식 67%']] },
  'spinoff-looks-like-new-buy': { title: "산 적 없는 '신규 매수'의 정체", sub: '최근 분사 5건의 주식 수를 대조한 결과', rows: [['신규로 잡힌 건수', '23건'], ['받은 만큼 이하', '18건'], ['더 산 것으로 보임', '5건']] },
};

export function articleCard(article) {
  const c = ARTICLE_CARDS[article.slug];
  return make({
    kind: 'read',
    slug: article.slug,
    accent: null,
    kicker: 'READ',
    code: '13F',
    faces: article.gurus.slice(0, 1),
    label: article.tag,
    title: c.title,
    sub: c.sub || 'SEC 13F 원문으로 직접 계산',
    rows: c.rows.map(([label, value]) => ({ label, value })),
  });
}
