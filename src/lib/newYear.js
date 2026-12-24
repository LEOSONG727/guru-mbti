// ─────────────────────────────────────────────────────────────
// v24 새해 투자 카드 (/newyear · /newyear/<유형>?m=<미션>)
//   유형(투자 MBTI)으로 '도와줄 거장'과 '조심할 습관'이 정해지고, 카드 세 장 중 하나를 골라 '올해의 미션'을 뽑는다.
//   * 운세 형식의 놀이지만 수익률·종목·시장 전망은 말하지 않는다. 미션은 모두 스스로 지킬 수 있는 습관이다.
//   * 설(2월 7일) 다음 주까지만 홈에 걸고, 그 뒤에는 주소로 들어온 사람에게만 보인다.
// ─────────────────────────────────────────────────────────────
import { rankedMatches } from './duo.js';
import { normalizeTypeCode, shareTypeInfo } from './mbtiShare.js';
import { buildShareUrl } from './share.js';
import { SITE_URL } from './site.js';

export const NEWYEAR = { year: 2027, label: '정미년 · 붉은 양의 해', from: '2026-12-24', seollal: '2027-02-07', until: '2027-02-14' };
export const NEWYEAR_ROUTE = 'newyear';
export const NEWYEAR_OG_VERSION = 1;

/** 'before' | 'on' | 'after' (한국 날짜) */
export function newYearPhase(today) {
  if (today < NEWYEAR.from) return 'before';
  return today <= NEWYEAR.until ? 'on' : 'after';
}

// ── 올해의 미션 24장 (축 글자마다 3장). 유형의 네 글자에 맞는 12장 안에서 세 장이 나온다 ──
export const MISSIONS = {
  f1: { title: '기록의 카드', text: '산 이유를 세 줄로 적고 나서 사기', why: '이유를 적어 두면 팔 때도 흔들리지 않아요.' },
  f2: { title: '독서의 카드', text: '보유 종목 하나의 사업보고서를 끝까지 읽기', why: '한 번만 읽어도 뉴스 제목에 덜 놀라요.' },
  f3: { title: '점검의 카드', text: '매달 한 번, 가장 자신 없는 종목 다시 보기', why: '피하고 싶은 종목일수록 먼저 봐야 해요.' },
  m1: { title: '하룻밤의 카드', text: '뉴스를 본 날은 사지도 팔지도 않기', why: '하루만 재워도 급한 마음이 가라앉아요.' },
  m2: { title: '달력의 카드', text: '금리 발표일을 미리 달력에 적어 두기', why: '아는 일정에는 덜 놀라요.' },
  m3: { title: '출구의 카드', text: '전망이 틀렸을 때 그만둘 기준 정하기', why: '큰 그림은 늦게 틀려서 더 아파요.' },
  c1: { title: '물음표의 카드', text: '떨어진 이유를 알기 전에는 더 사지 않기', why: '싸진 것과 나빠진 것은 달라요.' },
  c2: { title: '세 걸음의 카드', text: '한 번에 사지 않고 세 번에 나눠 사기', why: '첫 가격이 바닥인 날은 드물어요.' },
  c3: { title: '반대편의 카드', text: '모두가 싫어하는 이유를 먼저 적어 보기', why: '다들 맞는 말을 하고 있을 때도 있어요.' },
  t1: { title: '브레이크의 카드', text: '크게 오른 날에는 사지 않기', why: '내일 봐도 살 만하면 그때 사도 돼요.' },
  t2: { title: '약속의 카드', text: '사기 전에 팔 기준부터 정하기', why: '오를 때보다 꺾일 때 필요한 약속이에요.' },
  t3: { title: '거리두기의 카드', text: '계좌는 하루에 한 번만 열어 보기', why: '자주 볼수록 자주 바꾸고 싶어져요.' },
  v1: { title: '의심의 카드', text: '싼 데는 이유가 있는지 한 번 더 묻기', why: '계속 싼 주식에는 계속 싼 까닭이 있어요.' },
  v2: { title: '첫눈의 카드', text: '오래 묵힌 종목, 오늘 처음 봐도 살지 묻기', why: '산 가격을 잊으면 답이 쉬워져요.' },
  v3: { title: '지갑의 카드', text: '회사에 현금이 정말 들어오는지 확인하기', why: '이익은 꾸며도 현금은 꾸미기 어려워요.' },
  g1: { title: '눈금의 카드', text: '매출이 정말 늘었는지 분기마다 확인하기', why: '이야기보다 숫자가 먼저 달라져요.' },
  g2: { title: '눈높이의 카드', text: '좋은 소식이 이미 값에 담겼는지 묻기', why: '좋은 회사와 좋은 가격은 따로 있어요.' },
  g3: { title: '체력의 카드', text: '적자 회사는 현금이 얼마나 버티는지 보기', why: '꿈이 커도 돈이 먼저 떨어질 수 있어요.' },
  s1: { title: '절반의 카드', text: '한 종목이 계좌의 절반을 넘지 않게 하기', why: '확신이 클 때 필요한 안전벨트예요.' },
  s2: { title: '상상의 카드', text: '가장 큰 종목이 반 토막 나는 날을 그려 보기', why: '버틸 수 있는 크기가 내 크기예요.' },
  s3: { title: '금고의 카드', text: '비상금은 투자금과 따로 두기', why: '급할 때 팔지 않으려면 따로 있어야 해요.' },
  a1: { title: '정리의 카드', text: '이름만 아는 종목 하나 정리하기', why: '수를 줄이면 남은 종목이 잘 보여요.' },
  a2: { title: '이름표의 카드', text: '종목마다 들고 있는 이유 한 줄씩 붙이기', why: '이름표가 안 써지는 종목이 정답이에요.' },
  a3: { title: '거울의 카드', text: '겹치는 ETF와 종목이 없는지 비춰 보기', why: '나눠 담은 줄 알았는데 같은 것일 때가 많아요.' },
};
export const isMission = (id) => Object.hasOwn(MISSIONS, String(id));

/** 유형마다 올해 조심할 습관 */
export const WATCH = {
  FCVS: '더 싸지기만 기다리다 오래 본 종목을 놓치기',
  FCVA: '싸다는 이유 하나로 종목 수를 계속 늘리기',
  FCGS: '내가 맞다는 확신으로 떨어질 때마다 더 담기',
  FCGA: '좋은 회사를 다 갖고 싶어 종목이 끝없이 늘기',
  FTVS: '싸고 잘 오른다는 믿음에 파는 때를 놓치기',
  FTVA: '숫자만 보고 무엇을 파는 회사인지 모른 채 사기',
  FTGS: '오르는 속도에 반해 비싼 값에 따라 사기',
  FTGA: '잘 자라는 종목만 모으다 한꺼번에 흔들리기',
  MCVS: '큰 폭락만 기다리며 현금만 오래 들고 있기',
  MCVA: '지키는 데만 신경 쓰다 기회를 흘려보내기',
  MCGS: '큰 그림이 맞다는 확신으로 한 곳에 몰아 싣기',
  MCGA: '전망이 바뀔 때마다 갈아타느라 바빠지기',
  MTVS: '흐름이 꺾였는데 싸졌다는 이유로 버티기',
  MTVA: '여기저기 나눠 담고 무엇을 들었는지 잊기',
  MTGS: '가장 뜨거운 테마의 마지막 손님이 되기',
  MTGA: '세계적인 유행이라는 말에 뒤늦게 올라타기',
};

/** 유형의 네 글자에 맞는 미션 12장 */
export function missionPool(code) {
  const c = normalizeTypeCode(code);
  return c ? [...c.toLowerCase()].flatMap((l) => [1, 2, 3].map((n) => `${l}${n}`)) : [];
}

/** 뒤집힌 카드 세 장. 서로 다른 습관(글자)에서 한 장씩 나온다 */
export function dealThree(code, rand = Math.random) {
  const pool = missionPool(code);
  if (!pool.length) return [];
  const letters = [...new Set(pool.map((id) => id[0]))];
  while (letters.length > 3) letters.splice(Math.floor(rand() * letters.length), 1);
  const out = letters.map((l) => `${l}${1 + Math.floor(rand() * 3)}`);
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** 그 유형에서 실제로 나올 수 있는 미션인지 (주소를 고쳐 만든 조합은 받지 않는다) */
export const isMissionOf = (code, id) => isMission(id) && missionPool(code).includes(id);

/** 카드 한 장에 들어갈 내용. 유형이 잘못됐으면 null, 미션이 없거나 그 유형의 것이 아니면 mission: null */
export function newYearCard(rawCode, missionId = null) {
  const code = normalizeTypeCode(rawCode);
  if (!code) return null;
  const type = shareTypeInfo(code);
  const helper = shareTypeInfo(rankedMatches(code).find((m) => m.code !== code).code);
  const name = helper.role.nameKr;
  return {
    code,
    type,
    helper,
    helpText:
      code[0] === 'F'
        ? `${name}형은 시장의 큰 흐름부터 봐요. 내가 기업만 들여다보다 놓치는 금리와 환율을 대신 챙겨 줄 사람이에요.`
        : `${name}형은 회사 하나하나를 파고들어요. 큰 흐름은 보이는데 무엇을 살지 막힐 때 도와줄 사람이에요.`,
    watch: WATCH[code],
    mission: isMissionOf(code, missionId) ? { id: missionId, ...MISSIONS[missionId] } : null,
  };
}

// ── 주소 · 공유 ─────────────────────────────────────────────
export const newYearPath = (code = null) => (code ? `/${NEWYEAR_ROUTE}/${code}` : `/${NEWYEAR_ROUTE}`);
export const newYearOgImage = (code = null, siteUrl = SITE_URL) => `${siteUrl}/og/${code ? `newyear/${code}` : 'newyear'}.png?v=${NEWYEAR_OG_VERSION}`;
export function newYearShareUrl(card, source = 'copy_link') {
  const path = newYearPath(card.code) + (card.mission ? `?m=${card.mission.id}` : '');
  return buildShareUrl(path, { source, medium: 'share', campaign: 'newyear' });
}
export function newYearShareText(card) {
  const lines = [`내 ${NEWYEAR.year} 투자 카드는 "${card.mission.title}"`, `올해의 미션: ${card.mission.text}`, `도와줄 거장: ${card.helper.role.nameKr}`];
  return `${lines.join('\n')}\n너는 무슨 카드가 나올까?`;
}

export const NEWYEAR_PAGE_META = {
  path: `/${NEWYEAR_ROUTE}`,
  title: `${NEWYEAR.year} 새해 투자 카드 뽑기 · 올해 나를 도와줄 거장은? | 13F ARCADE`,
  description: `투자 MBTI로 보는 ${NEWYEAR.year}년 새해 투자 카드. 올해의 투자 미션, 조심할 습관, 나를 도와줄 거장을 카드 한 장으로 뽑아 보세요. 무료 · 가입 없음 · 수익 예측 없음.`,
  index: true,
  image: newYearOgImage(),
  imageAlt: `${NEWYEAR.year} 새해 투자 카드 · 13F ARCADE`,
};
export function newYearMeta(rawCode = null, siteUrl = SITE_URL) {
  if (!rawCode) return { ...NEWYEAR_PAGE_META, image: newYearOgImage(null, siteUrl) };
  const card = newYearCard(rawCode);
  if (!card) return { ...NEWYEAR_PAGE_META, path: null, index: false };
  return {
    title: `${card.type.role.nameKr}형의 ${NEWYEAR.year} 투자 카드 · 도와줄 거장은 ${card.helper.role.nameKr} | 13F ARCADE`,
    description: `올해 조심할 습관은 "${card.watch}". 12문항 투자 MBTI로 내 새해 투자 카드도 뽑아 보세요. 무료 · 가입 없음.`,
    path: newYearPath(card.code),
    index: false, // 공유용 16쪽. 검색에는 /newyear 하나만 내보낸다
    image: newYearOgImage(card.code, siteUrl),
    imageAlt: `${card.type.role.nameKr}형의 ${NEWYEAR.year} 새해 투자 카드`,
  };
}

// ── 브라우저에만 남기는 것 ───────────────────────────────────
const DRAW_KEY = `arcade.newyear.${NEWYEAR.year}.v1`;
export const NEWYEAR_RETURN_KEY = 'arcade.newyear.return.v1';
const RETURN_TTL = 86400000;

export function loadDraw(storage) {
  try {
    const v = JSON.parse(storage?.getItem(DRAW_KEY) || 'null');
    const code = normalizeTypeCode(v?.code);
    return code && isMissionOf(code, v.mission) ? { code, mission: v.mission } : null;
  } catch {
    return null;
  }
}
export function saveDraw(draw, storage) {
  try {
    if (draw) storage?.setItem(DRAW_KEY, JSON.stringify(draw));
    else storage?.removeItem(DRAW_KEY);
  } catch {
    /* 저장하지 못해도 이번 화면에서는 보인다 */
  }
}

/** 새해 카드에서 테스트를 시작했음을 기억 → 끝나면 카드 화면으로 돌려보낸다 */
export function rememberNewYearReturn(storage, now = Date.now()) {
  try {
    storage?.setItem(NEWYEAR_RETURN_KEY, String(now));
  } catch {
    /* 못 적으면 평소처럼 결과 화면으로 간다 */
  }
}
export function takeNewYearReturn(storage, now = Date.now()) {
  try {
    const at = Number(storage?.getItem(NEWYEAR_RETURN_KEY));
    storage?.removeItem(NEWYEAR_RETURN_KEY);
    return at > 0 && now - at < RETURN_TTL;
  } catch {
    return false;
  }
}
