// ─────────────────────────────────────────────────────────────
// v10 검색 노출: 빌드 때 페이지별 HTML 만들기 (순수 함수, 단위 테스트 대상)
//
//   * 구루·종목·안내 페이지마다 자기 제목·설명·대표 주소(canonical)를 가진 HTML 파일을 만든다.
//   * <div id="root"> 안에 핵심 내용(보유 종목 표·링크)을 미리 적어 둔다 → 검색 로봇이 JS 없이도 읽는다.
//     브라우저에서는 React 가 뜨면서 이 내용을 실제 화면으로 바꾼다.
//   * sitemap.xml 에 만든 페이지 주소를 모두 적는다.
// ─────────────────────────────────────────────────────────────
import { KIND_LABEL_KR } from '../../../src/lib/activity.js';
import { CONTACT_EMAIL } from '../../../src/lib/site.js';
import { isStock, rankMostHeld, quarterLabelKr } from '../../../src/lib/consensus.js';
import { buildGuruSummary, formatUsdKr } from '../../../src/lib/krFormat.js';
import { ROLE_MODEL } from '../../../src/lib/mbtiReport.js';
import { shareTypeInfo, typeShareMeta, typeSharePath } from '../../../src/lib/mbtiShare.js';
import { matchPath } from '../../../src/lib/matchShare.js';
import { KOREA_FUNDS, KOREA_FUNDS_FAQ, KOREA_FUNDS_PATH, KOREA_FUNDS_TITLE, koreaFundsMeta, fundSummary, sharedHoldings, stockNameKr, displayTicker, dotDate } from '../../../src/lib/koreaFunds.js';
import { STATIC_PAGES, SITE_NAME, guruMeta, stockMeta, guruPath, stockPath, isIndexableTicker, guruQuarterLabel, guruLabel, staticPageMeta, searchName, searchTopic, matchMeta, vsMeta, themeMeta } from '../../../src/lib/seo.js';
import { buildSeason, seasonMeta, dateKr, dDayLabel, moverNames } from '../../../src/lib/season.js';
import { POPULAR_MATCHUPS, compareGurus } from '../../../src/lib/guruVs.js';
import { THEMES, buildThemeReport } from '../../../src/lib/themes.js';

export const STATIC_PAGE_KEYS = ['gurus', 'consensus', 'ranking', 'feed', 'guide', 'about', 'privacy', 'styles', 'mbti', 'season', 'match', 'radar', 'vs', 'themes', 'quiz'];
// 종목 페이지: 3곳 이상이 보유했거나, 한글 종목 사전에 있는(관심 많은) 종목만 만든다 (내용이 얇은 페이지 방지)
export const STOCK_MIN_HOLDERS = 3;
export const STOCK_PAGE_LIMIT = 1500;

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
  const robots = `<meta name="robots" content="${meta.index ? 'index,follow' : 'noindex,follow'}" />`;
  html = html.replace('</head>', `    ${robots}\n${extraHead ? `    ${extraHead}\n` : ''}  </head>`);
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

export function guruBody(guru, holdings, { stockPages, profile, allGurus }) {
  const live = (holdings || []).filter((h) => isStock(h) && h.weight > 0).sort((a, b) => b.weight - a.weight);
  const sold = (holdings || []).filter((h) => isStock(h) && h.kind === 'sell');
  const q = guruQuarterLabel(guru);
  const total = live.reduce((s, h) => s + (h.valueUsd || 0), 0);
  const summary = live.length ? buildGuruSummary({ ...guru, quarterLabel: q }, holdings) : [];
  const stockCell = (h) => {
    const label = stockPages.get(h.ticker)?.nameKr ? `${stockPages.get(h.ticker).nameKr} (${h.ticker})` : `${h.companyName || h.ticker} (${h.ticker})`;
    return stockPages.has(h.ticker) ? `<a href="${esc(stockPath(h.ticker))}">${esc(label)}</a>` : esc(label);
  };
  const rows = live
    .slice(0, 30)
    .map((h) => `<tr><td ${TD}>${stockCell(h)}</td><td ${TD}>${pct(h.weight)}</td><td ${TD}>${esc(formatUsdKr(h.valueUsd))}</td><td ${TD}>${esc(KIND_LABEL_KR[h.kind] || '')}${h.pct != null && (h.kind === 'add' || h.kind === 'reduce') ? ` ${pct(h.pct)}` : ''}</td></tr>`)
    .join('');
  const others = (allGurus || []).filter((g) => g.id !== guru.id);
  const sname = searchName(guru);
  const alts = [guru.nameKr, guru.nameEn].filter((x, i, a) => x && x !== sname && a.indexOf(x) === i);
  return page(
    [
      crumbs([{ href: '/', label: '홈' }, { href: '/gurus', label: '구루 도감' }, { label: sname }]),
      `<h1 style="font-size:26px">${esc(sname)} ${esc(searchTopic(guru))}${alts.length ? ` <small>(${esc(alts.join(' · '))})</small>` : ''}</h1>`,
      `<p>${esc(guru.firmName || '')} · ${esc(q)} SEC 13F 공시 기준 · 보유 ${live.length}종목${total > 0 ? ` · 현물 ${esc(formatUsdKr(total))}` : ''}</p>`,
      summary.length ? `<h2 style="font-size:18px">${esc(q)} 3줄 요약</h2><ul>${summary.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : '',
      profile?.description ? `<h2 style="font-size:18px">투자 스타일</h2><p>${esc(profile.description)}</p>` : '',
      profile?.background ? `<p>${esc(profile.background)}</p>` : '',
      rows ? `<h2 style="font-size:18px">보유 종목 상위 ${Math.min(30, live.length)}개</h2><table ${TABLE}><thead><tr><th ${TD}>종목</th><th ${TD}>비중</th><th ${TD}>평가액</th><th ${TD}>이번 분기</th></tr></thead><tbody>${rows}</tbody></table>` : '',
      sold.length ? `<h2 style="font-size:18px">전량 매도한 종목</h2><p>${sold.map((h) => stockCell(h)).join(', ')}</p>` : '',
      guru.filingUrl ? `<p><a href="${esc(guru.filingUrl)}" rel="nofollow noopener">SEC 13F 공시 원문 보기</a></p>` : '',
      others.length ? `<h2 style="font-size:18px">다른 거장 포트폴리오</h2>${guruLinks(others)}` : '',
    ].join(''),
  );
}

export function stockBody(stock, { gurusById, quarter, related }) {
  const holders = (stock.holders || []).filter((x) => x.weight > 0);
  const exits = (stock.holders || []).filter((x) => x.weight <= 0 || x.kind === 'sell');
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
      `<p>신규 매수 ${stock.newCount || 0}곳 · 비중 확대 ${stock.addCount || 0}곳 · 축소 ${stock.reduceCount || 0}곳 · 전량 매도 ${stock.exitCount || 0}곳</p>`,
      rows ? `<h2 style="font-size:18px">${esc(stock.ticker)}를 보유한 거장·기관</h2><table ${TABLE}><thead><tr><th ${TD}>거장·기관</th><th ${TD}>포트폴리오 비중</th><th ${TD}>이번 분기</th></tr></thead><tbody>${rows}</tbody></table>` : '',
      exits.length
        ? `<h2 style="font-size:18px">이번 분기 전량 매도</h2><p>${exits
            .map((x) => gurusById[x.guruId])
            .filter(Boolean)
            .map((g) => `<a href="${esc(guruPath(g.id))}">${esc(g.nameKr || g.nameEn)}</a>`)
            .join(', ')}</p>`
        : '',
      related?.length ? `<h2 style="font-size:18px">거장들이 많이 보유한 다른 종목</h2><ul>${related.map((s) => `<li><a href="${esc(stockPath(s.ticker))}">${esc(s.nameKr ? `${s.nameKr} (${s.ticker})` : `${s.companyName} (${s.ticker})`)}</a> · ${s.holderCount}곳</li>`).join('')}</ul>` : '',
    ].join(''),
  );
}

function homeBody(data, topStocks) {
  return page(
    [
      `<h1 style="font-size:26px">월가 거장들의 13F 포트폴리오</h1>`,
      `<p>${esc(STATIC_PAGES.home.description)}</p>`,
      `<p><a href="${KOREA_FUNDS_PATH}">국민연금·한국투자공사 미국주식 보유 종목 보기</a></p>`,
      data.gurus.length ? `<h2 style="font-size:18px">구루 도감 · ${data.gurus.length}곳</h2>${guruLinks(data.gurus)}` : '',
      topStocks.length ? `<h2 style="font-size:18px">거장들이 가장 많이 보유한 종목</h2><ul>${topStocks.map((s) => `<li><a href="${esc(stockPath(s.ticker))}">${esc(s.nameKr ? `${s.nameKr} (${s.ticker})` : `${s.companyName} (${s.ticker})`)}</a> · ${s.holderCount}곳</li>`).join('')}</ul>` : '',
    ].join(''),
  );
}

function staticBody(key, data, topStocks) {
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

/** 종목 페이지를 만들 종목 목록 */
export function pickStockPages(stocks, { minHolders = STOCK_MIN_HOLDERS, limit = STOCK_PAGE_LIMIT } = {}) {
  return (stocks || [])
    .filter((s) => isIndexableTicker(s.ticker) && s.holderCount > 0 && (s.holderCount >= minHolders || s.nameKr))
    .sort((a, b) => b.holderCount - a.holderCount || a.ticker.localeCompare(b.ticker))
    .slice(0, limit);
}

/** ticker → 파일 이름 (BRK.B → stock/BRK.B.html) */
export const stockFile = (ticker) => `stock/${ticker}.html`;
export const guruFile = (id) => `guru/${id}.html`;

/**
 * @param data      finalizeDataset() 결과 (status ready). 데이터가 없으면 gurus/stocks 가 빈 배열
 * @param template  빌드된 dist/index.html
 * @returns {{ files: Array<{file, html}>, urls: Array<{path, lastmod}> }}
 */
export function buildSeoPages(data, template, { siteUrl, profiles = {}, lastmod = null, now = new Date() }) {
  const files = [];
  const urls = [];
  const rssItems = [];
  const rssHead = `<link rel="alternate" type="application/rss+xml" title="${esc(SITE_NAME)} · 거장 13F 공시" href="${esc(siteUrl)}/rss.xml" />`;
  const add = (file, meta, body, ld = null, pageLastmod = lastmod) => {
    let html = applyHead(template, meta, siteUrl, [...[].concat(ld || []).map(jsonLd), rssHead].join('\n    '));
    if (body) html = withBody(html, body);
    files.push({ file, html });
    if (meta.index && meta.path) urls.push({ path: meta.path, lastmod: pageLastmod || lastmod });
  };
  const breadcrumb = (items) => ({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: `${siteUrl}${it.path}` })),
  });

  const stockPages = pickStockPages(data.stocks);
  const stockMap = new Map(stockPages.map((s) => [s.ticker, s]));
  const topStocks = rankMostHeld(stockPages, 30);

  // 앱 전용 대체 파일 (색인 안 하는 화면·알 수 없는 주소): canonical 없음 + noindex.
  // 색인할 주소는 모두 위에서 HTML 을 미리 만들므로, 여기로 오는 주소는 검색에 넣지 않는다.
  files.push({ file: 'app.html', html: applyHead(template, { ...STATIC_PAGES.home, path: null, index: false }, siteUrl) });

  add('index.html', STATIC_PAGES.home, homeBody(data, topStocks), {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: `${siteUrl}/`,
    inLanguage: 'ko-KR',
    potentialAction: { '@type': 'SearchAction', target: `${siteUrl}/search?q={query}`, 'query-input': 'required name=query' },
  });

  for (const key of STATIC_PAGE_KEYS) {
    if (key === 'season') continue;
    const p = staticPageMeta(key, data);
    add(`${key}.html`, p, staticBody(key, data, topStocks), breadcrumb([{ name: '홈', path: '/' }, { name: p.title.split(' · ')[0], path: p.path }]));
  }

  {
    const season = data.allGurus?.length ? buildSeason(data, { now }) : null;
    add('season.html', seasonMeta(season, siteUrl), seasonBody(season, { gurusById: data.gurusById || {} }), breadcrumb([{ name: '홈', path: '/' }, { name: '13F 공시 시즌', path: '/season' }]));
  }

  for (const code of Object.keys(ROLE_MODEL)) {
    const meta = typeShareMeta(code, siteUrl);
    add(`mbti/${code}.html`, meta, typeBody(code, { gurusById: data.gurusById || {} }), breadcrumb([{ name: '홈', path: '/' }, { name: '투자 MBTI 테스트', path: '/mbti' }, { name: `${code} ${shareTypeInfo(code).name}`, path: meta.path }]));
  }

  // v14: 국민연금·한국투자공사 미국주식
  {
    const meta = koreaFundsMeta(data.status === 'ready' ? data : null);
    add('korea-funds.html', meta, koreaFundsBody(data, { stockPages: stockMap }), [
      breadcrumb([{ name: '홈', path: '/' }, { name: '국민연금·한국투자공사 미국주식', path: KOREA_FUNDS_PATH }]),
      { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: KOREA_FUNDS_FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    ]);
  }

  // v16: 구루 VS 대결 20선 (/vs/<slug>) + 테마별 월가 픽 6종 (/themes/<slug>)
  for (const m of POPULAR_MATCHUPS) {
    const meta = vsMeta(m.slug, data);
    add(`vs/${m.slug}.html`, meta, vsBody(m, data), breadcrumb([{ name: '홈', path: '/' }, { name: '구루 VS 대결', path: '/vs' }, { name: m.title, path: meta.path }]));
  }
  for (const t of THEMES) {
    const meta = themeMeta(t.slug, data);
    const report = buildThemeReport(data, t.slug);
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
    ]);
  }

  // v14: 닮은 구루 공유 페이지 — 거장마다 하나 (색인 안 함, 거장별 카드 이미지)
  const stockNames = Object.fromEntries((data.stocks || []).map((s) => [s.ticker, s]));
  for (const g of data.gurus || []) {
    const meta = matchMeta(g, { siteUrl });
    add(`match/${g.id}.html`, meta, matchBody(g, data.holdingsByGuru?.[g.id] || [], { stockNames }));
  }

  for (const g of data.gurus || []) {
    const holdings = data.holdingsByGuru?.[g.id] || [];
    const meta = guruMeta(g, holdings, { stockNames: Object.fromEntries((data.stocks || []).map((s) => [s.ticker, s])) });
    // sitemap·RSS 날짜: 그 구루의 13F 제출일 (없으면 동기화 날짜)
    const filed = g.filingDate || lastmod;
    add(guruFile(g.id), meta, guruBody(g, holdings, { stockPages: stockMap, profile: profiles[g.id], allGurus: data.gurus }), breadcrumb([{ name: '홈', path: '/' }, { name: '구루 도감', path: '/gurus' }, { name: searchName(g), path: meta.path }]), filed);
    rssItems.push({ title: meta.title.replace(new RegExp(` \\| ${SITE_NAME}$`), ''), path: meta.path, description: meta.description, date: filed, guid: `${g.id}:${g.periodOfReport || g.quarter || ''}` });
  }

  for (const s of stockPages) {
    const meta = stockMeta(s, data.gurusById || {}, { quarter: data.quarter });
    const related = topStocks.filter((x) => x.ticker !== s.ticker).slice(0, 10);
    add(stockFile(s.ticker), meta, stockBody(s, { gurusById: data.gurusById || {}, quarter: data.quarter, related }), breadcrumb([{ name: '홈', path: '/' }, { name: '구루 컨센서스', path: '/consensus' }, { name: s.nameKr || s.companyName || s.ticker, path: meta.path }]));
  }

  rssItems.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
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
