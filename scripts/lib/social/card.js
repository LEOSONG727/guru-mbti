// ─────────────────────────────────────────────────────────────
// v24 자동 게시용 세로 이미지 (1080×1350) — 내용(card) → SVG 문자열 → PNG
//   SVG 만들기는 순수 함수. PNG 변환만 @resvg/resvg-js 와 글꼴 폴더가 필요하다 (워크플로에서 설치, 사이트 빌드에는 들어가지 않음).
//   card = { accent, kicker, code, faces: [{ id, name, frame }], title, sub, versus: [{ label, value, main }], rows: [{ tag, label, value }], foot }
// ─────────────────────────────────────────────────────────────
import { readFile } from 'node:fs/promises';
import path from 'node:path';

export const CARD_W = 1080;
export const CARD_H = 1350;
const INK = '#18181B';
const GOLD = '#FDE68A';
const MUTED = '#52525B';
const M = 56;
const PAD = 52;
const X0 = M + PAD;
const X1 = CARD_W - M - PAD;
const INNER = X1 - X0;
const KR = "'Pretendard'";
const ARC = "'Chakra Petch','Pretendard'";
const TAGS = { 신규: ['#DCFCE7', '#14532D'], 추가: ['#DBEAFE', '#1E3A8A'], 매도: ['#FFE4E6', '#9F1239'], 매수: ['#DCFCE7', '#14532D'], 축소: ['#FFEDD5', '#7C2D12'], 보유: ['#F4F4F5', INK], 좋음: ['#DCFCE7', '#14532D'], 주의: ['#FFE4E6', '#9F1239'] };

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Pretendard 굵은 글씨의 어림 너비 (실제보다 조금 넓게 잡아 넘치지 않게 한다) */
export function textWidth(s, size) {
  let w = 0;
  for (const ch of String(s)) {
    const c = ch.codePointAt(0);
    if (ch === ' ') w += 0.26;
    else if (c >= 0x1100) w += 0.9;
    else if (/[0-9]/.test(ch)) w += 0.64;
    else if (/[A-Z&%@]/.test(ch)) w += 0.74;
    else if (/[.,:;'!|()\-·]/.test(ch)) w += 0.36;
    else w += 0.58;
  }
  return w * size;
}
const fit = (s, size, max, min = 22) => {
  let f = size;
  while (f > min && textWidth(s, f) > max) f -= 1;
  return f;
};
const clip = (s, size, max) => {
  if (textWidth(s, size) <= max) return String(s);
  let t = [...String(s)];
  while (t.length && textWidth(`${t.join('')}…`, size) > max) t = t.slice(0, -1);
  return `${t.join('')}…`;
};
/** 낱말 단위 줄바꿈 */
export function wrap(s, size, max, maxLines = 3) {
  const lines = [];
  let cur = '';
  for (const word of String(s).split(' ')) {
    const next = cur ? `${cur} ${word}` : word;
    if (!cur || textWidth(next, size) <= max) cur = next;
    else {
      lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) return [...lines.slice(0, maxLines - 1), clip(lines.slice(maxLines - 1).join(' '), size, max)];
  return lines;
}

const text = (x, y, s, size, { weight = 800, fill = INK, anchor = 'start', fam = KR } = {}) =>
  `<text x="${x}" y="${y}" font-family="${fam}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${esc(s)}</text>`;
const box = (x, y, w, h, { fill = '#FFFFFF', r = 20, line = 5, shadow = 9 } = {}) =>
  `${shadow ? `<rect x="${x + shadow}" y="${y + shadow}" width="${w}" height="${h}" rx="${r}" fill="${INK}"/>` : ''}<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"${line ? ` stroke="${INK}" stroke-width="${line}"` : ''}/>`;

/** @param images { guruId: dataUri } */
export function buildCardSvg(card, images = {}) {
  const out = [];
  let y = M + 112;
  const faces = (card.faces || []).filter((f) => images[f.id]).slice(0, 3);

  // 제목 (얼굴이 하나면 왼쪽에 두고 옆에, 여럿이면 얼굴 아래에)
  const single = faces.length === 1;
  const face = (f, x, top, size) => `${box(x, top, size, size, { fill: f.frame, r: 22, shadow: 8 })}<clipPath id="c-${f.id}"><rect x="${x + 3}" y="${top + 3}" width="${size - 6}" height="${size - 6}" rx="19"/></clipPath><image href="${images[f.id]}" x="${x + 3}" y="${top + 3}" width="${size - 6}" height="${size - 6}" preserveAspectRatio="xMidYMin slice" clip-path="url(#c-${f.id})"/>`;
  y += PAD;
  const titleW = single ? INNER - 268 - 40 : INNER;
  // 줄을 정해 준 제목(\n)은 그 줄 그대로, 아니면 낱말 단위로 나눈다
  const fixed = String(card.title).includes('\n');
  const parts = String(card.title).split(fixed ? '\n' : ' ');
  const size = Math.min(single ? 60 : 66, Math.floor(titleW / Math.max(...parts.map((w) => textWidth(w, 1)))));
  const lines = fixed ? parts : wrap(card.title, size, titleW, single ? 3 : 2);
  const lh = Math.round(size * 1.24);
  if (single) {
    out.push(face(faces[0], X0, y, 268));
    const h = lines.length * lh + (card.sub ? 52 : 0);
    let ty = y + Math.max(0, (268 - h) / 2) + size * 0.92;
    for (const l of lines) {
      out.push(text(X0 + 308, ty, l, size, { weight: 900 }));
      ty += lh;
    }
    if (card.sub) out.push(text(X0 + 308, ty + 2, card.sub, fit(card.sub, 32, titleW), { weight: 700, fill: MUTED }));
    y += 268 + 50;
  } else {
    if (faces.length) {
      const s = 214;
      const gap = 30;
      faces.forEach((f, i) => out.push(face(f, X0 + i * (s + gap), y, s)));
      y += s + 44;
    }
    for (const l of lines) {
      out.push(text(X0, y + size * 0.86, l, size, { weight: 900 }));
      y += lh;
    }
    if (card.sub) {
      out.push(text(X0, y + 32, card.sub, fit(card.sub, 33, INNER), { weight: 700, fill: MUTED }));
      y += 54;
    }
    y += 30;
  }

  if (card.versus?.length) {
    const gap = 28;
    const w = (INNER - gap) / 2;
    card.versus.slice(0, 2).forEach((v, i) => {
      const x = X0 + i * (w + gap);
      out.push(box(x, y, w, 196, { fill: v.main ? GOLD : '#FFFFFF', r: 18, shadow: 7 }));
      out.push(text(x + w / 2, y + 60, v.label, fit(v.label, 31, w - 40), { weight: 800, anchor: 'middle', fill: '#3F3F46' }));
      out.push(text(x + w / 2, y + 142, v.value, fit(v.value, 66, w - 36), { weight: 900, anchor: 'middle' }));
    });
    y += 196 + 40;
  }

  // 표: 남은 높이에 맞춰 줄 높이를 정한다
  const bottom = CARD_H - M - 150;
  const rows = (card.rows || []).slice(0, 7);
  if (rows.length) {
    const rowH = Math.min(104, Math.floor((bottom - y) / rows.length));
    const fs = Math.min(40, Math.round(rowH * 0.42));
    const tagW = Math.max(0, ...rows.map((r) => (r.tag ? textWidth(r.tag, fs * 0.78) + 36 : 0)));
    rows.forEach((r, i) => {
      const cy = y + rowH * i + rowH / 2;
      if (i) out.push(`<line x1="${X0}" y1="${y + rowH * i}" x2="${X1}" y2="${y + rowH * i}" stroke="#D4D4D8" stroke-width="3" stroke-dasharray="9 9"/>`);
      let x = X0;
      if (r.tag) {
        const [bg, fg] = TAGS[r.tag] || [INK, GOLD];
        const th = fs + 18;
        out.push(`<rect x="${x}" y="${cy - th / 2}" width="${tagW}" height="${th}" rx="9" fill="${bg}"${TAGS[r.tag] ? ` stroke="${INK}" stroke-width="3"` : ''}/>`);
        out.push(text(x + tagW / 2, cy + fs * 0.28, r.tag, Math.round(fs * 0.78), { weight: 900, anchor: 'middle', fill: fg }));
      }
      if (tagW) x += tagW + 24;
      const vw = r.value ? Math.min(textWidth(r.value, fs), INNER * 0.6) : 0;
      if (r.value) out.push(text(X1, cy + fs * 0.35, clip(r.value, fs, INNER * 0.6), fs, { weight: 900, anchor: 'end' }));
      const max = X1 - x - (vw ? vw + 30 : 0);
      const lf = fit(r.label, fs, max, Math.round(fs * 0.7));
      out.push(text(x, cy + lf * 0.35, clip(r.label, lf, max), lf, { weight: 800 }));
    });
    y += rowH * rows.length;
  }

  const cardH = Math.min(CARD_H - M - 86, y + 40) - M;
  const top = Math.round((CARD_H - 86 - M - cardH) / 2) + (M - 30) / 2;
  const dy = Math.max(0, top - M);
  const dots = `<pattern id="dots" width="36" height="36" patternUnits="userSpaceOnUse"><rect x="16" y="16" width="4" height="4" fill="#DDD5C3"/></pattern>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_W}" height="${CARD_H}" viewBox="0 0 ${CARD_W} ${CARD_H}"><defs>${dots}<clipPath id="head"><path d="M${M} ${M + 112} V${M + 28} Q${M} ${M} ${M + 28} ${M} H${CARD_W - M - 28} Q${CARD_W - M} ${M} ${CARD_W - M} ${M + 28} V${M + 112} Z"/></clipPath></defs>
<rect width="100%" height="100%" fill="#F6F2E9"/><rect width="100%" height="100%" fill="url(#dots)"/>
<g transform="translate(0 ${dy})">${box(M, M, CARD_W - M * 2, cardH, { r: 28, line: 7, shadow: 14 })}
<rect x="${M + 3}" y="${M + 3}" width="${CARD_W - M * 2 - 6}" height="100" fill="${card.accent || INK}" clip-path="url(#head)"/><rect x="${M}" y="${M + 100}" width="${CARD_W - M * 2}" height="7" fill="${INK}"/>
${text(X0 - 14, M + 66, card.kicker, 36, { weight: 700, fam: ARC, fill: card.accent === '#D97706' ? INK : card.accent === INK ? GOLD : '#FFFFFF' })}${text(X1 + 14, M + 66, card.code, 36, { weight: 700, fam: ARC, anchor: 'end', fill: card.accent === '#D97706' ? INK : card.accent === INK ? GOLD : '#FFFFFF' })}
${out.join('\n')}</g>
${text(M, CARD_H - 42, '13farcade.com', 38, { weight: 700, fam: ARC })}${text(CARD_W - M, CARD_H - 44, card.foot ? `${card.foot} · 투자 권유 아님` : 'SEC 13F 공시 기준 · 투자 권유 아님', 25, { weight: 700, anchor: 'end', fill: MUTED })}
</svg>`;
}

/** 초상 파일을 data URI 로 읽는다 */
export async function loadFaces(card, root) {
  const images = {};
  for (const f of card.faces || []) {
    try {
      images[f.id] = `data:image/png;base64,${(await readFile(path.join(root, 'public', 'portraits', `${f.id}.png`))).toString('base64')}`;
    } catch {
      /* 초상이 없으면 얼굴 없이 그린다 */
    }
  }
  return images;
}

/** SVG → PNG. 글꼴 폴더에는 Pretendard(otf)와 Chakra Petch(ttf)가 있어야 한다 */
export async function createRenderer({ root, fontDirs, ResvgClass = null }) {
  const Resvg = ResvgClass || (await import('@resvg/resvg-js')).Resvg;
  return async (card) => {
    const svg = buildCardSvg(card, await loadFaces(card, root));
    return new Resvg(svg, { font: { fontDirs, loadSystemFonts: false, defaultFontFamily: 'Pretendard' }, fitTo: { mode: 'original' } }).render().asPng();
  };
}
