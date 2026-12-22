// v20: 웰컴 메일 내용. 월요일 요약 메일(scripts/lib/alerts/digest.js)과 같은 아케이드 디자인.
// Edge Function 은 이 폴더만 배포되므로 다른 폴더를 import 하지 않는다 (주소가 사이트와 같은지는 테스트가 확인).
export const SITE_URL = 'https://13farcade.com';
export const SUBJECT = '[13F ARCADE] 알림 신청이 완료됐어요';
const PREHEADER = '새 13F 공시가 올라온 주의 월요일에, 거장들이 사고판 종목을 핵심만 모아 보내 드려요.';
const MAX_TICKERS_SHOWN = 5;

const C = {
  ink: '#18181B',
  cream: '#FBF8F1',
  paper: '#FFFFFF',
  rose: '#E11D48',
  yellow: '#FDE68A',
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

const stageHead = (stage, title) =>
  `<tr><td style="padding:24px 20px 10px">
  <div style="font-family:${PIXEL};font-size:12px;font-weight:700;letter-spacing:2px;color:${C.rose}">${esc(stage)}</div>
  <div style="font-family:${SANS};font-size:18px;font-weight:800;color:${C.ink};margin-top:4px">${esc(title)}</div>
</td></tr>`;

const row = (i, mark, titleHtml, note) => {
  const line = i ? `;border-top:2px dashed ${C.ink}` : '';
  return `<tr><td width="40" valign="top" style="padding:12px 0 12px 12px${line}"><div style="width:28px;height:28px;line-height:28px;text-align:center;background:${i === 0 ? C.yellow : C.cream};border:2px solid ${C.ink};font-family:${PIXEL};font-size:14px;font-weight:700;color:${C.ink}">${mark}</div></td>
<td style="padding:12px;font-family:${SANS};font-size:15px;line-height:1.45;color:${C.ink}${line}">${titleHtml}
  <div style="font-size:13px;line-height:1.55;color:${C.muted};margin-top:3px">${esc(note)}</div></td></tr>`;
};

const box = (rows) =>
  `<tr><td style="padding:0 20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:3px solid ${C.ink};background:${C.paper}" bgcolor="${C.paper}">${rows.join('')}</table></td></tr>`;

/** 신청할 때 고른 것(관심 종목·구루 화면). 실제 요약 메일이 하는 일만 적는다 */
function personalPart({ tickers, guruId, guruName }) {
  const list = (Array.isArray(tickers) ? tickers : []).filter((t) => typeof t === 'string' && t);
  if (list.length) {
    const shown = list.slice(0, MAX_TICKERS_SHOWN);
    return {
      stage: 'MY WATCHLIST',
      title: '내 관심 종목',
      items: shown.map((t) => ({ label: t, url: `${SITE_URL}/stock/${encodeURIComponent(t)}` })),
      more: list.length - shown.length,
      note: '새로 공시한 기관이 이 종목을 사고팔았는지 메일 맨 위에 따로 정리해 드려요.',
    };
  }
  if (guruId && guruName) {
    return {
      stage: 'MY GURU',
      title: '보고 있던 구루',
      items: [{ label: guruName, url: `${SITE_URL}/guru/${encodeURIComponent(guruId)}` }],
      more: 0,
      note: '이름을 누르면 지금 공개된 보유 종목과 최근 매매를 볼 수 있어요.',
    };
  }
  return null;
}

/** @returns {{ subject: string, html: string, text: string, headers: Record<string, string> }} */
export function buildWelcomeEmail({ unsubscribeToken, tickers = [], guruId = null, guruName = null, now = new Date() }) {
  const unsubscribeUrl = `${SITE_URL}/unsubscribe?t=${encodeURIComponent(unsubscribeToken)}`;
  const season = nextFilingSeason(now);
  const mine = personalPart({ tickers, guruId, guruName });

  const intro = '월가 거장과 기관 40여 곳이 무엇을 사고팔았는지, 핵심만 골라 메일로 보내 드릴게요.';
  const how = [
    ['새 공시가 올라온 주의 월요일', '새 공시가 없는 주에는 메일을 보내지 않아요.'],
    ['여러 곳이 함께 새로 산 종목부터', '비중을 크게 실은 신규 매수와 기관별 핵심 매매도 담아요.'],
    [`다음 공시철은 ${season}`, '13F는 분기마다 한 번 나와서, 그 전까지는 메일이 뜸할 수 있어요.'],
  ];
  const warmUp = [
    ['거장들이 함께 산 종목 보기', `${SITE_URL}/consensus`, '이번 분기에 거장들이 많이 사고판 종목이에요.'],
    ['최신 매매 피드 보기', `${SITE_URL}/feed`, '기관별 매수와 매도를 한 줄씩 볼 수 있어요.'],
    ['투자 MBTI 해 보기', `${SITE_URL}/mbti`, '나와 투자 성향이 닮은 거장을 찾아 드려요.'],
  ];
  const why = '13F ARCADE에서 13F 공시 알림을 신청하셔서 한 번만 보내는 안내 메일이에요. 투자 권유가 아니며, 13F는 분기 말 기준의 과거 자료예요.';
  const notMe = '신청한 적이 없거나 더 받지 않으려면';

  const text = [
    '알림 신청이 완료됐어요. 반가워요!',
    intro,
    '',
    ...(mine
      ? [`■ ${mine.title}`, ...mine.items.map((x) => `- ${x.label} ${x.url}`), ...(mine.more ? [`- 외 ${mine.more}개`] : []), mine.note, '']
      : []),
    '■ 이렇게 보내 드려요',
    ...how.map(([t, n]) => `- ${t}: ${n}`),
    '',
    '■ 첫 메일을 기다리는 동안',
    ...warmUp.map(([t, u]) => `- ${t}: ${u}`),
    '',
    why,
    `${notMe} 수신 거부 페이지에서 버튼을 눌러 주세요. 이메일 주소를 바로 삭제해요: ${unsubscribeUrl}`,
  ].join('\n');

  const mineHtml = mine
    ? `${stageHead(mine.stage, mine.title)}
${box([
  `<tr><td style="padding:12px;font-family:${SANS};font-size:15px;line-height:1.7;color:${C.ink}">${mine.items
    .map(
      (x) =>
        `<a href="${esc(x.url)}" style="display:inline-block;margin:0 4px 4px 0;padding:2px 8px;background:${C.yellow};border:2px solid ${C.ink};color:${C.ink};font-weight:800;text-decoration:none">${esc(x.label)}</a>`,
    )
    .join('')}${mine.more ? `<span style="font-size:13px;color:${C.muted}">외 ${mine.more}개</span>` : ''}
  <div style="font-size:13px;line-height:1.55;color:${C.muted};margin-top:3px">${esc(mine.note)}</div></td></tr>`,
])}`
    : '';

  const html = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only">
<title>${esc(SUBJECT)}</title>
<link href="https://fonts.googleapis.com/css2?family=Silkscreen:wght@400;700&amp;display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:${C.cream};word-break:keep-all" bgcolor="${C.cream}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.cream}">${esc(PREHEADER)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.cream}" style="background:${C.cream}"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;border:3px solid ${C.ink};background:${C.cream}" bgcolor="${C.cream}">
<tr><td style="padding:14px 20px;background:${C.ink}" bgcolor="${C.ink}">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td style="font-family:${PIXEL};font-size:22px;font-weight:700;letter-spacing:2px;color:${C.yellow}">13F ARCADE</td>
    <td align="right" style="font-family:${PIXEL};font-size:11px;letter-spacing:1px;color:${C.paper}">PLAYER 1<br><span style="color:#FB7185">READY!</span></td>
  </tr></table>
</td></tr>
<tr><td style="padding:24px 20px 4px">
  <div style="font-family:${PIXEL};font-size:12px;font-weight:700;letter-spacing:2px;color:${C.rose}">WELCOME · NEW PLAYER</div>
  <div style="font-family:${SANS};font-size:24px;line-height:1.35;font-weight:900;color:${C.ink};margin-top:6px">반가워요!<br>알림 신청이 완료됐어요</div>
  <div style="font-family:${SANS};font-size:15px;line-height:1.6;color:#3F3F46;margin-top:8px">${esc(intro)}</div>
</td></tr>
${mineHtml}
${stageHead('STAGE 1 · HOW TO PLAY', '이렇게 보내 드려요')}
${box(how.map(([t, n], i) => row(i, i + 1, `<b>${esc(t)}</b>`, n)))}
${stageHead('STAGE 2 · WARM UP', '첫 메일을 기다리는 동안')}
${box(warmUp.map(([t, u, n], i) => row(i, '&#9654;', link(u, t, 'font-weight:800'), n)))}
<tr><td align="center" style="padding:26px 20px 6px">
  <a href="${esc(SITE_URL)}" style="display:inline-block;background:${C.rose};border:3px solid ${C.ink};box-shadow:4px 4px 0 ${C.ink};color:${C.paper};font-family:${PIXEL};font-size:15px;font-weight:700;letter-spacing:1px;padding:12px 20px;text-decoration:none">&#9654; PRESS START</a>
  <div style="font-family:${SANS};font-size:12px;color:${C.muted};margin-top:8px">13F ARCADE 바로 가기</div>
</td></tr>
<tr><td style="padding:18px 20px 20px">
  <div style="border-top:2px dashed ${C.ink};padding-top:12px;font-family:${SANS};font-size:12px;line-height:1.65;color:${C.muted}">
    ${esc(why)}<br>
    ${esc(notMe)} ${link(unsubscribeUrl, '수신 거부', `color:${C.muted}`)} 페이지에서 버튼을 눌러 주세요. 이메일 주소를 바로 삭제해요.
  </div>
</td></tr>
</table>
</td></tr></table>
</body></html>`;

  return { subject: SUBJECT, html, text, headers: { 'List-Unsubscribe': `<${unsubscribeUrl}>` } };
}
