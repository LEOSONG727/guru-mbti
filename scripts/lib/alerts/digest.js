// ─────────────────────────────────────────────────────────────
// v11: 13F 알림 메일 본문 (순수 함수 — DB·네트워크 없음)
//
//   새 공시를 낸 기관들의 움직임 중 "읽을 가치가 있는 것"만 골라 아케이드 스타일 메일로 만든다.
//   - 같은 종목의 CUSIP 이 바뀐 경우(예: 엑슨모빌 지주회사 전환)는 신규 매수 + 전량 매도가 아니라
//     하나의 보유로 합친다.
//   - v33: 인수·합병으로 사라진 종목과 분사로 받은 종목은 매도·매수로 싣지 않는다 (src/data/corporateEvents.js).
//   - ETF·인덱스 펀드는 종목 움직임이 아니므로 뺀다.
//   - 포트폴리오에서 차지하는 비중이 작은 움직임(0.2% 미만 등)은 빼고, 비중이 큰 순서로 보여 준다.
// ─────────────────────────────────────────────────────────────
import { TICKER_ALIASES, getStockMeta } from '../../../src/data/koreanStockMeta.js';
import { GURUS_LIST } from '../../../src/data/gurusList.js';
import { applyCorporateEventsToRows } from '../../../src/lib/corporateEvents.js';
import { guruNameKr } from '../../../src/lib/guruNames.js';

// 메일에 싣는 순서: 사이트 구루 도감 순서(버핏 → 리 루 → …)가 곧 '독자에게 익숙한 순서'
const FAMILIAR = new Map(GURUS_LIST.map((g, i) => [g.id, i]));
const KR_NAME = new Map(GURUS_LIST.map((g) => [g.id, g.nameKr]));
const familiarRank = (id) => (FAMILIAR.has(id) ? FAMILIAR.get(id) : Number.MAX_SAFE_INTEGER);

const CUSIP_RE = /^[0-9A-Z]{9}$/;
const isCusipLike = (t) => CUSIP_RE.test(String(t || '')) && /\d/.test(String(t));
export const MAX_GURUS_IN_MAIL = 8;

/** 메일에 실을 만큼 의미 있는 움직임의 기준 (포트폴리오 비중 %, %p) */
export const MATERIAL = { newWeight: 0.2, soldPrevWeight: 0.2, addedWeight: 0.3, convictionWeight: 1, perList: 3 };

/** "2026-Q3" → "2026년 3분기" */
export function quarterKr(q) {
  const m = String(q || '').match(/^(\d{4})-Q([1-4])$/);
  return m ? `${m[1]}년 ${m[2]}분기` : String(q || '');
}

/** "2026-Q3" → "2026 Q3" (아케이드 라벨용) */
const quarterEn = (q) => String(q || '').replace('-', ' ');

const titleCase = (s) =>
  String(s || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase());

const cleanTicker = (t) => (isCusipLike(t) ? null : TICKER_ALIASES[t] || t || null); // v27: 브룩필드 BAMAA → BN

/** 종목 표시명: 한글명(티커) → 영문명(티커) → 영문명 */
export function stockLabel(h) {
  const ticker = cleanTicker(h.ticker);
  const kr = ticker ? getStockMeta(ticker)?.nameKr : null;
  const name = kr || titleCase(h.company_name) || ticker || '';
  return ticker && name !== ticker ? `${name}(${ticker})` : name;
}

// ETF·인덱스 펀드·신탁 상품 (13F 의 발행사 이름은 약어가 많다: "ISHARES TR", "SELECT SECTOR SPDR TR")
const FUND_TICKERS = new Set(['SPY', 'IVV', 'VOO', 'VTI', 'QQQ', 'IWM', 'DIA', 'GLD', 'SLV', 'EEM', 'EFA', 'TLT', 'XLF', 'XLE', 'XLK', 'XLV', 'XLI', 'XLY', 'XLP', 'XLU', 'SMH', 'IBIT', 'FCOM']);
const FUND_NAME_RE =
  /(\bETF\b|\bETN\b|\bISHARES\b|\bSPDR\b|\bMSCI\b|\bINDEX\b|\bINDX\b|\bFUNDS?\b|\bFDS?\b|SELECT SECTOR|PROSHARES|DIREXION|WISDOMTREE|VANECK|GLOBAL X|INVESCO QQQ|COVINGTON TRUST|SCHWAB STRATEGIC|FIRST TR(UST)? EXCHANGE|GRAYSCALE|\bS&P 500\b|NASDAQ[- ]100|\bTR UNIT\b)/i;
export function isFundLike(h) {
  const t = cleanTicker(h.ticker);
  return Boolean((t && FUND_TICKERS.has(t)) || FUND_NAME_RE.test(String(h.company_name || '')));
}

const isStock = (h) => (h.position_type || 'STOCK') === 'STOCK';
const num = (v) => (v == null || v === '' ? 0 : Number(v) || 0);

/**
 * 한 기관의 같은 티커가 NEW 와 SOLD 로 동시에 잡히면 (발행사 CUSIP 변경·지주회사 전환)
 * 하나의 보유로 합친다. 주식 수가 2% 넘게 늘면 ADD, 줄면 REDUCE, 아니면 HOLD.
 */
export function mergeCusipChanges(rawRows) {
  const rows = applyCorporateEventsToRows(rawRows); // v33: 인수·합병·분사는 매매가 아니다
  const out = [];
  const groups = new Map();
  for (const h of rows) {
    const t = cleanTicker(h.ticker);
    if (!t || !isStock(h) || (h.change_code !== 'NEW' && h.change_code !== 'SOLD')) {
      out.push(h);
      continue;
    }
    const key = `${h.guru_id}|${t}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(h);
  }
  for (const list of groups.values()) {
    const nw = list.find((h) => h.change_code === 'NEW');
    const sold = list.find((h) => h.change_code === 'SOLD');
    if (!nw || !sold) {
      out.push(...list);
      continue;
    }
    const cur = num(nw.shares_held);
    const prev = num(sold.prev_shares);
    const ratio = prev > 0 ? cur / prev - 1 : 0;
    const change_code = ratio > 0.02 ? 'ADD' : ratio < -0.02 ? 'REDUCE' : 'HOLD';
    out.push({ ...nw, change_code, prev_shares: prev, prev_value_usd: num(sold.prev_value_usd), merged_cusip_change: true });
    out.push(...list.filter((h) => h !== nw && h !== sold));
  }
  return out;
}

const round1 = (v) => Math.round(v * 10) / 10;

/** 한 기관의 의미 있는 움직임 (비중 기준) */
function guruMoves(guru, rows, siteUrl) {
  const prevTotal = num(guru.prev_portfolio_value_usd);
  const prevWeight = (h) => (prevTotal > 0 ? (num(h.prev_value_usd) / prevTotal) * 100 : 0);
  const item = (h, extra) => {
    const ticker = cleanTicker(h.ticker);
    return {
      label: stockLabel(h),
      ticker,
      url: ticker ? `${siteUrl}/guru/${encodeURIComponent(guru.id)}/stock/${encodeURIComponent(ticker)}` : `${siteUrl}/guru/${encodeURIComponent(guru.id)}`,
      ...extra,
    };
  };
  const stocks = rows.filter((h) => isStock(h) && !isFundLike(h));

  const newBuysAll = stocks
    .filter((h) => h.change_code === 'NEW')
    .map((h) => item(h, { weight: num(h.weight) }))
    .sort((a, b) => b.weight - a.weight);
  const newBuys = newBuysAll.filter((x) => x.weight >= MATERIAL.newWeight);

  const soldAll = stocks
    .filter((h) => h.change_code === 'SOLD')
    .map((h) => item(h, { prevWeight: prevWeight(h) }))
    .sort((a, b) => b.prevWeight - a.prevWeight);
  const soldOut = soldAll.filter((x) => x.prevWeight >= MATERIAL.soldPrevWeight);

  // 비중 확대: 이번 분기에 새로 더 산 주식이 지금 포트폴리오에서 차지하는 비중 (주가 변동 효과 제외)
  const added = stocks
    .filter((h) => h.change_code === 'ADD' && num(h.shares_held) > 0 && num(h.prev_shares) > 0)
    .map((h) => {
      const cur = num(h.shares_held);
      const prev = num(h.prev_shares);
      const weight = num(h.weight);
      return item(h, { weight, sharesPct: (cur / prev - 1) * 100, addedWeight: weight * (1 - prev / cur) });
    })
    .filter((x) => x.addedWeight >= MATERIAL.addedWeight)
    .sort((a, b) => b.addedWeight - a.addedWeight);

  const n = MATERIAL.perList;
  const score =
    newBuys.reduce((s, x) => s + x.weight, 0) + soldOut.reduce((s, x) => s + x.prevWeight, 0) + added.reduce((s, x) => s + x.addedWeight, 0);
  return {
    id: guru.id,
    name: guruNameKr(guru.id, guru.name_kr || guru.name_en || guru.id),
    category: guru.category,
    url: `${siteUrl}/guru/${encodeURIComponent(guru.id)}`,
    newBuys: newBuys.slice(0, n),
    newBuysMore: Math.max(0, newBuys.length - n),
    soldOut: soldOut.slice(0, n),
    soldOutMore: Math.max(0, soldOut.length - n),
    added: added.slice(0, n),
    addedMore: Math.max(0, added.length - n),
    score,
    portfolioValue: num(guru.portfolio_value_usd),
  };
}

/**
 * @param gurus    새 공시를 낸 기관 행 (gurus: id, name_kr, category, portfolio_value_usd, prev_portfolio_value_usd)
 * @param holdings 그 기관들의 guru_portfolios 행 (shares_held, prev_shares 포함)
 */
export function buildDigest({ quarter, gurus, holdings, siteUrl }) {
  const rows = mergeCusipChanges(holdings);
  const byGuru = new Map(gurus.map((g) => [g.id, []]));
  for (const h of rows) byGuru.get(h.guru_id)?.push(h);
  const nameOf = new Map(gurus.map((g) => [g.id, guruNameKr(g.id, g.name_kr || g.name_en || g.id)]));

  const moves = gurus.map((g) => guruMoves(g, byGuru.get(g.id) || [], siteUrl));
  // 구루(개인 투자자) 먼저, 그 안에서는 익숙한 이름 순(도감 순서) → 움직임이 큰 순 → 운용 규모 순.
  // 비중이 큰 움직임은 위의 '함께 산 종목'·'확신 매수'에서 기관과 상관없이 따로 보여 준다.
  const ordered = [...moves].sort(
    (a, b) =>
      (a.category === 'guru' ? 0 : 1) - (b.category === 'guru' ? 0 : 1) ||
      familiarRank(a.id) - familiarRank(b.id) ||
      b.score - a.score ||
      b.portfolioValue - a.portfolioValue,
  );
  const active = ordered.filter((g) => g.score > 0);
  const quiet = ordered.filter((g) => g.score === 0);

  // 여러 곳이 함께 새로 산 종목 (펀드 제외, CUSIP 변경 합친 뒤)
  const fresh = rows.filter((h) => isStock(h) && h.change_code === 'NEW' && cleanTicker(h.ticker) && !isFundLike(h));
  const byTicker = new Map();
  for (const h of fresh) {
    const c = byTicker.get(h.ticker) || { h, list: [] };
    c.list.push(h);
    byTicker.set(h.ticker, c);
  }
  const together = [...byTicker.values()]
    .filter((c) => c.list.length >= 2)
    .sort((a, b) => b.list.length - a.list.length || a.h.ticker.localeCompare(b.h.ticker))
    .slice(0, 5)
    .map((c) => {
      const who = [...c.list].sort((a, b) => num(b.weight) - num(a.weight)).map((h) => nameOf.get(h.guru_id));
      return {
        label: stockLabel(c.h),
        ticker: cleanTicker(c.h.ticker),
        url: `${siteUrl}/stock/${encodeURIComponent(cleanTicker(c.h.ticker))}`,
        count: c.list.length,
        who: who.slice(0, 3),
        whoMore: Math.max(0, who.length - 3),
      };
    });

  // 비중을 크게 실어 새로 산 종목 (확신 매수)
  const conviction = moves
    .flatMap((g) => g.newBuys.map((x) => ({ ...x, guru: g.name, guruUrl: g.url })))
    .filter((x) => x.weight >= MATERIAL.convictionWeight)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 5);

  const stats = {
    filers: gurus.length,
    newBuys: rows.filter((h) => isStock(h) && h.change_code === 'NEW' && !isFundLike(h)).length,
    soldOut: rows.filter((h) => isStock(h) && h.change_code === 'SOLD' && !isFundLike(h)).length,
  };

  const shown = active.slice(0, MAX_GURUS_IN_MAIL);
  const leads = (active.length ? active : ordered).slice(0, 2).map((g) => g.name);
  const head = `[13F ARCADE 주간 요약] ${quarterKr(quarter)} 새 공시`;
  const subject = gurus.length > 1 ? `${head} ${gurus.length}곳: ${leads.join('·')} 등` : `${head}: ${leads[0] || '기관'}`;

  const top = together[0];
  const preheader = top
    ? `${top.count}곳이 함께 새로 산 ${top.label} 외, 이번 공시의 핵심 움직임만 모았어요.`
    : `${quarterKr(quarter)} 새 공시 ${gurus.length}곳의 핵심 움직임만 모았어요.`;

  return {
    subject,
    preheader,
    quarter,
    quarterKr: quarterKr(quarter),
    quarterEn: quarterEn(quarter),
    guruCount: gurus.length,
    stats,
    together,
    conviction,
    gurus: shown,
    moreGurus: Math.max(0, active.length - shown.length),
    quiet: quiet.map((g) => g.name),
    siteUrl,
  };
}

// ── v18.2 종목 맞춤 알림: 구독자가 고른 종목의 이번 공시 매매 ─────────────
const WATCH_ACTION = { NEW: '신규 매수', ADD: '추가 매수', REDUCE: '비중 축소', SOLD: '전량 매도', MERGED: '인수·합병으로 사라짐(매도 아님)', SPUNOFF: '분사로 받음(매수 아님)' };
export const WATCH_LIMITS = { tickers: 5, perTicker: 4 };

/**
 * 구독자의 관심 종목(tickers)을 이번 요약에 실린 기관들의 보유 내역에서 찾는다.
 * @returns null(관심 종목 없음) | { tickers, items: [{ ticker, label, url, moves, more }], quiet: [ticker] }
 */
export function buildWatchSection({ tickers, gurus, holdings, siteUrl, limits = WATCH_LIMITS }) {
  const list = [...new Set((Array.isArray(tickers) ? tickers : []).map((t) => String(t || '').trim().toUpperCase()).filter(Boolean))];
  if (!list.length) return null;
  const rows = mergeCusipChanges(holdings || []).filter((h) => isStock(h) && cleanTicker(h.ticker));
  const nameOf = new Map((gurus || []).map((g) => [g.id, guruNameKr(g.id, g.name_kr || g.name_en || g.id)]));
  const items = [];
  for (const t of list) {
    const mine = rows.filter((h) => String(cleanTicker(h.ticker)).toUpperCase() === (TICKER_ALIASES[t] || t));
    const moves = mine
      .filter((h) => WATCH_ACTION[h.change_code])
      .sort((a, b) => num(b.weight) - num(a.weight) || num(b.prev_value_usd) - num(a.prev_value_usd))
      .map((h) => ({ guru: nameOf.get(h.guru_id) || h.guru_id, action: WATCH_ACTION[h.change_code], code: h.change_code, weight: num(h.weight) }));
    if (!moves.length) continue;
    items.push({
      ticker: t,
      label: stockLabel(mine[0]),
      url: `${siteUrl}/stock/${encodeURIComponent(t)}`,
      moves: moves.slice(0, limits.perTicker),
      more: Math.max(0, moves.length - limits.perTicker),
    });
  }
  const shown = items.slice(0, limits.tickers);
  return { tickers: list, items: shown, moreTickers: Math.max(0, items.length - shown.length), quiet: list.filter((t) => !items.some((i) => i.ticker === t)) };
}

/** 요약 메일에 관심 종목 섹션을 붙인 개인 메일 내용 (요약 자체는 그대로) */
export function withWatchSection(digest, watch) {
  if (!watch) return digest;
  const top = watch.items[0];
  const preheader = top ? `관심 종목 ${top.label}${watch.items.length > 1 ? ` 외 ${watch.items.length - 1}개` : ''}에 거장 매매가 있어요. ${digest.preheader}` : digest.preheader;
  return { ...digest, preheader, watch };
}

// ── v21.1 구루 화면에서 신청한 사람: 그 구루의 이번 공시를 맨 위에 ─────────────
/** @returns null(고른 구루 없음) | { id, name, url, filed, move } — filed=false 면 이번 요약에 그 구루의 새 공시가 없다 */
export function buildGuruSection({ guruId, gurus, holdings, siteUrl }) {
  if (!guruId) return null;
  const row = (gurus || []).find((g) => g.id === guruId);
  const name = guruNameKr(guruId, row?.name_kr || KR_NAME.get(guruId));
  if (!name) return null;
  const url = `${siteUrl}/guru/${encodeURIComponent(guruId)}`;
  if (!row) return { id: guruId, name, url, filed: false, move: null };
  const rows = mergeCusipChanges((holdings || []).filter((h) => h.guru_id === guruId));
  return { id: guruId, name, url, filed: true, move: guruMoves(row, rows, siteUrl) };
}

/** 요약 메일에 고른 구루 섹션을 붙이고, 아래 기관 목록에서는 같은 구루를 뺀다 */
export function withGuruSection(digest, mine) {
  if (!mine) return digest;
  const listed = digest.gurus.some((g) => g.id === mine.id);
  const hidden = !listed && mine.filed && mine.move.score > 0; // 8곳 한도에 밀려 '나머지 N곳'에 세어진 경우
  return {
    ...digest,
    preheader: mine.filed ? `${mine.name}의 새 공시가 있어요. ${digest.preheader}` : digest.preheader,
    gurus: digest.gurus.filter((g) => g.id !== mine.id),
    moreGurus: Math.max(0, digest.moreGurus - (hidden ? 1 : 0)),
    mine,
  };
}
const mineNote = (m) =>
  m.filed ? '이번 공시에서 비중이 큰 매매는 없었어요.' : '이번 메일에는 새 공시가 없어요. 새 공시가 올라온 주에 맨 위에 실어 드릴게요.';

const watchMove = (m) => `${m.guru} ${m.action}${m.code === 'SOLD' || m.code === 'MERGED' ? '' : ` (비중 ${pct(m.weight)})`}`;

// ── 표시 ─────────────────────────────────────────────────
const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const pct = (v) => `${round1(v).toFixed(1)}%`;
const newNote = (x) => `비중 ${pct(x.weight)}`;
const soldNote = (x) => `직전 비중 ${pct(x.prevWeight)}`;
const addNote = (x) => `주식 수 +${Math.round(x.sharesPct)}%, 비중 ${pct(x.weight)}`;
const moreNote = (n, unit = '개') => (n ? ` 외 ${n}${unit}` : '');

const moveTextLines = (g) =>
  [
    g.newBuys.length && `- 신규 매수: ${g.newBuys.map((x) => `${x.label} ${newNote(x)}`).join(', ')}${moreNote(g.newBuysMore)}`,
    g.soldOut.length && `- 전량 매도: ${g.soldOut.map((x) => `${x.label} ${soldNote(x)}`).join(', ')}${moreNote(g.soldOutMore)}`,
    g.added.length && `- 비중 확대: ${g.added.map((x) => `${x.label} ${addNote(x)}`).join(', ')}${moreNote(g.addedMore)}`,
  ].filter(Boolean);

export function renderText(d, { unsubscribeUrl }) {
  const out = [`${d.quarterKr} 13F 공시가 새로 올라온 ${d.guruCount}곳의 핵심 움직임이에요.`, ''];
  if (d.mine) {
    out.push(`■ 내가 고른 구루: ${d.mine.name}`);
    if (d.mine.move?.score > 0) out.push(...moveTextLines(d.mine.move));
    else out.push(`- ${mineNote(d.mine)}`);
    out.push(`- 자세히 보기: ${d.mine.url}`, '');
  }
  if (d.watch) {
    out.push('■ 내 관심 종목');
    for (const w of d.watch.items) out.push(`- ${w.label}: ${w.moves.map(watchMove).join(', ')}${moreNote(w.more, '곳')} ${w.url}`);
    if (d.watch.moreTickers) out.push(`- 그 밖에 ${d.watch.moreTickers}개 종목도 움직임이 있어요: ${d.siteUrl}`);
    if (!d.watch.items.length) out.push(`- 이번에 공시한 기관들은 관심 종목(${d.watch.tickers.join(', ')})을 사고팔지 않았어요.`);
    out.push('');
  }
  if (d.together.length) {
    out.push('■ 여러 곳이 함께 새로 산 종목');
    for (const t of d.together) out.push(`- ${t.label}: ${t.count}곳 (${t.who.join(', ')}${moreNote(t.whoMore, '곳')})`);
    out.push('');
  }
  if (d.conviction.length) {
    out.push('■ 비중을 크게 실은 신규 매수');
    for (const c of d.conviction) out.push(`- ${c.guru}: ${c.label} ${newNote(c)}`);
    out.push('');
  }
  if (d.gurus.length) out.push('■ 기관별 핵심 움직임 (포트폴리오 비중 기준)', '');
  for (const g of d.gurus) {
    out.push(`[${g.name}]`);
    out.push(...moveTextLines(g));
    out.push(`- 자세히 보기: ${g.url}`, '');
  }
  if (d.moreGurus) out.push(`움직임이 있던 나머지 ${d.moreGurus}곳은 사이트에서 볼 수 있어요: ${d.siteUrl}/feed`, '');
  if (d.quiet.length) out.push(`큰 변화가 없던 곳(${d.quiet.length}곳): ${d.quiet.join(', ')}`, '');
  out.push(`13F 예측 게임: 내 예측은 맞았을까요? 채점과 다음 문제는 여기서 볼 수 있어요. ${d.siteUrl}/predict`, '');
  out.push(
    `비중은 각 기관의 13F 포트폴리오에서 차지하는 비율이에요. 비중 ${MATERIAL.newWeight}% 미만의 작은 매매와 ETF는 뺐어요.`,
    '이 메일은 13F ARCADE에서 13F 공시 알림을 신청하셔서 보내 드려요. 투자 권유가 아니며, 13F는 분기 말 기준의 과거 자료예요.',
    `수신 거부: ${unsubscribeUrl}`,
  );
  return out.join('\n');
}

// 아케이드 팔레트 (사이트와 같은 색)
const C = {
  ink: '#18181B',
  cream: '#FBF8F1',
  paper: '#FFFFFF',
  rose: '#E11D48',
  roseSoft: '#FFE4E6',
  roseDeep: '#9F1239',
  yellow: '#FDE68A',
  amberSoft: '#FEF3C7',
  amberDeep: '#92400E',
  green: '#15803D',
  greenSoft: '#DCFCE7',
  muted: '#52525B',
};
// 픽셀 글꼴은 지원하는 메일 앱(애플 메일 등)에서만 보이고, 나머지는 고정폭 글꼴로 대신한다
const PIXEL = "'Silkscreen','Courier New',Courier,monospace";
const SANS = "-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR',sans-serif";

const badge = (text, bg, fg) =>
  `<span style="display:inline-block;font-family:${PIXEL};font-size:11px;font-weight:700;line-height:1;letter-spacing:1px;padding:4px 6px;background:${bg};color:${fg};border:2px solid ${C.ink}">${esc(text)}</span>`;
const BADGE = {
  NEW: badge('NEW', C.greenSoft, C.green),
  SOLD: badge('SOLD', C.roseSoft, C.roseDeep),
  ADD: badge('ADD', C.amberSoft, C.amberDeep),
};
const link = (href, text, style = '') => `<a href="${esc(href)}" style="color:${C.ink};text-decoration:underline;${style}">${esc(text)}</a>`;

/** STAGE 라벨 + 한국어 제목 */
const stageHead = (stage, title, note) =>
  `<tr><td style="padding:26px 20px 10px">
  <div style="font-family:${PIXEL};font-size:12px;font-weight:700;letter-spacing:2px;color:${C.rose}">${esc(stage)}</div>
  <div style="font-family:${SANS};font-size:18px;font-weight:800;color:${C.ink};margin-top:4px">${esc(title)}</div>
  <div style="font-family:${SANS};font-size:13px;color:${C.muted};margin-top:2px">${esc(note)}</div>
</td></tr>`;

const rowsTable = (rows) =>
  `<tr><td style="padding:0 20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:3px solid ${C.ink};background:${C.paper}" bgcolor="${C.paper}">${rows.join('')}</table></td></tr>`;

const rankCell = (i) =>
  `<td width="40" valign="top" style="padding:12px 0 12px 12px${i ? `;border-top:2px dashed ${C.ink}` : ''}"><div style="width:28px;height:28px;line-height:28px;text-align:center;background:${i === 0 ? C.yellow : C.cream};border:2px solid ${C.ink};font-family:${PIXEL};font-size:14px;font-weight:700;color:${C.ink}">${i + 1}</div></td>`;

const rankRow = (i, body) =>
  `<tr>${rankCell(i)}<td style="padding:12px;font-family:${SANS};font-size:15px;line-height:1.45;color:${C.ink}${i ? `;border-top:2px dashed ${C.ink}` : ''}">${body}</td></tr>`;

function moveLines(g) {
  const line = (b, items, note, more) =>
    items.length
      ? `<tr><td valign="top" width="58" style="padding:7px 0">${b}</td><td style="padding:6px 0 6px 6px;font-family:${SANS};font-size:14px;line-height:1.6;color:${C.ink}">${items
          .map((x) => `${link(x.url, x.label, 'font-weight:700')} <span style="color:${C.muted};font-size:12px">${esc(note(x))}</span>`)
          .join('<br>')}${more ? `<br><span style="color:${C.muted};font-size:12px">외 ${more}개</span>` : ''}</td></tr>`
      : '';
  return line(BADGE.NEW, g.newBuys, newNote, g.newBuysMore) + line(BADGE.SOLD, g.soldOut, soldNote, g.soldOutMore) + line(BADGE.ADD, g.added, addNote, g.addedMore);
}

/** 기관 카드 1장: 이름 막대 + 매매 줄(없으면 note 한 줄) */
const guruCard = (g, note = '') => `<tr><td style="padding:0 20px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:3px solid ${C.ink};background:${C.paper};box-shadow:4px 4px 0 ${C.ink}" bgcolor="${C.paper}">
<tr><td style="padding:10px 12px;background:${C.ink}" bgcolor="${C.ink}"><a href="${esc(g.url)}" style="font-family:${SANS};font-size:15px;font-weight:800;color:${C.yellow};text-decoration:none">${esc(g.name)} ▶</a></td></tr>
<tr><td style="padding:6px 12px 8px">${
  note
    ? `<div style="padding:6px 0;font-family:${SANS};font-size:14px;line-height:1.5;color:${C.ink}">${esc(note)}</div>`
    : `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${moveLines(g)}</table>`
}</td></tr>
</table></td></tr>`;

export function renderHtml(d, { unsubscribeUrl }) {
  const statCell = (label, value, sub) =>
    `<td width="33%" align="center" style="padding:10px 4px;border:2px solid ${C.ink};background:${C.paper}" bgcolor="${C.paper}">
  <div style="font-family:${PIXEL};font-size:10px;letter-spacing:1px;color:${C.rose}">${esc(label)}</div>
  <div style="font-family:${PIXEL};font-size:24px;font-weight:700;color:${C.ink};line-height:1.2">${esc(value)}</div>
  <div style="font-family:${SANS};font-size:11px;color:${C.muted}">${esc(sub)}</div></td>`;

  const parts = [];
  let stage = 0;
  if (d.mine) {
    parts.push(stageHead('MY GURU', '내가 고른 구루', d.mine.filed ? '신청할 때 고른 구루의 이번 공시예요.' : '신청할 때 고른 구루 소식이에요.'));
    parts.push(d.mine.move?.score > 0 ? guruCard(d.mine.move) : guruCard(d.mine, mineNote(d.mine)));
  }
  if (d.watch) {
    parts.push(stageHead('MY WATCHLIST', '내 관심 종목', '이번에 공시한 기관들이 관심 종목을 사고판 내역이에요.'));
    const rows = d.watch.items.map((w, i) =>
      rankRow(
        i,
        `${link(w.url, w.label, 'font-weight:800')}
  <div style="font-size:13px;color:${C.muted};margin-top:3px">${esc(w.moves.map(watchMove).join(', '))}${w.more ? ` 외 ${w.more}곳` : ''}</div>`,
      ),
    );
    if (!d.watch.items.length) {
      rows.push(`<tr><td style="padding:12px;font-family:${SANS};font-size:14px;line-height:1.5;color:${C.ink}">이번에 공시한 기관들은 관심 종목(${esc(d.watch.tickers.join(', '))})을 사고팔지 않았어요.</td></tr>`);
    }
    if (d.watch.moreTickers) {
      rows.push(`<tr><td colspan="2" style="padding:12px;border-top:2px dashed ${C.ink};font-family:${SANS};font-size:13px;color:${C.muted}">그 밖에 ${d.watch.moreTickers}개 종목도 움직임이 있어요. ${link(d.siteUrl, '사이트에서 보기')}</td></tr>`);
    }
    parts.push(rowsTable(rows));
  }
  if (d.together.length) {
    stage += 1;
    parts.push(stageHead(`STAGE ${stage} · CO-OP`, '여러 곳이 함께 새로 산 종목', '같은 분기에 두 곳 이상이 처음 담은 종목이에요.'));
    parts.push(
      rowsTable(
        d.together.map((t, i) =>
          rankRow(
            i,
            `${link(t.url, t.label, 'font-weight:800')} ${badge(`${t.count}곳`, C.yellow, C.ink)}
  <div style="font-size:12px;color:${C.muted};margin-top:3px">${esc(t.who.join(', '))}${t.whoMore ? ` 외 ${t.whoMore}곳` : ''}</div>`,
          ),
        ),
      ),
    );
  }
  if (d.conviction.length) {
    stage += 1;
    parts.push(stageHead(`STAGE ${stage} · POWER UP`, '비중을 크게 실은 신규 매수', `새로 사면서 포트폴리오의 ${MATERIAL.convictionWeight}% 이상을 담은 종목이에요.`));
    parts.push(
      rowsTable(
        d.conviction.map((c, i) =>
          rankRow(
            i,
            `${link(c.url, c.label, 'font-weight:800')} <span style="font-family:${PIXEL};font-size:13px;font-weight:700;color:${C.green}">${esc(pct(c.weight))}</span>
  <div style="font-size:12px;color:${C.muted};margin-top:3px">${link(c.guruUrl, c.guru, `color:${C.muted}`)}</div>`,
          ),
        ),
      ),
    );
  }
  if (d.gurus.length) {
    stage += 1;
    parts.push(stageHead(`STAGE ${stage} · PLAYERS`, '기관별 핵심 움직임', '포트폴리오 비중이 큰 매매만 골랐어요.'));
    for (const g of d.gurus) parts.push(guruCard(g));
  }
  const tail = [];
  if (d.moreGurus) tail.push(`움직임이 있던 나머지 ${d.moreGurus}곳은 ${link(`${d.siteUrl}/feed`, '13F 피드')}에서 볼 수 있어요.`);
  if (d.quiet.length) tail.push(`큰 변화가 없던 곳 ${d.quiet.length}곳: ${esc(d.quiet.join(', '))}`);

  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only">
<title>${esc(d.subject)}</title>
<link href="https://fonts.googleapis.com/css2?family=Silkscreen:wght@400;700&amp;display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:${C.cream}" bgcolor="${C.cream}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.cream}">${esc(d.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.cream}" style="background:${C.cream}"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;border:3px solid ${C.ink};background:${C.cream}" bgcolor="${C.cream}">
<tr><td style="padding:14px 20px;background:${C.ink}" bgcolor="${C.ink}">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td style="font-family:${PIXEL};font-size:22px;font-weight:700;letter-spacing:2px;color:${C.yellow}">13F ARCADE</td>
    <td align="right" style="font-family:${PIXEL};font-size:11px;letter-spacing:1px;color:${C.paper}">PLAYER 1<br><span style="color:#FB7185">INSERT COIN</span></td>
  </tr></table>
</td></tr>
<tr><td style="padding:22px 20px 6px">
  <div style="font-family:${PIXEL};font-size:12px;font-weight:700;letter-spacing:2px;color:${C.rose}">NEXT STAGE ALERT · ${esc(d.quarterEn)}</div>
  <div style="font-family:${SANS};font-size:22px;line-height:1.35;font-weight:900;color:${C.ink};margin-top:6px">${esc(d.quarterKr)} 13F 새 공시 ${d.guruCount}곳</div>
  <div style="font-family:${SANS};font-size:14px;line-height:1.55;color:#3F3F46;margin-top:4px">누가 무엇을 새로 사고, 다 팔고, 더 샀는지 핵심만 모았어요.</div>
</td></tr>
<tr><td style="padding:14px 20px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse"><tr>
  ${statCell('PLAYERS', d.stats.filers, '공시한 곳')}${statCell('NEW', d.stats.newBuys, '신규 매수 건')}${statCell('SOLD', d.stats.soldOut, '전량 매도 건')}
</tr></table></td></tr>
${parts.join('\n')}
${tail.length ? `<tr><td style="padding:4px 20px 0;font-family:${SANS};font-size:13px;line-height:1.6;color:${C.muted}">${tail.join('<br>')}</td></tr>` : ''}
<tr><td align="center" style="padding:22px 20px 6px">
  <a href="${esc(d.siteUrl)}" style="display:inline-block;background:${C.rose};border:3px solid ${C.ink};box-shadow:4px 4px 0 ${C.ink};color:${C.paper};font-family:${PIXEL};font-size:15px;font-weight:700;letter-spacing:1px;padding:12px 20px;text-decoration:none">&#9654; PRESS START</a>
  <div style="font-family:${SANS};font-size:12px;color:${C.muted};margin-top:8px">13F ARCADE에서 전체 포트폴리오 보기</div>
  <div style="font-family:${SANS};font-size:13px;color:${C.ink};margin-top:12px">내 예측은 맞았을까요? ${link(`${d.siteUrl}/predict`, '13F 예측 게임 채점 보기', 'font-weight:700')}</div>
</td></tr>
<tr><td style="padding:18px 20px 20px">
  <div style="border-top:2px dashed ${C.ink};padding-top:12px;font-family:${SANS};font-size:12px;line-height:1.65;color:${C.muted}">
    비중은 각 기관의 13F 포트폴리오에서 차지하는 비율이에요. 비중 ${MATERIAL.newWeight}% 미만의 작은 매매와 ETF는 뺐어요.<br>
    13F ARCADE에서 13F 공시 알림을 신청하셔서 보내 드리는 메일이에요. 투자 권유가 아니며, 13F는 분기 말 기준의 과거 자료예요.<br>
    <span style="font-family:${PIXEL};letter-spacing:1px">CONTINUE?</span> 더 받지 않으려면 ${link(unsubscribeUrl, '수신 거부', `color:${C.muted}`)}를 눌러 주세요. 열린 화면에서 '수신 거부하기' 버튼을 누르면 이메일 주소까지 바로 삭제돼요.
  </div>
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

export const unsubscribeUrlFor = (siteUrl, token) => `${siteUrl}/unsubscribe?t=${encodeURIComponent(token)}`;
