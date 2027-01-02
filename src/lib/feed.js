// ─────────────────────────────────────────────────────────────
// v32 13F 피드 (/feed): 거장마다 이번 분기에 늘린 종목·줄인 종목
//   검색으로 들어오는 페이지인데, 검색용 HTML 에는 매매가 하나도 없었다.
//   순수 함수 — 화면(GuruMoves.jsx)과 검색용 HTML(render.js feedStaticHtml), 검색 설명문이 같은 계산을 쓴다.
//   고르는 순서는 도감 카드의 TOP 3(dex.js topMoves)와 같다: 현물만, 신규·전량 매도 먼저, 그다음 비중 큰 순.
// ─────────────────────────────────────────────────────────────
import { isStock, quarterLabelKr } from './consensus.js';
import { topMoves } from './dex.js';
import { activityLabel } from './activity.js';
import { isUnmappedCusip } from './krFormat.js';
import { getStockMeta } from '../data/koreanStockMeta.js';
import { FEATURED_GURU_ORDER, guruQuarterLabel, searchName } from './seo.js';

/** 화면에서 접지 않고 먼저 보여 줄 거장 수 */
export const FEED_OPEN_ROWS = 6;

export const FEED_NOTE =
  '분기 말 신고 내역을 앞 분기와 견준 것이라 실제로 사고판 것과 다를 수 있습니다. 회사 공시로 확인한 인수·합병과 분사는 매매에서 뺐습니다. 별표(*)는 들고 있던 곳의 신고에서 모두 함께 사라진 종목으로, 아직 확인하지 못한 인수·합병일 수 있습니다. 시타델처럼 수천 종목을 신고하는 곳은 평가액 상위 종목만 봅니다.';

/** 들고 있던 곳(2곳 이상)이 모두 신고에서 뺀 종목. 까닭은 단정하지 않는다: 인수돼 사라진 회사일 수도, 우연히 함께 판 것일 수도 있다 */
export function vanishedTickers(data) {
  const seen = new Map();
  for (const h of data?.holdings || []) {
    if (!isStock(h) || data.gurusById?.[h.guruId]?.isStale) continue;
    const r = seen.get(h.ticker) || { exits: 0, held: 0 };
    if (h.kind === 'sell') r.exits += 1;
    else if (h.weight > 0) r.held += 1;
    seen.set(h.ticker, r);
  }
  return new Set([...seen].filter(([, r]) => r.exits >= 2 && r.held === 0).map(([t]) => t));
}

const order = (id) => {
  const i = FEATURED_GURU_ORDER.indexOf(id);
  return i === -1 ? FEATURED_GURU_ORDER.length : i;
};

/**
 * 거장별 매매. 새 분기를 낸 곳부터, 그 안에서는 한국에서 많이 찾는 거장부터(그다음 제출일 최신 순).
 * 공시가 두 분기 넘게 밀린 곳은 이번 분기 매매가 아니므로 late 로 따로 준다.
 * @returns { rows: [{ guru, name, quarter, up: [Move], down: [Move] }], late: [{ guru, name, quarter }] }
 *   Move: { ticker|null, label, nameKr|null, kind, change: '추가 +98.6%', gone: 들고 있던 곳에서 모두 사라짐 }
 */
export function buildGuruMoves(data, { top = 3 } = {}) {
  const gurus = (data?.gurus || []).filter((g) => !g.isLegacy);
  const gone = vanishedTickers(data);
  const move = (h) => {
    const nameKr = getStockMeta(h.ticker)?.nameKr || null;
    const name = nameKr || String(h.companyName || h.ticker).replace(/\s+/g, ' ').trim();
    const ticker = isUnmappedCusip(h.ticker) ? null : h.ticker;
    return { ticker, nameKr, label: ticker && ticker !== name ? `${name} (${ticker})` : name, kind: h.kind, change: activityLabel(h.kind, h.pct), gone: h.kind === 'sell' && gone.has(h.ticker) };
  };
  const base = (guru) => ({ guru, name: searchName(guru), quarter: guruQuarterLabel(guru) });
  const rows = gurus
    .filter((g) => !g.isStale)
    .map((g) => {
      const m = topMoves(data.holdingsByGuru?.[g.id] || [], top);
      return { ...base(g), up: m.buys.map(move), down: m.sells.map(move) };
    })
    .filter((r) => r.up.length || r.down.length)
    .sort(
      (a, b) =>
        String(b.guru.periodOfReport || '').localeCompare(String(a.guru.periodOfReport || '')) ||
        order(a.guru.id) - order(b.guru.id) ||
        String(b.guru.filingDate || '').localeCompare(String(a.guru.filingDate || '')) ||
        a.name.localeCompare(b.name, 'ko'),
    );
  return { rows, late: gurus.filter((g) => g.isStale).map(base) };
}

/** 검색 설명문: 이번 분기를 낸 곳 수와, 많이 찾는 거장 셋이 새로 담은 종목(한글 이름이 있는 것만). 데이터가 없으면 null */
export function feedDescription(data) {
  const quarter = data?.quarter ? quarterLabelKr(data.quarter) : null;
  const now = quarter ? buildGuruMoves(data).rows.filter((r) => r.quarter === quarter) : [];
  if (!now.length) return null;
  const picks = [];
  const used = new Set(); // 여러 거장이 같은 종목을 담아도 한 번만 적는다
  for (const r of now.filter((x) => FEATURED_GURU_ORDER.includes(x.guru.id))) {
    const m = r.up.find((x) => x.kind === 'new' && x.nameKr && !used.has(x.ticker));
    if (!m) continue;
    used.add(m.ticker);
    picks.push(`${r.name} ${m.nameKr}`);
    if (picks.length === 3) break;
  }
  const head = `월가 거장·기관 ${now.length}곳이 ${quarter} 13F에서 늘리고 줄인 미국주식을 거장별로 모았습니다.`;
  return picks.length ? `${head} 새로 담은 종목: ${picks.join(', ')} 등.` : head;
}
