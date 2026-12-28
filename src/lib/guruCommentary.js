// ─────────────────────────────────────────────────────────────
// v19.1 구루 해설: 구루 페이지에 표 말고도 읽을거리를 붙인다 (검색용 HTML과 화면 공통)
//
//   1) 어떤 투자자인가: 사람이 쓴 짧은 소개 (확인된 사실만, 수치·수익률 주장은 넣지 않는다)
//   2) 포트폴리오 해설: 최신 13F 숫자에서 자동으로 만드는 문단 (결정론적 템플릿, LLM 미사용)
//   3) 읽을 때 알아둘 점: 13F의 한계 + 구루 유형별 주의점
//
// 동기화 데이터가 바뀌면 2)·3)은 저절로 따라 바뀐다. 투자 권유 표현은 쓰지 않는다.
// ─────────────────────────────────────────────────────────────
import { getStockMeta, sectorOf } from '../data/koreanStockMeta.js';
import { isBroadQuantOrIndex } from '../data/guruStyles.js';
import { ACTIVISTS } from './guruFamily.js';
import { eunNeun as eunNeunKr, iGa, euroRo as euroRoKr, formatUsdKr, isUnmappedCusip, reportedCount } from './krFormat.js';

// 티커처럼 영문 대문자로 끝나는 말은 알파벳 이름으로 읽어 조사를 고른다 (엘·엠·엔·알 만 받침, 엘·알은 ㄹ 받침)
const LETTER_BATCHIM = { L: 'rieul', M: 'yes', N: 'yes', R: 'rieul' };
function letterEnding(word) {
  const ch = String(word || '').trim().slice(-1);
  return /[A-Z]/.test(ch) ? LETTER_BATCHIM[ch] || 'no' : null;
}
const eunNeun = (w) => {
  const e = letterEnding(w);
  return e ? `${w}${e === 'no' ? '는' : '은'}` : eunNeunKr(w);
};
const euroRo = (w) => {
  const e = letterEnding(w);
  return e ? `${w}${e === 'yes' ? '으로' : '로'}` : euroRoKr(w);
};

/**
 * GURUS_LIST(src/data/gurusList.js)에 소개가 없는 구루·기관의 소개 (DB 설명은 한 줄뿐이라 따로 쓴다).
 * 널리 알려진 사실만 적는다: 설립 연도·설립자·운용 방식. 수익률·규모 같은 바뀌는 숫자는 넣지 않는다.
 */
export const GURU_INTROS = {
  'andreas-halvorsen':
    '노르웨이 출신 안드레아스 할보르센이 1999년 세운 바이킹 글로벌은 줄리언 로버트슨의 타이거 매니지먼트 출신이 독립한 이른바 \'타이거 컵스\' 헤지펀드 중 하나입니다. 기업을 하나하나 깊게 조사해 오를 종목은 사고 내릴 종목은 공매도하는 롱숏 전략을 씁니다.',
  'baillie-gifford':
    '1908년 영국 스코틀랜드 에든버러에서 문을 연 운용사로, 파트너들이 회사를 소유하는 구조입니다. 5년, 10년 뒤를 내다보고 빠르게 성장할 기업을 오래 들고 가는 초장기 성장주 투자로 알려져 있으며, 테슬라·아마존 같은 기업을 일찍 담은 곳으로 유명합니다.',
  'brad-gerstner':
    '브래드 거스트너가 2008년 세운 알티미터 캐피털은 기술 기업에 집중하는 성장 투자사입니다. 상장 주식과 비상장 기업 투자를 함께 하며, 소수 종목에 크게 싣는 집중 투자로 알려져 있습니다.',
  citadel:
    '켄 그리핀이 1990년 세운 시타델은 세계 최대급 멀티스트래티지 헤지펀드입니다. 수많은 운용팀이 주식·채권·원자재·퀀트 전략을 각각 굴리고, 회사 차원에서 위험을 엄격하게 관리합니다. 이름이 비슷한 시장 조성 회사 시타델 증권(Citadel Securities)은 별개 회사입니다.',
  'david-tepper':
    '데이비드 테퍼는 골드만삭스에서 하이일드 채권 트레이더로 일한 뒤 1993년 아팔루사 매니지먼트를 세웠습니다. 2009년 금융위기 직후 헐값이 된 대형 은행의 주식과 채권을 사들여 큰 수익을 낸 것으로 유명하며, 미식축구팀 캐롤라이나 팬서스의 구단주이기도 합니다.',
  'dell-foundation':
    '델 테크놀로지스 창업자 마이클 델과 아내 수전 델이 1999년 세운 재단과 관련된 13F입니다. 운용은 델 가문의 자산을 관리하는 패밀리 오피스(DFO Management)가 맡습니다.',
  dragoneer:
    '마크 스태드가 2012년 샌프란시스코에서 세운 성장 투자사입니다. 상장 전 단계의 기술 기업과 상장 기업을 함께 사며, 오래 성장할 소수 기업에 크게 투자하는 방식으로 알려져 있습니다.',
  'harvard-management':
    '하버드 대학교 기금을 운용하기 위해 1974년 세워진 회사입니다. 미국 대학 기금 가운데 규모가 가장 큰 편이며, 자산 대부분은 사모펀드·헤지펀드 같은 외부 운용사를 통해 굴립니다. 그래서 13F에 보이는 미국 상장 주식은 전체 기금의 작은 일부입니다.',
  kic: '한국투자공사(KIC)는 2005년 세워진 대한민국의 국부펀드입니다. 정부와 한국은행이 맡긴 외환보유액 일부 등을 해외 주식·채권·대체자산에만 투자합니다. 미국 상장 주식은 지수에 가깝게 폭넓게 나눠 담는 편입니다.',
  'michael-burry':
    '영화 \'빅쇼트\'로 알려진 마이클 버리는 의사 출신 투자자로, 사이언 애셋 매니지먼트를 이끌며 2008년 금융위기 전 미국 주택담보대출 부실에 베팅해 큰 수익을 냈습니다. 재무제표를 깊게 파고들어 시장이 놓친 저평가 종목을 찾고, 거품이라고 본 자산에는 과감하게 반대로 베팅합니다.',
  millennium:
    '이스라엘(이지) 잉글랜더가 1989년 세운 밀레니엄 매니지먼트는 대표적인 멀티매니저 헤지펀드입니다. 수백 개 운용팀이 각자 정해진 한도 안에서 시장 방향에 덜 흔들리는 전략을 굴리고, 손실이 한도를 넘으면 빠르게 정리하는 엄격한 위험 관리로 알려져 있습니다.',
  nps: '국민연금공단은 1988년 국민연금 제도 시행과 함께 기금을 운용해 온, 세계에서 손꼽히는 규모의 연기금입니다. 국내외 주식·채권·대체투자에 나눠 투자하며, 13F에는 국민연금이 미국 상장 주식 가운데 직접 운용하는 부분이 보고됩니다.',
  'philippe-laffont':
    '필리프 라퐁은 줄리언 로버트슨의 타이거 매니지먼트를 거쳐 1999년 코튜 매니지먼트를 세웠습니다. 기술·인터넷 기업에 집중하는 헤지펀드로, 상장 주식과 비상장 기술 기업 투자를 함께 합니다.',
  point72:
    '스티브 코헨이 2014년 기존 회사 SAC 캐피털을 바꿔 세운 포인트72는 많은 운용팀을 둔 멀티매니저 헤지펀드입니다. 기업 분석 중심의 롱숏 전략과 퀀트 전략을 함께 운용합니다. 코헨은 프로야구팀 뉴욕 메츠의 구단주이기도 합니다.',
  renaissance:
    '수학자 짐 사이먼스(1938~2024)가 1982년 세운 르네상스 테크놀로지스는 퀀트 투자의 상징 같은 회사입니다. 수학·통계 모델로 수천 종목을 기계적으로 매매하며, 직원 전용 메달리온 펀드는 외부 자금을 받지 않는 것으로 유명합니다.',
  'saudi-pif':
    '1971년 세워진 사우디아라비아의 국부펀드로, 무함마드 빈 살만 왕세자가 이사회 의장을 맡고 있습니다. 석유 의존에서 벗어나려는 국가 전략(비전 2030)에 맞춰 국내외에 투자하며, 미국에서는 전기차 회사 루시드의 최대주주인 것처럼 소수 종목에 크게 투자해 왔습니다.',
  'situational-awareness':
    '오픈AI 연구원 출신 레오폴드 아셴브레너가 2024년 세운 AI 특화 헤지펀드입니다. 같은 해 범용 인공지능(AGI) 시대를 전망한 에세이 \'Situational Awareness\'를 발표해 주목받았고, 펀드는 반도체·전력·데이터센터 같은 AI 인프라 관련 종목에 집중합니다.',
  'swiss-national-bank':
    '스위스의 중앙은행입니다. 스위스 프랑 가치를 관리하는 과정에서 큰 규모의 외환보유액을 쌓았고, 그 일부를 해외 주식에 투자합니다. 개별 종목을 고르기보다 시장 지수에 가깝게 기계적으로 담기 때문에 13F에도 수천 종목이 작은 비중으로 나타납니다.',
  temasek:
    '싱가포르 재무부가 소유한 국영 투자회사로 1974년 세워졌습니다. 금융·통신·기술·헬스케어 등에 오래 투자하며, 투자처는 싱가포르와 아시아 비중이 크고 미국 상장 주식은 그 일부입니다.',
  'two-sigma':
    '존 오버덱과 데이비드 시겔이 2001년 뉴욕에 세운 퀀트 헤지펀드입니다. 방대한 데이터와 머신러닝으로 매매 신호를 찾고, 수천 종목을 작은 비중으로 담는 계량 모델 운용을 합니다.',
};

const isStock = (h) => (h.positionType || 'STOCK') === 'STOCK';
const pct1 = (n) => `${(Math.round(Number(n) * 10) / 10).toFixed(1)}%`;

/** "애플(AAPL)" · 사전에 없으면 "AAPL" · 티커가 CUSIP 이면 회사명 */
export function stockLabel(h) {
  const kr = getStockMeta(h.ticker)?.nameKr;
  if (isUnmappedCusip(h.ticker)) return h.companyName || h.ticker;
  return kr ? `${kr}(${h.ticker})` : h.ticker;
}

function periodQ(period) {
  const m = String(period || '').match(/^(\d{4})-(\d{2})-\d{2}$/);
  return m ? `${m[1]}년 ${Math.ceil(Number(m[2]) / 3)}분기` : null;
}

function dateKr(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일` : null;
}

function daysBetween(a, b) {
  const ta = Date.parse(String(a || '').slice(0, 10));
  const tb = Date.parse(String(b || '').slice(0, 10));
  if (!Number.isFinite(ta) || !Number.isFinite(tb)) return null;
  return Math.round((tb - ta) / 86400000);
}

/** 상위 5종목 비중 → 포트폴리오 성격 한 문장 */
export function concentrationText(top5, { broad = false, institution = false } = {}) {
  if (broad) return '수천 종목을 담는 운용 구조라 개별 종목 비중이 낮은 편입니다. 이런 곳의 13F는 확신을 가진 종목 목록이라기보다 시장 전체에 걸친 노출과 헤지 포지션을 함께 보여 준다고 보는 편이 맞습니다.';
  const v = Number(top5);
  if (!Number.isFinite(v) || v <= 0) return null;
  if (v >= 70) return '자금 대부분을 몇 개 종목에 싣는 초집중형 포트폴리오입니다. 상위 종목 한두 개의 주가가 전체 성과를 크게 좌우합니다.';
  if (v >= 40) return '핵심 종목 몇 개에 무게를 두고 나머지를 나눠 담는 집중형 포트폴리오입니다.';
  if (v >= 20) return institution ? '여러 종목에 넓게 나눠 담은 분산형 포트폴리오로, 상위 종목도 미국 시장의 대형주가 중심인 경우가 많습니다.' : '여러 종목에 나눠 담은 분산형 포트폴리오입니다.';
  return '지수에 가깝게 아주 넓게 분산한 포트폴리오입니다.';
}

/**
 * 구루 해설 (검색용 HTML과 화면이 함께 쓴다)
 * @param guru     앱 모델 구루 (mapGuruRow)
 * @param holdings 그 구루의 보유분 (mapHoldingRow)
 * @param profile  GURUS_LIST 항목 (없을 수 있음)
 * @returns {{ name, quarterLabel, introTitle, analysisTitle, readingTitle, intro: string[], analysis: string[], reading: string[], note: string }}
 */
export function buildGuruCommentary(guru, holdings = [], { profile = null } = {}) {
  const name = guru?.nameKr || guru?.nameEn || '이 투자자';
  const quarterLabel = periodQ(guru?.periodOfReport) || '최근 분기';
  const institution = guru?.category === 'institution';
  const broad = isBroadQuantOrIndex(guru);

  // 1) 어떤 투자자인가
  const intro = [];
  if (GURU_INTROS[guru?.id]) intro.push(GURU_INTROS[guru.id]);
  else {
    const desc = profile?.description || guru?.description;
    if (desc) intro.push(desc);
    if (profile?.background) intro.push(profile.background);
  }

  // 2) 포트폴리오 해설 (현물 기준)
  const stock = (holdings || []).filter(isStock);
  const live = stock.filter((h) => h.weight > 0).sort((a, b) => b.weight - a.weight);
  const analysis = [];
  if (live.length) {
    const top5 = guru?.top5Weight ?? Math.round(live.slice(0, 5).reduce((s, h) => s + h.weight, 0) * 10) / 10;
    const conc = concentrationText(top5, { broad, institution });
    const count = reportedCount(guru, live.length);
    const top3 = live.slice(0, 3);
    const top3Text = top3.map((h) => `${stockLabel(h)} ${pct1(h.weight)}`).join(', ');
    analysis.push(
      [`${eunNeun(name)} ${quarterLabel} 말 기준 미국 주식 ${count.total.toLocaleString('en-US')}종목을 보고했고, 상위 5종목 비중은 ${pct1(top5)}입니다.`, conc, `비중이 가장 큰 종목은 ${top3Text} 순입니다.`].filter(Boolean).join(' '),
    );

    if (count.partial) {
      analysis.push(`신고한 종목이 너무 많아 이 사이트는 평가액 상위 포지션만 보여 드립니다. 주식은 ${live.length}종목이고, 아래의 매매 해설과 보유 종목 표도 이 범위를 기준으로 합니다.`);
    }

    // 섹터 (사전에 섹터가 있는 종목만으로 계산, '기타'가 대부분이면 생략)
    const sectors = {};
    let known = 0;
    for (const h of live) {
      const sec = sectorOf(h.ticker);
      if (sec === '기타') continue;
      sectors[sec] = (sectors[sec] || 0) + h.weight;
      known += h.weight;
    }
    const totalW = count.partial ? 100 : live.reduce((s, h) => s + h.weight, 0) || 1; // 일부만 저장한 기관은 저장분이 절반이 안 되면 섹터를 말하지 않는다
    const topSectors = Object.entries(sectors).sort((a, b) => b[1] - a[1]);
    if (known / totalW >= 0.5 && topSectors.length) {
      const [s1, w1] = topSectors[0];
      const second = topSectors[1];
      const first = `업종으로 묶어 보면 ${iGa(s1)} 전체의 ${pct1((w1 / totalW) * 100)}`;
      const lead = second ? `${first}로 가장 크고, ${iGa(second[0])} ${pct1((second[1] / totalW) * 100)}로 뒤를 잇습니다.` : `${first}로 가장 큽니다.`;
      analysis.push(`${lead}${w1 / totalW >= 0.5 ? ' 한 업종에 절반 넘게 몰려 있어 그 업종의 흐름에 크게 영향을 받는 구조입니다.' : ''}`);
    }

    // 규모 변화
    const cur = Number(guru?.portfolioValueUsd);
    const prev = Number(guru?.prevPortfolioValueUsd);
    if (cur > 0 && prev > 0) {
      const chg = Math.round(((cur - prev) / prev) * 1000) / 10;
      const dir = Math.abs(chg) < 1 ? '거의 같은 수준입니다' : `${pct1(Math.abs(chg))} ${chg > 0 ? '늘었습니다' : '줄었습니다'}`;
      analysis.push(`보고한 전체 평가액은 직전 분기 ${formatUsdKr(prev)}에서 ${formatUsdKr(cur)}로 ${dir}. 13F 평가액은 분기 말 주가로 계산하기 때문에, 이 변화에는 사고판 것뿐 아니라 주가 등락도 함께 들어 있습니다.`);
    }

    // 매매 방향 + 가장 큰 신규 / 가장 큰 전량 매도
    const c = (k) => stock.filter((h) => h.kind === k).length;
    const buys = c('new') + c('add');
    const sells = c('reduce') + c('sell');
    const parts = [];
    if (buys || sells) {
      const lean = buys > sells * 1.5 ? '사는 쪽이 더 많았습니다' : sells > buys * 1.5 ? '파는 쪽이 더 많았습니다' : '사고판 종목 수가 비슷했습니다';
      parts.push(`이번 공시에서 주식 수를 늘린 종목(신규 ${c('new')}·추가 ${c('add')})은 ${buys}개, 줄인 종목(축소 ${c('reduce')}·전량 매도 ${c('sell')})은 ${sells}개로 ${lean}.`);
    } else {
      parts.push('이번 공시에서는 보유 종목의 주식 수 변화가 없었습니다.');
    }
    const bigNew = stock.filter((h) => h.kind === 'new' && h.weight > 0).sort((a, b) => (b.valueUsd || 0) - (a.valueUsd || 0))[0];
    if (bigNew) parts.push(`새로 담은 종목 가운데 가장 큰 것은 ${euroRo(stockLabel(bigNew))}, 평가액 ${formatUsdKr(bigNew.valueUsd)}(비중 ${pct1(bigNew.weight)})입니다.`);
    const bigExit = stock.filter((h) => h.kind === 'sell' && h.prevValueUsd > 0).sort((a, b) => (b.prevValueUsd || 0) - (a.prevValueUsd || 0))[0];
    if (bigExit) parts.push(`전부 판 종목 가운데 직전 분기 규모가 가장 컸던 것은 ${euroRo(stockLabel(bigExit))}, 직전 평가액은 ${formatUsdKr(bigExit.prevValueUsd)}였습니다.`);
    // v33: 회사가 인수·합병되거나 쪼개져 생긴 변화는 매매가 아니다
    const merged = stock.filter((h) => h.kind === 'merged').sort((a, b) => (b.prevValueUsd || 0) - (a.prevValueUsd || 0));
    if (merged.length) parts.push(`${merged.slice(0, 3).map(stockLabel).join(', ')}${merged.length > 3 ? ` 등 ${merged.length}종목` : ''}: 회사가 인수·합병되면서 목록에서 사라진 것이라 매도로 세지 않았습니다. 거래가 끝나기 전에 시장에서 먼저 팔았는지는 13F로 알 수 없습니다.`);
    const spun = stock.filter((h) => h.kind === 'spunoff').sort((a, b) => b.weight - a.weight);
    if (spun.length) parts.push(`${spun.slice(0, 3).map(stockLabel).join(', ')}${spun.length > 3 ? ` 등 ${spun.length}종목` : ''}: 원래 들고 있던 회사가 쪼개지면서 받은 주식이라 신규 매수로 세지 않았습니다.`);
    analysis.push(parts.join(' '));

    // 오래 보유한 핵심 종목 · 연속 매수
    const hq = Math.max(0, ...live.map((h) => h.historyQuarters || 0));
    const steady = hq >= 3 ? live.slice(0, 10).filter((h) => h.firstHeldBeforeWindow && (h.holdingQuarters || 0) >= hq) : [];
    const streak = stock.filter((h) => (h.buyingStreak || 0) >= 3 && h.weight > 0).sort((a, b) => (b.buyingStreak || 0) - (a.buyingStreak || 0) || b.weight - a.weight);
    const longParts = [];
    const topN = Math.min(10, live.length);
    if (steady.length && steady.length === topN && topN >= 3) {
      longParts.push(`비중 상위 ${topN}종목은 모두 이 사이트가 추적하는 최근 ${hq}개 분기 내내 들고 있던 종목입니다.`);
    } else if (steady.length) {
      const names = steady.slice(0, 4).map(stockLabel).join(', ');
      longParts.push(`비중 상위 10종목 가운데 ${names}${steady.length > 4 ? ` 등 ${steady.length}개` : ` ${steady.length}개`}는 이 사이트가 추적하는 최근 ${hq}개 분기 내내 들고 있던 종목입니다.`);
    }
    if (streak.length) {
      const s = streak[0];
      longParts.push(`${eunNeun(stockLabel(s))} ${s.buyingStreak}개 분기 연속으로 주식 수를 늘렸습니다${streak.length > 1 ? ` (3개 분기 이상 연속으로 늘린 종목은 모두 ${streak.length}개)` : ''}.`);
    }
    if (longParts.length) analysis.push(longParts.join(' '));

    // 옵션
    const opts = (holdings || []).filter((h) => !isStock(h) && h.weight > 0);
    if (opts.length) {
      const puts = opts.filter((h) => h.positionType === 'PUT').length;
      const calls = opts.filter((h) => h.positionType === 'CALL').length;
      analysis.push(`이 공시에는 옵션 ${opts.length}건(콜옵션 ${calls}건, 풋옵션 ${puts}건)도 들어 있습니다. 13F의 옵션 금액은 실제로 낸 옵션 가격이 아니라 기초 주식 기준 금액이라 실제보다 크게 보일 수 있고, 다른 포지션의 위험을 줄이는 헤지일 수도 있습니다.`);
    }
  }

  // 3) 읽을 때 알아둘 점
  const reading = [];
  const lag = daysBetween(guru?.periodOfReport, guru?.filingDate);
  const pd = dateKr(guru?.periodOfReport);
  const fd = dateKr(guru?.filingDate);
  if (pd && fd) {
    reading.push(`이 내용은 ${pd} 기준 보유 내역을 ${fd}에 제출한 13F입니다${lag != null && lag > 0 ? `(분기 말 뒤 ${lag}일)` : ''}. 13F는 분기가 끝나고 45일 안에(마감일이 주말·휴일이면 다음 영업일까지) 내면 되므로, 지금은 이미 사거나 판 종목이 있을 수 있습니다.`);
  } else {
    reading.push('13F는 분기가 끝나고 45일 안에만 내면 되는 공시라, 지금은 이미 사거나 판 종목이 있을 수 있습니다.');
  }
  reading.push('13F에는 미국에 상장된 주식·ETF·옵션 같은 매수 포지션만 들어갑니다. 공매도, 현금, 대부분의 채권, 미국 밖에 상장된 주식은 빠지므로 전체 자산 구성과는 다릅니다.');
  if (guru?.isStale) reading.push(`${eunNeun(name)} ${quarterLabel} 이후 새 13F가 확인되지 않아, 여기 보이는 내용은 그 시점 기준입니다. 그래서 이번 분기 구루 컨센서스 집계에서는 빠집니다.`);
  if (broad) reading.push('운용팀이 많은 대형 헤지펀드나 지수형 기관은 같은 종목을 사면서 다른 곳에서 공매도나 파생상품으로 위험을 상쇄하는 경우가 많습니다. 공매도는 13F에 나오지 않으므로 보유 목록만으로 시장을 어떻게 보는지 판단하기는 어렵습니다.');
  else if (institution) reading.push('연기금·국부펀드·재단의 13F는 직접 운용하는 미국 상장 주식만 보여 줍니다. 외부 운용사에 맡긴 자산이나 비상장·해외 자산은 빠질 수 있어 기관 전체의 투자 방향과는 다를 수 있습니다.');
  if (ACTIVISTS.has(guru?.id)) reading.push('행동주의 투자자는 경영 참여 목적으로 한 회사 지분을 5% 넘게 가지면 13D 공시를 따로 내야 하고, 이 공시는 13F보다 훨씬 빨리 나옵니다. 큰 움직임은 13D에서 먼저 드러나는 경우가 많습니다.');

  const note = '이 해설은 SEC 공시 숫자를 바탕으로 자동으로 정리한 내용이며, 특정 종목을 사거나 팔라는 투자 권유가 아닙니다.';
  const introTitle = `${eunNeun(name)} 어떤 ${institution ? '기관' : '투자자'}인가`;
  const analysisTitle = `${quarterLabel} 포트폴리오 해설`;
  const readingTitle = '이 13F를 읽을 때 알아둘 점';
  return { name, quarterLabel, introTitle, analysisTitle, readingTitle, intro, analysis, reading, note };
}
