// ─────────────────────────────────────────────────────────────
// 한국어 금액 표기 · 조사 · 분기 3줄 요약 (결정론적 템플릿, LLM 미사용)
// ─────────────────────────────────────────────────────────────
import { getStockMeta } from '../data/koreanStockMeta.js';
import { isBroadQuantOrIndex } from '../data/guruStyles.js';

const nf = (n, d = 0) => Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const trimZero = (s) => s.replace(/\.0$/, '');

/**
 * 달러 금액 → 한국식 단위
 *   1,240,000,000   → "12.4억 달러"
 *   85,000,000      → "8,500만 달러"
 *   267,334,000,000 → "2,673억 달러"
 *   2,700,000,000,000 → "2.7조 달러"
 */
export function formatUsdKr(value) {
  const v = Number(value);
  if (!Number.isFinite(v) || v <= 0) return '-';
  if (v >= 1e12) return `${trimZero((Math.round((v / 1e12) * 10) / 10).toFixed(1))}조 달러`;
  if (v >= 1e8) {
    const raw = v / 1e8;
    const eok = raw >= 99.95 ? Math.round(raw) : Math.round(raw * 10) / 10; // 이중 반올림 방지
    if (eok >= 10000) return formatUsdKr(1e12);
    return eok >= 100 ? `${nf(eok)}억 달러` : `${trimZero(eok.toFixed(1))}억 달러`;
  }
  if (v >= 1e4) {
    const man = Math.round(v / 1e4);
    if (man >= 10000) return formatUsdKr(1e8);
    return `${nf(man)}만 달러`;
  }
  return `${nf(Math.round(v))}달러`;
}

// ── 조사 ─────────────────────────────────────────────────────
const DIGIT_BATCHIM = { 0: true, 1: true, 2: false, 3: true, 4: false, 5: false, 6: true, 7: true, 8: true, 9: false };

/** 마지막 글자의 받침: true / false / null(판단 불가, 영문 등). rieul=true 면 ㄹ 받침 여부 */
export function finalConsonant(word) {
  const s = String(word || '').trim();
  const ch = s[s.length - 1];
  if (!ch) return { has: null, rieul: false };
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) {
    const jong = (code - 0xac00) % 28;
    return { has: jong !== 0, rieul: jong === 8 };
  }
  if (/\d/.test(ch)) return { has: DIGIT_BATCHIM[ch], rieul: ['1', '7', '8'].includes(ch) };
  if (ch === '%') return { has: false, rieul: false }; // 퍼센트
  if (ch === ')') {
    // 괄호 앞 단어 기준
    const inner = s.replace(/\([^()]*\)$/, '');
    return inner !== s ? finalConsonant(inner) : { has: null, rieul: false };
  }
  // v31: 대문자로 끝나는 이름은 글자 이름으로 읽는다 (스페이스X=엑스, GM=지엠). 소문자로 끝나는 낱말은 알 수 없다
  if (/[A-Z]/.test(ch)) return { has: 'LMNR'.includes(ch), rieul: 'LR'.includes(ch) };
  return { has: null, rieul: false };
}

export function josa(word, withB, withoutB) {
  const { has } = finalConsonant(word);
  if (has === null) return `${word}${withB}(${withoutB})`;
  return `${word}${has ? withB : withoutB}`;
}
export const eunNeun = (w) => josa(w, '은', '는');
export const eulReul = (w) => josa(w, '을', '를');
export const iGa = (w) => josa(w, '이', '가');
export function euroRo(w) {
  const { has, rieul } = finalConsonant(w);
  if (has === null) return `${w}(으)로`;
  return `${w}${has && !rieul ? '으로' : '로'}`;
}

// ── 3줄 요약 ─────────────────────────────────────────────────
const pct1 = (n) => `${Number(n).toFixed(1)}%`;
export const isUnmappedCusip = (t) => /^[0-9A-Z]{9}$/.test(String(t || '')) && /\d/.test(String(t));
/** "옥시덴탈 페트롤리엄(OXY, +12.4%)" / 사전에 없으면 "OXY(+12.4%)" */
const withPct = (h, sign) => {
  const kr = getStockMeta(h.ticker)?.nameKr;
  const tk = isUnmappedCusip(h.ticker) ? null : h.ticker;
  const p = `${sign}${Number(h.pct || 0).toFixed(1)}%`;
  if (kr) return `${kr}(${tk ? `${tk}, ` : ''}${p})`;
  return `${tk || h.companyName}(${p})`;
};
const names = (rows, max = 3) => {
  const list = rows.slice(0, max).map((h) => getStockMeta(h.ticker)?.nameKr || (isUnmappedCusip(h.ticker) ? h.companyName : h.ticker));
  return `${list.join(', ')}${rows.length > max ? ` 외 ${rows.length - max}개` : ''}`;
};

/**
 * v21.3: 수천 종목을 신고하는 초대형 퀀트·인덱스형 6곳(guruStyles 의 broad)은 평가액 상위 포지션만 저장한다 (scripts/sec_gurus_cik.js holdingsCap).
 * 저장한 종목 수를 '보고한 종목 수'로 적으면 틀리므로, 신고 전체 수(holdings_count)와 저장분을 구분한다.
 * @returns {{ total: number, shown: number, partial: boolean }}
 */
export function reportedCount(guru, shown) {
  const total = Number(guru?.holdingsCount) || 0;
  const partial = isBroadQuantOrIndex(guru) && shown > 0 && total > shown;
  return { total: partial ? total : shown, shown, partial };
}

/**
 * 구루의 이번 분기 움직임을 한국어 3문장으로 요약한다.
 * @param guru     { nameKr, isStale, quarter, top5Weight?, prevTop5Weight? }
 * @param holdings 앱 모델 holding[] (positionType, kind, pct, weight, valueUsd, ticker)
 * @returns string[3]
 */
export function buildGuruSummary(guru, holdings, { periodLabel = null } = {}) {
  const stock = holdings.filter((h) => (h.positionType || 'STOCK') === 'STOCK');
  const live = stock.filter((h) => h.weight > 0).sort((a, b) => b.weight - a.weight);
  const count = reportedCount(guru, live.length);
  const total = count.partial ? guru.portfolioValueUsd || 0 : live.reduce((s, h) => s + (h.valueUsd || 0), 0);
  const top5 = guru.top5Weight ?? Math.round(live.slice(0, 5).reduce((s, h) => s + h.weight, 0) * 10) / 10;
  const prev = guru.prevTop5Weight;
  const when = periodLabel || (guru.isStale ? `${guru.quarterLabel || '마지막 공시'} 기준` : '이번 분기');
  const subject = eunNeun(guru.nameKr || guru.nameEn || '이 구루');

  // 1) 규모 + 집중도
  const held = `${count.total.toLocaleString('en-US')}개 종목${total > 0 ? `(현물 ${formatUsdKr(total)})` : ''}`;
  let conc;
  if (prev === null || prev === undefined) conc = `상위 5종목 집중도는 ${pct1(top5)}입니다.`;
  else if (Math.abs(top5 - prev) < 1) conc = `상위 5종목 집중도 ${eulReul(pct1(top5))} 유지했습니다.`;
  else conc = `상위 5종목 집중도를 ${pct1(prev)}에서 ${euroRo(pct1(top5))} ${top5 > prev ? '높였습니다' : '낮췄습니다'}.`;
  const line1 = `${subject} ${when} ${eulReul(held)} 보고했으며, ${conc}${count.partial ? ' 아래 매매는 평가액 상위 포지션만 본 것입니다.' : ''}`;

  // 2) 가장 크게 늘린/줄인 종목 (신규·전량매도 제외, 증감률 기준 → 동률이면 비중)
  const byPct = (a, b) => (b.pct || 0) - (a.pct || 0) || b.weight - a.weight;
  const topAdd = stock.filter((h) => h.kind === 'add').sort(byPct)[0];
  const topReduce = stock.filter((h) => h.kind === 'reduce').sort(byPct)[0];
  let line2;
  if (topAdd && topReduce) line2 = `가장 크게 늘린 종목은 ${withPct(topAdd, '+')}, 가장 크게 줄인 종목은 ${withPct(topReduce, '-')}입니다.`;
  else if (topAdd) line2 = `가장 크게 늘린 종목은 ${withPct(topAdd, '+')}이며, 비중을 줄인 종목은 없습니다.`;
  else if (topReduce) line2 = `비중을 늘린 종목은 없고, 가장 크게 줄인 종목은 ${withPct(topReduce, '-')}입니다.`;
  else line2 = '기존 보유 종목의 주식 수 변화는 없었습니다.';

  // 3) 신규 편입 / 전량 매도 / 옵션
  const news = stock.filter((h) => h.kind === 'new').sort((a, b) => b.weight - a.weight);
  const solds = stock.filter((h) => h.kind === 'sell').sort((a, b) => (b.prevValueUsd || 0) - (a.prevValueUsd || 0));
  const newPart = news.length ? `신규 편입은 ${news.length}종목(${names(news)})` : '신규 편입은 없었고';
  const soldPart = solds.length ? `전량 매도는 ${solds.length}종목(${names(solds)})입니다.` : '전량 매도한 종목은 없습니다.';
  const puts = holdings.filter((h) => h.positionType === 'PUT' && h.weight > 0).length;
  const calls = holdings.filter((h) => h.positionType === 'CALL' && h.weight > 0).length;
  const opt = puts || calls ? ` 옵션은 ${[puts && `풋옵션 ${puts}건`, calls && `콜옵션 ${calls}건`].filter(Boolean).join(', ')}을 보고했습니다.` : '';
  // v33: 인수·합병으로 사라진 종목과 분사로 받은 종목은 위 숫자에 없다. 빠진 까닭을 한 문장으로 밝힌다
  const merged = stock.filter((h) => h.kind === 'merged').sort((a, b) => (b.prevValueUsd || 0) - (a.prevValueUsd || 0));
  const spun = stock.filter((h) => h.kind === 'spunoff').sort((a, b) => b.weight - a.weight);
  const notTrades = [merged.length && `인수·합병으로 사라진 ${merged.length}종목(${names(merged)})`, spun.length && `분사로 받은 ${spun.length}종목(${names(spun)})`].filter(Boolean).join('과 ');
  const line3 = `${news.length ? `${newPart}이고, ` : `${newPart}, `}${soldPart}${notTrades ? ` ${notTrades}은 매매로 세지 않았습니다.` : ''}${opt}`;

  return [line1, line2, line3];
}

/** "11월 16일" */
export function shortDateKr(iso) {
  const m = String(iso || '').match(/^\d{4}-(\d{2})-(\d{2})/);
  return m ? `${Number(m[1])}월 ${Number(m[2])}일` : '-';
}

/**
 * 한국어 문장을 괄호 바깥(depth 0)의 ", " 기준으로만 절(clause) 단위 분리한다.
 * 예) "레나(LEN, +98.6%), 캐피탈원(COF, -61.7%)입니다."
 *   → ["레나(LEN, +98.6%),", "캐피탈원(COF, -61.7%)입니다."]
 */
export function splitKoreanClauses(text) {
  const s = String(text || '').trim();
  if (!s) return [];
  const clauses = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === '(') depth += 1;
    else if (ch === ')' && depth > 0) depth -= 1;
    else if (ch === ',' && depth === 0 && s[i + 1] === ' ') {
      clauses.push(s.slice(start, i + 1));
      start = i + 2;
      i += 1;
    }
  }
  const tail = s.slice(start).trim();
  if (tail) clauses.push(tail);
  return clauses;
}

