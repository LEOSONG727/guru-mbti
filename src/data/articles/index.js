// ─────────────────────────────────────────────────────────────
// v28 읽을거리 목록 (본문은 bodies.js — 글을 열 때만 받는다)
//   새 글: 여기에 한 줄, bodies.js 에 본문. 숫자는 docs/articles/<분기>.json 의 계산 결과와 맞춘다.
//   date 는 처음 올린 날. 내용을 고치면 updated: '날짜' 와 fixes: ['무엇을 고쳤나'] 를 더한다 (글 아래에 그대로 보인다)
//   gurus · stocks 는 그 거장·종목 화면에 이 글을 걸 때 쓴다
// ─────────────────────────────────────────────────────────────
export const READ_PATH = '/read';
export const articlePath = (slug) => `${READ_PATH}/${slug}`;

export const ARTICLES = [
  {
    slug: 'copy-13f-one-year',
    tag: '따라 사기',
    title: '거장 35곳을 1년 따라 샀다면: S&P 500을 이긴 곳은 11곳',
    desc: '버핏, 달리오, 국민연금 등 35곳의 13F 공시를 나올 때마다 그대로 따라 샀다면 1년 뒤 얼마가 됐을지 실제 공시와 주가로 계산했습니다.',
    date: '2026-12-26',
    gurus: ['warren-buffett', 'dell-foundation', 'paul-singer', 'carl-icahn'],
    stocks: [],
    more: [{ href: '/timemachine', label: '따라사기 타임머신에서 직접 골라 보기' }],
  },
  {
    slug: '13f-45-days-late',
    tag: '따라 사기',
    title: '13F는 45일 늦게 나온다, 그 45일의 값은 얼마였을까',
    desc: '분기 마지막 날 바로 따라 산 경우와 공시를 보고 산 경우를 35곳에서 비교했습니다. 자주 갈아타는 곳일수록 차이가 컸습니다.',
    date: '2026-12-26',
    gurus: ['ray-dalio', 'david-tepper', 'tom-gayner', 'dragoneer'],
    stocks: [],
    more: [{ href: '/season', label: '다음 공시 마감일 보기' }],
  },
  {
    slug: 'burry-put-options-notional',
    tag: '공시 읽기',
    title: '마이클 버리의 9억 달러 풋옵션, 실제로 쓴 돈은 100분의 1이었다',
    desc: '13F에 적힌 옵션 금액은 낸 돈이 아니라 기초자산의 가치입니다. 버리의 팔란티어 풋옵션 9억 1,200만 달러가 왜 920만 달러였는지 풀어 봅니다.',
    date: '2026-12-26',
    gurus: ['michael-burry'],
    stocks: ['PLTR'],
    more: [{ href: '/guru/michael-burry', label: '마이클 버리의 마지막 13F 보기' }],
  },
  {
    slug: 'national-pension-us-stocks',
    tag: '기관 분석',
    title: '"국민연금이 샀다"는 뉴스의 함정: 한 분기에 495종목을 늘렸다',
    desc: '국민연금은 한 분기에 보유 종목의 90%를 조금씩 늘리기도 합니다. 6개 분기 13F를 펼쳐 보고, 이런 뉴스를 읽을 때 무엇을 봐야 하는지 정리했습니다.',
    date: '2026-12-26',
    gurus: ['nps', 'kic'],
    stocks: ['IVV'],
    more: [{ href: '/korea-funds', label: '국민연금·KIC 미국주식 비교' }],
  },
  {
    slug: 'berkshire-after-buffett',
    tag: '기관 분석',
    title: '버핏이 물러난 뒤 첫 분기, 버크셔는 16종목을 모두 팔았다',
    desc: '2026년 1분기 버크셔 해서웨이의 보유 종목은 42개에서 29개로 줄었습니다. 무엇이 사라지고 무엇이 그대로 남았는지 6개 분기를 비교했습니다.',
    date: '2026-12-26',
    gurus: ['warren-buffett'],
    stocks: ['DAL', 'AXP', 'OXY'],
    more: [{ href: '/guru/warren-buffett/2026q1', label: '2026년 1분기 버크셔 포트폴리오 전체' }],
  },
  {
    slug: 'most-bought-stocks-after-filing',
    tag: '따라 사기',
    title: '거장들이 가장 많이 산 종목, 공시 뒤 석 달은 어땠나',
    desc: '분기마다 거장들이 가장 많이 산 10종목과 가장 많이 판 10종목의 그 뒤 수익률을 비교했습니다. 둘은 거의 다르지 않았습니다.',
    date: '2026-12-26',
    gurus: [],
    stocks: ['MSFT', 'AMZN', 'TSM'],
    more: [{ href: '/consensus', label: '이번 분기 거장 컨센서스' }, { href: '/quarters', label: '지난 분기 결산 모음' }],
  },
  {
    slug: 'how-long-new-buys-last',
    tag: '공시 읽기',
    title: '거장이 새로 산 종목, 열 개 중 넷은 다음 분기에 없다',
    desc: '거장 29곳의 신규 매수 1,147건이 몇 분기나 남아 있었는지 세어 봤습니다. 사람마다 차이가 아주 컸습니다.',
    date: '2026-12-26',
    gurus: ['stanley-druckenmiller', 'baillie-gifford', 'terry-smith', 'brad-gerstner'],
    stocks: [],
    more: [{ href: '/feed', label: '이번 분기 신규 매수 모아 보기' }],
  },
  {
    slug: 'concentrated-vs-diversified',
    tag: '투자 방식',
    title: '집중 투자가 정말 더 벌었을까: 상위 5종목 비중으로 나눠 보니',
    desc: '상위 5종목에 60% 넘게 담은 거장과 40%도 담지 않은 거장의 1년 결과를 비교했습니다. 집중이 키운 것은 수익이 아니라 차이의 폭이었습니다.',
    date: '2026-12-26',
    gurus: ['mohnish-pabrai', 'paul-singer', 'carl-icahn', 'ken-fisher'],
    stocks: [],
    more: [{ href: '/ranking', label: '거장별 집중도 순위' }, { href: '/mbti', label: '내 투자 성향 알아보기' }],
  },
  {
    slug: 'hedge-funds-you-should-not-copy',
    tag: '공시 읽기',
    title: '시타델 공시의 80%는 주식이 아니다: 따라 하면 안 되는 13F',
    desc: '시타델, 밀레니엄, 르네상스 같은 초대형 헤지펀드의 13F가 왜 "보유 종목 명단"으로 읽히면 안 되는지 신고 내용으로 설명합니다.',
    date: '2026-12-26',
    gurus: ['citadel', 'millennium', 'renaissance', 'point72', 'two-sigma'],
    stocks: [],
    more: [{ href: '/guide', label: '13F 공시 가이드' }],
  },
  {
    slug: 'spinoff-looks-like-new-buy',
    tag: '공시 읽기',
    title: "산 적 없는 '신규 매수': 분사한 회사가 만드는 착시",
    desc: '회사가 쪼개지면 주주는 새 주식을 받기만 해도 13F에 신규 보유로 나타납니다. 최근 분사 5건에서 신규로 잡힌 23건을 주식 수까지 맞춰 봤습니다.',
    date: '2026-12-26',
    gurus: ['nps', 'kic', 'ken-fisher', 'joel-greenblatt'],
    stocks: ['FDXF', 'HONA', 'SPCX', 'SOLS', 'Q'],
    more: [{ href: '/stock/FDXF', label: '페덱스 프레이트를 가진 거장' }],
  },
];

export const findArticle = (slug) => ARTICLES.find((a) => a.slug === slug) || null;
/** 거장·종목 화면에 붙일 글 */
export const articlesForGuru = (id) => ARTICLES.filter((a) => a.gurus.includes(id));
export const articlesForStock = (ticker) => ARTICLES.filter((a) => a.stocks.includes(ticker));
