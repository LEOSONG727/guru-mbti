// ─────────────────────────────────────────────────────────────
// v24 자동 게시 글 (순수 함수 — DB·네트워크 없음)
//   AI 로 쓰지 않는다. 공시 숫자와 정해 둔 문장 틀로만 만들어, 틀린 말이나 실존 인물의 가짜 발언이 나올 길이 없다.
//   post = { key, kind, guruIds, template, text(스레드), xText(X), link, card(이미지 내용), alt }
//   * 스레드: 500자, 링크 포함. X: 링크를 넣으면 한 건에 0.2달러라 주소는 이미지에만 넣는다 (글자 수 280, 한글은 2로 센다).
//   * 종목을 사라고 권하지 않는다. 있었던 매매와 숫자만 적는다.
// ─────────────────────────────────────────────────────────────
import { buildGuruSection, mergeCusipChanges, pct, stockLabel, isFundLike } from '../alerts/digest.js';
import { GURUS_LIST } from '../../../src/data/gurusList.js';
import { GURU_NAMES_KR } from '../../../src/lib/guruNames.js';
import { guruFamily } from '../../../src/lib/guruFamily.js';
import { buildStockIndex, consensusHoldings, periodQuarter, quarterLabelKr, rankDisputed } from '../../../src/lib/consensus.js';
import { buildDuo, duoPath } from '../../../src/lib/duo.js';
import { eulReul } from '../../../src/lib/krFormat.js';
import { NEWYEAR, dealThree, newYearCard, newYearPath, newYearPhase } from '../../../src/lib/newYear.js';
import { seasonPhase, timeLeft } from '../../../src/lib/predict.js';
import { buildSeason, daysBetween, moverNames, todayKst } from '../../../src/lib/season.js';
import { SITE_URL } from '../../../src/lib/site.js';
import { encodeTeam, signedPct, timeMachineRanking, wonKr } from '../../../src/lib/timeMachine.js';

export const THREADS_LIMIT = 500;
export const X_LIMIT = 280;
export const TOPIC = '미국주식';
export const MAX_AGE_DAYS = 8; // 이보다 오래된 공시는 새 소식이 아니다 (처음 켠 날 지난 공시가 쏟아지지 않게)
export const MAX_SINGLE = 3; // 한 번에 따로 올리는 거장 수
export const MIN_ROUNDUP = 3;
/** 따로 한 편씩 올리는 거장 (한국에서 많이 찾는 순서). 나머지는 묶어서 한 편 */
export const PRIORITY = ['warren-buffett', 'nps', 'michael-burry', 'cathie-wood', 'stanley-druckenmiller', 'bill-ackman', 'ray-dalio', 'situational-awareness', 'kic', 'george-soros', 'david-tepper', 'li-lu', 'howard-marks'];

const META = new Map(GURUS_LIST.map((g) => [g.id, g]));
const nameOf = (g) => GURU_NAMES_KR[g.id] || g.name_kr || META.get(g.id)?.nameKr || g.name_en || g.id;
const NOTE = '투자 권유 아님';
const INK = '#18181B';
const ROSE = '#E11D48';

/** X 글자 수: 한글·한자·가나 등은 2, 나머지는 1 */
export const xLength = (s) => [...String(s)].reduce((n, ch) => n + (ch.codePointAt(0) <= 0x10ff ? 1 : 2), 0);

/** 줄 묶음에서 뒤쪽 '줄여도 되는 줄'부터 빼 가며 한도에 맞춘다 */
export function fitLines(lines, limit, measure = (s) => [...s].length) {
  const keep = lines.filter((l) => l !== null && l !== undefined && l !== false).map((l) => (typeof l === 'string' ? { t: l, must: true } : l));
  const join = () => keep.map((l) => l.t).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  while (measure(join()) > limit) {
    const i = keep.map((l) => Boolean(l.must)).lastIndexOf(false);
    if (i < 0) break;
    keep.splice(i, 1);
  }
  const out = join();
  if (measure(out) <= limit) return out;
  let cut = [...out];
  while (cut.length && measure(`${cut.join('')}…`) > limit) cut = cut.slice(0, -1);
  return `${cut.join('')}…`;
}

export function socialLink(path, channel, campaign) {
  const u = new URL(path, SITE_URL);
  u.searchParams.set('utm_source', channel);
  u.searchParams.set('utm_medium', 'social');
  u.searchParams.set('utm_campaign', campaign);
  return u.toString();
}

const opt = (t) => (t ? { t, must: false } : null);
const more = (n) => (n > 0 ? ` 외 ${n}개` : '');
const short = (label) => label.replace(/\([A-Z.]+\)$/, '');
const facesOf = (ids) => ids.map((id) => ({ id, name: META.get(id)?.nameKr || id, frame: guruFamily({ mbtiType: META.get(id)?.mbtiType || 'FCVS' }).frame }));

function finish({ key, kind, guruIds = [], template = null, head, body, tail = [], path, campaign, card, alt }) {
  const link = socialLink(path, 'threads', campaign);
  return {
    key,
    kind,
    guruIds,
    template,
    link,
    text: fitLines([head, '', ...body, '', ...tail, link], THREADS_LIMIT),
    xText: fitLines([head, '', ...body, '', ...tail], X_LIMIT, xLength),
    card,
    alt: alt || [head, ...body.filter(Boolean).map((l) => (typeof l === 'string' ? l : l.t))].filter(Boolean).join(' ').slice(0, 900),
  };
}

// ── 공시 속보 ────────────────────────────────────────────────
/** 한 거장의 새 공시 한 편 */
export function composeFiling({ guru, holdings, siteUrl = SITE_URL }) {
  const { move } = buildGuruSection({ guruId: guru.id, gurus: [{ ...guru, name_kr: nameOf(guru) }], holdings, siteUrl });
  const quarter = quarterLabelKr(periodQuarter(guru.period_of_report));
  const mine = mergeCusipChanges(holdings.filter((h) => h.guru_id === guru.id));
  const top = mine.filter((h) => (h.position_type || 'STOCK') === 'STOCK' && Number(h.weight) > 0).sort((a, b) => Number(b.weight) - Number(a.weight))[0];
  const list = (xs, n, f) => (xs.length ? xs.map(f).join(', ') + more(n) : '');
  const buys = list(move.newBuys, move.newBuysMore, (x) => `${short(x.label)} ${pct(x.weight)}`);
  const adds = list(move.added, move.addedMore, (x) => `${short(x.label)} +${Math.round(x.sharesPct)}%`);
  const sold = list(move.soldOut, move.soldOutMore, (x) => short(x.label));
  const quiet = !buys && !adds && !sold;
  const topLine = top ? `가장 크게 담은 종목: ${short(stockLabel(top))} ${pct(Number(top.weight))}` : '';
  // 수백 종목을 나눠 담는 곳(국민연금 등)은 하나하나가 작다 → 몇 개를 사고팔았는지로 말한다
  const stocks = mine.filter((h) => (h.position_type || 'STOCK') === 'STOCK' && !isFundLike(h));
  const count = (code) => stocks.filter((h) => h.change_code === code).length;
  const [nNew, nSold, nAdd, nCut] = ['NEW', 'SOLD', 'ADD', 'REDUCE'].map(count);
  const counts = [nNew && `새로 산 종목 ${nNew}개`, nAdd && `더 산 종목 ${nAdd}개`, nCut && `줄인 종목 ${nCut}개`, nSold && `전부 판 종목 ${nSold}개`].filter(Boolean);
  const quietLine = counts.length ? counts.join(', ') : '이번 분기에는 사고판 종목이 없었어요.';
  return finish({
    key: `filing:${guru.period_of_report}:${guru.id}`,
    kind: 'filing',
    guruIds: [guru.id],
    head: `${nameOf(guru)}의 ${quarter} 매매가 공개됐어요`,
    body: [
      buys ? `새로 산 종목(비중): ${buys}` : null,
      sold ? opt(`전부 판 종목: ${sold}`) : null,
      adds ? opt(`주식 수를 늘린 종목: ${adds}`) : null,
      !quiet && nCut ? opt(`일부 줄인 종목: ${nCut}개`) : null,
      quiet ? quietLine : null,
      quiet ? topLine : opt(topLine),
    ],
    tail: [opt(`SEC 13F 공시 기준 · ${NOTE}`)],
    path: `/guru/${guru.id}`,
    campaign: 'filing',
    card: {
      accent: INK,
      kicker: 'NEW 13F',
      code: periodQuarter(guru.period_of_report).replace('-', ' '),
      faces: facesOf([guru.id]),
      title: `${nameOf(guru)}의\n${quarter.replace(/^\d+년 /, '')} 매매`,
      sub: `${quarter} 말 기준`,
      rows: [
        ...move.newBuys.map((x) => ({ tag: '신규', label: short(x.label), value: pct(x.weight) })),
        ...move.added.map((x) => ({ tag: '추가', label: short(x.label), value: `+${Math.round(x.sharesPct)}%` })),
        ...move.soldOut.map((x) => ({ tag: '매도', label: short(x.label), value: '전부 팔았어요' })),
        ...(!quiet && nCut ? [{ tag: '축소', label: '일부 줄인 종목', value: `${nCut}개` }] : []),
        ...(quiet ? [nNew && { tag: '신규', label: '새로 산 종목', value: `${nNew}개` }, nAdd && { tag: '추가', label: '더 산 종목', value: `${nAdd}개` }, nCut && { tag: '축소', label: '줄인 종목', value: `${nCut}개` }, nSold && { tag: '매도', label: '전부 판 종목', value: `${nSold}개` }].filter(Boolean) : []),
        ...(quiet && top ? [{ tag: '보유', label: `1위 ${short(stockLabel(top))}`, value: pct(Number(top.weight)) }] : []),
      ].slice(0, 7),
      foot: quiet ? 'SEC 13F 공시 기준' : '신규는 비중, 추가는 늘린 주식 수예요',
    },
  });
}

/** 나머지 기관을 묶은 한 편 */
export function composeRoundup({ gurus, holdings, today }) {
  const period = gurus.map((g) => g.period_of_report).sort().pop();
  const quarter = quarterLabelKr(periodQuarter(period));
  const ids = new Set(gurus.map((g) => g.id));
  const rows = mergeCusipChanges(holdings.filter((h) => ids.has(h.guru_id))).filter((h) => (h.position_type || 'STOCK') === 'STOCK' && !isFundLike(h));
  const best = gurus
    .map((g) => {
      const top = rows.filter((h) => h.guru_id === g.id && h.change_code === 'NEW' && Number(h.weight) > 0).sort((a, b) => Number(b.weight) - Number(a.weight))[0];
      return { g, top, w: top ? Number(top.weight) : 0 };
    })
    .sort((a, b) => b.w - a.w);
  const shown = best.filter((x) => x.w >= 0.5).slice(0, 5);
  return finish({
    key: `roundup:${period}:${today}`,
    kind: 'roundup',
    guruIds: gurus.map((g) => g.id),
    head: `${quarter} 13F, 새로 올라온 ${gurus.length}곳`,
    body: shown.length ? ['가장 크게 새로 산 종목이에요 (비중)', ...shown.map((x, i) => (i < 2 ? `${nameOf(x.g)}: ${short(stockLabel(x.top))} ${pct(x.w)}` : opt(`${nameOf(x.g)}: ${short(stockLabel(x.top))} ${pct(x.w)}`)))] : [`${best.slice(0, 4).map((x) => nameOf(x.g)).join(', ')}${best.length > 4 ? ' 등' : ''}의 공시가 나왔어요.`],
    tail: [opt(`SEC 13F 공시 기준 · ${NOTE}`)],
    path: '/feed',
    campaign: 'filing',
    card: {
      accent: INK,
      kicker: 'NEW 13F',
      code: periodQuarter(period).replace('-', ' '),
      faces: facesOf((shown.length ? shown : best).slice(0, 3).map((x) => x.g.id)),
      title: `새 공시 ${gurus.length}곳,\n가장 크게 새로 산 종목`,
      sub: `${quarter} 말 기준`,
      rows: shown.map((x) => ({ label: nameOf(x.g), value: `${short(stockLabel(x.top))} ${pct(x.w)}` })),
      foot: '숫자는 포트폴리오 비중이에요',
    },
  });
}

/** 이번 실행에서 올릴 공시 글. posted: 그 채널에 이미 올린 기록 [{ guru_ids }] */
export function planFilings({ gurus, holdings, posted = [], today }) {
  const period = gurus.map((g) => g.period_of_report).filter(Boolean).sort().pop();
  if (!period) return [];
  const done = new Set(posted.filter((p) => String(p.post_key).includes(`:${period}:`)).flatMap((p) => p.guru_ids || []));
  const age = (g) => (g.filing_date ? daysBetween(g.filing_date, today) : Infinity);
  const fresh = gurus.filter((g) => g.period_of_report === period && age(g) >= 0 && age(g) <= MAX_AGE_DAYS && !done.has(g.id));
  const rank = (g) => PRIORITY.indexOf(g.id);
  const out = fresh.filter((g) => rank(g) >= 0).sort((a, b) => rank(a) - rank(b)).slice(0, MAX_SINGLE).map((guru) => composeFiling({ guru, holdings }));
  const rest = fresh.filter((g) => rank(g) < 0);
  // 한두 곳뿐이면 더 모일 때까지 기다리되, 새 소식일 때를 놓치지 않는다
  if (rest.length >= MIN_ROUNDUP) out.push(composeRoundup({ gurus: rest, holdings, today }));
  else if (rest.some((g) => age(g) >= MAX_AGE_DAYS - 2)) out.push(...rest.map((guru) => composeFiling({ guru, holdings })));
  return out;
}

// ── 공시가 없는 주의 글 (화·금) ─────────────────────────────────
const SEED = 10_000_000;
const toMan = (v) => Math.round((SEED * v) / 100 / 10000) * 10000; // 만 원 단위로 먼저 맞춰, 뺀 값이 화면의 두 숫자와 어긋나지 않게
const grown = (v) => wonKr(toMan(v));
const lastOf = (a) => a[a.length - 1];
export const DUO_PICKS = [['FCVS', 'FTGS'], ['FCGS', 'MCGS'], ['MTGA', 'FCVS'], ['MCVA', 'FTGS'], ['MCVS', 'FCVS'], ['MCGA', 'FTVA'], ['FTGA', 'MCVS'], ['MTGS', 'FCGA']];

const TEMPLATES = {
  tmLag({ data, tm, variant }) {
    if (!tm) return null;
    const list = Object.entries(tm.gurus)
      .map(([id, g]) => ({ id, filed: lastOf(g.filed), instant: lastOf(g.instant), name: data.gurusById[id]?.nameKr }))
      .filter((x) => x.name && x.instant - x.filed >= 3)
      .sort((a, b) => b.instant - b.filed - (a.instant - a.filed));
    if (!list.length) return null;
    const x = list[variant % list.length];
    return {
      guruIds: [x.id],
      head: `${eulReul(x.name)} 1년 동안 그대로 따라 샀다면?`,
      body: [
        `공시 보고 산 사람: 1,000만 원 → ${grown(x.filed)}`,
        `분기 말에 바로 샀다면: ${grown(x.instant)}`,
        '',
        `45일 늦은 공시의 값이 ${wonKr(toMan(x.instant) - toMan(x.filed))}이에요.`,
      ],
      tail: [opt(`달러 기준, 세금·환율 제외 · ${NOTE}`)],
      path: `/timemachine?team=${encodeTeam([{ id: x.id, units: 1 }])}`,
      card: {
        accent: ROSE,
        kicker: 'TIME MACHINE',
        code: '1 YEAR',
        faces: facesOf([x.id]),
        title: `${x.name},\n1년 전부터 따라 샀다면?`,
        sub: '1,000만 원을 넣었을 때',
        versus: [
          { label: '공시 보고 샀다면', value: grown(x.filed), main: true },
          { label: '분기 말에 샀다면', value: grown(x.instant) },
        ],
        rows: [{ label: '45일 늦은 공시의 값', value: wonKr(toMan(x.instant) - toMan(x.filed)) }, { label: '같은 기간 S&P500', value: grown(lastOf(tm.spy)) }],
        foot: '달러 기준, 세금·환율 제외',
      },
    };
  },
  predict({ season, now, variant }) {
    if (!season || seasonPhase(season, now) !== 'open') return null;
    const days = timeLeft(season.closesAt, now).days;
    const q = season.questions[variant % season.questions.length];
    const ids = q.guruId ? [q.guruId] : ['warren-buffett', 'nps', 'cathie-wood'];
    return {
      guruIds: [],
      head: q.title,
      body: [opt(q.hint), '', `보기: ${q.choices.map((c) => c.label).join(' / ')}`],
      tail: [`공시가 나오면 자동으로 채점해요. 마감까지 ${days}일.`],
      path: '/predict',
      card: {
        accent: ROSE,
        kicker: '13F PREDICT',
        code: `D-${days}`,
        faces: facesOf(ids),
        title: q.title,
        sub: '공시 전에 맞혀 보세요',
        rows: q.choices.map((c, i) => ({ tag: 'ABCD'[i], label: c.label, value: '' })),
        foot: '무료, 가입 없음, 공시가 나오면 자동 채점',
      },
    };
  },
  topBuys({ data, now }) {
    const s = buildSeason(data, { now });
    const top = (s?.topBuys || []).filter((x) => x.buyCount >= 3).slice(0, 5);
    if (top.length < 3) return null;
    // 알파벳 A·C 가 함께 들면 이름을 줄이지 않는다 (줄이면 '알파벳'이 두 번 나온다)
    const full = (x) => String(x.nameKr || x.companyName);
    const short = (x) => full(x).replace(/ [A-C]$/, '');
    const name = (x) => (top.filter((y) => short(y) === short(x)).length > 1 ? full(x) : short(x));
    return {
      guruIds: [],
      head: `${s.rankLabel}, 월가 거장들이 가장 많이 산 미국주식`,
      body: top.map((x, i) => (i < 3 ? `${i + 1}. ${name(x)} ${x.buyCount}곳` : opt(`${i + 1}. ${name(x)} ${x.buyCount}곳`))),
      tail: [opt(`새로 샀거나 주식 수를 늘린 거장 수 · ${NOTE}`)],
      path: '/season',
      card: {
        accent: INK,
        kicker: 'TOP BUYS',
        code: periodQuarter(s.rankPeriod).replace('-', ' '),
        title: '월가 거장들이\n가장 많이 산 미국주식',
        sub: `${s.rankLabel} 13F 기준`,
        rows: top.map((x, i) => ({ tag: String(i + 1), label: name(x), value: `${x.buyCount}곳` })),
        foot: '새로 샀거나 주식 수를 늘린 거장 수예요',
      },
    };
  },
  newYear({ today, variant, rand }) {
    if (newYearPhase(today) !== 'on') return null;
    const code = DUO_PICKS[variant % DUO_PICKS.length][0];
    const card = newYearCard(code, dealThree(code, rand)[0]);
    return {
      guruIds: [],
      head: `${NEWYEAR.year}년 내 투자 카드는 뭐가 나올까?`,
      body: [`${card.type.role.nameKr}형이 뽑은 "${card.mission.title}"`, `올해의 미션: ${card.mission.text}`, opt(`도와줄 거장: ${card.helper.role.nameKr}`)],
      tail: ['12문항이면 내 카드도 바로 나와요.'],
      path: newYearPath(),
      card: {
        accent: ROSE,
        kicker: `NEW YEAR ${NEWYEAR.year}`,
        code: '3 CARDS',
        faces: facesOf([card.helper.role.id]),
        title: '새해 투자 카드,\n나는 뭐가 나올까?',
        sub: `${card.type.role.nameKr}형이 뽑은 카드`,
        rows: [{ label: card.mission.title, value: '' }, { label: card.mission.text, value: '' }, { label: '도와줄 거장', value: card.helper.role.nameKr }],
        foot: '재미로 보는 새해 카드, 수익 예측 없음',
      },
    };
  },
  duo({ variant }) {
    const [a, b] = DUO_PICKS[variant % DUO_PICKS.length];
    const d = buildDuo(a, b);
    const [x, y] = [d.a.role.nameKr, d.b.role.nameKr];
    return {
      guruIds: [],
      head: `${x}형과 ${y}형이 같이 투자하면?`,
      body: [`투자 궁합 ${d.score}%. "${d.tier.title}"`, opt(`잘 맞는 점: ${d.good[0].text}`), opt(`부딪히는 순간: ${d.bad[0].text}`)],
      tail: ['친구랑 나는 몇 %일까?'],
      path: duoPath(a, b),
      card: {
        accent: d.tier.color,
        kicker: 'INVESTOR DUO',
        code: `RANK ${d.tier.grade}`,
        faces: facesOf([d.a.role.id, d.b.role.id]),
        title: `${x}형 × ${y}형\n투자 궁합 ${d.score}%`,
        sub: d.tier.title,
        rows: [{ tag: '좋음', label: d.good[0].text, value: '' }, { tag: '주의', label: d.bad[0].text, value: '' }],
        foot: '재미로 보는 투자 성향 궁합',
      },
    };
  },
  tmRank({ data, tm }) {
    if (!tm) return null;
    const rank = timeMachineRanking(tm).filter((r) => data.gurusById[r.id]).slice(0, 5);
    if (rank.length < 3) return null;
    const spy = lastOf(tm.spy) - 100;
    return {
      guruIds: [],
      head: '1년 동안 13F를 그대로 따라 샀다면, 누가 1등?',
      body: [...rank.map((r, i) => (i < 3 ? `${i + 1}. ${data.gurusById[r.id].nameKr} ${signedPct(r.ret)}` : opt(`${i + 1}. ${data.gurusById[r.id].nameKr} ${signedPct(r.ret)}`))), '', `같은 기간 S&P500은 ${signedPct(spy)}`],
      tail: [opt(`공시 다음 거래일에 산 기준, 과거 수익률 · ${NOTE}`)],
      path: '/timemachine',
      card: {
        accent: ROSE,
        kicker: 'TIME MACHINE',
        code: '1 YEAR',
        faces: facesOf(rank.slice(0, 3).map((r) => r.id)),
        title: '1년 동안 따라 샀다면, 누가 1등?',
        sub: '공시 다음 거래일에 산 기준',
        rows: [...rank.map((r, i) => ({ tag: String(i + 1), label: data.gurusById[r.id].nameKr, value: signedPct(r.ret) })), { label: 'S&P500', value: signedPct(spy) }],
        foot: '달러 기준, 과거 수익률이에요',
      },
    };
  },
  divided({ data, variant }) {
    const main = consensusHoldings(data.holdings, data.gurusById).filter((h) => (h.positionType || 'STOCK') === 'STOCK');
    const list = rankDisputed(buildStockIndex(main, { gurusById: data.gurusById }), 6).filter((s) => s.buyCount >= 3 && s.sellCount >= 3);
    if (!list.length) return null;
    const s = list[variant % list.length];
    const name = String(s.nameKr || s.companyName).replace(/ [A-C]$/, '');
    const buy = moverNames(s, 'buy', data.gurusById).slice(0, 3);
    const sell = moverNames(s, 'sell', data.gurusById).slice(0, 3);
    return {
      guruIds: [],
      head: `${name}, 거장들도 의견이 갈렸어요`,
      body: [`산 거장 ${s.buyCount}곳: ${buy.join(', ')}${s.buyCount > 3 ? ' 등' : ''}`, `줄이거나 판 거장 ${s.sellCount}곳: ${sell.join(', ')}${s.sellCount > 3 ? ' 등' : ''}`],
      tail: [opt(`${quarterLabelKr(data.quarter)} 13F 기준 · ${NOTE}`)],
      path: `/stock/${s.ticker}`,
      card: {
        accent: INK,
        kicker: 'SPLIT DECISION',
        code: s.ticker,
        title: `${name},\n누구는 사고 누구는 팔았어요`,
        sub: `${quarterLabelKr(data.quarter)} 13F 기준`,
        versus: [
          { label: '산 거장', value: `${s.buyCount}곳`, main: true },
          { label: '줄이거나 판 거장', value: `${s.sellCount}곳` },
        ],
        rows: [{ tag: '매수', label: buy.join(', '), value: '' }, { tag: '매도', label: sell.join(', '), value: '' }],
        foot: '공시로 확인된 매매만 셌어요',
      },
    };
  },
};
export const WEEKLY_ORDER = ['tmLag', 'newYear', 'predict', 'topBuys', 'duo', 'tmRank', 'divided'];

/** 한 주에 두 번까지: 월~수 a, 목~일 b (같은 칸은 다시 실행해도 한 번만 올라간다) */
export function weeklyKey(today) {
  const d = new Date(`${today}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dow);
  return `weekly:${d.toISOString().slice(0, 10)}:${dow < 3 ? 'a' : 'b'}`;
}

/**
 * 공시가 없는 주에 올릴 글 한 편. 지금까지 올린 편수로 차례를 정하고, 지금 쓸 수 없는 틀은 건너뛴다.
 * @param history 그 채널에 올린 주간 글 [{ template }] (오래된 순)
 */
export function composeWeekly({ data, tm, season = null, history = [], now = new Date(), rand = Math.random }) {
  const today = todayKst(now);
  const last = history.length ? WEEKLY_ORDER.indexOf(history[history.length - 1].template) : -1;
  for (let k = 1; k <= WEEKLY_ORDER.length; k += 1) {
    const template = WEEKLY_ORDER[(last + k + WEEKLY_ORDER.length) % WEEKLY_ORDER.length];
    const variant = history.filter((h) => h.template === template).length;
    const p = TEMPLATES[template]({ data, tm, season, now, today, variant, rand });
    if (p) return finish({ ...p, key: weeklyKey(today), kind: 'weekly', template, campaign: 'weekly' });
  }
  return null;
}
