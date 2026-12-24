// ─────────────────────────────────────────────────────────────
// v23 투자 MBTI 궁합 (순수 모듈 — window·document·네트워크를 쓰지 않는다)
//
//   /duo                 → 궁합 안내 · 두 유형 직접 고르기
//   /duo/FCVS            → 초대장: "친구(FCVS)가 투자 궁합을 신청했어요" → 테스트로 이어진다
//   /duo/FCVS-FTGS       → 궁합 결과. 대표 주소는 유형 순서를 고정한 쪽 하나 (duoSlug)
//
//   * 점수는 4축이 같은지·다른지만으로 정한다. 같은 두 유형이면 누가 열어도 같은 점수라 카드 이미지와도 맞는다.
//   * 축마다 같을 때·다를 때 점수가 다르다: 시장 보는 눈은 서로 다르면 빈틈을 메우고(+),
//     매매 타이밍·좋은 주식의 기준은 같아야 덜 부딪힌다.
//   * 주소에는 유형 코드만 넣는다 (이름·답변·종목은 넣지 않는다).
// ─────────────────────────────────────────────────────────────
import { TYPES } from '../data/mbtiData.js';
import { AXES, ROLE_MODEL, typeFamily } from './mbtiReport.js';
import { normalizeTypeCode, shareTypeInfo } from './mbtiShare.js';
import { buildShareUrl } from './share.js';
import { SITE_URL } from './site.js';
import { isStock } from './consensus.js';
import { isUnmappedCusip } from './krFormat.js';
import { matchKey } from './guruMatch.js';
import { getStockMeta } from '../data/koreanStockMeta.js';

export const DUO_ROUTE = 'duo';
export const DUO_CAMPAIGN = 'duo';
export const TYPE_CODES = Object.keys(TYPES);
const orderOf = (code) => TYPE_CODES.indexOf(code);

/** 축별 점수: [같을 때, 다를 때] */
export const AXIS_POINTS = { MF: [12, 20], TC: [22, 4], GV: [20, 8], SA: [16, 6] };
const MIN_SUM = Object.values(AXIS_POINTS).reduce((s, [x, y]) => s + Math.min(x, y), 0);
const MAX_SUM = Object.values(AXIS_POINTS).reduce((s, [x, y]) => s + Math.max(x, y), 0);
const MIN_SCORE = 31;
const MAX_SCORE = 99;

export function duoScore(a, b) {
  const sum = AXES.reduce((s, ax, i) => s + AXIS_POINTS[ax.key][a[i] === b[i] ? 0 : 1], 0);
  return Math.round(MIN_SCORE + ((sum - MIN_SUM) / (MAX_SUM - MIN_SUM)) * (MAX_SCORE - MIN_SCORE));
}

export const DUO_TIERS = [
  { min: 90, grade: 'S', title: '환상의 공동 펀드매니저', summary: '보는 곳은 달라도 원칙이 같아요. 같이 하면 더 강해지는 조합이에요.', color: '#E11D48', onColor: '#FFFFFF' },
  { min: 75, grade: 'A', title: '말이 통하는 투자 단짝', summary: '중요한 기준이 닮아서 종목 얘기가 술술 풀려요.', color: '#15803D', onColor: '#FFFFFF' },
  { min: 60, grade: 'B', title: '티격태격 투자 동료', summary: '의견은 갈려도 서로 배울 점이 많아요.', color: '#2563EB', onColor: '#FFFFFF' },
  { min: 45, grade: 'C', title: '각자 계좌가 편한 사이', summary: '친구로는 최고, 매매 타이밍 얘기는 짧게 하는 게 좋아요.', color: '#D97706', onColor: '#18181B' },
  { min: 0, grade: 'D', title: '공동계좌는 절대 금지', summary: '같은 뉴스를 보고 정반대로 움직여요. 그래서 구경하는 재미는 최고예요.', color: '#3F3F46', onColor: '#FFFFFF' },
];
export const duoTier = (score) => DUO_TIERS.find((t) => score >= t.min) || DUO_TIERS[DUO_TIERS.length - 1];

/** 축마다: 둘 다 왼쪽 글자 · 둘 다 오른쪽 글자 · 서로 다름 */
export const CHEMISTRY = {
  MF: {
    left: { good: '금리·환율·경기 얘기가 끝이 없어요. 시장의 방향을 함께 읽어요.', bad: '둘 다 숲만 보다가 정작 기업 실적을 놓칠 수 있어요.' },
    right: { good: '재무제표를 보는 눈이 같아서 종목 토론이 잘 통해요.', bad: '금리 급등 같은 시장 전체의 역풍을 둘 다 늦게 알아챌 수 있어요.' },
    diff: { good: '한 명은 시장의 방향을, 한 명은 기업의 속을 봐요. 서로의 빈틈을 메워요.', bad: '같은 뉴스를 보고 한 명은 환율, 한 명은 실적 얘기를 해요.' },
  },
  TC: {
    left: { good: '오르는 주식에 같이 올라타요. 매수 타이밍으로 다툴 일이 적어요.', bad: '고점에서 같이 사고, 급락 때 같이 팔 수 있어요.' },
    right: { good: '남들이 던질 때 같이 줍는 사이예요. 폭락장에서 서로 힘이 돼요.', bad: '떨어지는 칼날을 둘 다 잡으러 가요. 말릴 사람이 없어요.' },
    diff: { good: '한 명은 달리는 말에, 한 명은 넘어진 말에 타요. 장이 어느 쪽이든 한 명은 웃어요.', bad: '한 명이 살 때 한 명은 팔아요. 매매 타이밍으로 가장 많이 다퉈요.' },
  },
  GV: {
    left: { good: '10년 뒤 얘기로 밤을 새워요. 찾는 종목이 거의 같아요.', bad: '금리가 오르는 해에는 두 계좌가 함께 꺾일 수 있어요.' },
    right: { good: '싸게 사는 게 먼저라는 원칙이 같아요. 하락장에 강해요.', bad: '강세장에서 둘 다 "비싸다"만 하다가 구경만 할 수 있어요.' },
    diff: { good: '한 명은 로켓을, 한 명은 할인 상품을 골라요. 합치면 균형이 잡혀요.', bad: '한 명은 "비싸다", 한 명은 "더 간다". 좋은 주식의 기준부터 달라요.' },
  },
  SA: {
    left: { good: '확신이 서면 크게 가는 배짱이 닮았어요.', bad: '한 종목이 틀리면 둘이 같이 휘청여요.' },
    right: { good: '한 바구니에 담지 않는 원칙이 같아서 둘 다 밤에 잘 자요.', bad: '종목이 너무 많아져 지수와 비슷해질 수 있어요.' },
    diff: { good: '한 명이 크게 걸면 한 명이 위험을 나눠요.', bad: '집중이냐 분산이냐, 비중을 정할 때마다 부딪혀요.' },
  },
};

const ROLES = {
  M: '시장 방향 담당', F: '기업 분석 담당', T: '추세 확인 담당', C: '저점 매수 담당',
  G: '성장주 발굴 담당', V: '가격 따지기 담당', S: '승부수 담당', A: '위험 관리 담당',
};
const ROLE_AXIS_ORDER = [0, 3, 1, 2]; // 시장↔종목, 집중↔분산이 다르면 역할이 가장 또렷하다

function duoRoles(a, b) {
  const i = ROLE_AXIS_ORDER.find((k) => a[k] !== b[k]);
  return i === undefined ? [ROLES[a[0]], ROLES[b[3]]] : [ROLES[a[i]], ROLES[b[i]]];
}

/** 'fcvs-FTGS' → { a, b } · 'FCVS' → { a, b: null } · 형식이 아니면 null */
export function parseDuoSlug(raw) {
  const parts = String(raw ?? '').trim().split('-');
  if (parts.length < 1 || parts.length > 2) return null;
  const codes = parts.map(normalizeTypeCode);
  if (codes.some((c) => !c)) return null;
  return { a: codes[0], b: codes[1] || null };
}

/** 두 유형의 대표 주소 조각 (순서 고정) */
export function duoSlug(a, b) {
  return orderOf(a) <= orderOf(b) ? `${a}-${b}` : `${b}-${a}`;
}
export const duoPath = (a, b = null) => (b ? `/${DUO_ROUTE}/${duoSlug(a, b)}` : `/${DUO_ROUTE}/${a}`);

/** 순서를 고정한 136쌍 (같은 유형끼리 포함) */
export function allDuoPairs() {
  const out = [];
  TYPE_CODES.forEach((a, i) => TYPE_CODES.slice(i).forEach((b) => out.push([a, b])));
  return out;
}

/** 궁합 결과 전체 */
export function buildDuo(rawA, rawB) {
  const a = normalizeTypeCode(rawA);
  const b = normalizeTypeCode(rawB);
  if (!a || !b) return null;
  const score = duoScore(a, b);
  const axes = AXES.map((ax, i) => {
    const same = a[i] === b[i];
    const kind = !same ? 'diff' : a[i] === ax.left.letter ? 'left' : 'right';
    const side = (l) => (l === ax.left.letter ? ax.left : ax.right);
    return { key: ax.key, title: ax.title, a: side(a[i]), b: side(b[i]), same, points: AXIS_POINTS[ax.key][same ? 0 : 1], max: Math.max(...AXIS_POINTS[ax.key]), ...CHEMISTRY[ax.key][kind] };
  });
  // 점수를 많이 준 축부터 "잘 맞는 점", 많이 깎인 축부터 "부딪히는 순간"
  const byGain = [...axes].sort((x, y) => y.points - x.points);
  const byLoss = [...axes].sort((x, y) => y.max - y.points - (x.max - x.points) || AXIS_POINTS[y.key][0] - AXIS_POINTS[x.key][0]);
  const [roleA, roleB] = duoRoles(a, b);
  return {
    slug: duoSlug(a, b),
    score,
    tier: duoTier(score),
    sameType: a === b,
    axes,
    good: byGain.slice(0, 2).map((x) => ({ axis: x.title, text: x.good })),
    bad: byLoss.slice(0, 2).map((x) => ({ axis: x.title, text: x.bad })),
    a: { ...shareTypeInfo(a), duty: roleA },
    b: { ...shareTypeInfo(b), duty: roleB },
  };
}

/** 내 유형과 잘 맞는 유형 · 안 맞는 유형 */
export function rankedMatches(code) {
  const c = normalizeTypeCode(code);
  if (!c) return [];
  return TYPE_CODES.map((t) => ({ code: t, score: duoScore(c, t), name: TYPES[t].name, role: ROLE_MODEL[t], family: typeFamily(t) }))
    .sort((x, y) => y.score - x.score || orderOf(x.code) - orderOf(y.code));
}

const groupOf = (data, code) => {
  const ids = data.gurus.filter((g) => !g.isStale && g.mbtiType === code && g.category !== 'institution').map((g) => g.id);
  const rm = ROLE_MODEL[code]?.id;
  if (rm && data.holdingsByGuru?.[rm]?.length && !data.gurusById?.[rm]?.isStale && !ids.includes(rm)) ids.unshift(rm);
  return ids;
};

export const MIN_SHARED_WEIGHT = 0.5;

/** 한 유형 쪽 거장들이 가진 종목 → 종목마다 가장 크게 담은 거장 */
function bestHolders(data, ids) {
  const out = new Map();
  for (const id of ids) {
    const byKey = new Map();
    for (const h of data.holdingsByGuru?.[id] || []) {
      if (!isStock(h) || !(h.weight > 0) || isUnmappedCusip(h.ticker)) continue;
      const k = matchKey(h.ticker);
      byKey.set(k, (byKey.get(k) || 0) + h.weight);
    }
    for (const [k, weight] of byKey) {
      const list = out.get(k) || [];
      list.push({ guruId: id, weight });
      out.set(k, list);
    }
  }
  for (const list of out.values()) list.sort((x, y) => y.weight - x.weight);
  return out;
}

/**
 * 두 유형의 거장들이 실제 13F에서 함께 담은 종목 (양쪽 비중 중 작은 값이 큰 순)
 * @returns [{ ticker, nameKr, a: {guruId, weight}, b: {guruId, weight} }]
 */
export function duoCommonStocks(data, rawA, rawB, n = 3) {
  if (data?.status !== 'ready') return [];
  const a = normalizeTypeCode(rawA);
  const b = normalizeTypeCode(rawB);
  if (!a || !b) return [];
  const idsA = groupOf(data, a);
  const idsB = a === b ? idsA : groupOf(data, b).filter((id) => !idsA.includes(id));
  const A = bestHolders(data, idsA);
  const B = a === b ? A : bestHolders(data, idsB);
  const rows = [];
  for (const [k, la] of A) {
    const lb = B.get(k);
    const x = la[0];
    const y = a === b ? la[1] : lb?.[0];
    if (!x || !y || Math.min(x.weight, y.weight) < MIN_SHARED_WEIGHT) continue; // 0.1%씩 겹친 것은 함께 담았다고 하기 어렵다
    rows.push({ ticker: k, nameKr: String(getStockMeta(k)?.nameKr || (data.stocks || []).find((s) => s.ticker === k)?.companyName || k).replace(/ [A-C]$/, ''), a: x, b: y, min: Math.min(x.weight, y.weight) });
  }
  return rows.sort((x, y) => y.min - x.min || x.ticker.localeCompare(y.ticker)).slice(0, n);
}

// ── 공유 ─────────────────────────────────────────────────────
/** 카드 이미지를 다시 만들면 올린다 */
export const DUO_OG_VERSION = 1;
export const duoOgImage = (a, b = null, siteUrl = SITE_URL) => `${siteUrl}/og/duo/${b ? duoSlug(a, b) : a}.png?v=${DUO_OG_VERSION}`;

export function duoInviteUrl(code, source = 'copy_link') {
  return buildShareUrl(duoPath(code), { source, medium: 'share', campaign: 'duo_invite', content: code.toLowerCase() });
}
export function duoResultUrl(a, b, source = 'copy_link') {
  return buildShareUrl(duoPath(a, b), { source, medium: 'share', campaign: 'duo_result', content: duoSlug(a, b).toLowerCase() });
}
export function duoInviteText(code) {
  const t = shareTypeInfo(code);
  return `나는 "${t.name}"(${t.role.nameKr}형)이래. 우리 투자 궁합 몇 %일까? 12문항이면 바로 나와.`;
}
export function duoResultText(a, b) {
  const d = buildDuo(a, b);
  return `${d.a.role.nameKr}형 × ${d.b.role.nameKr}형, 투자 궁합 ${d.score}%\n"${d.tier.title}"`;
}

const TITLE_TAIL = '투자 MBTI 궁합 | 13F ARCADE';
export const DUO_PAGE_META = {
  path: `/${DUO_ROUTE}`,
  title: '투자 MBTI 궁합 테스트 · 우리 투자 스타일 몇 % 맞을까 | 13F ARCADE',
  description: '12문항 투자 MBTI로 친구·연인·동료와 투자 궁합을 확인해 보세요. 워런 버핏형 × 캐시 우드형은 몇 %? 잘 맞는 점과 부딪히는 순간까지. 무료 · 가입 없음.',
  index: true,
  image: `${SITE_URL}/og/duo.png?v=${DUO_OG_VERSION}`,
  imageAlt: '투자 MBTI 궁합 테스트 · 13F ARCADE',
};

/** /duo · /duo/<유형> · /duo/<유형>-<유형> 메타 (빌드·화면 공용) */
export function duoMeta(slug = null, siteUrl = SITE_URL) {
  if (!slug) return { ...DUO_PAGE_META };
  const p = parseDuoSlug(slug);
  if (!p) return { ...DUO_PAGE_META, path: null, index: false };
  if (!p.b) {
    const t = shareTypeInfo(p.a);
    return {
      title: `${t.role.nameKr}형 친구가 투자 궁합을 신청했어요 | ${TITLE_TAIL}`,
      description: `친구의 투자 DNA는 "${t.name}"(${t.code}). 12문항만 답하면 둘의 투자 궁합이 바로 나와요. 무료 · 가입 없음.`,
      path: duoPath(p.a),
      index: false,
      image: duoOgImage(p.a, null, siteUrl),
      imageAlt: `투자 궁합 신청 · ${t.name}`,
    };
  }
  const d = buildDuo(p.a, p.b);
  return {
    title: `${d.a.role.nameKr}형 × ${d.b.role.nameKr}형 투자 궁합 ${d.score}% | ${TITLE_TAIL}`,
    description: `${d.a.name}(${d.a.code}) × ${d.b.name}(${d.b.code}), 투자 궁합 ${d.score}%. "${d.tier.title}". 잘 맞는 점과 부딪히는 순간, 두 유형 거장이 함께 담은 종목까지.`,
    path: duoPath(p.a, p.b),
    index: false, // 초대장·결과(152쪽)는 공유용. 검색에는 /duo 하나만 내보낸다
    image: duoOgImage(p.a, p.b, siteUrl),
    imageAlt: `${d.a.name} × ${d.b.name} 투자 궁합 ${d.score}%`,
  };
}

// ── 초대받은 상태 기억 (테스트를 끝내면 궁합 결과로 보내기) ──
export const DUO_INVITE_KEY = 'arcade.duo.invite.v1';
const INVITE_TTL = 7 * 86400000;
export function rememberInvite(code, storage, now = Date.now()) {
  const c = normalizeTypeCode(code);
  if (!c) return false;
  try {
    storage?.setItem(DUO_INVITE_KEY, JSON.stringify({ code: c, at: now }));
    return true;
  } catch {
    return false;
  }
}
/** 기억해 둔 초대를 꺼내고 지운다 (없거나 7일이 지났으면 null) */
export function takeInvite(storage, now = Date.now()) {
  try {
    const v = JSON.parse(storage?.getItem(DUO_INVITE_KEY) || 'null');
    storage?.removeItem(DUO_INVITE_KEY);
    if (!v || typeof v.at !== 'number' || now - v.at > INVITE_TTL) return null;
    return normalizeTypeCode(v.code);
  } catch {
    return null;
  }
}
