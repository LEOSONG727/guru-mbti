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
