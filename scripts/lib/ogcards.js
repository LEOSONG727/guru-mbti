// ─────────────────────────────────────────────────────────────
// v27 공유 카드 이미지 (1200×630) — 거장·종목·대결·테마·분기 기록마다 그 페이지 숫자가 든 그림
//
//   * 배포할 때 prerender_seo.js 가 dist/og/c/<kind>/<slug>.png 로 만든다 (저장소에는 넣지 않는다).
//   * 데이터가 바뀌면 다음 배포에서 저절로 새로 그려진다. 주소 끝의 ?v= 는 내용으로 만든 값이라
//     숫자가 바뀌면 카카오톡·X 가 새 그림을 다시 받는다.
//   * 그림을 못 만들면 그 페이지는 사이트 기본 이미지를 쓴다 (배포를 멈추지 않는다).
//   card = { kind, slug, accent, kicker, code, faces: [guruId], label, title, sub, rows: [{ label, value }], alt }
// ─────────────────────────────────────────────────────────────
import { createHash } from 'node:crypto';
import { access, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { textWidth, wrap } from './social/card.js';

export const OG_W = 1200;
export const OG_H = 630;
export const OG_DIR = 'og/c';
const CARD_STYLE = 2; // 모양을 바꾸면 올린다 (주소의 ?v= 가 바뀐다)
const INK = '#18181B';
const GOLD = '#FDE68A';
const RED = '#BE123C';
const MUTED = '#52525B';
const KR = "'Pretendard'";
const ARC = "'Chakra Petch','Pretendard'";
const X0 = 98;
const X1 = 1102;

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fit = (s, size, max, min) => {
  let f = size;
  while (f > min && textWidth(s, f) > max) f -= 1;
  return f;
};
const clip = (s, size, max) => {
  if (textWidth(s, size) <= max) return String(s);
  const t = [...String(s)];
  while (t.length && textWidth(`${t.join('')}…`, size) > max) t.pop();
  return `${t.join('').trimEnd()}…`;
};
const text = (x, y, s, size, { weight = 700, fill = INK, anchor = 'start', fam = KR } = {}) =>
  `<text x="${x}" y="${y}" font-family="${fam}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${esc(s)}</text>`;

export const cardPath = (card) => `/${OG_DIR}/${card.kind}/${card.slug}.png`;
export const cardVersion = (card) => createHash('sha1').update(`${CARD_STYLE}${JSON.stringify(card)}`).digest('hex').slice(0, 8);

/** @param images { guruId: dataUri } */
export function buildOgSvg(card, images = {}) {
  const out = [];
  const faces = (card.faces || []).filter((id) => images[id]);
  const face = (id, x, y, s, i) =>
    `<rect x="${x + 7}" y="${y + 7}" width="${s}" height="${s}" rx="16" fill="${INK}"/><clipPath id="f${i}"><rect x="${x}" y="${y}" width="${s}" height="${s}" rx="16"/></clipPath><image href="${images[id]}" x="${x}" y="${y}" width="${s}" height="${s}" clip-path="url(#f${i})"/><rect x="${x}" y="${y}" width="${s}" height="${s}" rx="16" fill="none" stroke="${INK}" stroke-width="5"/>`;
  let left = X0;
  if (faces.length === 1) {
    out.push(face(faces[0], X0, 156, 256, 0));
    left = X0 + 256 + 52;
  } else if (faces.length) {
    // 2~4명: 2×2 칸 (두 명이면 위아래)
    const s = 122;
    faces.slice(0, 4).forEach((id, i) => {
      const two = faces.length === 2;
      out.push(two ? face(id, X0 + (i ? 104 : 0), 150 + (i ? 132 : 0), 152, i) : face(id, X0 + (i % 2) * (s + 14), 150 + Math.floor(i / 2) * (s + 14), s, i));
    });
    left = X0 + 256 + 52;
  }
  const W = X1 - left;
  let rows = (card.rows || []).slice(0, 3);

  // 글 덩어리의 높이를 먼저 재고 세로 가운데에 둔다
  const size = fit(card.title.split(' ').reduce((a, w) => (textWidth(w, 1) > textWidth(a, 1) ? w : a), ''), rows.length ? 54 : 64, W, 34);
  let lines = wrap(card.title, size, W, 2);
  let ts = size;
  // 두 줄인데 조금만 줄이면 한 줄에 들어가면 줄인다 (표를 넣을 자리를 만든다)
  if (lines.length === 2 && rows.length && textWidth(card.title, 44) <= W) {
    ts = fit(card.title, size, W, 44);
    lines = [card.title];
  }
  if (lines.length > 1) rows = rows.slice(0, 2); // 제목이 두 줄이면 아래 글씨와 겹치지 않게 두 줄만
  const lh = Math.round(ts * 1.22);
  const rowH = 54;
  const blockH = (card.label ? 44 : 0) + lines.length * lh + (card.sub ? 46 : 0) + (rows.length ? 18 + rows.length * rowH : 0);
  let y = 112 + Math.max(16, (522 - 112 - blockH) / 2);
  if (card.label) {
    out.push(text(left, y + 28, clip(card.label, 28, W), 28, { weight: 700, fill: RED }));
    y += 44;
  }
  for (const l of lines) {
    out.push(text(left, y + ts * 0.88, l, ts, { weight: 900 }));
    y += lh;
  }
  if (card.sub) {
    const s = fit(card.sub, 27, W, 21);
    out.push(text(left, y + 29, clip(card.sub, s, W), s, { weight: 700, fill: MUTED }));
    y += 46;
  }
  if (rows.length) {
    y += 18;
    rows.forEach((r, i) => {
      const cy = y + rowH * i;
      if (i) out.push(`<line x1="${left}" y1="${cy}" x2="${X1}" y2="${cy}" stroke="#D4D4D8" stroke-width="2" stroke-dasharray="7 7"/>`);
      const vw = textWidth(r.value || '', 31);
      out.push(`<rect x="${left}" y="${cy + 12}" width="32" height="32" rx="7" fill="${i ? '#F4F4F5' : GOLD}" stroke="${INK}" stroke-width="3"/>`);
      out.push(text(left + 16, cy + 35, String(i + 1), 21, { weight: 700, anchor: 'middle', fam: ARC }));
      out.push(text(left + 48, cy + 38, clip(r.label, 30, W - 48 - vw - 24), 30, { weight: 700 }));
      if (r.value) out.push(text(X1, cy + 38, r.value, 31, { weight: 900, anchor: 'end' }));
    });
  }
  const headInk = card.accent === '#D97706' ? INK : card.accent && card.accent !== INK ? '#FFFFFF' : GOLD;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_W}" height="${OG_H}" viewBox="0 0 ${OG_W} ${OG_H}"><defs><pattern id="dots" width="28" height="28" patternUnits="userSpaceOnUse"><rect x="12" y="12" width="3" height="3" fill="#DDD5C3"/></pattern><clipPath id="head"><path d="M46 108 V62 Q46 42 66 42 H1122 Q1142 42 1142 62 V108 Z"/></clipPath></defs>
<rect width="100%" height="100%" fill="#F6F2E9"/><rect width="100%" height="100%" fill="url(#dots)"/>
<rect x="58" y="54" width="1096" height="532" rx="20" fill="${INK}"/><rect x="46" y="42" width="1096" height="532" rx="20" fill="#FFFFFF" stroke="${INK}" stroke-width="5"/>
<rect x="46" y="42" width="1096" height="66" fill="${card.accent || INK}" clip-path="url(#head)"/><rect x="46" y="106" width="1096" height="5" fill="${INK}"/>
${text(80, 85, `13F ARCADE · ${card.kicker}`, 27, { fam: ARC, fill: headInk })}${text(1108, 85, card.code, 27, { fam: ARC, anchor: 'end', fill: headInk })}
${out.join('\n')}
${text(80, 552, 'SEC 공식 13F 기준 · 투자 권유 아님', 20, { fill: MUTED })}${text(1108, 554, '13farcade.com', 26, { fam: ARC, anchor: 'end' })}
</svg>`;
}

export async function loadPortraits(ids, root) {
  const images = {};
  await Promise.all(
    [...new Set(ids)].map(async (id) => {
      if (!/^[a-z0-9-]+$/.test(id)) return;
      try {
        images[id] = `data:image/png;base64,${(await readFile(path.join(root, 'public', 'portraits', `${id}.png`))).toString('base64')}`;
      } catch {
        /* 초상이 없으면 얼굴 없이 그린다 */
      }
    }),
  );
  return images;
}

/** 그림 도구 (사이트 화면에는 들어가지 않는 개발용 패키지): SVG → PNG → 색 128개로 줄인 PNG (약 200KB → 30KB) */
async function loadTools(root) {
  const [{ renderAsync }, { default: sharp }] = await Promise.all([import('@resvg/resvg-js'), import('sharp')]);
  const fontFiles = ['Pretendard-Black.otf', 'Pretendard-Bold.otf', 'ChakraPetch_700Bold.ttf'].map((f) => path.join(root, 'scripts', 'og', 'fonts', f));
  for (const f of fontFiles) await access(f);
  const font = { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Pretendard' };
  return async (svg) => sharp((await renderAsync(svg, { font })).asPng()).png({ palette: true, colours: 128, effort: 3 }).toBuffer();
}

/**
 * 카드를 모두 그려 dist 에 쓴다. 예외를 던지지 않는다 (그림 때문에 배포가 멈추면 안 된다).
 * 내용이 같은 카드는 지난 배포에서 만든 그림을 다시 쓴다 (Vercel 은 node_modules 를 배포 사이에 보관한다).
 * @returns {Promise<Map<string, string>>} '<kind>/<slug>' → 주소 (?v= 포함). 만든 것만 들어 있다
 */
export async function renderOgCards(cards, { root, dist, cacheDir = path.join(root, 'node_modules', '.cache', 'og-cards'), render = null, concurrency = 4, logger = console } = {}) {
  const done = new Map();
  if (!cards.length) return done;
  let draw = render;
  let images = {};
  try {
    draw ||= await loadTools(root);
    images = await loadPortraits(cards.flatMap((c) => c.faces || []), root);
  } catch (err) {
    logger.warn(`[og] 공유 카드를 만들지 못해 기본 이미지를 씁니다: ${err.message}`);
    return done;
  }
  const base = path.join(dist, OG_DIR) + path.sep;
  let cached = 0;
  let failed = 0;
  let next = 0;
  const keep = new Set();
  const worker = async () => {
    while (next < cards.length && failed < 20) {
      const card = cards[next];
      next += 1;
      const rel = cardPath(card);
      const out = path.join(dist, rel);
      if (!out.startsWith(base)) continue;
      const v = cardVersion(card);
      const saved = cacheDir && path.join(cacheDir, `${v}.png`);
      keep.add(`${v}.png`);
      try {
        let png = saved ? await readFile(saved).catch(() => null) : null;
        if (png) cached += 1;
        else {
          png = await draw(buildOgSvg(card, images));
          if (saved) {
            await mkdir(cacheDir, { recursive: true });
            await writeFile(saved, png);
          }
        }
        await mkdir(path.dirname(out), { recursive: true });
        await writeFile(out, png);
        done.set(`${card.kind}/${card.slug}`, `${rel}?v=${v}`);
      } catch (err) {
        failed += 1;
        if (failed <= 3) logger.warn(`[og] ${rel}: ${err.message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  // 이번에 쓰지 않은 옛 그림은 보관함에서 지운다
  if (cacheDir) for (const f of await readdir(cacheDir).catch(() => [])) if (!keep.has(f)) await rm(path.join(cacheDir, f), { force: true }).catch(() => {});
  if (failed) logger.warn(`[og] 공유 카드 ${failed}장을 만들지 못했습니다 (그 페이지는 기본 이미지를 씁니다)`);
  logger.log?.(`[og] 공유 카드 ${done.size}장 (다시 쓴 것 ${cached}장)`);
  return done;
}
