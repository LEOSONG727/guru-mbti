// ─────────────────────────────────────────────────────────────
// v10 검색 노출: 빌드 때 페이지별 HTML 만들기 (순수 함수, 단위 테스트 대상)
//
//   * 구루·종목·안내 페이지마다 자기 제목·설명·대표 주소(canonical)를 가진 HTML 파일을 만든다.
//   * <div id="root"> 안에 핵심 내용(보유 종목 표·링크)을 미리 적어 둔다 → 검색 로봇이 JS 없이도 읽는다.
//     브라우저에서는 React 가 뜨면서 이 내용을 실제 화면으로 바꾼다.
//   * sitemap.xml 에 만든 페이지 주소를 모두 적는다.
// ─────────────────────────────────────────────────────────────
import { KIND_LABEL_KR } from '../../../src/lib/activity.js';
import { KIND_OF_CODE, eventNote } from '../../../src/lib/corporateEvents.js';
import { ABOUT_OPERATOR, CONTACT_EMAIL, PRIVACY_GAMES, SITE_HOST, privacyTimeline } from '../../../src/lib/site.js';
import { isStock, rankMostHeld, quarterLabelKr, periodQuarter } from '../../../src/lib/consensus.js';
import { buildGuruSummary, formatUsdKr, reportedCount } from '../../../src/lib/krFormat.js';
import { buildGuruCommentary } from '../../../src/lib/guruCommentary.js';
import { ROLE_MODEL } from '../../../src/lib/mbtiReport.js';
import { shareTypeInfo, typeShareMeta, typeSharePath } from '../../../src/lib/mbtiShare.js';
import { matchPath } from '../../../src/lib/matchShare.js';
import { KOREA_FUNDS, KOREA_FUNDS_FAQ, KOREA_FUNDS_PATH, KOREA_FUNDS_TITLE, koreaFundsMeta, fundSummary, sharedHoldings, stockNameKr, displayTicker, dotDate } from '../../../src/lib/koreaFunds.js';
import { STATIC_PAGES, SITE_NAME, FEATURED_GURU_ORDER, articleMeta, guruMeta, stockMeta, guruPath, stockPath, isIndexableTicker, guruQuarterLabel, guruLabel, staticPageMeta, robotsContent, searchName, searchTopic, SEARCH_NAMES, matchMeta, vsMeta, themeMeta } from '../../../src/lib/seo.js';
import { buildSeason, seasonMeta, dateKr, dDayLabel, moverNames, filingDeadline, quarterEndAfter } from '../../../src/lib/season.js';
import { SEOHAK_PATH, SEOHAK_FAQ, SEOHAK_ORIGIN, buildSeohak, seohakMeta, dotDateKr, rankText, stockLabel } from '../../../src/lib/seohak.js';
import { POPULAR_MATCHUPS, compareGurus } from '../../../src/lib/guruVs.js';
import { THEMES, buildThemeReport } from '../../../src/lib/themes.js';
import { getStockMeta } from '../../../src/data/koreanStockMeta.js';
import { buildDiscountPicks, buildStreakRadar, buildOptionRadar, buildSectorMoneyMove } from '../../../src/lib/radar.js';
import { buildRanking } from '../../../src/lib/rankings.js';
import { priceAsOf } from '../../../src/lib/priceDate.js';
import { TYPE_CODES, allDuoPairs, buildDuo, duoCommonStocks, duoMeta, duoPath, duoSlug, rankedMatches } from '../../../src/lib/duo.js';
import { FIRST_SEASON } from '../../../src/data/predictSeasons.js';
import { MISSIONS, NEWYEAR, newYearCard, newYearMeta, newYearPath } from '../../../src/lib/newYear.js';
import { seasonLabel, seasonPhase } from '../../../src/lib/predict.js';
import { timeMachineRanking, signedPct } from '../../../src/lib/timeMachine.js';
import { filingNote } from '../../../src/data/filingNotes.js';
import { resolvePriceSummary } from '../../../src/lib/stockPrice.js';
import {
  ARCHIVE_GURUS, QUARTERS_PATH, TREND_NOTE, guruQuarterMeta, guruQuarterPath, guruQuarterSentences, guruQuarterView, mainPeriod, marketQuarterMeta,
  OPTION_LABEL, marketQuarterPath, marketQuarterSentences, marketQuarterView, pastPeriods, periodLabel, periodToSlug, stockTrend, stockTrendSentences, tickerLabel, weightText,
} from '../../../src/lib/quarters.js';
import { ARTICLES, READ_PATH, articlePath, articlesForGuru, articlesForStock } from '../../../src/data/articles/index.js';
import { ARTICLE_BODIES } from '../../../src/data/articles/bodies.js';
import { ARTICLE_BYLINE, ARTICLE_NOTE, articleDate, isExternal, nextArticles, parseInline } from '../../../src/lib/articles.js';
import { ADSENSE_HEAD_TAG } from '../../../src/lib/ads.js';
import { adsAllowed, isSearchable } from '../../../src/lib/indexing.js';
import { freshSignals } from '../../../src/lib/signalSource.js';
import { FEED_NOTE, buildGuruMoves } from '../../../src/lib/feed.js';
import { articleCard, guruCard, guruQuarterCard, marketQuarterCard, stockCard, themeCard, vsCard } from './cards.js';

export const STATIC_PAGE_KEYS = ['gurus', 'consensus', 'ranking', 'feed', 'guide', 'about', 'privacy', 'styles', 'mbti', 'season', 'match', 'radar', 'vs', 'themes', 'quiz', 'duo', 'predict', 'timemachine', 'newyear', 'quarters', 'read'];
// 종목 페이지: 5곳 이상 보유한 종목만 만들어 내용이 얇은(thin) 종목 페이지로 인한 인덱스 비대화를 막는다.
//   v29: 그중 검색에 내놓을 것은 seo.js 의 isStockIndexed 가 정한다 (보유 거장 수 또는 읽을거리에서 다룬 종목).
export const STOCK_MIN_HOLDERS = 5;
export const STOCK_PAGE_LIMIT = 1500;
/** 페이지 틀을 크게 고친 날. sitemap 의 고친 날짜는 이 날짜와 데이터가 바뀐 날짜 중 늦은 쪽 (틀을 고치면 여기도 올린다) */
export const REVISED = { all: '2026-12-13', guru: '2026-12-25', stock: '2026-12-25', quarters: '2026-12-25', about: '2026-12-26', guide: '2026-12-26', feed: '2027-01-02' };

export function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const jsonLd = (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;

/**
 * index.html 머리말을 페이지 것으로 바꾼다.
 * @param meta { title, description, path|null, index }
 */
export function applyHead(template, meta, siteUrl, extraHead = '') {
  const url = meta.path ? `${siteUrl}${meta.path}` : null;
  let html = template;
  const rep = (re, value) => {
    if (!re.test(html)) throw new Error(`index.html 에서 ${re} 를 찾지 못했습니다`);
    html = html.replace(re, value);
  };
  rep(/<title>[\s\S]*?<\/title>/, `<title>${esc(meta.title)}</title>`);
  rep(/<meta name="description" content="[^"]*"\s*\/?>/, `<meta name="description" content="${esc(meta.description)}" />`);
  rep(/<meta property="og:title" content="[^"]*"\s*\/?>/, `<meta property="og:title" content="${esc(meta.title)}" />`);
  rep(/<meta property="og:description" content="[^"]*"\s*\/?>/, `<meta property="og:description" content="${esc(meta.description)}" />`);
  rep(/<meta name="twitter:title" content="[^"]*"\s*\/?>/, `<meta name="twitter:title" content="${esc(meta.title)}" />`);
  rep(/<meta name="twitter:description" content="[^"]*"\s*\/?>/, `<meta name="twitter:description" content="${esc(meta.description)}" />`);
  if (meta.image) {
    // v13: 페이지 전용 공유 카드 이미지 (투자 MBTI 유형 페이지)
    const img = esc(meta.image);
    rep(/<meta property="og:image" content="[^"]*"\s*\/?>/, `<meta property="og:image" content="${img}" />`);
    rep(/<meta property="og:image:secure_url" content="[^"]*"\s*\/?>/, `<meta property="og:image:secure_url" content="${img}" />`);
    rep(/<meta name="twitter:image" content="[^"]*"\s*\/?>/, `<meta name="twitter:image" content="${img}" />`);
    if (meta.imageAlt) {
      rep(/<meta property="og:image:alt" content="[^"]*"\s*\/?>/, `<meta property="og:image:alt" content="${esc(meta.imageAlt)}" />`);
      html = html.replace(/(<meta name="twitter:image" content="[^"]*"\s*\/?>)/, `$1\n    <meta name="twitter:image:alt" content="${esc(meta.imageAlt)}" />`);
    }
  }
  if (url) {
    rep(/<link rel="canonical" href="[^"]*"\s*\/?>/, `<link rel="canonical" href="${esc(url)}" />`);
    rep(/<meta property="og:url" content="[^"]*"\s*\/?>/, `<meta property="og:url" content="${esc(url)}" />`);
    rep(/<meta name="twitter:url" content="[^"]*"\s*\/?>/, `<meta name="twitter:url" content="${esc(url)}" />`);
  } else {
    // 대표 주소가 없는 화면(앱 전용 대체 파일): canonical 을 빼서 홈으로 잘못 묶이지 않게 한다
    rep(/\s*<link rel="canonical" href="[^"]*"\s*\/?>/, '');
  }
  // v27: 틀에 있는 robots 태그를 빼고 하나만 둔다 (둘이면 화면이 뜬 뒤 한쪽만 바뀌어 서로 달라진다)
  html = html.replace(/\s*<meta name="robots" content="[^"]*"\s*\/?>/g, '');
  const robots = `<meta name="robots" content="${robotsContent(isSearchable(meta))}" />`;
  html = html.replace('</head>', `    ${robots}\n${adsAllowed(meta) ? `    ${ADSENSE_HEAD_TAG}\n` : ''}${extraHead ? `    ${extraHead}\n` : ''}  </head>`);
  return html;
}

export function withBody(html, bodyHtml) {
  const re = /<div id="root"><\/div>/;
  if (!re.test(html)) throw new Error('index.html 에서 <div id="root"></div> 를 찾지 못했습니다');
  return html.replace(re, `<div id="root">${bodyHtml}</div>`);
}

// ── 본문 조각 ────────────────────────────────────────────────
const WRAP = 'style="max-width:960px;margin:0 auto;padding:24px 16px;font-family:system-ui,-apple-system,sans-serif;line-height:1.6;color:#18181B"';
const TABLE = 'style="border-collapse:collapse;width:100%;font-size:14px"';
const TD = 'style="border-bottom:1px solid #e4e4e7;padding:6px 8px;text-align:left"';

const pct = (n) => (Number.isFinite(Number(n)) ? `${Math.round(Number(n) * 100) / 100}%` : '-');

function crumbs(items) {
  return `<nav aria-label="경로" style="font-size:13px">${items
    .map((it) => (it.href ? `<a href="${esc(it.href)}">${esc(it.label)}</a>` : `<span>${esc(it.label)}</span>`))
    .join(' › ')}</nav>`;
}

function siteNav() {
  const links = [['/', '홈'], ...STATIC_PAGE_KEYS.filter((k) => k !== 'privacy').map((k) => [STATIC_PAGES[k].path, STATIC_PAGES[k].title.split(' · ')[0]])];
  return `<nav aria-label="주요 메뉴" style="font-size:13px;margin:8px 0 16px">${links.map(([h, l]) => `<a href="${esc(h)}">${esc(l)}</a>`).join(' · ')}</nav>`;
}

function footer() {
  return `<footer style="margin-top:32px;font-size:12px;color:#52525b"><p>데이터 출처: 미국 SEC EDGAR 공식 13F-HR 공시. 본 서비스는 정보 제공 목적이며 투자 조언이 아닙니다.</p>${CONTACT_EMAIL ? `<p>문의: <a href="mailto:${esc(CONTACT_EMAIL)}">${esc(CONTACT_EMAIL)}</a></p>` : ''}<p><a href="/guide">13F 공시 가이드</a> · <a href="/about">서비스 소개</a> · <a href="/privacy">개인정보처리방침 · 면책 조항</a></p></footer>`;
}

function guruLinks(gurus) {
  return `<ul>${gurus.map((g) => `<li><a href="${esc(guruPath(g.id))}">${esc(guruLabel(g))}</a>${g.firmName ? ` · ${esc(g.firmName)}` : ''}</li>`).join('')}</ul>`;
}

function page(inner) {
  return `<main ${WRAP}><p style="font-weight:800;margin:0">${SITE_NAME}</p>${siteNav()}${inner}${footer()}</main>`;
}

/** v27: 지난 분기 포트폴리오로 가는 링크 */
function pastQuarterLinks(guru, archive) {
  const list = pastPeriods(archive, guru.periodOfReport);
  if (!list.length) return '';
  return `<h2 style="font-size:18px">지난 분기 포트폴리오</h2><ul>${list
    .map((p) => {
      const [ticker, name, weight] = archive.quarters[p].rows[0];
      return `<li><a href="${esc(guruQuarterPath(guru.id, p))}">${esc(searchName(guru))} ${esc(periodLabel(p))} 포트폴리오</a> · 1위 ${esc(tickerLabel(ticker, name, { short: true }))} ${pct(weight)} · ${archive.quarters[p].count.toLocaleString('en-US')}종목</li>`;
    })
    .join('')}</ul>`;
}

export function guruBody(guru, holdings, { stockPages, profile, allGurus, archive = null }) {
  const live = (holdings || []).filter((h) => isStock(h) && h.weight > 0).sort((a, b) => b.weight - a.weight);
  const sold = (holdings || []).filter((h) => isStock(h) && h.kind === 'sell');
  const merged = (holdings || []).filter((h) => isStock(h) && h.kind === 'merged').sort((a, b) => (b.prevValueUsd || 0) - (a.prevValueUsd || 0)).slice(0, 20);
  const q = guruQuarterLabel(guru);
  const count = reportedCount(guru, live.length);
  const total = count.partial ? guru.portfolioValueUsd || 0 : live.reduce((s, h) => s + (h.valueUsd || 0), 0);
  const summary = live.length ? buildGuruSummary({ ...guru, quarterLabel: q }, holdings) : [];
  const commentary = buildGuruCommentary(guru, holdings, { profile });
  const stockCell = (h) => {
    const nameKr = stockPages.get(h.ticker)?.nameKr || getStockMeta(h.ticker)?.nameKr;
    const label = nameKr ? `${nameKr} (${h.ticker})` : `${h.companyName || h.ticker} (${h.ticker})`;
    return stockPages.has(h.ticker) ? `<a href="${esc(stockPath(h.ticker))}">${esc(label)}</a>` : esc(label);
  };
  const rows = live
    .slice(0, 30)
    .map((h) => `<tr><td ${TD}>${stockCell(h)}</td><td ${TD}>${pct(h.weight)}</td><td ${TD}>${esc(formatUsdKr(h.valueUsd))}</td><td ${TD}>${esc(KIND_LABEL_KR[h.kind] || '')}${h.pct != null && (h.kind === 'add' || h.kind === 'reduce') ? ` ${pct(h.pct)}` : ''}</td></tr>`)
    .join('');
  const note = guru.isStale ? filingNote(guru) : null;
  const moveHead = guru.isStale ? `${q} 변동` : '이번 분기';
  const others = (allGurus || []).filter((g) => g.id !== guru.id);
  const sname = searchName(guru);
  // 검색 이름이 DB 표기와 다른 구루(워런/워렌 등)는 DB 를 고친 뒤에도 다른 표기를 제목 옆에 남긴다
  const spellingAlt = SEARCH_NAMES[guru.id]?.name ? SEARCH_NAMES[guru.id].aliases?.[0] : null;
  const alts = [guru.nameKr, spellingAlt, guru.nameEn].filter((x, i, a) => x && x !== sname && a.indexOf(x) === i);
  return page(
    [
      crumbs([{ href: '/', label: '홈' }, { href: '/gurus', label: '구루 도감' }, { label: sname }]),
      `<h1 style="font-size:26px">${esc(sname)} ${esc(searchTopic(guru))}${alts.length ? ` <small>(${esc(alts.join(' · '))})</small>` : ''}</h1>`,
      `<p>${esc(guru.firmName || '')} · ${esc(q)} SEC 13F 공시 기준 · 보유 ${count.total.toLocaleString('en-US')}종목${count.partial ? ` (여기에는 평가액 상위 ${live.length}종목)` : ''}${total > 0 ? ` · 현물 ${esc(formatUsdKr(total))}` : ''}</p>`,
      note ? `<p>${esc(note)}</p>` : '',
      summary.length ? `<h2 style="font-size:18px">${esc(q)} 3줄 요약</h2><ul>${summary.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : '',
      commentary.intro.length ? `<h2 style="font-size:18px">${esc(commentary.introTitle)}</h2>${commentary.intro.map((p) => `<p>${esc(p)}</p>`).join('')}` : '',
      commentary.analysis.length ? `<h2 style="font-size:18px">${esc(commentary.analysisTitle)}</h2>${commentary.analysis.map((p) => `<p>${esc(p)}</p>`).join('')}` : '',
      rows ? `<h2 style="font-size:18px">보유 종목 상위 ${Math.min(30, live.length)}개</h2><table ${TABLE}><thead><tr><th ${TD}>종목</th><th ${TD}>비중</th><th ${TD}>평가액</th><th ${TD}>${esc(moveHead)}</th></tr></thead><tbody>${rows}</tbody></table>` : '',
      sold.length ? `<h2 style="font-size:18px">전량 매도한 종목</h2><p>${sold.map((h) => stockCell(h)).join(', ')}</p>` : '',
      merged.length ? `<h2 style="font-size:18px">인수·합병으로 사라진 종목</h2><ul>${merged.map((h) => `<li>${stockCell(h)}: ${esc(eventNote(h))}</li>`).join('')}</ul>` : '',
      `<h2 style="font-size:18px">${esc(commentary.readingTitle)}</h2><ul>${commentary.reading.map((p) => `<li>${esc(p)}</li>`).join('')}</ul><p style="font-size:13px;color:#52525b">${esc(commentary.note)} 13F를 처음 보신다면 <a href="/guide">13F 공시 가이드</a>를 먼저 읽어 보세요.</p>`,
      guru.filingUrl ? `<p><a href="${esc(guru.filingUrl)}" rel="nofollow noopener">SEC 13F 공시 원문 보기</a></p>` : '',
      pastQuarterLinks(guru, archive),
      readsHtml(articlesForGuru(guru.id)),
      others.length ? `<h2 style="font-size:18px">다른 거장 포트폴리오</h2>${guruLinks(others)}` : '',
    ].join(''),
  );
}

/** v27: 분기별 보유 거장 추이 표와 문장 */
function stockTrendHtml(trend, gurusById, label) {
  if (!trend) return '';
  const who = (ids) => ids.map((id) => gurusById[id]).filter(Boolean).map((g) => `<a href="${esc(guruPath(g.id))}">${esc(searchName(g))}</a>`).join(', ') || '-';
  const rows = [...trend.quarters]
    .reverse()
    .map((q) => `<tr><td ${TD}>${esc(q.label)}</td><td ${TD}>${q.holders}곳</td><td ${TD}>${esc(formatUsdKr(q.valueUsd))}</td><td ${TD}>${who(q.entered)}</td><td ${TD}>${who(q.left)}</td></tr>`)
    .join('');
  return `<h2 style="font-size:18px">${esc(label)} 분기별 보유 거장 추이</h2>${stockTrendSentences(trend, gurusById, label).map((x) => `<p>${esc(x)}</p>`).join('')}<table ${TABLE}><thead><tr><th ${TD}>분기</th><th ${TD}>보유</th><th ${TD}>보유액 합계</th><th ${TD}>새로 담은 곳</th><th ${TD}>모두 판 곳</th></tr></thead><tbody>${rows}</tbody></table><p style="font-size:13px;color:#52525b">${esc(TREND_NOTE(trend.panel))}</p>`;
}

/** v27: 현재가와 거장 보고가 비교 한 문단 */
function stockPriceHtml(info) {
  if (!info) return '';
  const parts = [`${info.asOf ? `${info.asOf.label} ` : ''}주가는 ${info.currentPrice.toFixed(2)}달러입니다.`];
  if (info.avgReported) parts.push(`거장들이 분기 말에 신고한 평균 단가는 ${info.split !== 1 ? `그 뒤의 주식 ${info.split > 1 ? '분할' : '병합'}을 반영해 ` : ''}${info.avgReported.toFixed(2)}달러${info.diffPct === null ? '' : `로, 지금 주가가 ${Math.abs(info.diffPct).toFixed(1)}% ${info.diffPct < 0 ? '낮습니다' : '높습니다'}`}${info.diffPct === null ? '입니다' : ''}.`);
  if (info.r1y !== null) parts.push(`최근 1년 수익률은 ${signedPct(info.r1y)}입니다.`);
  return `<h2 style="font-size:18px">주가와 거장 보고가</h2><p>${esc(parts.join(' '))}</p><p style="font-size:13px;color:#52525b">보고가는 분기 말 평가액을 주식 수로 나눈 값으로, 거장이 실제로 산 가격이 아닙니다. 투자 권유가 아닙니다.</p>`;
}

export function stockBody(stock, { gurusById, quarter, related, trend = null, price = null }) {
  const holders = (stock.holders || []).filter((x) => x.weight > 0);
  // 전량 매도는 청산 표시(kind=sell)로만 센다. 요약줄의 청산 수(stock.exitCount)와 같은 기준.
  const exits = (stock.holders || []).filter((x) => x.kind === 'sell');
  const past = (stock.pastHolders || []).map((x) => ({ ...x, guru: gurusById[x.guruId] })).filter((x) => x.guru);
  const label = stock.nameKr ? `${stock.nameKr} (${stock.ticker})` : `${stock.companyName || stock.ticker} (${stock.ticker})`;
  const q = quarter ? quarterLabelKr(quarter) : '최근 분기';
  const rows = holders
    .map((x) => {
      const g = gurusById[x.guruId];
      return `<tr><td ${TD}>${g ? `<a href="${esc(guruPath(g.id))}">${esc(guruLabel(g))}</a>` : esc(x.guruId)}</td><td ${TD}>${pct(x.weight)}</td><td ${TD}>${esc(KIND_LABEL_KR[x.kind] || '')}${x.pct != null && (x.kind === 'add' || x.kind === 'reduce') ? ` ${pct(x.pct)}` : ''}</td></tr>`;
    })
    .join('');
  return page(
    [
      crumbs([{ href: '/', label: '홈' }, { href: '/consensus', label: '구루 컨센서스' }, { label }]),
      `<h1 style="font-size:26px">${esc(label)} 주식 보유 거장 ${holders.length}곳</h1>`,
      `<p>${esc(stock.companyName || '')}${stock.sector && stock.sector !== '기타' ? ` · ${esc(stock.sector)}` : ''} · ${esc(q)} SEC 13F 공시 기준</p>`,
      stock.desc ? `<p>${esc(stock.desc)}</p>` : '',
      `<p>현재 보유 ${holders.length}곳 · 이번 분기 변동(신규 ${stock.newCount || 0}·확대 ${stock.addCount || 0}·축소 ${stock.reduceCount || 0}·청산 ${stock.exitCount || 0})</p>`,
      rows ? `<h2 style="font-size:18px">${esc(stock.ticker)}를 보유한 거장·기관</h2><table ${TABLE}><thead><tr><th ${TD}>거장·기관</th><th ${TD}>포트폴리오 비중</th><th ${TD}>이번 분기</th></tr></thead><tbody>${rows}</tbody></table>` : '',
      exits.length
        ? `<h2 style="font-size:18px">이번 분기 전량 매도</h2><p>${exits
            .map((x) => gurusById[x.guruId])
            .filter(Boolean)
            .map((g) => `<a href="${esc(guruPath(g.id))}">${esc(g.nameKr || g.nameEn)}</a>`)
            .join(', ')}</p>`
        : '',
      stockTrendHtml(trend, gurusById, stock.nameKr || stock.ticker),
      readsHtml(articlesForStock(stock.ticker)),
      stockPriceHtml(price),
      past.length
        ? `<h2 style="font-size:18px">지난 분기 자료 기준 보유</h2><p>이번 분기 13F가 확인되지 않아 위 집계에서 뺀 곳입니다.</p><ul>${past
            .map((x) => `<li><a href="${esc(guruPath(x.guru.id))}">${esc(guruLabel(x.guru))}</a> · ${esc(quarterLabelKr(periodQuarter(x.period)))} 기준 ${pct(x.weight)}</li>`)
            .join('')}</ul>`
        : '',
      related?.length ? `<h2 style="font-size:18px">함께 보유하거나 같은 섹터의 다른 종목</h2><ul>${related.map((s) => `<li><a href="${esc(stockPath(s.ticker))}">${esc(s.nameKr ? `${s.nameKr} (${s.ticker})` : `${s.companyName} (${s.ticker})`)}</a> · ${s.holderCount}곳</li>`).join('')}</ul>` : '',
    ].join(''),
  );
}

const NOT_FOUND_META = { ...STATIC_PAGES.home, title: `페이지를 찾을 수 없어요 | ${SITE_NAME}`, path: null, index: false };
function notFoundBody() {
  return page(`<h1 style="font-size:26px">찾으시는 페이지가 없어요</h1><p>주소가 바뀌었거나 잘못 입력된 것 같아요.</p><p><a href="/">홈으로</a> · <a href="/gurus">구루 도감</a> · <a href="${READ_PATH}">읽을거리</a></p>`);
}

function homeBody(data, topStocks) {
  return page(
    [
      `<h1 style="font-size:26px">월가 거장들의 13F 포트폴리오</h1>`,
      `<p>${esc(STATIC_PAGES.home.description)}</p>`,
      `<p><a href="${KOREA_FUNDS_PATH}">국민연금·한국투자공사 미국주식 보유 종목 보기</a></p>`,
      `${h2('읽을거리')}${articleList(ARTICLES)}`,
      data.gurus.length ? `<h2 style="font-size:18px">구루 도감 · ${data.gurus.length}곳</h2>${guruLinks(data.gurus)}` : '',
      topStocks.length ? `<h2 style="font-size:18px">거장들이 가장 많이 보유한 종목</h2><ul>${topStocks.map((s) => `<li><a href="${esc(stockPath(s.ticker))}">${esc(s.nameKr ? `${s.nameKr} (${s.ticker})` : `${s.companyName} (${s.ticker})`)}</a> · ${s.holderCount}곳</li>`).join('')}</ul>` : '',
    ].join(''),
  );
}

const ABOUT_LINEUP = [
  ['한국 투자자 관심 1순위', 7, '워런 버핏, 국민연금, 캐시 우드, 마이클 버리, 드러켄밀러, 빌 애크먼, 레이 달리오'],
  ['가치·집중 투자', 12, '하워드 막스, 세스 클라만, 모니시 파브라이, 리 루, 테리 스미스, 조엘 그린블라트 등'],
  ['행동주의·이벤트', 5, '칼 아이칸, 넬슨 펠츠, 대니얼 로브, 폴 싱어, 크리스토퍼 혼'],
  ['성장·테크', 6, '타이거 글로벌, 론 파인, 코투, 바이킹 글로벌, 알티미터, 켄 피셔'],
  ['매크로', 3, '조지 소로스, 데이비드 테퍼, 빌 게이츠 재단'],
  ['국부펀드·중앙은행·대학기금', 5, '한국투자공사(KIC), 사우디 PIF, 테마섹, 스위스 중앙은행, 하버드 대학기금'],
  ['퀀트·멀티스트래티지', 5, '르네상스, 시타델, 포인트72, 투시그마, 밀레니엄'],
  ['글로벌 테크·AI·패밀리 오피스', 4, '베일리 기포드, 시추에이셔널 어웨어니스, 드래고니어, 마이클 델 재단'],
];

const GUIDE_FAQ = [
  ['13F에 나온 종목을 지금 따라 사도 되나요?', '13F는 분기 말 기준 스냅샷이 최대 45일 늦게 공개되는 자료입니다. 공시가 뜬 시점에는 이미 매도했거나 평균 매수 단가가 현재 주가와 크게 다를 수 있습니다. 거장의 투자 논리를 이해하는 참고 자료로 활용하고 매매 판단은 직접 해야 합니다.'],
  ['데이터는 언제 업데이트되나요?', '매주 월요일 오전 9시(한국 시간)에 SEC EDGAR를 확인해 새 공시와 정정 공시를 반영합니다. 주요 제출 마감은 2월·5월·8월·11월 중순입니다.'],
  ['뉴스에서 본 매매가 왜 여기엔 없나요?', '13F는 미국 상장 주식과 일부 ETF·옵션 같은 13(f) 증권만 담습니다. 해외 상장 주식, 공매도, 채권, 현금, 비상장 지분은 제외되며 기밀 처리 승인을 받은 포지션은 나중에 공개되기도 합니다.'],
  ['국민연금은 왜 컨센서스 집계에서 빠지나요?', '국민연금·국부펀드·대학기금 같은 기관은 수백~수천 종목을 분산 보유해 거장 컨센서스에 포함하면 거의 모든 종목의 보유 수가 1씩 부풉니다. 따라서 도감·검색에는 표시하되 컨센서스에서는 별도로 비교합니다.'],
  ['공시 금액이 실제 매수 금액인가요?', '아닙니다. 공시 금액은 분기 말 시장가로 평가한 보유 평가액입니다. 언제 얼마에 매수했는지 정확한 평단가는 13F로 알 수 없습니다.'],
];

function guideStaticHtml() {
  return [
    `<p>실제 공시로 확인한 사례는 <a href="${READ_PATH}">읽을거리</a>에 모았습니다.</p>`,
    `<h2 style="font-size:18px">1. Form 13F-HR 공시란 무엇인가요?</h2>`,
    `<p>Form 13F는 미국 증권거래법 13(f)조에 따라 운용 재량이 있는 13(f) 증권을 1억 달러 이상 운용하는 기관투자자가 매 분기 미국 증권거래위원회(SEC)에 제출하는 보유 내역 보고서입니다. 헤지펀드, 자산운용사, 연기금, 보험사, 국부펀드 등이 제출 대상이며 누구나 SEC EDGAR에서 원문을 무료로 열람할 수 있습니다.</p>`,
    `<ul><li>포함되는 자산: 미국 거래소 상장 주식, 일부 ETF, 상장 콜·풋 옵션, 일부 전환사채</li><li>제외되는 자산: 공매도(숏) 포지션, 해외 상장 주식, 대부분의 채권, 현금, 비상장 기업 지분, 원자재·선물</li><li>금액 단위: 2023년부터 달러 단위로 보고하며 13F ARCADE는 억·만 달러 단위로 환산해 표시합니다.</li></ul>`,
    `<h2 style="font-size:18px">2. 13F 공시 읽는 법과 핵심 지표</h2>`,
    `<p>13F 마감일은 분기 종료 후 45일입니다. 3월 말 보유분은 5월 중순, 6월 말은 8월 중순, 9월 말은 11월 중순, 12월 말은 다음 해 2월 중순까지 공개되므로 화면에 보이는 포트폴리오는 최대 4개월 반 전의 스냅샷일 수 있습니다. 분기 중간에 샀다가 판 종목은 흔적이 남지 않으며 정정 공시(13F-HR/A)가 올라오면 수치가 바뀔 수 있습니다.</p>`,
    `<ul><li>콜·풋 옵션 해석 주의: 옵션 금액은 프리미엄이 아니라 기초자산 주식의 명목가치입니다. 풋옵션은 하락 베팅이 아니라 보유 주식을 방어하는 헤지 목적일 수 있습니다. 13F ARCADE는 비중·컨센서스·MBTI 집계를 현물 주식만으로 계산하고 옵션은 별도로 표시합니다.</li><li>상위 5종목 집중도: 현물 보유액 중 비중이 가장 큰 5종목의 합산 비율입니다. 집중 투자자는 60~90%대로 높고, 퀀트는 10% 안팎으로 낮습니다. 연기금은 초대형주 비중 때문에 20%대가 나옵니다.</li><li>연속 매수(Streaks): 최근 최대 6개 분기를 연결해 주식 수 기준으로 몇 분기 연속 늘렸는지, 줄였는지 계산합니다. 주가 상승만으로 평가액이 늘어난 경우는 매수로 세지 않습니다.</li></ul>`,
    `<h2 style="font-size:18px">3. 미국주식 투자자를 위한 세금·수수료 기초</h2>`,
    `<p>13F 공시를 참고해 미국주식을 직접 매매할 때는 세금과 부대비용 구조를 함께 이해해야 합니다. 아래 내용은 한국 거주 개인투자자 기준의 일반적인 개념 정리이며, 개별 과세 판단은 국세청 및 세무 전문가 안내를 확인하세요.</p>`,
    `<ul><li>해외주식 양도소득세: 연간(1월 1일~12월 31일 결제 기준) 해외주식 매매차익에서 매매차손을 상계한 뒤 연 250만 원 기본공제를 적용하고, 초과 금액에 대해 지방소득세 포함 22%를 다음 해 5월에 신고·납부합니다.</li><li>배당소득세: 미국 상장 주식의 현금 배당은 현지에서 15%가 원천징수된 뒤 입금됩니다. 한국 내 금융소득(이자+배당)이 연 2,000만 원을 초과하면 금융소득종합과세 대상이 됩니다.</li><li>환전 스프레드 및 거래수수료: 원화를 달러로 바꿀 때 발생하는 환율 우대율(스프레드)과 증권사별 해외주식 거래수수료, 매도 시 SEC 수수료(극소액) 등이 누적 수익률에 영향을 줍니다.</li></ul>`,
    `<h2 style="font-size:18px">4. ETF 투자 vs 거장 13F 포트폴리오 활용 비교</h2>`,
    `<p>S&amp;P500(SPY·VOO)이나 나스닥100(QQQ) 같은 광역 지수 ETF는 낮은 총보수와 자동 분산, 실시간 시장 반영이 강점입니다. 반면 월가 거장의 13F 포트폴리오는 고집중 아이디어 발굴과 섹터 자금 흐름 파악에는 유용하지만, 45일 공시 시차와 분기 리밸런싱 간격 때문에 그대로 복제하면 슬리피지와 변동성이 커질 수 있습니다.</p>`,
    `<ul><li>지수 ETF: 낮은 보수, 자동 분산, 분기·반기 기계적 리밸런싱, 시장 평균 수익률 추구</li><li>거장 13F 참고: 확신 종목 집중도 확인, 신규 매수·연속 매집 아이디어 탐색, 리스크 헤지(옵션) 흐름 관찰</li><li>실전 활용 팁: 핵심 자산은 분산 ETF로 두면서 13F는 관심 기업을 추려내는 리서치 출발점으로 활용하는 접근이 일반적입니다.</li></ul>`,
    `<h2 style="font-size:18px">5. 자주 묻는 질문</h2>`,
    `<dl>${GUIDE_FAQ.map(([q, a]) => `<dt style="font-weight:700;margin-top:10px">Q. ${esc(q)}</dt><dd style="margin:4px 0 0 0">${esc(a)}</dd>`).join('')}</dl>`,
    `<p style="margin-top:16px"><strong>면책 조항:</strong> 13F ARCADE의 모든 정보는 미국 SEC 공식 공시를 정리한 참고 자료이며 특정 종목의 매수·매도를 권유하는 투자 조언이 아닙니다. <a href="/gurus">구루 도감</a> · <a href="/radar">13F 레이더</a> · <a href="/ranking">13F 순위</a> · <a href="/privacy">개인정보처리방침 · 면책 조항</a></p>`,
  ].join('');
}

export function privacyStaticHtml(now = new Date()) {
  const { effectiveDate, notices } = privacyTimeline(now);
  return [
    `<p>${esc(SITE_NAME)}(${esc(SITE_HOST)}, 이하 "서비스")는 이용자의 개인정보를 꼭 필요한 만큼만 수집하고, 목적이 달성되면 지체 없이 파기합니다. 시행일: ${esc(effectiveDate)}.</p>`,
    ...notices.map((n) => `<h2 style="font-size:18px">${esc(n.title)}</h2><ul>${n.items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`),
    `<h2 style="font-size:18px">1. 수집하는 개인정보 항목 및 수집 방법</h2>`,
    `<ul><li>13F 공시 알림 신청(선택): 이메일 주소, 신청 화면(홈·구루 상세), 신청 구루 식별값, 신청 일시, 유입 경로(utm 값·이전 도메인·최초 경로). 이용자가 직접 입력하고 동의했을 때만 수집하며, 유입 경로는 신청 전 기기 로컬 저장소에 최대 30일 보관되고 신청하지 않으면 이용자별로 서버에 저장되지 않습니다(아래 기능 이용 횟수의 합계는 제외).</li><li>로그인(선택): 투자성향 결과 저장을 위해 카카오·구글 로그인을 이용할 때 제공자가 전달하는 계정 식별값, 이메일, 저장한 투자성향 유형을 보관합니다.</li><li>방문 통계(자동): Vercel Web Analytics로 페이지 경로, 유입 경로, 국가, 브라우저·기기 종류를 집계합니다. 쿠키를 사용하지 않으며 개인을 식별하지 않는 통계 형태만 확인합니다.</li><li>13F 예측 게임(선택): ${esc(PRIVACY_GAMES.predict)}</li><li>기능 이용 횟수(자동): ${esc(PRIVACY_GAMES.counts)}</li><li>브라우저 저장소(localStorage): 투자성향 테스트 결과는 이용자 기기에 저장되며 서버로 자동 전송되지 않습니다.</li></ul>`,
    `<h2 style="font-size:18px">2. 개인정보의 이용 목적</h2>`,
    `<ul><li>알림 이메일: 신청 확인(환영) 메일 1회, 새 13F 공시 주간 요약 발송(새 공시가 올라온 주의 월요일 아침), 알림 수요 통계 파악</li><li>로그인 정보: 투자성향 결과 저장 및 불러오기</li><li>방문 통계: 인기 페이지와 유입 경로 파악을 통한 서비스 품질 개선</li></ul>`,
    `<p>수집한 이메일은 별도 사전 고지 및 명시적 동의 없이 광고성 정보 발송이나 제3자 제공에 사용하지 않습니다.</p>`,
    `<h2 style="font-size:18px">3. 보관 기간, 수신 거부 및 철회</h2>`,
    `<ul><li>알림 이메일은 수신 거부(구독 철회) 시까지 보관하며, 철회 요청 즉시 또는 서비스 종료 시 지체 없이 파기합니다.</li><li>모든 알림 메일 하단의 수신 거부 링크를 누르거나 회신해 철회할 수 있으며, 언제든 개인정보 열람·정정·삭제·처리 정지를 요청할 수 있습니다.</li><li>로그인 정보는 회원 탈퇴 요청 시 지체 없이 삭제합니다.</li></ul>`,
    `<h2 style="font-size:18px">4. 처리 위탁과 국외 이전</h2>`,
    `<ul><li>Supabase Inc. — 데이터베이스 및 로그인 인증(저장 위치: 대한민국 서울 리전)</li><li>${esc(PRIVACY_GAMES.kakao)}</li><li>Vercel Inc.(미국) — 웹사이트 호스팅 및 쿠키리스 방문 통계</li><li>Resend(Plus Five Five, Inc., 미국) — 13F 알림 이메일 발송(수신 거부 시까지 메일 발송 시 네트워크 전송)</li></ul>`,
    `<h2 style="font-size:18px">5. 쿠키, 광고 및 제휴 링크 고지</h2>`,
    `<p>서비스에는 Google AdSense 및 카카오 애드핏(AdFit) 광고가 게재될 수 있습니다. Google을 포함한 제3자 광고 사업자는 DART 쿠키 등 쿠키를 사용해 이용자의 본 사이트 및 타 사이트 방문 기록을 바탕으로 맞춤형 광고를 제공할 수 있습니다.</p>`,
    `<ul><li>Google 맞춤 광고 설정 해제: <a href="https://adssettings.google.com" rel="noopener noreferrer">adssettings.google.com</a></li><li>Google 광고 및 쿠키 기술 안내: <a href="https://policies.google.com/technologies/ads" rel="noopener noreferrer">policies.google.com/technologies/ads</a></li><li>제3자 광고 네트워크 맞춤형 광고 옵트아웃: <a href="https://www.aboutads.info/choices/" rel="noopener noreferrer">aboutads.info/choices</a></li><li>브라우저 설정에서 쿠키 저장을 거부하거나 삭제할 수 있으며, 카카오 애드핏 광고 역시 브라우저 쿠키 차단 설정으로 제어할 수 있습니다.</li><li>제휴 링크 고지: 구루 상세의 도서 추천 링크가 표시되는 경우 쿠팡 파트너스 등 제휴 마케팅 링크가 포함될 수 있으며, 이에 따른 일정액의 수수료를 제공받을 수 있습니다.</li></ul>`,
    `<h2 style="font-size:18px">6. 개인정보 보호책임자 및 문의</h2>`,
    `<p>개인정보 열람·정정·삭제·침해 관련 문의: ${CONTACT_EMAIL ? `<a href="mailto:${esc(CONTACT_EMAIL)}">${esc(CONTACT_EMAIL)}</a>` : '알림 메일 회신'}. 외부 상담은 개인정보침해 신고센터(118) 또는 개인정보 분쟁조정위원회(1833-6972)를 이용할 수 있습니다.</p>`,
    `<h2 style="font-size:18px">7. 면책 조항</h2>`,
    `<ul><li>보유 종목·금액은 미국 SEC EDGAR Form 13F-HR 공식 공시를 정리한 자료이며, CUSIP→티커 변환에는 OpenFIGI를 사용합니다.</li><li>13F는 분기 종료 후 최대 45일 뒤 공개되는 과거 시점 자료로 현재 보유 상태와 다를 수 있으며, 공매도·해외 주식·채권·현금은 포함되지 않습니다.</li><li>자동 수집·변환 과정의 지연이나 오류 가능성이 있으며 정보의 완전성과 정확성을 보증하지 않습니다.</li><li>서비스의 모든 내용(순위, 컨센서스, 레이더, 요약, 투자성향 테스트)은 정보 제공 목적이며 투자 조언이 아닙니다. 모든 투자 판단과 결과의 책임은 이용자 본인에게 있습니다.</li></ul>`,
  ].join('');
}

function aboutStaticHtml(data) {
  const lineupTotal = ABOUT_LINEUP.reduce((s, [, n]) => s + n, 0);
  const liveCount = data?.gurus?.length || lineupTotal;
  const rows = ABOUT_LINEUP.map(([name, n, ex]) => `<tr><td ${TD}><strong>${esc(name)}</strong></td><td ${TD}>${n}곳</td><td ${TD}>${esc(ex)}</td></tr>`).join('');
  return [
    `<h2 style="font-size:18px">기획 의도</h2>`,
    `<p>"버핏이 애플을 줄였다", "버리가 풋옵션을 매수했다" 같은 헤드라인은 매 분기 쏟아지지만, 원문인 SEC 13F는 영어로 된 방대한 XML 표여서 일반 투자자가 직접 검증하기 어렵습니다. 그 과정에서 옵션의 명목가치를 실제 베팅 금액처럼 과장하거나 분기 시차를 놓치는 오해가 반복됩니다.</p>`,
    `<p>13F ARCADE는 SEC EDGAR 원문 공시를 그대로 수집해 한국어로 오해 없이 정리하는 것을 목표로 합니다. 개별 기관의 포트폴리오뿐만 아니라 여러 거장이 동시에 사거나 판 종목(컨센서스), 여러 분기 연속으로 수량을 늘린 종목(연속 매수), 섹터 자금 흐름, 투자 성향 비교를 한곳에서 제공합니다.</p>`,
    ...ABOUT_OPERATOR.map((s) => `<h2 id="${s.id}" style="font-size:18px">${esc(s.title)}</h2>${(s.paras || []).map((t) => `<p>${esc(t)}</p>`).join('')}${s.items ? `<ul>${s.items.map((t) => `<li>${inlineHtml(t)}</li>`).join('')}</ul>` : ''}`),
    `<h2 style="font-size:18px">기관 선정 기준 및 라인업 요약 (현재 활성 ${liveCount}곳 · 전체 후보군 ${lineupTotal}곳)</h2>`,
    `<ul><li>한국 투자자가 자주 찾는 대표 거장과 투자 철학이 뚜렷한 운용사를 우선 선정했으며, 비교 기준이 되는 연기금·국부펀드·중앙은행·대학기금·퀀트도 함께 포함합니다.</li><li>모든 기관은 SEC EDGAR 고유번호(CIK)와 실제 기관명을 대조해 검증하고 실제 13F-HR 제출 이력이 확인된 곳만 수록합니다.</li><li>국민연금·국부펀드·중앙은행·대학기금·재단 등 광범위 분산 기관은 거장 컨센서스 왜곡을 막기 위해 별도 비교하며, 초대형 퀀트·인덱스형 기관 역시 기본 컨센서스에서 분리합니다.</li></ul>`,
    `<table ${TABLE}><thead><tr><th ${TD}>분야</th><th ${TD}>기관 수</th><th ${TD}>대표 기관</th></tr></thead><tbody>${rows}</tbody></table>`,
    `<h2 style="font-size:18px">주간 자동 동기화 및 검증 절차</h2>`,
    `<ol><li>매주 월요일 오전 9시(한국 시간) SEC EDGAR에서 추적 기관의 최신 13F-HR 및 정정 공시(13F-HR/A)를 점검합니다.</li><li>보유 내역 XML을 내려받아 분할 보고된 동일 종목을 합산하고, 콜·풋 옵션은 현물 주식과 분리합니다.</li><li>CUSIP 코드를 OpenFIGI로 티커에 매핑하며, 연결되지 않는 항목은 임의 추정 없이 미매핑으로 표시합니다.</li><li>기관명 일치, 표지 합계와 종목 합계 대조, 티커 매핑 비율, 급격한 감소 여부를 검증해 모두 통과한 경우에만 스냅샷을 갱신합니다.</li><li>최근 최대 6개 분기 데이터를 연결해 신규·확대·축소·청산 및 연속 매수·매도 분기 수를 계산합니다.</li></ol>`,
    `<p><strong>면책 조항:</strong> 13F ARCADE는 정보 제공 서비스이며 특정 종목의 매수·매도를 권유하거나 투자 조언을 하지 않습니다. 자세한 한계와 개인정보 정책은 <a href="/guide">13F 공시 가이드</a>와 <a href="/privacy">개인정보처리방침 · 면책 조항</a>을 참고해 주세요.${CONTACT_EMAIL ? ` 제휴·문의: <a href="mailto:${esc(CONTACT_EMAIL)}">${esc(CONTACT_EMAIL)}</a>` : ''}</p>`,
  ].join('');
}

function radarStaticHtml(data, { prices = null, signals = null, stockPages = new Map() } = {}) {
  const ready = data?.status === 'ready' && data.gurus?.length > 0;
  const liveSignals = freshSignals(signals?.signals, 5);
  const discounts = ready && prices ? buildDiscountPicks(data, prices, { limit: 12 }) : [];
  const streak = ready ? buildStreakRadar(data, { limit: 10 }) : { accumulating: [], turnaroundSells: [] };
  const options = ready ? buildOptionRadar(data, { limit: 8 }) : { puts: [], calls: [], totalPuts: 0, totalCalls: 0, totalPutValueUsd: 0, totalCallValueUsd: 0 };
  const sectors = ready ? buildSectorMoneyMove(data) : [];
  const cell = (t, nameKr, companyName) => {
    const label = nameKr ? `${nameKr} (${t})` : `${companyName || t} (${t})`;
    return stockPages.has(t) ? `<a href="${esc(stockPath(t))}">${esc(label)}</a>` : esc(label);
  };
  const priced = priceAsOf(prices);
  return [
    `<p>13F 레이더는 분기별 SEC 13F 공시 데이터에 평일 주가 스냅샷${priced ? `(${esc(priced.label)} 기준)` : ''}을 결합해 거장들의 평균 보고가보다 할인 거래되는 미국주식, 여러 분기 연속 매집 종목, 섹터별 자금 이동, 풋·콜 옵션 포지션을 한눈에 보여 주는 분석 허브입니다.</p>`,
    discounts.length
      ? `<h2 style="font-size:18px">거장 보고가 대비 할인 미국주식 TOP ${discounts.length}</h2><table ${TABLE}><thead><tr><th ${TD}>종목</th><th ${TD}>주가</th><th ${TD}>보고가 평균</th><th ${TD}>할인율</th><th ${TD}>보유/매수 거장</th></tr></thead><tbody>${discounts
          .map((d) => `<tr><td ${TD}>${cell(d.ticker, d.nameKr, d.companyName)}</td><td ${TD}>$${d.currentPrice}</td><td ${TD}>$${d.reportedPrice}</td><td ${TD}>${d.discountPct}%</td><td ${TD}>${d.holderCount}곳 / ${d.buyCount}곳</td></tr>`)
          .join('')}</tbody></table>`
      : `<h2 style="font-size:18px">거장보다 싼 미국주식 분석 기준</h2><p>분기 말 SEC 13F 공시의 평가액÷보유주식 수로 산출한 거장별 보고가 평균과 최신 일일 종가를 비교합니다. 액면분할 등 극단적 괴리(-75% 미만 또는 +300% 초과)는 자동 제외하며, 현재가가 보고가보다 낮은 종목을 할인율 순으로 정렬합니다.</p>`,
    streak.accumulating.length
      ? `<h2 style="font-size:18px">2분기 이상 연속 매집 종목 TOP ${streak.accumulating.length}</h2><ul>${streak.accumulating
          .map((a) => `<li>${cell(a.ticker, a.nameKr, a.companyName)} · 최대 ${a.maxStreak}분기 연속 매집 · ${a.guruCount}곳 참여 (평균 비중 ${pct(a.avgWeight)})</li>`)
          .join('')}</ul>`
      : `<h2 style="font-size:18px">연속 매집 및 장기 보유 변심 추적</h2><p>주가가 올라 평가액만 커진 경우는 제외하고, 오직 주식 수 기준으로 2분기 이상 연속 확대한 종목을 연속 매집 레이더로 추립니다. 반대로 4분기 이상 보유하던 종목을 축소·청산한 경우 변심 시그널로 별도 표시합니다.</p>`,
    sectors.length
      ? `<h2 style="font-size:18px">섹터별 13F 자금 이동 요약</h2><table ${TABLE}><thead><tr><th ${TD}>섹터</th><th ${TD}>전분기 대비 증감</th><th ${TD}>매수/매도 건수</th><th ${TD}>현재 보유 평가액</th></tr></thead><tbody>${sectors
          .slice(0, 10)
          .map((s) => `<tr><td ${TD}>${esc(s.sector)}</td><td ${TD}>${s.netDeltaPct !== null ? `${s.netDeltaPct > 0 ? '+' : ''}${s.netDeltaPct}%` : '-'}</td><td ${TD}>${s.buyCount} / ${s.sellCount}</td><td ${TD}>${esc(formatUsdKr(s.currentValueUsd))}</td></tr>`)
          .join('')}</tbody></table>`
      : '',
    options.puts.length || options.calls.length
      ? `<h2 style="font-size:18px">월가 풋·콜 옵션 포지션 요약</h2><p>집계된 현행 풋옵션 ${options.totalPuts}건(${esc(formatUsdKr(options.totalPutValueUsd))}), 콜옵션 ${options.totalCalls}건(${esc(formatUsdKr(options.totalCallValueUsd))}). 옵션 금액은 프리미엄이 아니라 기초자산의 명목가치이며, 풋옵션은 포트폴리오 방어(헤지) 목적일 수 있습니다.</p>${options.puts.length ? `<p>주요 풋옵션 기초자산: ${options.puts.slice(0, 5).map((p) => `${cell(p.ticker, p.nameKr, p.companyName)}(${p.guruCount}곳)`).join(', ')}</p>` : ''}${options.calls.length ? `<p>주요 콜옵션 기초자산: ${options.calls.slice(0, 5).map((c) => `${cell(c.ticker, c.nameKr, c.companyName)}(${c.guruCount}곳)`).join(', ')}</p>` : ''}`
      : `<h2 style="font-size:18px">풋·콜 옵션 레이더 읽는 법</h2><p>13F 공시에는 콜·풋 옵션의 행사가격과 만기 정보가 없으며 금액은 기초자산 명목가치로 기재됩니다. 따라서 13F ARCADE는 현물 주식 지표와 옵션 지표를 철저히 분리해 제공합니다.</p>`,
    liveSignals.length
      ? `<h2 style="font-size:18px">최근 구루 실시간 발언 · SEC 속보 TOP ${liveSignals.length}</h2><ul>${liveSignals
          .map((sig) => `<li><strong>${esc(sig.guruNameKr || sig.guruId)}</strong> · ${esc(sig.titleKr)} (${esc(String(sig.publishedAt || '').slice(0, 10))}) — ${esc(sig.summaryKr || '')}</li>`)
          .join('')}</ul>`
      : '',
    `<h2 style="font-size:18px">데이터 해석 유의사항 및 면책 조항</h2>`,
    `<p>SEC 13F는 분기 말 스냅샷이 최대 45일 뒤 공개되는 지연 공시입니다. 거장 보고가는 실제 매수 평단가가 아니라 분기 말 종가 기준 평가 단가이므로 현재 주가와 차이가 날 수 있으며, 할인율 수치는 저평가나 매수 추천을 의미하지 않습니다. 자세한 공시 구조는 <a href="/guide">13F 공시 가이드</a>에서 확인하세요. 모든 투자 판단과 책임은 이용자 본인에게 있습니다.</p>`,
    `<p>함께 보기: <a href="/consensus">구루 컨센서스</a> · <a href="/ranking">13F 순위</a> · <a href="/themes">테마별 월가 픽</a> · <a href="/vs">구루 VS 대결</a></p>`,
  ].join('');
}

function rankingStaticHtml(data, { timeMachine = null } = {}) {
  const ready = data?.status === 'ready' && data.gurus?.length > 0;
  const aum = ready ? buildRanking(data, 'aum', { limit: 15 }) : [];
  const focus = ready ? buildRanking(data, 'concentration', { limit: 10 }) : [];
  const ret1y = ready && timeMachine ? buildRanking(data, 'return1y', { limit: 10, timeMachine: { status: 'ready', ...timeMachine } }) : [];
  const newbuys = ready ? buildRanking(data, 'newbuys', { limit: 10 }) : [];
  return [
    `<p>13F 순위 페이지는 SEC 13F-HR 공식 공시를 제출한 월가 거장·헤지펀드·연기금·국부펀드 포트폴리오를 운용 규모(AUM), 상위 5종목 집중도, 분기 신규 매수 활동성, 공시를 보고 1년 동안 따라 샀을 때의 결과 등 여러 기준으로 정렬해 비교할 수 있는 랭킹 보드입니다.</p>`,
    aum.length
      ? `<h2 style="font-size:18px">현물 운용 규모(AUM) TOP ${aum.length}</h2><table ${TABLE}><thead><tr><th ${TD}>순위</th><th ${TD}>거장·기관</th><th ${TD}>현물 규모</th><th ${TD}>Top5 집중도</th><th ${TD}>공시 분기</th></tr></thead><tbody>${aum
          .map((r) => `<tr><td ${TD}>${r.rank}</td><td ${TD}><a href="${esc(guruPath(r.guru.id))}">${esc(guruLabel(r.guru))}</a></td><td ${TD}>${esc(formatUsdKr(r.value))}</td><td ${TD}>${pct(r.guru.top5Weight)}</td><td ${TD}>${esc(guruQuarterLabel(r.guru))}</td></tr>`)
          .join('')}</tbody></table>`
      : `<h2 style="font-size:18px">운용 규모(AUM) 비교 기준</h2><p>현물 주식(STOCK) 평가액 합계를 기준으로 순위를 산출하며, 콜·풋 옵션 명목가치와 공시되지 않는 채권·현금·해외 상장 주식은 제외됩니다. 연기금·국부펀드와 집중 투자 헤지펀드의 규모 차이를 한눈에 파악할 수 있습니다.</p>`,
    focus.length
      ? `<h2 style="font-size:18px">상위 5종목 초집중도 TOP ${focus.length}</h2><table ${TABLE}><thead><tr><th ${TD}>순위</th><th ${TD}>거장·기관</th><th ${TD}>Top5 비중</th><th ${TD}>현물 규모</th></tr></thead><tbody>${focus
          .map((r) => `<tr><td ${TD}>${r.rank}</td><td ${TD}><a href="${esc(guruPath(r.guru.id))}">${esc(guruLabel(r.guru))}</a></td><td ${TD}>${pct(r.value)}</td><td ${TD}>${esc(formatUsdKr(r.guru.portfolioValueUsd))}</td></tr>`)
          .join('')}</tbody></table>`
      : `<h2 style="font-size:18px">상위 5종목 집중도(Focus) 읽는 법</h2><p>현물 보유액 중 비중이 큰 상위 5종목이 차지하는 비율입니다. 60~90%대 기관은 소수 종목에 몰아 담는 곳이고, 10% 안팎인 기관은 수천 종목에 나눠 담는 퀀트입니다.</p>`,
    ret1y.length
      ? `<h2 style="font-size:18px">공시를 보고 1년 동안 따라 샀다면 TOP ${ret1y.length}</h2><p>1년 전부터 13F가 공개된 다음 거래일마다 비중 그대로 갈아탔다고 친 결과입니다. 배당은 넣고 세금·수수료·환율은 뺐습니다. 옵션과 주가를 구하지 못한 종목은 빼고 계산해, 13F 비중 가운데 몇 퍼센트를 담았는지도 함께 적었습니다. 거장의 실제 수익률이 아닙니다. 자세한 계산은 <a href="/timemachine">따라사기 타임머신</a>에 있습니다.</p><table ${TABLE}><thead><tr><th ${TD}>순위</th><th ${TD}>거장·기관</th><th ${TD}>1년 결과</th><th ${TD}>S&amp;P 500 ETF 대비</th><th ${TD}>담은 비중</th></tr></thead><tbody>${ret1y
          .map((r) => `<tr><td ${TD}>${r.rank}</td><td ${TD}><a href="${esc(guruPath(r.guru.id))}">${esc(guruLabel(r.guru))}</a></td><td ${TD}>${r.value > 0 ? '+' : ''}${r.value}%</td><td ${TD}>${r.vsSpy !== null ? `${r.vsSpy > 0 ? '+' : ''}${r.vsSpy}%p` : '-'}</td><td ${TD}>${r.coveragePct}%</td></tr>`)
          .join('')}</tbody></table>`
      : `<h2 style="font-size:18px">1년 따라 산 결과를 계산하는 방법</h2><p>1년 전부터 13F가 공개된 다음 거래일마다 비중 그대로 갈아탔다고 치고 계산합니다. 과거의 결과이며 거장의 실제 수익률이나 미래 수익을 뜻하지 않습니다.</p>`,
    newbuys.length
      ? `<h2 style="font-size:18px">이번 분기 신규 매수 활발 TOP ${newbuys.length}</h2><ul>${newbuys
          .map((r) => `<li>${r.rank}위 <a href="${esc(guruPath(r.guru.id))}">${esc(guruLabel(r.guru))}</a> · 신규 ${r.value}종목${r.newBuys.tickers.length ? ` (${esc(r.newBuys.tickers.join(', '))})` : ''}</li>`)
          .join('')}</ul>`
      : `<h2 style="font-size:18px">신규 매수·분기 성장률 해석</h2><p>직전 분기 대비 새로 편입한 현물 종목 수와 포트폴리오 평가액 증감률(QoQ)은 최근 공시를 제출한 정상 상태 기관을 대상으로 집계합니다. 2분기 이상 공시가 지연된 기관은 최신 활동 순위에서 제외합니다.</p>`,
    `<h2 style="font-size:18px">순위 활용 안내 및 면책 조항</h2>`,
    `<p>모든 순위는 미국 SEC EDGAR 공식 13F-HR 현물 주식 보고를 기준으로 작성됩니다. 13F는 분기 말 기준 최대 45일 지연 공시이며 해외 주식·채권·현금·공매도는 반영되지 않습니다. 특정 기관이나 종목의 투자 성과를 보장하거나 매수·매도를 권유하지 않는 참고 자료입니다. 더 자세한 해석 기준은 <a href="/guide">13F 공시 가이드</a>를 확인하세요.</p>`,
    `<p>함께 보기: <a href="/radar">13F 레이더</a> · <a href="/consensus">구루 컨센서스</a> · <a href="/gurus">구루 도감</a> · <a href="/season">공시 시즌</a></p>`,
  ].join('');
}

/** v32: 화면(GuruMoves.jsx)과 같은 계산. 전에는 기관 이름과 제출일만 있고 매매가 하나도 없었다 */
function feedStaticHtml(data, { stockPages = new Map() } = {}) {
  const { rows, late } = buildGuruMoves(data);
  const cell = (moves) =>
    moves.length
      ? moves.map((m) => `${m.ticker && stockPages.has(m.ticker) ? `<a href="${esc(stockPath(m.ticker))}">${esc(m.label)}</a>` : esc(m.label)} ${esc(m.change)}${m.gone ? '*' : ''}`).join(', ')
      : '없음';
  const link = (r) => `<a href="${esc(guruPath(r.guru.id))}">${esc(r.name)}</a>`;
  return [
    rows.length
      ? `<h2 style="font-size:18px">거장별로 늘린 종목·줄인 종목</h2><p>${esc(FEED_NOTE)} <a href="/read/spinoff-looks-like-new-buy">분사와 신규 매수의 착시</a></p><table ${TABLE}><thead><tr><th ${TD}>거장·기관</th><th ${TD}>늘린 종목</th><th ${TD}>줄인 종목</th><th ${TD}>분기 · SEC 제출일</th></tr></thead><tbody>${rows
          .map((r) => `<tr><td ${TD}>${link(r)}</td><td ${TD}>${cell(r.up)}</td><td ${TD}>${cell(r.down)}</td><td ${TD}>${esc(r.quarter)} · ${esc(dotDate(r.guru.filingDate) || '-')}</td></tr>`)
          .join('')}</tbody></table>`
      : `<p>신규 매수, 비중 확대, 축소, 전량 매도 흐름을 거장별로 정리합니다. 공시 데이터는 다음 SEC 동기화 뒤에 표시됩니다.</p>`,
    late.length ? `<p>이번 분기 공시가 없는 곳: ${late.map((r) => `${link(r)}(${esc(r.quarter)})`).join(', ')}</p>` : '',
    `<p>함께 보기: <a href="/korea-funds">국민연금·한국투자공사 미국주식</a> · <a href="/season">13F 공시 시즌 TOP10</a> · <a href="/consensus">구루 컨센서스</a> · <a href="/radar">13F 레이더</a></p>`,
  ].join('');
}

function mbtiTypesListHtml() {
  return `<ul>${Object.keys(ROLE_MODEL)
    .map((code) => {
      const t = shareTypeInfo(code);
      return `<li><a href="${esc(typeSharePath(code))}">${esc(code)} · ${esc(t.name)}</a> — ${esc(t.tagline)} (롤모델: ${esc(t.role.nameKr)})</li>`;
    })
    .join('')}</ul>`;
}

function stylesStaticHtml() {
  return [
    `<p>집중 vs 분산(F/B), 가치 vs 성장(V/G), 장기 보유 vs 적극 매매(H/T), 확신 베팅 vs 시장 추종(C/S) 4개 축으로 월가 거장과 개인 투자자의 성향을 16가지 유형으로 분류했습니다.</p>`,
    `<h2 style="font-size:18px">16가지 투자 성향 도감</h2>`,
    mbtiTypesListHtml(),
    `<p><a href="/mbti">12문항 투자 MBTI 테스트 시작하기 →</a> · <a href="/gurus">구루 도감 보기</a></p>`,
  ].join('');
}

function mbtiStaticHtml() {
  return [
    `<p>간단한 12개 질문에 답하면 4가지 투자 축을 분석해 나만의 투자 DNA 4자리 코드와 가장 닮은 월가 거장을 매칭해 줍니다. 테스트 결과는 기기 브라우저에만 저장되며 별도 가입 없이 바로 확인할 수 있습니다.</p>`,
    `<p><a href="/mbti/test" style="font-weight:800">투자 MBTI 테스트 바로 시작하기 →</a></p>`,
    `<h2 style="font-size:18px">전체 16가지 투자 DNA 유형</h2>`,
    mbtiTypesListHtml(),
    `<p style="font-size:12px">재미와 학습을 위한 콘텐츠이며 금융투자상품 적합성 평가나 투자 조언이 아닙니다.</p>`,
  ].join('');
}

function matchStaticHtml(data) {
  const gurus = data?.gurus || [];
  const featured = FEATURED_GURU_ORDER.map((id) => gurus.find((g) => g.id === id)).filter(Boolean);
  const sample = (featured.length ? featured : gurus).slice(0, 12);
  return [
    `<p>내가 보유 중인 미국주식 티커를 2~10개 입력하면, SEC 13F 공시를 제출한 월가 거장·기관 포트폴리오와의 코사인 유사도를 즉시 계산해 가장 닮은 거장을 찾아 줍니다. 입력한 종목은 서버로 전송하거나 저장하지 않습니다.</p>`,
    sample.length
      ? `<h2 style="font-size:18px">주요 비교 대상 거장·기관</h2><ul>${sample.map((g) => `<li><a href="${esc(matchPath(g.id))}">${esc(searchName(g))}와 닮은 포트폴리오 보기</a> · <a href="${esc(guruPath(g.id))}">13F 상세</a></li>`).join('')}</ul>`
      : '',
    `<p>함께 보기: <a href="/mbti">투자 MBTI 테스트</a> · <a href="/vs">구루 VS 대결</a> · <a href="/gurus">구루 도감</a></p>`,
  ].join('');
}

function quizStaticHtml() {
  return [
    `<p>SEC 13F 공식 공시 데이터로 만든 30초 5문항 아케이드 퀴즈입니다. 워런 버핏의 최상위 보유 종목, 월가 거장들이 함께 담은 컨센서스 주식, 최근 신규 매수·전량 매도 기록을 재미있게 맞혀 보세요. 매일 새로운 문제가 출제됩니다.</p>`,
    `<h2 style="font-size:18px">함께 즐기는 아케이드 콘텐츠</h2><ul><li><a href="/mbti">12문항 투자 MBTI 테스트</a> — 내 투자 성향과 닮은 거장 찾기</li><li><a href="/vs">구루 VS 대결 20선</a> — 버핏 vs 캐시 우드 등 1:1 포트폴리오 맞대결</li><li><a href="/themes">테마별 월가 픽</a> — M7·AI 반도체·배당·클라우드·금융·바이오 13F 흐름</li><li><a href="/radar">13F 레이더</a> — 거장 보고가 대비 할인주·연속 매집·섹터 자금</li></ul>`,
  ].join('');
}

// ── v23 궁합 · 예측 게임 · 타임머신 ───────────────────────────
const roleOf = (code) => ROLE_MODEL[code].nameKr;

function duoStaticHtml() {
  const rows = TYPE_CODES.map((c) => {
    const r = rankedMatches(c);
    const best = r[0];
    const worst = r[r.length - 1];
    return `<tr><td ${TD}>${esc(roleOf(c))}형 · ${esc(shareTypeInfo(c).name)}</td><td ${TD}><a href="${esc(duoPath(c, best.code))}">${esc(roleOf(best.code))}형 ${best.score}%</a></td><td ${TD}><a href="${esc(duoPath(c, worst.code))}">${esc(roleOf(worst.code))}형 ${worst.score}%</a></td></tr>`;
  }).join('');
  return [
    `<p><a href="/mbti/test" style="font-weight:800">12문항 투자 MBTI 테스트 시작하기 →</a></p>`,
    `<h2 style="font-size:18px">투자 궁합은 어떻게 정하나요?</h2>`,
    `<p>투자 습관을 네 가지로 나눠 비교합니다. 시장을 보는 눈(거시·종목)은 서로 다를 때 빈틈을 메워 점수가 높고, 매매 타이밍(추세·역발상)과 좋은 주식의 기준(성장·가치), 포트폴리오 모양(집중·분산)은 같을 때 덜 부딪혀 점수가 높습니다. 같은 두 유형이면 누가 열어 봐도 같은 점수가 나옵니다.</p>`,
    `<h2 style="font-size:18px">16가지 유형별 찰떡 · 조심할 상대</h2>`,
    `<table ${TABLE}><thead><tr><th ${TD}>유형</th><th ${TD}>가장 잘 맞는 유형</th><th ${TD}>가장 부딪히는 유형</th></tr></thead><tbody>${rows}</tbody></table>`,
    `<p style="font-size:12px">재미로 보는 투자 성향 궁합입니다. 투자 권유가 아닙니다.</p>`,
  ].join('');
}

/** /duo/FCVS-FTGS (b 가 없으면 초대장 /duo/FCVS) — 공유 링크가 열리는 곳 */
export function duoBody(a, b, data) {
  const head = crumbs([{ href: '/', label: '홈' }, { href: '/duo', label: '투자 MBTI 궁합' }, { label: b ? `${roleOf(a)}형 × ${roleOf(b)}형` : '궁합 신청' }]);
  if (!b) {
    const t = shareTypeInfo(a);
    return page(`${head}<h1 style="font-size:26px">${esc(t.role.nameKr)}형 친구가 투자 궁합을 신청했어요</h1><p>친구의 투자 DNA는 <strong>${esc(t.name)}</strong>. ${esc(t.tagline)}</p><p><a href="/mbti/test" style="font-weight:800">12문항 답하고 궁합 보기 →</a></p>`);
  }
  const d = buildDuo(a, b);
  const common = data?.status === 'ready' && data.gurus?.length ? duoCommonStocks(data, a, b, 3) : [];
  return page(
    [
      head,
      `<h1 style="font-size:26px">${esc(d.a.role.nameKr)}형 × ${esc(d.b.role.nameKr)}형 투자 궁합 ${d.score}%</h1>`,
      `<p><strong>${esc(d.tier.title)}</strong>. ${esc(d.tier.summary)}</p>`,
      `<h2 style="font-size:18px">잘 맞는 점</h2><ul>${d.good.map((x) => `<li>${esc(x.text)}</li>`).join('')}</ul>`,
      `<h2 style="font-size:18px">부딪히는 순간</h2><ul>${d.bad.map((x) => `<li>${esc(x.text)}</li>`).join('')}</ul>`,
      common.length ? `<h2 style="font-size:18px">두 유형의 거장이 함께 담은 종목</h2><ul>${common.map((s) => `<li>${esc(s.nameKr)} (${esc(s.ticker)})</li>`).join('')}</ul>` : '',
      `<p><a href="/mbti/test" style="font-weight:800">나도 투자 MBTI 테스트 하기 →</a></p>`,
    ].join(''),
  );
}

function newYearStaticHtml() {
  const rows = TYPE_CODES.map((c) => {
    const k = newYearCard(c);
    return `<tr><td ${TD}><a href="${esc(newYearPath(c))}">${esc(roleOf(c))}형 (${c})</a></td><td ${TD}>${esc(k.helper.role.nameKr)}</td><td ${TD}>${esc(k.watch)}</td></tr>`;
  }).join('');
  return [
    `<p><a href="/mbti/test" style="font-weight:800">12문항 답하고 내 카드 뽑기 →</a></p>`,
    `<h2 style="font-size:18px">유형별 ${NEWYEAR.year}년 도와줄 거장과 조심할 습관</h2>`,
    `<table ${TABLE}><thead><tr><th ${TD}>내 유형</th><th ${TD}>도와줄 거장</th><th ${TD}>조심할 습관</th></tr></thead><tbody>${rows}</tbody></table>`,
    `<h2 style="font-size:18px">올해의 미션 ${Object.keys(MISSIONS).length}장</h2>`,
    `<ul>${Object.values(MISSIONS).map((m) => `<li><strong>${esc(m.title)}</strong>: ${esc(m.text)}</li>`).join('')}</ul>`,
    `<p style="font-size:12px">재미로 보는 새해 카드입니다. 수익률이나 시장을 예측하지 않으며 투자 권유가 아닙니다.</p>`,
  ].join('');
}

/** /newyear/FCVS — 친구가 보낸 카드 링크가 열리는 곳 */
export function newYearBody(code) {
  const k = newYearCard(code);
  return page(
    [
      crumbs([{ href: '/', label: '홈' }, { href: '/newyear', label: `${NEWYEAR.year} 새해 투자 카드` }, { label: `${k.type.role.nameKr}형` }]),
      `<h1 style="font-size:26px">${esc(k.type.role.nameKr)}형의 ${NEWYEAR.year} 투자 카드</h1>`,
      `<p><strong>도와줄 거장: ${esc(k.helper.role.nameKr)}</strong>. ${esc(k.helpText)}</p>`,
      `<p><strong>올해 조심할 습관</strong>: ${esc(k.watch)}</p>`,
      `<p><a href="/newyear" style="font-weight:800">나도 카드 뽑기 →</a></p>`,
    ].join(''),
  );
}

/** season: 배포할 때 DB 에서 읽은 지금 시즌 (없으면 첫 시즌 문제) */
function predictStaticHtml(season, now) {
  const s = season || FIRST_SEASON;
  const note = { open: '', locked: '<p>참여가 마감됐고, 거장들의 13F 공시가 나오는 대로 채점합니다.</p>', graded: '<p>채점이 끝난 시즌입니다. 다음 시즌 문제는 곧 열립니다.</p>' }[seasonPhase(s, now)];
  return [
    `<h2 style="font-size:18px">${esc(seasonLabel(s.id))} 문제</h2>${note}`,
    `<ol>${s.questions.map((q) => `<li><strong>${esc(q.title)}</strong><br>${esc(q.hint)}<br>보기: ${esc(q.choices.map((c) => c.label).join(' / '))}</li>`).join('')}</ol>`,
    `<h2 style="font-size:18px">참여 방법과 채점</h2>`,
    `<ul><li>13F 공시가 나오기 전에 5문제와 동점 문제 하나에 답합니다. 가입은 필요 없습니다.</li><li>거장들의 공시가 나오면 SEC 13F 원문 숫자로 자동 채점합니다. 한 문제에 20점입니다.</li><li>점수가 같으면 버크셔 해서웨이 13F 총액을 더 가깝게 맞힌 사람이 위입니다.</li><li>상금이나 상품이 없는 무료 게임이며 투자 권유가 아닙니다.</li></ul>`,
    `<p>함께 보기: <a href="/season">13F 공시 시즌</a> · <a href="/guru/warren-buffett">워런 버핏 포트폴리오</a> · <a href="/guru/nps">국민연금 미국주식</a></p>`,
  ].join('');
}

function timeMachineStaticHtml(data, tm) {
  const ready = tm && data?.gurusById ? { status: 'ready', ...tm } : null;
  const rank = ready ? timeMachineRanking(ready).filter((r) => data.gurusById[r.id]) : [];
  const spy = ready ? tm.spy[tm.spy.length - 1] - 100 : null;
  const rows = rank.map((r) => `<tr><td ${TD}>${r.rank}</td><td ${TD}><a href="${esc(guruPath(r.id))}">${esc(searchName(data.gurusById[r.id]))}</a></td><td ${TD}>${signedPct(r.ret)}</td><td ${TD}>${signedPct(r.instant)}</td><td ${TD}>${r.coverage}%</td></tr>`).join('');
  return [
    rows
      ? `<h2 style="font-size:18px">거장 13F를 1년 동안 따라 샀다면 (${esc(tm.dates[0])} ~ ${esc(tm.dates[tm.dates.length - 1])})</h2><p>같은 기간 S&amp;P500(SPY)은 ${signedPct(spy)}입니다. 배당을 반영한 달러 기준 수익률입니다.</p><table ${TABLE}><thead><tr><th ${TD}>순위</th><th ${TD}>거장·기관</th><th ${TD}>공시 보고 따라 샀을 때</th><th ${TD}>분기 말에 바로 샀을 때</th><th ${TD}>담은 비중</th></tr></thead><tbody>${rows}</tbody></table>`
      : '',
    `<h2 style="font-size:18px">계산 방법</h2>`,
    `<ul><li>지난 1년 동안 실제로 공시된 분기별 13F 보유 내역을 순서대로 따라 삽니다. 지금 보유 종목의 과거 수익률이 아닙니다.</li><li>공시가 나온 다음 거래일 종가에 비중대로 사고, 다음 공시까지 그대로 보유합니다.</li><li>콜·풋 옵션, 인수·상장폐지로 가격을 구하지 못한 종목, 비중이 아주 작은 종목은 빼고 계산합니다. 13F 비중의 몇 퍼센트를 담았는지를 '담은 비중'으로 적었고, 70%보다 적으면 싣지 않습니다.</li><li>환율·세금·수수료는 넣지 않았고, 13F에 나오지 않는 현금·채권·해외 주식·공매도는 빠져 있습니다.</li><li>과거 수익률은 미래를 보장하지 않으며 투자 권유가 아닙니다.</li></ul>`,
  ].join('');
}

function staticBody(key, data, topStocks, { prices = null, signals = null, stockPages = new Map(), timeMachine = null, season = null, now = new Date() } = {}) {
  const p = staticPageMeta(key, data) || STATIC_PAGES[key];
  let extra = '';
  if (key === 'gurus' && data.gurus.length) {
    extra = guruLinks(data.gurus);
  } else if (key === 'consensus' && topStocks.length) {
    extra = `<h2 style="font-size:18px">거장들이 가장 많이 보유한 종목</h2><ul>${topStocks.map((s) => `<li><a href="${esc(stockPath(s.ticker))}">${esc(s.nameKr ? `${s.nameKr} (${s.ticker})` : `${s.companyName} (${s.ticker})`)}</a> · ${s.holderCount}곳</li>`).join('')}</ul>`;
  } else if (key === 'vs') {
    extra = `<h2 style="font-size:18px">인기 구루 맞대결 20선</h2><ul>${POPULAR_MATCHUPS.map((m) => `<li><a href="/vs/${esc(m.slug)}">${esc(m.title)}</a> · ${esc(m.tagline)}</li>`).join('')}</ul>`;
  } else if (key === 'themes') {
    extra = `<h2 style="font-size:18px">6대 월가 투자 테마</h2><ul>${THEMES.map((t) => `<li><a href="/themes/${esc(t.slug)}">${esc(t.title)}</a> · ${esc(t.subtitle)}</li>`).join('')}</ul>`;
  } else if (key === 'guide') {
    extra = guideStaticHtml();
  } else if (key === 'privacy') {
    extra = privacyStaticHtml(now);
  } else if (key === 'about') {
    extra = aboutStaticHtml(data);
  } else if (key === 'radar') {
    extra = radarStaticHtml(data, { prices, signals, stockPages });
  } else if (key === 'ranking') {
    extra = rankingStaticHtml(data, { timeMachine });
  } else if (key === 'feed') {
    extra = feedStaticHtml(data, { stockPages });
  } else if (key === 'styles') {
    extra = stylesStaticHtml();
  } else if (key === 'mbti') {
    extra = mbtiStaticHtml();
  } else if (key === 'match') {
    extra = matchStaticHtml(data);
  } else if (key === 'quiz') {
    extra = quizStaticHtml();
  } else if (key === 'duo') {
    extra = duoStaticHtml();
  } else if (key === 'predict') {
    extra = predictStaticHtml(season, now);
  } else if (key === 'timemachine') {
    extra = timeMachineStaticHtml(data, timeMachine);
  } else if (key === 'newyear') {
    extra = newYearStaticHtml();
  }
  return page(`${crumbs([{ href: '/', label: '홈' }, { label: p.title.split(' · ')[0] }])}<h1 style="font-size:26px">${esc(p.title.split(' | ')[0])}</h1><p>${esc(p.description)}</p>${extra}`);
}

/** v16 구루 VS 구루 대결 (/vs/<pair>) — 검색 로봇용 본문 */
export function vsBody(matchup, data) {
  const cmp = data?.status === 'ready' ? compareGurus(data, matchup.a, matchup.b) : null;
  const gA = cmp?.guruA || data?.gurusById?.[matchup.a];
  const gB = cmp?.guruB || data?.gurusById?.[matchup.b];
  const nameA = gA ? searchName(gA) : matchup.a;
  const nameB = gB ? searchName(gB) : matchup.b;
  const heading = gA && gB ? `${nameA} vs ${nameB} · ${matchup.title}` : matchup.title;
  const others = POPULAR_MATCHUPS.filter((m) => m.slug !== matchup.slug);

  return page(
    [
      crumbs([{ href: '/', label: '홈' }, { href: '/vs', label: '구루 VS 대결' }, { label: matchup.title }]),
      `<h1 style="font-size:26px">${esc(heading)}</h1>`,
      `<p>${esc(matchup.tagline)}</p>`,
      cmp
        ? [
            `<p>${esc(cmp.verdict)}</p>`,
            `<p>포트폴리오 겹침 ${pct(cmp.overlapPct)} · 공통 보유 ${cmp.shared.length}종목 · 매매 충돌 ${cmp.conflicts.length}종목</p>`,
            `<p><a href="${esc(guruPath(cmp.guruA.id))}">${esc(nameA)} 포트폴리오 (${pct(cmp.statsA.top5Weight)} Top5)</a> vs <a href="${esc(guruPath(cmp.guruB.id))}">${esc(nameB)} 포트폴리오 (${pct(cmp.statsB.top5Weight)} Top5)</a></p>`,
            cmp.shared.length
              ? `<h2 style="font-size:18px">공통 보유 종목</h2><table ${TABLE}><thead><tr><th ${TD}>종목</th><th ${TD}>${esc(nameA)} 비중</th><th ${TD}>${esc(nameB)} 비중</th></tr></thead><tbody>${cmp.shared
                  .slice(0, 15)
                  .map((s) => `<tr><td ${TD}><a href="${esc(stockPath(s.ticker))}">${esc(s.nameKr ? `${s.nameKr} (${s.ticker})` : `${s.companyName} (${s.ticker})`)}</a></td><td ${TD}>${pct(s.weightA)}</td><td ${TD}>${pct(s.weightB)}</td></tr>`)
                  .join('')}</tbody></table>`
              : '',
            cmp.conflicts.length
              ? `<h2 style="font-size:18px">매매 방향 충돌 종목</h2><ul>${cmp.conflicts.slice(0, 10).map((c) => `<li><a href="${esc(stockPath(c.ticker))}">${esc(c.nameKr ? `${c.nameKr} (${c.ticker})` : c.ticker)}</a></li>`).join('')}</ul>`
              : '',
          ].join('')
        : '',
      `<h2 style="font-size:18px">다른 구루 맞대결</h2><ul>${others.map((m) => `<li><a href="/vs/${esc(m.slug)}">${esc(m.title)}</a></li>`).join('')}</ul>`,
    ].join(''),
  );
}

/** v16 테마별 월가 픽 (/themes/<slug>) — 검색 로봇용 본문 + FAQ */
export function themeBody(theme, report, { stockPages = new Map() } = {}) {
  const stocks = report?.stocks || [];
  const topGurus = report?.topGurus || [];
  const stockCell = (s) => {
    const label = s.nameKr ? `${s.nameKr} (${s.ticker})` : `${s.companyName || s.ticker} (${s.ticker})`;
    return stockPages.has(s.ticker) ? `<a href="${esc(stockPath(s.ticker))}">${esc(label)}</a>` : esc(label);
  };
  const rows = stocks
    .slice(0, 20)
    .map((s) => `<tr><td ${TD}>${stockCell(s)}</td><td ${TD}>${s.holderCount}곳</td><td ${TD}>${s.buyCount}곳</td><td ${TD}>${s.sellCount}곳</td><td ${TD}>${pct(s.avgWeight)}</td></tr>`)
    .join('');
  const others = THEMES.filter((t) => t.slug !== theme.slug);

  return page(
    [
      crumbs([{ href: '/', label: '홈' }, { href: '/themes', label: '테마별 월가 픽' }, { label: theme.title }]),
      `<h1 style="font-size:26px">${esc(theme.title)} · 월가 구루 13F 테마 픽</h1>`,
      `<p>${esc(theme.subtitle)}</p>`,
      `<p>${esc(theme.description)}</p>`,
      rows
        ? `<h2 style="font-size:18px">${esc(theme.title)} 주요 종목 구루 수급</h2><table ${TABLE}><thead><tr><th ${TD}>종목</th><th ${TD}>보유 구루</th><th ${TD}>매수</th><th ${TD}>매도</th><th ${TD}>평균 비중</th></tr></thead><tbody>${rows}</tbody></table>`
        : '',
      topGurus.length
        ? `<h2 style="font-size:18px">${esc(theme.title)} 비중 상위 거장</h2><ul>${topGurus.slice(0, 10).map((r) => `<li><a href="${esc(guruPath(r.guru.id))}">${esc(guruLabel(r.guru))}</a> · 테마 합산 ${pct(r.themeWeight)}</li>`).join('')}</ul>`
        : '',
      theme.faqs?.length
        ? `<h2 style="font-size:18px">자주 묻는 질문</h2>${theme.faqs.map((f) => `<h3 style="font-size:15px">${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('')}`
        : '',
      `<h2 style="font-size:18px">다른 월가 투자 테마</h2><ul>${others.map((t) => `<li><a href="/themes/${esc(t.slug)}">${esc(t.title)}</a></li>`).join('')}</ul>`,
    ].join(''),
  );
}

/** v13 투자 MBTI 유형 페이지 (/mbti/FCVS) — 공유 링크가 열리는 곳. 테스트로 이어지게 한다 */
export function typeBody(code, { gurusById = {} } = {}) {
  const t = shareTypeInfo(code);
  const g = gurusById[t.role.id];
  const others = Object.keys(ROLE_MODEL).filter((c) => c !== t.code);
  return page(
    [
      crumbs([{ href: '/', label: '홈' }, { href: '/mbti', label: '투자 MBTI 테스트' }, { label: `${t.code} ${t.name}` }]),
      `<p style="font-weight:700;margin:0">투자 DNA ${esc(t.code)} · ${esc(t.traits.map((x) => x.label).join('·'))}</p>`,
      `<h1 style="font-size:26px">${esc(t.name)} (${esc(t.code)})</h1>`,
      `<p><strong>${esc(t.tagline)}</strong></p>`,
      `<p>${esc(t.desc)}</p>`,
      `<p>롤모델: ${g ? `<a href="${esc(guruPath(t.role.id))}">${esc(t.role.nameKr)}</a>` : esc(t.role.nameKr)} · ${esc(t.role.firm)}</p>`,
      t.strengths.length ? `<h2 style="font-size:18px">이 성향의 강점</h2><ul>${t.strengths.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '',
      t.weakness ? `<h2 style="font-size:18px">조심할 함정</h2><p>${esc(t.weakness)}</p>` : '',
      `<p><a href="/mbti/test" style="font-weight:800">나도 12문항 투자 MBTI 테스트 하기 →</a></p>`,
      `<h2 style="font-size:18px">다른 투자 DNA</h2><ul>${others.map((c) => { const o = shareTypeInfo(c); return `<li><a href="${esc(typeSharePath(c))}">${esc(c)} ${esc(o.name)}</a> · 롤모델 ${esc(o.role.nameKr)}</li>`; }).join('')}</ul>`,
      `<p style="font-size:12px">SEC 공식 13F 기반 · 투자 권유 아님</p>`,
    ].join(''),
  );
}

/** v14 국민연금·한국투자공사 미국주식 (/korea-funds) — 검색 로봇용 본문 */
export function koreaFundsBody(data, { stockPages = new Map() } = {}) {
  const byTicker = new Map((data.stocks || []).map((s) => [s.ticker, s]));
  const cell = (h) => {
    const t = displayTicker(h.ticker);
    const label = `${stockNameKr(h, byTicker)}${t ? ` (${t})` : ''}`;
    return t && stockPages.has(t) ? `<a href="${esc(stockPath(t))}">${esc(label)}</a>` : esc(label);
  };
  const asOf = (s) => `${s.quarterLabel} 말(${s.period || '-'}) 기준 · SEC 제출 ${dotDate(s.filingDate) || '-'}`;
  const sums = KOREA_FUNDS.map((f) => [f, fundSummary(data, f)]);
  const shared = sharedHoldings(data);
  const fundBlock = ([f, s]) => {
    if (!s) return `<h2 style="font-size:18px">${esc(f.full)}</h2><p>${esc(f.about)}</p><p>공시 데이터는 다음 주간 SEC 동기화 뒤에 표시됩니다.</p>`;
    const rows = s.top
      .map((h, i) => `<tr><td ${TD}>${i + 1}</td><td ${TD}>${cell(h)}</td><td ${TD}>${pct(h.weight)}</td><td ${TD}>${esc(formatUsdKr(h.valueUsd))}</td><td ${TD}>${esc(KIND_LABEL_KR[h.kind] || '')}</td></tr>`)
      .join('');
    const list = (rows) => (rows.length ? rows.map(cell).join(', ') : '없음');
    return [
      `<h2 style="font-size:18px">${esc(f.full)} 미국주식 비중 상위 ${s.top.length}</h2>`,
      `<p>${esc(asOf(s))} · 미국주식 ${s.count}종목 · ${esc(formatUsdKr(s.totalUsd))} · <a href="${esc(guruPath(f.id))}">전체 포트폴리오</a>${s.filingUrl ? ` · <a href="${esc(s.filingUrl)}" rel="nofollow noopener">SEC 공시 원문</a>` : ''}</p>`,
      `<p>${esc(f.about)}</p>`,
      `<table ${TABLE}><thead><tr><th ${TD}>순위</th><th ${TD}>종목</th><th ${TD}>비중</th><th ${TD}>평가액</th><th ${TD}>직전 분기 대비</th></tr></thead><tbody>${rows}</tbody></table>`,
      `<h3 style="font-size:16px">${esc(f.short)} 직전 분기 대비 변화</h3>`,
      `<p>신규 매수: ${list(s.newBuys)}</p><p>비중 확대: ${list(s.adds)}</p><p>전량 매도: ${list(s.exits)}</p>`,
    ].join('');
  };
  return page(
    [
      crumbs([{ href: '/', label: '홈' }, { href: '/gurus', label: '구루 도감' }, { label: '국민연금·한국투자공사' }]),
      `<h1 style="font-size:26px">${esc(KOREA_FUNDS_TITLE)}</h1>`,
      `<p>국민연금과 한국투자공사(KIC)가 미국 SEC에 직접 낸 13F 공시를 한국어로 정리했습니다.</p>`,
      `<p><strong>실시간 매매가 아닙니다.</strong> 13F는 분기 마지막 날 보유 내역을 분기 종료 후 최대 45일 뒤에 공개하는 자료이며, 아래 숫자는 표시된 기준일 시점의 모습입니다. 투자 권유가 아닌 공시 정보입니다.</p>`,
      sums.map(fundBlock).join(''),
      shared.length
        ? `<h2 style="font-size:18px">국민연금과 한국투자공사가 함께 담은 종목</h2><ol>${shared.map((r) => `<li>${cell(r)} · 국민연금 ${pct(r.byFund.nps.weight)} · KIC ${pct(r.byFund.kic.weight)}</li>`).join('')}</ol>`
        : '',
      `<p><a href="/consensus?nps=overlap">국민연금 vs 월가 구루 비교</a></p>`,
      `<h2 style="font-size:18px">자주 묻는 질문</h2>${KOREA_FUNDS_FAQ.map(([q, a]) => `<h3 style="font-size:15px">${esc(q)}</h3><p>${esc(a)}</p>`).join('')}`,
    ].join(''),
  );
}

/** v19 서학개미 vs 월가 구루 (/seohak) — 검색 로봇용 본문 */
export function seohakBody(data, { stockPages = new Map() } = {}) {
  const s = buildSeohak(data);
  const link = (ticker, label) => (stockPages.has(ticker) ? `<a href="${esc(stockPath(ticker))}">${esc(label)}</a>` : esc(label));
  const listBlock = (l) => {
    const rows = l.rows
      .map(({ item, side, verdict }) => {
        const who = side.holders.slice(0, 3).map((h) => h.guru.nameKr || h.guru.id).join(', ');
        const guruCell = verdict ? `${esc(verdict.label)} · ${esc(verdict.text)}${who ? ` (${esc(who)})` : ''}` : '구루 보유 데이터는 다음 동기화 뒤에 표시됩니다.';
        return `<tr><td ${TD}>${esc(rankText(item.rank))}</td><td ${TD}>${link(side.ticker, `${item.name} (${item.tickers.join('·')})`)}</td><td ${TD}>${guruCell}</td></tr>`;
      })
      .join('');
    return [
      `<h2 style="font-size:18px">${esc(l.title)}</h2>`,
      `<p>${esc(l.measure)} · ${esc(l.asOfLabel)}</p>`,
      `<table ${TABLE}><thead><tr><th ${TD}>순위</th><th ${TD}>종목</th><th ${TD}>월가 구루 보유${s.quarterLabel ? ` (${esc(s.quarterLabel)} 13F)` : ''}</th></tr></thead><tbody>${rows}</tbody></table>`,
      `<p style="font-size:12px">출처: ${esc(l.source.outlet)} ${esc(dotDateKr(l.source.publishedAt))} 보도 「${esc(l.source.title)}」(<a href="${esc(l.source.url)}" rel="nofollow noopener">원문</a>), ${esc(SEOHAK_ORIGIN)} 집계 인용. ${esc(l.note)} 금액은 싣지 않았습니다.</p>`,
    ].join('');
  };
  return page(
    [
      crumbs([{ href: '/', label: '홈' }, { label: '서학개미 vs 월가 구루' }]),
      `<h1 style="font-size:26px">서학개미 vs 월가 구루 · 한국인이 많이 산 미국주식, 구루도 들고 있을까</h1>`,
      `<p>한국 개인투자자(서학개미)가 많이 가진·많이 산 미국주식을 월가 구루들의 최신 SEC 13F 보유와 나란히 비교했습니다.</p>`,
      `<p><strong>기준일이 서로 다릅니다.</strong> 서학개미 순위는 언론 보도 날짜 기준이고, 구루 보유는 ${esc(s.quarterLabel || '최근 분기')} 말 기준 13F(분기 종료 후 최대 45일 뒤 공개)입니다. 투자 권유가 아닌 정보입니다.</p>`,
      s.lists.map(listBlock).join(''),
      s.guruOnly.length
        ? `<h2 style="font-size:18px">구루는 많이 담았는데 서학개미 순위엔 없는 종목</h2><ol>${s.guruOnly.map((st) => `<li>${link(st.ticker, `${stockLabel(st)} (${st.ticker})`)} · 구루 ${st.holderCount}곳 보유</li>`).join('')}</ol>`
        : '',
      `<p>함께 보기: <a href="/korea-funds">국민연금·한국투자공사 미국주식</a> · <a href="/consensus">구루 컨센서스</a> · <a href="/match">내 종목으로 닮은 구루 찾기</a></p>`,
      `<h2 style="font-size:18px">자주 묻는 질문</h2>${SEOHAK_FAQ.map(([q, a]) => `<h3 style="font-size:15px">${esc(q)}</h3><p>${esc(a)}</p>`).join('')}`,
    ].join(''),
  );
}

/** v14 공시 시즌 페이지 (/season) — 빌드 시점 순위·제출 현황을 정적으로. 화면은 앱이 최신 스냅샷으로 다시 그린다 */
export function seasonBody(season, { gurusById = {} } = {}) {
  const head = crumbs([{ href: '/', label: '홈' }, { label: '13F 공시 시즌' }]);
  if (!season) return page(`${head}<h1 style="font-size:26px">13F 공시 시즌 · 이번 분기 구루들이 가장 많이 산 종목 TOP10</h1><p>${esc(seasonMeta(null).description)}</p>`);
  const name = (s) => (s.nameKr ? `${s.nameKr} (${s.ticker})` : `${s.companyName} (${s.ticker})`);
  const list = (items, side) =>
    `<ol>${items
      .map((s) => {
        const n = side === 'buy' ? s.buyCount : s.sellCount;
        const who = moverNames(s, side, gurusById).slice(0, 3).join(', ');
        return `<li><a href="${esc(stockPath(s.ticker))}">${esc(name(s))}</a> · ${n}곳${who ? ` (${esc(who)})` : ''}</li>`;
      })
      .join('')}</ol>`;
  const filed = season.filed.map((r) => `<li>${esc(r.name)} · ${esc(dateKr(r.filingDate, { withYear: true }))} 공시</li>`).join('');
  return page(
    [
      head,
      `<h1 style="font-size:26px">${esc(season.rankLabel)} 월가 구루들이 가장 많이 산 종목 TOP10</h1>`,
      `<p>${esc(season.targetLabel)} 13F 공시: 추적 중인 ${season.trackedCount}곳 중 ${season.filedCount}곳 제출. 마감 ${esc(dateKr(season.deadline, { withYear: true }))} (${esc(dDayLabel(season.daysLeft))}).</p>`,
      season.topBuys.length ? `<h2 style="font-size:18px">가장 많이 산 종목 (신규 매수 + 비중 확대)</h2>${list(season.topBuys, 'buy')}` : '',
      season.topSells.length ? `<h2 style="font-size:18px">가장 많이 판 종목 (전량 매도 + 비중 축소)</h2>${list(season.topSells, 'sell')}` : '',
      filed ? `<h2 style="font-size:18px">기관별 공시일</h2><ul>${filed}</ul>` : '',
      `<p style="font-size:12px">13F는 분기 말 보유 종목을 분기가 끝난 뒤 최대 45일 안에 공개하는 자료라 실시간 매매가 아닙니다. 정보 제공 목적이며 투자 권유가 아닙니다.</p>`,
    ].join(''),
  );
}

/** v14 닮은 구루 공유 페이지 (/match/warren-buffett) — 공유 링크가 열리는 곳. 도구로 이어지게 한다 */
export function matchBody(guru, holdings, { stockNames = {} } = {}) {
  const name = searchName(guru);
  const top = (holdings || []).filter((h) => isStock(h) && h.weight > 0).sort((a, b) => b.weight - a.weight).slice(0, 10);
  const label = (t) => (stockNames[t]?.nameKr ? `${stockNames[t].nameKr} (${t})` : t);
  return page(
    [
      crumbs([{ href: '/', label: '홈' }, { href: matchPath(), label: '내 종목으로 닮은 구루 찾기' }, { label: name }]),
      `<h1 style="font-size:26px">친구의 포트폴리오와 가장 닮은 거장: ${esc(name)}</h1>`,
      `<p><a href="${esc(guruPath(guru.id))}">${esc(name)}</a>${guru.firmName ? ` · ${esc(guru.firmName)}` : ''}</p>`,
      top.length ? `<h2 style="font-size:18px">${esc(guruQuarterLabel(guru))} 13F 상위 보유 종목</h2><ul>${top.map((h) => `<li>${esc(label(h.ticker))} · ${esc(Math.round(h.weight * 10) / 10)}%</li>`).join('')}</ul>` : '',
      `<p><a href="${esc(matchPath())}" style="font-weight:800">내 종목으로 닮은 구루 찾기 →</a></p>`,
      `<p style="font-size:12px">입력한 종목은 저장하지 않아요 · SEC 공식 13F 기반 · 투자 권유 아님</p>`,
    ].join(''),
  );
}

// ── v27 분기 기록실 ──────────────────────────────────────────
const stockRef = (stockPages) => (h) => {
  const label = esc(tickerLabel(h.ticker, h.companyName));
  return stockPages.has(h.ticker) ? `<a href="${esc(stockPath(h.ticker))}">${label}</a>` : label;
};
const h2 = (t) => `<h2 style="font-size:18px">${esc(t)}</h2>`;
const table = (heads, rows) => `<table ${TABLE}><thead><tr>${heads.map((x) => `<th ${TD}>${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td ${TD}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

/** /guru/<id>/2026q2 */
export function guruQuarterBody(guru, v, { stockPages = new Map() } = {}) {
  const ref = stockRef(stockPages);
  const name = searchName(guru);
  const list = (title, items, tail = () => '') => (items.length ? `${h2(title)}<ul>${items.map((h) => `<li>${ref(h)}${tail(h)}</li>`).join('')}</ul>` : '');
  return page(
    [
      crumbs([{ href: '/', label: '홈' }, { href: guruPath(guru.id), label: name }, { label: v.label }]),
      `<h1 style="font-size:26px">${esc(name)} ${esc(v.label)} 포트폴리오</h1>`,
      `<p>${v.filed ? `SEC 제출 ${esc(v.filed)} · ` : ''}${esc(v.label)} 말 보유 기준${v.options ? ` · 옵션 ${v.options}건은 따로 셈` : ''}</p>`,
      guruQuarterSentences(v, guru).map((x) => `<p>${esc(x)}</p>`).join(''),
      h2(`${v.label} 보유 종목 ${v.count > v.rows.length ? `상위 ${v.rows.length}개` : `${v.rows.length}개`}`),
      table(['종목', '비중', '평가액', '직전 분기 대비'], v.rows.map((h) => [ref(h), h.weight >= 0.005 ? pct(h.weight) : weightText(h.weight), esc(formatUsdKr(h.valueUsd)), h.code ? `${esc(KIND_LABEL_KR[KIND_OF_CODE[h.code]] || '')}${h.pct != null ? ` ${pct(h.pct)}` : ''}` : '-'])),
      v.opts.length ? `${h2(`옵션 ${v.options}건`)}<p>옵션 금액은 기초자산의 명목가치라 위 현물 금액과 더할 수 없습니다.</p><ul>${v.opts.map((h) => `<li>${ref(h)} · ${esc(OPTION_LABEL[h.type] || '옵션')} · 명목 ${esc(formatUsdKr(h.valueUsd))}</li>`).join('')}</ul>` : '',
      list('새로 산 종목', v.bought, (h) => ` · 비중 ${weightText(h.weight)}`),
      list('크게 늘린 종목', v.added, (h) => ` · 주식 수 +${pct(h.pct)}`),
      list('크게 줄인 종목', v.cut, (h) => ` · 주식 수 -${pct(h.pct)}`),
      list('모두 판 종목', v.sold),
      list('인수·합병으로 사라진 종목', v.merged),
      v.later.length ? `${h2('그 뒤 어떻게 됐나')}${table(['종목', `${v.label} 비중`, `${periodLabel(v.currentPeriod)} 비중`], v.later.map((h) => [ref(h), pct(h.weight), h.nowWeight > 0 ? pct(h.nowWeight) : '보유 없음']))}` : '',
      v.url ? `<p><a href="${esc(v.url)}" rel="nofollow noopener">SEC 13F 공시 원문 보기</a></p>` : '',
      `<p>${[
        v.prev && `<a href="${esc(guruQuarterPath(guru.id, v.prev))}">${esc(name)} ${esc(periodLabel(v.prev))}</a>`,
        v.next && `<a href="${esc(guruQuarterPath(guru.id, v.next))}">${esc(name)} ${esc(periodLabel(v.next))}</a>`,
        `<a href="${esc(guruPath(guru.id))}">${esc(name)} 최신 포트폴리오</a>`,
        `<a href="${QUARTERS_PATH}">분기 기록실</a>`,
      ].filter(Boolean).join(' · ')}</p>`,
    ].join(''),
  );
}

/** /quarters/2026q2 */
export function marketQuarterBody(v, { gurusById = {}, stockPages = new Map() } = {}) {
  const ref = stockRef(stockPages);
  const block = (title, items, cols, tail) => (items.length ? `${h2(title)}${table(['종목', ...cols], items.map((h) => [ref(h), ...tail(h)]))}` : '');
  return page(
    [
      crumbs([{ href: '/', label: '홈' }, { href: QUARTERS_PATH, label: '분기 기록실' }, { label: v.label }]),
      `<h1 style="font-size:26px">${esc(v.label)} 월가 거장 13F 결산</h1>`,
      `<p>추적하는 거장 ${v.panel}곳이 SEC에 신고한 보유 내역을 모아 셌습니다. 연기금·재단과 초대형 퀀트는 빠져 있습니다.</p>`,
      marketQuarterSentences(v).map((x) => `<p>${esc(x)}</p>`).join(''),
      block('가장 많이 산 종목', v.bought, ['산 거장', '그중 신규'], (h) => [`${h.n}곳`, `${h.m}곳`]),
      block('가장 많이 판 종목', v.sold, ['줄이거나 판 거장', '그중 전량 매도'], (h) => [`${h.n}곳`, `${h.m}곳`]),
      block('가장 많이 들고 있던 종목', v.held, ['보유 거장'], (h) => [`${h.n}곳`]),
      v.gurus.length
        ? `${h2(`거장별 ${v.label} 포트폴리오`)}${table(['거장', '종목 수', '평가액', '비중 1위', '신규 매수', '전량 매도'], v.gurus.filter((x) => gurusById[x.id]).map((x) => {
            const g = gurusById[x.id];
            const href = v.period < (g.periodOfReport || '') ? guruQuarterPath(x.id, v.period) : guruPath(x.id);
            return [`<a href="${esc(href)}">${esc(searchName(g))}</a>`, x.count.toLocaleString('en-US'), esc(formatUsdKr(x.total)), `${ref(x)} ${pct(x.weight)}`, x.nNew ?? '-', x.nSold ?? '-'];
          }))}`
        : '',
      `<p>${[v.prev && `<a href="${esc(marketQuarterPath(v.prev))}">${esc(periodLabel(v.prev))} 결산</a>`, v.next && `<a href="${esc(marketQuarterPath(v.next))}">${esc(periodLabel(v.next))} 결산</a>`, '<a href="/consensus">이번 분기 컨센서스</a>'].filter(Boolean).join(' · ')}</p>`,
    ].join(''),
  );
}

/** /quarters */
export function quartersBody(index, { gurusById = {}, archives = {}, main = null } = {}) {
  const past = pastPeriods(index, main);
  const gurus = ARCHIVE_GURUS.filter((id) => gurusById[id] && archives[id]);
  return page(
    [
      crumbs([{ href: '/', label: '홈' }, { label: '분기 기록실' }]),
      '<h1 style="font-size:26px">분기 기록실</h1>',
      '<p>거장들의 지난 분기 포트폴리오를 그대로 남겨 둔 곳입니다. 새 분기 공시가 끝나면 한 분기씩 늘어납니다.</p>',
      past.length ? `${h2('분기별 결산')}<ul>${past.map((p) => {
        const v = marketQuarterView(index, p, main);
        return `<li><a href="${esc(marketQuarterPath(p))}">${esc(v.label)} 월가 거장 13F 결산</a> · ${esc(marketQuarterSentences(v)[0] || '')}</li>`;
      }).join('')}</ul>` : '',
      gurus.length ? `${h2('거장별 지난 분기 포트폴리오')}${gurus.map((id) => `<h3 style="font-size:16px">${esc(searchName(gurusById[id]))}</h3><p>${pastPeriods(archives[id], gurusById[id].periodOfReport).map((p) => `<a href="${esc(guruQuarterPath(id, p))}">${esc(periodLabel(p))}</a>`).join(' · ')}</p>`).join('')}` : '',
    ].join(''),
  );
}

// ── v28 읽을거리 ─────────────────────────────────────────────
function inlineHtml(text) {
  return parseInline(text)
    .map((t) => (t.bold ? `<strong>${esc(t.bold)}</strong>` : t.href ? `<a href="${esc(t.href)}"${isExternal(t.href) ? ' rel="noopener noreferrer"' : ''}>${esc(t.label)}</a>` : esc(t.text)))
    .join('');
}

function blockHtml([type, v]) {
  const small = (t) => (t ? `<p style="font-size:13px;color:#52525b">${inlineHtml(t)}</p>` : '');
  if (type === 'h2') return h2(v);
  if (type === 'list') return `<ul>${v.map((t) => `<li>${inlineHtml(t)}</li>`).join('')}</ul>`;
  if (type === 'table') {
    return `<table ${TABLE}><thead><tr>${v.head.map((x) => `<th ${TD}>${esc(x)}</th>`).join('')}</tr></thead><tbody>${v.rows.map((r) => `<tr>${r.map((c) => `<td ${TD}>${c ? inlineHtml(c) : '-'}</td>`).join('')}</tr>`).join('')}</tbody></table>${small(v.note)}`;
  }
  if (type === 'bars') {
    return `<table ${TABLE}><caption style="text-align:left;font-weight:700;padding:6px 0">${esc(v.title)}</caption><tbody>${v.rows.map(([n, x]) => `<tr><td ${TD}>${esc(n)}</td><td ${TD}>${x.toLocaleString('en-US')}${esc(v.unit)}</td></tr>`).join('')}</tbody></table>${small(v.note)}`;
  }
  if (type === 'box') return `${h2(v.title)}<p>${inlineHtml(v.text)}</p>`;
  return `<p>${inlineHtml(v)}</p>`;
}

const articleList = (list) => `<ul>${list.map((a) => `<li><a href="${esc(articlePath(a.slug))}">${esc(a.title)}</a><br>${esc(a.desc)}</li>`).join('')}</ul>`;
/** 거장·종목 페이지 아래에 붙이는 글 목록 */
const readsHtml = (list) => (list.length ? `${h2('함께 읽을 글')}${articleList(list)}` : '');

/** /read */
export function readBody() {
  return page(`${crumbs([{ href: '/', label: '홈' }, { label: '읽을거리' }])}<h1 style="font-size:26px">읽을거리</h1><p>${esc(STATIC_PAGES.read.description)}</p>${articleList(ARTICLES)}`);
}

/** /read/<slug> */
export function articleBody(a) {
  const dates = `<time datetime="${a.date}">${articleDate(a.date)}</time>${a.updated ? ` · <time datetime="${a.updated}">${articleDate(a.updated)}</time> 고침` : ''}`;
  return page(
    [
      crumbs([{ href: '/', label: '홈' }, { href: READ_PATH, label: '읽을거리' }, { label: a.tag }]),
      `<article><h1 style="font-size:26px">${esc(a.title)}</h1><p style="font-size:13px;color:#52525b"><a href="/about">${esc(ARTICLE_BYLINE)}</a> · ${dates}</p>`,
      ARTICLE_BODIES[a.slug].map(blockHtml).join(''),
      a.fixes?.length ? `<p><strong>고친 내용</strong> ${esc(a.fixes.join(' '))}</p>` : '',
      `<p style="font-size:13px;color:#52525b">${esc(ARTICLE_NOTE)}</p></article>`,
      `<p>${a.more.map((m) => `<a href="${esc(m.href)}">${esc(m.label)}</a>`).join(' · ')}</p>`,
      `${h2('이어서 읽기')}${articleList(nextArticles(a.slug))}`,
    ].join(''),
  );
}

function articleLd(a, meta, siteUrl) {
  const org = { '@type': 'Organization', name: SITE_NAME, url: `${siteUrl}/about` };
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: a.title,
    description: a.desc,
    datePublished: a.date,
    dateModified: a.updated || a.date,
    inLanguage: 'ko-KR',
    mainEntityOfPage: `${siteUrl}${meta.path}`,
    ...(meta.image ? { image: meta.image } : {}),
    author: org,
    publisher: org,
  };
}

/** 종목 페이지를 만들 종목 목록 */
export function pickStockPages(stocks, { minHolders = STOCK_MIN_HOLDERS, limit = STOCK_PAGE_LIMIT } = {}) {
  return (stocks || [])
    .filter((s) => isIndexableTicker(s.ticker) && s.holderCount >= minHolders)
    .sort((a, b) => b.holderCount - a.holderCount || a.ticker.localeCompare(b.ticker))
    .slice(0, limit);
}

/** 관련 종목 개인화: 동일 섹터 + 동시 보유 거장 수 우선, 부족하면 topStocks로 보충 */
export function pickRelatedStocks(stock, stockPages, topStocks, limit = 10) {
  const holders = new Set((stock.holders || []).filter((x) => x.weight > 0).map((x) => x.guruId));
  const hasSector = stock.sector && stock.sector !== '기타';
  const scored = [];
  for (const c of stockPages) {
    if (c.ticker === stock.ticker) continue;
    let overlap = 0;
    for (const h of c.holders || []) {
      if (h.weight > 0 && holders.has(h.guruId)) overlap += 1;
    }
    const sameSector = Boolean(hasSector && c.sector === stock.sector);
    if (overlap > 0 || sameSector) {
      scored.push({ stock: c, score: overlap * 2 + (sameSector ? 3 : 0), overlap, sameSector });
    }
  }
  scored.sort(
    (a, b) =>
      b.score - a.score ||
      Number(b.sameSector) - Number(a.sameSector) ||
      b.stock.holderCount - a.stock.holderCount ||
      a.stock.ticker.localeCompare(b.stock.ticker),
  );
  const picked = [];
  const seen = new Set([stock.ticker]);
  for (const item of scored) {
    if (picked.length >= limit) break;
    seen.add(item.stock.ticker);
    picked.push(item.stock);
  }
  for (const fallback of topStocks) {
    if (picked.length >= limit) break;
    if (!seen.has(fallback.ticker)) {
      seen.add(fallback.ticker);
      picked.push(fallback);
    }
  }
  return picked;
}

/** ticker → 파일 이름 (BRK.B → stock/BRK.B.html) */
export const stockFile = (ticker) => `stock/${ticker}.html`;
export const guruFile = (id) => `guru/${id}.html`;

/** v27: 공유 카드 이미지를 만들 목록 (scripts/lib/ogcards.js 의 renderOgCards 에 넘긴다) */
export function collectCards(data, { history = {}, minHolders = STOCK_MIN_HOLDERS } = {}) {
  if (data.status !== 'ready' || !data.gurus?.length) return [];
  const gurusById = data.gurusById || {};
  const main = mainPeriod(data);
  const cards = data.gurus.map((g) => guruCard(g, data.holdingsByGuru?.[g.id] || []));
  for (const m of POPULAR_MATCHUPS) cards.push(vsCard(m, data));
  for (const t of THEMES) cards.push(themeCard(t, buildThemeReport(data, t.slug), data));
  for (const a of ARTICLES) cards.push(articleCard(a));
  for (const p of main ? pastPeriods(history.index, main) : []) cards.push(marketQuarterCard(marketQuarterView(history.index, p, main)));
  for (const id of ARCHIVE_GURUS) {
    const g = gurusById[id];
    if (!g || !history.gurus?.[id]) continue;
    for (const p of pastPeriods(history.gurus[id], g.periodOfReport)) cards.push(guruQuarterCard(g, guruQuarterView(history.gurus[id], p, { guru: g })));
  }
  for (const s of pickStockPages(data.stocks, { minHolders })) cards.push(stockCard(s, { gurusById, quarter: data.quarter }));
  return cards;
}

/**
 * @param data      finalizeDataset() 결과 (status ready). 데이터가 없으면 gurus/stocks 가 빈 배열
 * @param template  빌드된 dist/index.html
 * @returns {{ files: Array<{file, html}>, urls: Array<{path, lastmod}> }}
 */
export function buildSeoPages(data, template, { siteUrl, profiles = {}, lastmod = null, now = new Date(), prices = null, signals = null, timeMachine = null, season: predictSeason = null, minHolders = STOCK_MIN_HOLDERS, history = {}, ogImages = new Map() }) {
  const files = [];
  const urls = [];
  const rssItems = [];
  const rssHead = `<link rel="alternate" type="application/rss+xml" title="${esc(SITE_NAME)} · 거장 13F 공시" href="${esc(siteUrl)}/rss.xml" />`;
  // v27: 배포 때 그린 공유 카드가 있으면 그 그림을, 없으면 사이트 기본 이미지를 쓴다
  const withCard = (meta, card) => {
    const url = ogImages.get(`${card.kind}/${card.slug}`);
    return url ? { ...meta, image: `${siteUrl}${url}`, imageAlt: card.alt } : meta;
  };
  // v27: 고친 날짜는 정말로 바뀐 날만 적는다. 모르면 비워 둔다 (모두 같은 날짜를 적으면 검색 로봇이 믿지 않는다)
  const add = (file, meta, body, ld = null, pageLastmod = null) => {
    let html = applyHead(template, meta, siteUrl, [...[].concat(ld || []).map(jsonLd), rssHead].join('\n    '));
    if (body) html = withBody(html, body);
    files.push({ file, html });
    if (isSearchable(meta) && meta.path) urls.push({ path: meta.path, lastmod: pageLastmod || null });
  };
  const breadcrumb = (items) => ({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: `${siteUrl}${it.path}` })),
  });

  const stockPages = pickStockPages(data.stocks, { minHolders });
  const stockMap = new Map(stockPages.map((s) => [s.ticker, s]));
  const topStocks = rankMostHeld(stockPages, 30);
  const gurusById = data.gurusById || {};
  const day = (d) => (/^\d{4}-\d{2}-\d{2}/.test(String(d || '')) ? String(d).slice(0, 10) : null);
  const latest = (...dates) => dates.flat().map(day).filter(Boolean).sort().pop() || null;
  const filedOf = (ids) => ids.map((id) => gurusById[id]?.filingDate);
  // 13F 숫자로 만든 화면은 마지막 공시일에, 매일 갱신하는 화면은 그 데이터의 날짜에 바뀐다
  const lastFiled = latest(filedOf((data.gurus || []).map((g) => g.id))) || day(lastmod);
  const since = (key, ...dates) => latest(REVISED[key] || REVISED.all, ...dates);
  const STATIC_LASTMOD = {
    consensus: since('all', lastFiled), ranking: since('all', lastFiled), feed: since('feed', lastFiled), gurus: since('all', lastFiled), vs: since('all', lastFiled), themes: since('all', lastFiled),
    about: REVISED.about, guide: REVISED.guide,
    quarters: since('quarters', lastFiled), radar: since('all', prices?.updatedAt, signals?.updatedAt), timemachine: since('all', timeMachine?.updatedAt),
  };

  // 앱 전용 대체 파일 (색인 안 하는 화면·알 수 없는 주소): canonical 없음 + noindex.
  // 색인할 주소는 모두 위에서 HTML 을 미리 만들므로, 여기로 오는 주소는 검색에 넣지 않는다.
  files.push({ file: 'app.html', html: applyHead(template, { ...STATIC_PAGES.home, path: null, index: false }, siteUrl) });

  // v30: 없는 주소 — Vercel 이 이 파일을 HTTP 404 로 내보낸다
  files.push({ file: '404.html', html: withBody(applyHead(template, NOT_FOUND_META, siteUrl), notFoundBody()) });

  add('index.html', STATIC_PAGES.home, homeBody(data, topStocks), {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: `${siteUrl}/`,
    inLanguage: 'ko-KR',
  }, since('all', lastFiled, signals?.updatedAt));

  for (const key of STATIC_PAGE_KEYS) {
    if (key === 'season' || key === 'quarters' || key === 'read') continue;
    const p = staticPageMeta(key, data);
    add(`${key}.html`, p, staticBody(key, data, topStocks, { prices, signals, stockPages: stockMap, timeMachine, season: predictSeason, now }), breadcrumb([{ name: '홈', path: '/' }, { name: p.title.split(' · ')[0], path: p.path }]), STATIC_LASTMOD[key]);
  }

  // v28: 읽을거리 — 목록 · 글
  {
    const home = { name: '홈', path: '/' };
    const hub = { name: '읽을거리', path: READ_PATH };
    const changed = (a) => a.updated || a.date;
    add('read.html', STATIC_PAGES.read, readBody(), breadcrumb([home, hub]), latest(ARTICLES.map(changed)));
    for (const a of ARTICLES) {
      const meta = withCard(articleMeta(a), articleCard(a));
      add(`read/${a.slug}.html`, meta, articleBody(a), [breadcrumb([home, hub, { name: a.title, path: meta.path }]), articleLd(a, meta, siteUrl)], changed(a));
      rssItems.push({ title: a.title, path: meta.path, description: a.desc, date: a.date, guid: `read:${a.slug}`, isStale: false });
    }
  }

  // v27: 분기 기록실 — 목록 · 분기 결산 · 거장 10곳의 지난 분기
  {
    const main = mainPeriod(data);
    const archives = history.gurus || {};
    const index = history.index || null;
    const home = { name: '홈', path: '/' };
    const hub = { name: '분기 기록실', path: QUARTERS_PATH };
    add('quarters.html', STATIC_PAGES.quarters, quartersBody(index, { gurusById, archives, main }), breadcrumb([home, hub]), STATIC_LASTMOD.quarters);
    for (const p of main ? pastPeriods(index, main) : []) {
      const v = marketQuarterView(index, p, main);
      // 다음 분기 공시가 끝날 무렵 이 페이지가 생긴다 (앞날의 날짜는 적지 않는다)
      const born = since('quarters', [filingDeadline(quarterEndAfter(p)), now.toISOString().slice(0, 10)].sort()[0]);
      const meta = withCard(marketQuarterMeta(v), marketQuarterCard(v));
      add(`quarters/${periodToSlug(p)}.html`, meta, marketQuarterBody(v, { gurusById, stockPages: stockMap }), breadcrumb([home, hub, { name: v.label, path: meta.path }]), born);
      rssItems.push({ title: meta.title.replace(new RegExp(` \\| ${SITE_NAME}$`), ''), path: meta.path, description: meta.description, date: born, guid: `quarter:${p}`, isStale: false });
    }
    for (const id of ARCHIVE_GURUS) {
      const g = gurusById[id];
      if (!g || !archives[id]) continue;
      for (const p of pastPeriods(archives[id], g.periodOfReport)) {
        const v = guruQuarterView(archives[id], p, { guru: g, current: data.holdingsByGuru?.[id] || [] });
        const meta = withCard(guruQuarterMeta(g, v), guruQuarterCard(g, v));
        // '그 뒤 어떻게 됐나'가 최신 공시와 비교하므로 그 거장이 새로 공시한 날에도 바뀐다
        add(`guru/${id}/${periodToSlug(p)}.html`, meta, guruQuarterBody(g, v, { stockPages: stockMap }), breadcrumb([home, { name: searchName(g), path: guruPath(id) }, { name: v.label, path: meta.path }]), since('quarters', g.filingDate));
      }
    }
  }

  {
    const season = data.allGurus?.length ? buildSeason(data, { now }) : null;
    add('season.html', seasonMeta(season, siteUrl), seasonBody(season, { gurusById: data.gurusById || {} }), breadcrumb([{ name: '홈', path: '/' }, { name: '13F 공시 시즌', path: '/season' }]), since('all', lastFiled));
  }

  for (const code of Object.keys(ROLE_MODEL)) {
    const meta = typeShareMeta(code, siteUrl);
    add(`mbti/${code}.html`, meta, typeBody(code, { gurusById: data.gurusById || {} }), breadcrumb([{ name: '홈', path: '/' }, { name: '투자 MBTI 테스트', path: '/mbti' }, { name: `${code} ${shareTypeInfo(code).name}`, path: meta.path }]));
  }

  // v23: 투자 궁합 — 초대장 16쪽 + 결과 136쪽 (공유용, 색인 안 함)
  for (const code of TYPE_CODES) add(`duo/${code}.html`, duoMeta(code, siteUrl), duoBody(code, null, data));
  for (const [a, b] of allDuoPairs()) add(`duo/${duoSlug(a, b)}.html`, duoMeta(duoSlug(a, b), siteUrl), duoBody(a, b, data));

  // v24: 새해 투자 카드 공유용 16쪽 (색인 안 함)
  for (const code of TYPE_CODES) add(`newyear/${code}.html`, newYearMeta(code, siteUrl), newYearBody(code));

  // v14: 국민연금·한국투자공사 미국주식
  {
    const meta = koreaFundsMeta(data.status === 'ready' ? data : null);
    add('korea-funds.html', meta, koreaFundsBody(data, { stockPages: stockMap }), [
      breadcrumb([{ name: '홈', path: '/' }, { name: '국민연금·한국투자공사 미국주식', path: KOREA_FUNDS_PATH }]),
      { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: KOREA_FUNDS_FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    ], since('all', filedOf(KOREA_FUNDS.map((f) => f.id))));
  }

  // v19: 서학개미 vs 월가 구루
  {
    const meta = seohakMeta(data.status === 'ready' ? data : null);
    add('seohak.html', meta, seohakBody(data, { stockPages: stockMap }), [
      breadcrumb([{ name: '홈', path: '/' }, { name: '서학개미 vs 월가 구루', path: SEOHAK_PATH }]),
      { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: SEOHAK_FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    ], since('all', lastFiled));
  }

  // v16: 구루 VS 대결 20선 (/vs/<slug>) + 테마별 월가 픽 6종 (/themes/<slug>)
  for (const m of POPULAR_MATCHUPS) {
    const meta = withCard(vsMeta(m.slug, data), vsCard(m, data));
    add(`vs/${m.slug}.html`, meta, vsBody(m, data), breadcrumb([{ name: '홈', path: '/' }, { name: '구루 VS 대결', path: '/vs' }, { name: m.title, path: meta.path }]), since('all', filedOf([m.a, m.b])));
  }
  for (const t of THEMES) {
    const report = buildThemeReport(data, t.slug);
    const meta = withCard(themeMeta(t.slug, data), themeCard(t, report, data));
    add(`themes/${t.slug}.html`, meta, themeBody(t, report, { stockPages: stockMap }), [
      breadcrumb([{ name: '홈', path: '/' }, { name: '테마별 월가 픽', path: '/themes' }, { name: t.title, path: meta.path }]),
      {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: (t.faqs || []).map((f) => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: { '@type': 'Answer', text: f.a },
        })),
      },
    ], since('all', lastFiled));
  }

  // v14: 닮은 구루 공유 페이지 — 거장마다 하나 (색인 안 함, 거장별 카드 이미지)
  const stockNames = Object.fromEntries((data.stocks || []).map((s) => [s.ticker, s]));
  for (const g of data.gurus || []) {
    const meta = matchMeta(g, { siteUrl });
    add(`match/${g.id}.html`, meta, matchBody(g, data.holdingsByGuru?.[g.id] || [], { stockNames }));
  }

  for (const g of data.gurus || []) {
    const holdings = data.holdingsByGuru?.[g.id] || [];
    const meta = withCard(guruMeta(g, holdings, { stockNames }), guruCard(g, holdings));
    // RSS 날짜: 그 구루의 13F 제출일 (없으면 동기화 날짜). sitemap 은 페이지 틀을 고친 날과 견줘 늦은 쪽
    const filed = g.filingDate || lastmod;
    add(guruFile(g.id), meta, guruBody(g, holdings, { stockPages: stockMap, profile: profiles[g.id], allGurus: data.gurus, archive: history.gurus?.[g.id] || null }), breadcrumb([{ name: '홈', path: '/' }, { name: '구루 도감', path: '/gurus' }, { name: searchName(g), path: meta.path }]), since('guru', filed));
    rssItems.push({ title: meta.title.replace(new RegExp(` \\| ${SITE_NAME}$`), ''), path: meta.path, description: meta.description, date: filed, guid: `${g.id}:${g.periodOfReport || g.quarter || ''}`, isStale: Boolean(g.isStale) });
  }

  // 비수기 피드 신선도 확보: 주간 13F 아케이드 레이더 브리핑 아이템 추가
  {
    const radarDate = prices?.updatedAt || lastmod;
    const topDiscounts = data.status === 'ready' && prices ? buildDiscountPicks(data, prices, { limit: 3 }) : [];
    const radarDesc = topDiscounts.length
      ? `거장 보고가 대비 할인 상위: ${topDiscounts.map((d) => `${d.nameKr || d.ticker}(${d.discountPct}%)`).join(', ')}. 연속 매집·섹터 자금 이동·옵션 현황까지.`
      : STATIC_PAGES.radar.description;
    if (radarDate) {
      const dateTag = String(radarDate).slice(0, 10);
      rssItems.push({
        title: `13F 아케이드 레이더 브리핑 (${dateTag}) · 할인주·연속 매집·섹터 자금`,
        path: '/radar',
        description: radarDesc,
        date: radarDate,
        guid: `radar-briefing:${dateTag}`,
        isStale: false,
      });
    }
  }

  // v18: 실시간 구루 발언·속보 상위 5건을 RSS 에 발행 (비수기 신선도 유지)
  {
    const liveList = freshSignals(signals?.signals, 5);
    for (const sig of liveList) {
      if (!sig || !sig.id || !sig.titleKr) continue;
      rssItems.push({
        title: `[LIVE] ${sig.guruNameKr ? `${sig.guruNameKr} · ` : ''}${sig.titleKr}`,
        path: sig.guruId ? guruPath(sig.guruId) : '/radar?tab=live',
        description: sig.summaryKr || sig.titleKr,
        date: sig.publishedAt || lastmod,
        guid: `signal:${sig.id}`,
        isStale: false,
      });
    }
  }

  for (const s of stockPages) {
    const meta = withCard(stockMeta(s, gurusById, { quarter: data.quarter }), stockCard(s, { gurusById, quarter: data.quarter }));
    const related = pickRelatedStocks(s, stockPages, topStocks, 10);
    add(stockFile(s.ticker), meta, stockBody(s, { gurusById, quarter: data.quarter, related, trend: stockTrend(history.stocks, s.ticker), price: resolvePriceSummary(s.ticker, data, prices) }), breadcrumb([{ name: '홈', path: '/' }, { name: '구루 컨센서스', path: '/consensus' }, { name: s.nameKr || s.companyName || s.ticker, path: meta.path }]), since('stock', filedOf((s.holders || []).map((x) => x.guruId))));
  }

  // 지연(isStale) 구루는 RSS 하단으로 내리고, 최신 정상 항목끼리 날짜 내림차순 정렬
  rssItems.sort((a, b) => Number(Boolean(a.isStale)) - Number(Boolean(b.isStale)) || String(b.date || '').localeCompare(String(a.date || '')));
  return { files, urls, rssItems };
}

export function buildSitemap(urls, siteUrl) {
  const seen = new Set();
  const items = urls
    .filter((u) => !seen.has(u.path) && seen.add(u.path))
    .map((u) => {
      const loc = `${siteUrl}${u.path === '/' ? '/' : u.path}`;
      const lastmod = u.lastmod ? `<lastmod>${esc(String(u.lastmod).slice(0, 10))}</lastmod>` : '';
      return `  <url><loc>${esc(loc)}</loc>${lastmod}</url>`;
    });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items.join('\n')}\n</urlset>\n`;
}

// v14: 네이버 검색 로봇(Yeti)을 따로 적어 둔다. 로봇은 자기 이름이 적힌 묶음만 읽으므로 같은 규칙을 반복한다.
export const ROBOT_AGENTS = ['*', 'Yeti'];
export function buildRobots(siteUrl) {
  const rules = 'Allow: /\nDisallow: /search\nDisallow: /unsubscribe\n';
  return `${ROBOT_AGENTS.map((a) => `User-agent: ${a}\n${rules}`).join('\n')}\nSitemap: ${siteUrl}/sitemap.xml\n`;
}

/** 'YYYY-MM-DD…' → RSS 날짜 (RFC 822, UTC 자정). 날짜가 아니면 null */
export function rssDate(d) {
  const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const t = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return Number.isNaN(t.getTime()) ? null : t.toUTCString();
}

/**
 * v14: 네이버 서치어드바이저 RSS 제출용 피드 — 구루별 최신 13F 공시 페이지, 제출일 최신순.
 * @param items buildSeoPages().rssItems
 */
export function buildRss(items, siteUrl, { limit = 50, buildDate = null } = {}) {
  const list = (items || []).slice(0, limit).map((it) => {
    const link = `${siteUrl}${it.path}`;
    const pub = rssDate(it.date);
    return [
      '    <item>',
      `      <title>${esc(it.title)}</title>`,
      `      <link>${esc(link)}</link>`,
      `      <description>${esc(it.description)}</description>`,
      `      <guid isPermaLink="false">${esc(it.guid || link)}</guid>`,
      pub ? `      <pubDate>${pub}</pubDate>` : '',
      '    </item>',
    ]
      .filter(Boolean)
      .join('\n');
  });
  const built = rssDate(buildDate) || (items?.[0] && rssDate(items[0].date));
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${esc(SITE_NAME)} · 월가 거장 13F 공시</title>`,
    `    <link>${esc(siteUrl)}/</link>`,
    `    <description>${esc(STATIC_PAGES.home.description)}</description>`,
    '    <language>ko</language>',
    `    <atom:link href="${esc(siteUrl)}/rss.xml" rel="self" type="application/rss+xml" />`,
    built ? `    <lastBuildDate>${built}</lastBuildDate>` : '',
    ...list,
    '  </channel>',
    '</rss>',
    '',
  ]
    .filter((x) => x !== '')
    .join('\n') + '\n';
}
