// ─────────────────────────────────────────────────────────────
// v9: 13F 알림 메일 본문 (순수 함수 — DB·네트워크 없음)
//   새 공시를 낸 기관들의 신규 매수 · 전량 매도 · 비중 확대를 한국어 요약으로 만든다.
// ─────────────────────────────────────────────────────────────
import { getStockMeta } from '../../../src/data/koreanStockMeta.js';

const CUSIP_RE = /^[0-9A-Z]{9}$/;
const isCusipLike = (t) => CUSIP_RE.test(String(t || '')) && /\d/.test(String(t));
export const MAX_GURUS_IN_MAIL = 12;

/** "2026-Q3" → "2026년 3분기" */
export function quarterKr(q) {
  const m = String(q || '').match(/^(\d{4})-Q([1-4])$/);
  return m ? `${m[1]}년 ${m[2]}분기` : String(q || '');
}

const titleCase = (s) => String(s || '').toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase());

/** 종목 표시명: 한글명(티커) → 영문명(티커) → 영문명 */
export function stockLabel(h) {
  const ticker = isCusipLike(h.ticker) ? null : h.ticker;
  const kr = ticker ? getStockMeta(ticker)?.nameKr : null;
  const name = kr || titleCase(h.company_name) || ticker || '';
  return ticker && name !== ticker ? `${name}(${ticker})` : name;
}

const isStock = (h) => (h.position_type || 'STOCK') === 'STOCK';
const byValue = (key) => (a, b) => Number(b[key] || 0) - Number(a[key] || 0);

function guruSection(guru, holdings, siteUrl, perList = 3) {
  const mine = holdings.filter((h) => h.guru_id === guru.id && isStock(h));
  const pick = (code, key) => mine.filter((h) => h.change_code === code).sort(byValue(key));
  const newBuys = pick('NEW', 'value_usd');
  const soldOut = pick('SOLD', 'prev_value_usd');
  const added = pick('ADD', 'value_usd');
  return {
    id: guru.id,
    name: guru.name_kr || guru.name_en || guru.id,
    url: `${siteUrl}/#/guru/${encodeURIComponent(guru.id)}`,
    newBuys: newBuys.slice(0, perList).map(stockLabel),
    newBuysMore: Math.max(0, newBuys.length - perList),
    soldOut: soldOut.slice(0, perList).map(stockLabel),
    soldOutMore: Math.max(0, soldOut.length - perList),
    added: added.slice(0, perList).map(stockLabel),
  };
}

/**
 * @param gurus    새 공시를 낸 기관 행 (gurus 테이블: id, name_kr, category, portfolio_value_usd)
 * @param holdings 그 기관들의 guru_portfolios 행
 */
export function buildDigest({ quarter, gurus, holdings, siteUrl }) {
  const ordered = [...gurus].sort(
    (a, b) => (a.category === 'guru' ? 0 : 1) - (b.category === 'guru' ? 0 : 1) || Number(b.portfolio_value_usd || 0) - Number(a.portfolio_value_usd || 0),
  );
  // 여러 기관이 함께 새로 산 종목
  const counts = new Map();
  for (const h of holdings) {
    if (!isStock(h) || h.change_code !== 'NEW' || isCusipLike(h.ticker)) continue;
    const c = counts.get(h.ticker) || { h, n: 0 };
    c.n += 1;
    counts.set(h.ticker, c);
  }
  const together = [...counts.values()]
    .filter((c) => c.n >= 2)
    .sort((a, b) => b.n - a.n || a.h.ticker.localeCompare(b.h.ticker))
    .slice(0, 5)
    .map((c) => ({ label: stockLabel(c.h), count: c.n }));

  const shown = ordered.slice(0, MAX_GURUS_IN_MAIL);
  const lead = shown[0]?.name_kr || shown[0]?.name_en || '기관';
  const subject =
    gurus.length > 1
      ? `[13F ARCADE 주간 요약] ${quarterKr(quarter)} 새 공시: ${lead} 외 ${gurus.length - 1}곳`
      : `[13F ARCADE 주간 요약] ${quarterKr(quarter)} 새 공시: ${lead}`;
  return {
    subject,
    quarter,
    quarterKr: quarterKr(quarter),
    guruCount: gurus.length,
    together,
    gurus: shown.map((g) => guruSection(g, holdings, siteUrl)),
    moreGurus: Math.max(0, ordered.length - shown.length),
    siteUrl,
  };
}

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const listLine = (items, more) => (items.length ? `${items.join(', ')}${more ? ` 외 ${more}개` : ''}` : '');

export function renderText(d, { unsubscribeUrl }) {
  const out = [`${d.quarterKr} 13F 공시가 새로 올라온 ${d.guruCount}곳의 핵심 움직임이에요.`, ''];
  if (d.together.length) {
    out.push('■ 여러 곳이 함께 새로 산 종목');
    for (const t of d.together) out.push(`- ${t.label}: ${t.count}곳`);
    out.push('');
  }
  for (const g of d.gurus) {
    out.push(`■ ${g.name}`);
    if (g.newBuys.length) out.push(`- 신규 매수: ${listLine(g.newBuys, g.newBuysMore)}`);
    if (g.soldOut.length) out.push(`- 전량 매도: ${listLine(g.soldOut, g.soldOutMore)}`);
    if (g.added.length) out.push(`- 비중 확대: ${g.added.join(', ')}`);
    if (!g.newBuys.length && !g.soldOut.length && !g.added.length) out.push('- 큰 변화 없음');
    out.push(`- 자세히 보기: ${g.url}`);
    out.push('');
  }
  if (d.moreGurus) out.push(`나머지 ${d.moreGurus}곳은 사이트에서 볼 수 있어요: ${d.siteUrl}/#/feed`, '');
  out.push(
    '이 메일은 13F ARCADE에서 13F 공시 알림을 신청하셔서 보내 드려요. 투자 권유가 아니며, 13F는 분기 말 기준의 과거 자료예요.',
    `수신 거부: ${unsubscribeUrl}`,
  );
  return out.join('\n');
}

export function renderHtml(d, { unsubscribeUrl }) {
  const li = (label, value) =>
    value ? `<li style="margin:2px 0"><b>${esc(label)}</b> ${esc(value)}</li>` : '';
  const together = d.together.length
    ? `<h2 style="font-size:16px;margin:20px 0 6px">여러 곳이 함께 새로 산 종목</h2><ul style="padding-left:18px;margin:0">${d.together
        .map((t) => `<li style="margin:2px 0">${esc(t.label)} · ${t.count}곳</li>`)
        .join('')}</ul>`
    : '';
  const gurus = d.gurus
    .map(
      (g) => `<div style="border:2px solid #18181B;border-radius:10px;padding:12px 14px;margin:12px 0">
  <a href="${esc(g.url)}" style="font-size:15px;font-weight:800;color:#18181B;text-decoration:none">${esc(g.name)} →</a>
  <ul style="padding-left:18px;margin:6px 0 0;font-size:14px;line-height:1.5">
    ${li('신규 매수', listLine(g.newBuys, g.newBuysMore))}${li('전량 매도', listLine(g.soldOut, g.soldOutMore))}${li('비중 확대', g.added.join(', '))}${
      !g.newBuys.length && !g.soldOut.length && !g.added.length ? '<li style="margin:2px 0">큰 변화 없음</li>' : ''
    }
  </ul>
</div>`,
    )
    .join('\n');
  const more = d.moreGurus
    ? `<p style="font-size:14px">나머지 ${d.moreGurus}곳은 <a href="${esc(`${d.siteUrl}/#/feed`)}">13F 피드</a>에서 볼 수 있어요.</p>`
    : '';
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(d.subject)}</title></head>
<body style="margin:0;background:#FBF8F1;font-family:-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:#18181B">
<div style="max-width:560px;margin:0 auto;padding:20px 16px">
  <p style="font-size:12px;font-weight:800;letter-spacing:1px;color:#E11D48;margin:0">13F ARCADE · NEXT STAGE ALERT</p>
  <h1 style="font-size:20px;line-height:1.35;margin:6px 0 4px">${esc(d.quarterKr)} 13F 새 공시 ${d.guruCount}곳</h1>
  <p style="font-size:14px;color:#3F3F46;margin:0">새로 올라온 공시에서 누가 무엇을 사고팔았는지 핵심만 모았어요.</p>
  ${together}
  ${gurus}
  ${more}
  <p style="margin:20px 0"><a href="${esc(d.siteUrl)}" style="display:inline-block;background:#E11D48;color:#fff;font-weight:800;padding:10px 16px;border-radius:8px;text-decoration:none">13F ARCADE에서 전체 보기</a></p>
  <p style="font-size:12px;color:#52525B;line-height:1.6;border-top:1px solid #E4E4E7;padding-top:12px">
    13F ARCADE에서 13F 공시 알림을 신청하셔서 보내 드리는 메일이에요. 투자 권유가 아니며, 13F는 분기 말 기준의 과거 자료예요.<br>
    더 받지 않으려면 <a href="${esc(unsubscribeUrl)}" style="color:#52525B">수신 거부</a>를 눌러 주세요. 누르면 이메일 주소가 바로 삭제돼요.
  </p>
</div></body></html>`;
}

export const unsubscribeUrlFor = (siteUrl, token) => `${siteUrl}/#/unsubscribe?t=${encodeURIComponent(token)}`;
