// v20: 웰컴 메일 내용. 월요일 요약 메일(scripts/lib/alerts/digest.js)과 같은 아케이드 디자인.
// Edge Function 은 이 폴더만 배포되므로 다른 폴더를 import 하지 않는다 (주소가 사이트와 같은지는 테스트가 확인).
export const SITE_URL = 'https://13farcade.com';
export const SUBJECT = '[13F ARCADE] 알림 신청이 완료됐어요';
const PREHEADER = '새 13F 공시가 올라온 주의 월요일에, 거장들이 사고판 종목을 핵심만 모아 보내 드려요.';
const MAX_TICKERS_SHOWN = 5;
const TICKER_RE = /^[A-Z][A-Z0-9.-]{0,11}$/; // DB 제약과 같은 규칙. 메일에는 종목 기호만 들어간다

const C = {
  ink: '#18181B',
  cream: '#FBF8F1',
  paper: '#FFFFFF',
  rose: '#E11D48',
  yellow: '#FDE68A',
  roseSoft: '#FFE4E6',
  roseDeep: '#9F1239',
  green: '#15803D',
  greenSoft: '#DCFCE7',
  amberSoft: '#FEF3C7',
  amberDeep: '#92400E',
  muted: '#52525B',
};
const PIXEL = "'Silkscreen','Courier New',Courier,monospace";
const SANS = "-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR',sans-serif";

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** 다음 13F 공시가 몰리는 때 (분기 말 + 45일 = 2·5·8·11월 14~18일). 예: '2027년 2월 중순' */
export function nextFilingSeason(now) {
  const kst = new Date(now.getTime() + 9 * 3600000);
  const year = kst.getUTCFullYear();
  const month = kst.getUTCMonth() + 1;
  const day = kst.getUTCDate();
  const next = [2, 5, 8, 11].find((m) => m > month || (m === month && day <= 18));
  return next ? `${year}년 ${next}월 중순` : `${year + 1}년 2월 중순`;
}

const link = (href, text, style = '') => `<a href="${esc(href)}" style="color:${C.ink};text-decoration:underline;${style}">${esc(text)}</a>`;

const IMG = `${SITE_URL}/mail`;
/** 이름은 항상 그림 옆에 글자로 있다 → 그림이 꺼진 메일 앱에서 이름이 두 번 나오지 않게 alt 는 비운다 */
const guruImg = (id, size) =>
  `<img src="${esc(`${IMG}/guru/${id}.jpg`)}" width="${size}" alt="" style="display:block;width:100%;max-width:${size}px;height:auto;border:0;margin:0 auto">`;

const sectionHead = (label, title, note = '') =>
  `<tr><td style="padding:32px 20px 14px" align="center">
  <div style="font-family:${PIXEL};font-size:12px;font-weight:700;letter-spacing:2px;color:${C.rose}">${esc(label)}</div>
  <div style="font-family:${SANS};font-size:20px;line-height:1.35;font-weight:900;color:${C.ink};margin-top:4px;word-break:keep-all">${esc(title)}</div>${
    note ? `\n  <div style="font-family:${SANS};font-size:14px;line-height:1.55;color:${C.muted};margin-top:4px;word-break:keep-all">${esc(note)}</div>` : ''
  }
</td></tr>`;

const button = (href, text, bg, fg) =>
  `<a href="${esc(href)}" style="display:inline-block;background:${bg};border:3px solid ${C.ink};box-shadow:4px 4px 0 ${C.ink};color:${fg};font-family:${SANS};font-size:16px;font-weight:800;line-height:1.2;padding:13px 22px;text-decoration:none">${esc(text)}</a>`;

// 모두 최신 분기까지 13F 를 낸 곳만 고른다 (오래전에 멈춘 구루를 '지금 보유'로 소개하지 않기 위해)
export const FEATURED_GURUS = [
  { id: 'warren-buffett', name: '워런 버핏' },
  { id: 'cathie-wood', name: '캐시 우드' },
  { id: 'nps', name: '국민연금' },
  { id: 'ken-fisher', name: '켄 피셔' },
  { id: 'stanley-druckenmiller', name: '드러켄밀러' },
  { id: 'ray-dalio', name: '레이 달리오' },
];
const FEATURED_SPARE = { id: 'joel-greenblatt', name: '그린블라트' };
const guruUrl = (id) => `${SITE_URL}/guru/${encodeURIComponent(id)}`;

const guruCell = (g) =>
  `<td width="33%" valign="top" align="center" style="padding:0 5px 14px"><a href="${esc(guruUrl(g.id))}" style="display:block;border:3px solid ${C.ink};background:${C.paper};box-shadow:3px 3px 0 ${C.ink};text-decoration:none;color:${C.ink}">${guruImg(g.id, 170)}<span style="display:block;border-top:3px solid ${C.ink};padding:7px 2px;font-family:${SANS};font-size:13px;line-height:1.2;font-weight:800;color:${C.ink}">${esc(g.name)}</span></a></td>`;

/** 신청할 때 고른 관심 종목. 실제 요약 메일이 하는 일만 적는다 */
function watchPart(tickers) {
  const list = (Array.isArray(tickers) ? tickers : []).filter((t) => typeof t === 'string' && TICKER_RE.test(t));
  if (list.length) {
    const shown = list.slice(0, MAX_TICKERS_SHOWN);
    return {
      title: '내 관심 종목',
      items: shown.map((t) => ({ label: t, url: `${SITE_URL}/stock/${encodeURIComponent(t)}` })),
      more: list.length - shown.length,
      note: '새로 공시한 기관이 이 종목을 사고팔았는지 메일 맨 위에 따로 정리해 드려요.',
    };
  }
  return null;
}

/** @returns {{ subject: string, html: string, text: string, headers: Record<string, string> }} */
export function buildWelcomeEmail({ unsubscribeToken, tickers = [], guruId = null, guruName = null, now = new Date() }) {
  const unsubscribeUrl = `${SITE_URL}/unsubscribe?t=${encodeURIComponent(unsubscribeToken)}`;
  const season = nextFilingSeason(now);
  const [seasonYear, seasonMonth] = season.split(/년 /);
  const watch = watchPart(tickers);
  const picked = guruId && guruName ? { id: guruId, name: guruName } : null;
  const gurus = [...FEATURED_GURUS.filter((g) => g.id !== picked?.id), FEATURED_SPARE].slice(0, 6);

  const intro = '월가 거장과 기관 40여 곳이 사고판 종목, 핵심만 골라 보내 드릴게요.';
  const quiet = `새 공시가 없는 주에는 메일을 보내지 않아요. 13F는 분기마다 한 번 나와서, ${season} 전까지는 메일이 뜸할 수 있어요.`;
  const hud = [
    ['WHEN', '월요일', '새 공시 있는 주'],
    ['PLAYERS', '40여 곳', '거장·기관'],
    ['NEXT STAGE', seasonMonth, `${seasonYear}년 공시철`],
  ];
  const moves = [
    ['NEW', C.greenSoft, C.green, '새로 산 종목', '여러 곳이 함께 샀거나 크게 담은 종목부터'],
    ['SOLD', C.roseSoft, C.roseDeep, '모두 판 종목', '지난 분기에 들고 있다가 다 판 종목'],
    ['ADD', C.amberSoft, C.amberDeep, '더 산 종목', '원래 있던 종목을 크게 늘린 경우'],
  ];
  const why = '13F ARCADE에서 13F 공시 알림을 신청하셔서 한 번만 보내는 안내 메일이에요. 투자 권유가 아니며, 13F는 분기 말 기준의 과거 자료예요.';
  const notMe = '신청한 적이 없거나 더 받지 않으려면';

  const text = [
    '알림 신청이 완료됐어요. 반가워요!',
    intro,
    '',
    '■ 언제 오나요',
    '- 새 공시가 올라온 주의 월요일에 보내요.',
    `- ${quiet}`,
    '',
    ...(watch ? [`■ ${watch.title}`, ...watch.items.map((x) => `- ${x.label} ${x.url}`), ...(watch.more ? [`- 외 ${watch.more}개`] : []), watch.note, ''] : []),
    '■ 메일에서 볼 수 있는 것',
    ...moves.map(([k, , , t, n]) => `- ${k} ${t}: ${n}`),
    '',
    '■ 첫 메일을 기다리는 동안 구루 만나 보기',
    ...[...(picked ? [picked] : []), ...gurus].map((g) => `- ${g.name}: ${guruUrl(g.id)}`),
    `- 나와 닮은 거장 찾기(투자 MBTI): ${SITE_URL}/mbti`,
    `- 거장들이 함께 산 종목: ${SITE_URL}/consensus`,
    '',
    why,
    `${notMe} 수신 거부 페이지에서 버튼을 눌러 주세요. 이메일 주소를 바로 삭제해요: ${unsubscribeUrl}`,
  ].join('\n');

  const hudCell = ([label, value, sub]) =>
    `<td width="33%" align="center" valign="top" style="padding:12px 4px;border:3px solid ${C.ink};background:${C.paper}" bgcolor="${C.paper}">
  <div style="font-family:${PIXEL};font-size:10px;letter-spacing:1px;color:${C.rose}">${esc(label)}</div>
  <div style="font-family:${SANS};font-size:17px;line-height:1.4;font-weight:900;color:${C.ink}">${esc(value)}</div>
  <div style="font-family:${SANS};font-size:11px;line-height:1.4;color:${C.muted}">${esc(sub)}</div></td>`;

  const watchHtml = watch
    ? `<tr><td style="padding:16px 20px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:3px solid ${C.ink};background:${C.yellow}" bgcolor="${C.yellow}"><tr><td align="center" style="padding:14px;font-family:${SANS};color:${C.ink}">
  <div style="font-size:15px;font-weight:900;margin-bottom:8px">${esc(watch.title)}</div>
  ${watch.items
    .map((x) => `<a href="${esc(x.url)}" style="display:inline-block;margin:0 3px 6px;padding:4px 10px;background:${C.paper};border:2px solid ${C.ink};color:${C.ink};font-size:15px;font-weight:800;text-decoration:none">${esc(x.label)}</a>`)
    .join('')}${watch.more ? `<span style="font-size:13px">외 ${watch.more}개</span>` : ''}
  <div style="font-size:13px;line-height:1.55;margin-top:4px;word-break:keep-all">${esc(watch.note)}</div>
</td></tr></table></td></tr>`
    : '';

  const pickedHtml = picked
    ? `<tr><td style="padding:0 20px 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:3px solid ${C.ink};background:${C.yellow};box-shadow:4px 4px 0 ${C.ink}" bgcolor="${C.yellow}"><tr>
  <td width="38%" style="border-right:3px solid ${C.ink}"><a href="${esc(guruUrl(picked.id))}" style="display:block;text-decoration:none">${guruImg(picked.id, 220)}</a></td>
  <td style="padding:12px 14px;font-family:${SANS};color:${C.ink}">
    <div style="font-family:${PIXEL};font-size:11px;font-weight:700;letter-spacing:1px;color:${C.rose}">1P SELECTED</div>
    <div style="font-size:19px;line-height:1.3;font-weight:900;margin:4px 0 2px">${esc(picked.name)}</div>
    <div style="font-size:13px;line-height:1.5;word-break:keep-all">신청할 때 보던 구루예요.</div>
    <div style="margin-top:8px">${link(guruUrl(picked.id), '포트폴리오 보기', 'font-size:14px;font-weight:800')}</div>
  </td></tr></table></td></tr>`
    : '';

  const moveRow = ([k, bg, fg, t, n], i) => {
    const line = i ? `;border-top:2px dashed ${C.ink}` : '';
    return `<tr><td width="70" align="center" style="padding:12px 0 12px 12px${line}"><span style="display:block;font-family:${PIXEL};font-size:13px;font-weight:700;line-height:1;letter-spacing:1px;padding:8px 0;background:${bg};color:${fg};border:2px solid ${C.ink}">${k}</span></td>
<td style="padding:11px 12px;font-family:${SANS};font-size:15px;line-height:1.4;font-weight:800;color:${C.ink}${line}">${esc(t)}<div style="font-size:13px;line-height:1.5;font-weight:400;color:${C.muted};word-break:keep-all">${esc(n)}</div></td></tr>`;
  };

  const html = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only">
<title>${esc(SUBJECT)}</title>
<link href="https://fonts.googleapis.com/css2?family=Silkscreen:wght@400;700&amp;display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:${C.cream};word-break:keep-all" bgcolor="${C.cream}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.cream}">${esc(PREHEADER)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.cream}" style="background:${C.cream}"><tr><td align="center" style="padding:16px 8px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;border:3px solid ${C.ink};background:${C.cream}" bgcolor="${C.cream}">
<tr><td style="padding:12px 20px;background:${C.ink}" bgcolor="${C.ink}">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td style="font-family:${PIXEL};font-size:20px;font-weight:700;letter-spacing:2px;color:${C.yellow}">13F ARCADE</td>
    <td align="right" style="font-family:${PIXEL};font-size:11px;letter-spacing:1px;color:#FB7185">READY!</td>
  </tr></table>
</td></tr>
<tr><td style="background:${C.ink}" bgcolor="${C.ink}" align="center"><a href="${esc(SITE_URL)}/gurus" style="display:block;text-decoration:none;color:${C.yellow}"><img src="${esc(IMG)}/welcome-hero.jpg" width="594" alt="NEW PLAYER JOINED! 구루 캐릭터 선택 화면" style="display:block;width:100%;max-width:594px;height:auto;border:0;font-family:${SANS};font-size:15px;font-weight:700;line-height:2.4;text-align:center;color:${C.yellow}"></a></td></tr>
<tr><td align="center" style="padding:26px 20px 18px">
  <div style="font-family:${SANS};font-size:26px;line-height:1.3;font-weight:900;color:${C.ink}">반가워요!<br>알림 신청이 완료됐어요</div>
  <div style="font-family:${SANS};font-size:15px;line-height:1.6;color:#3F3F46;margin-top:10px;word-break:keep-all">${esc(intro)}</div>
</td></tr>
<tr><td style="padding:0 20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse"><tr>${hud.map(hudCell).join('')}</tr></table>
  <div style="font-family:${SANS};font-size:13px;line-height:1.6;color:${C.muted};margin-top:10px;text-align:center;word-break:keep-all">${esc(quiet)}</div></td></tr>
${watchHtml}
${sectionHead('SELECT YOUR GURU', '첫 메일이 오기 전에 만나 보세요', '캐릭터를 누르면 포트폴리오가 열려요.')}
${pickedHtml}
<tr><td style="padding:0 15px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="table-layout:fixed"><tr>${gurus.slice(0, 3).map(guruCell).join('')}</tr><tr>${gurus.slice(3).map(guruCell).join('')}</tr></table></td></tr>
${sectionHead('HOW TO PLAY', '메일은 이렇게 읽으면 돼요')}
<tr><td style="padding:0 20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:3px solid ${C.ink};background:${C.paper}" bgcolor="${C.paper}">${moves.map(moveRow).join('')}</table></td></tr>
<tr><td style="padding:32px 0 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.yellow};border-top:3px solid ${C.ink};border-bottom:3px solid ${C.ink}" bgcolor="${C.yellow}"><tr>
  <td align="center" style="padding:24px 20px 28px">
    <div style="font-family:${PIXEL};font-size:12px;font-weight:700;letter-spacing:2px;color:${C.roseDeep}">BONUS STAGE</div>
    <div style="font-family:${SANS};font-size:20px;line-height:1.35;font-weight:900;color:${C.ink};margin:4px 0 16px">나는 어떤 거장과 닮았을까요?</div>
    ${button(`${SITE_URL}/mbti`, '투자 MBTI 해 보기', C.rose, C.paper)}
    <div style="margin-top:18px">${link(`${SITE_URL}/consensus`, '거장들이 함께 산 종목 보기', 'font-family:' + SANS + ';font-size:14px;font-weight:700')}</div>
  </td></tr></table></td></tr>
<tr><td style="padding:18px 20px 20px">
  <div style="font-family:${SANS};font-size:12px;line-height:1.65;color:${C.muted};word-break:keep-all">
    ${esc(why)}<br>
    ${esc(notMe)} ${link(unsubscribeUrl, '수신 거부', `color:${C.muted}`)} 페이지에서 버튼을 눌러 주세요. 이메일 주소를 바로 삭제해요.
  </div>
</td></tr>
</table>
</td></tr></table>
</body></html>`;

  return { subject: SUBJECT, html, text, headers: { 'List-Unsubscribe': `<${unsubscribeUrl}>` } };
}
