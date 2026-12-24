// ─────────────────────────────────────────────────────────────
// v23 인스타 스토리·카톡 프로필용 세로 카드 (1080×1920) — 캔버스에 직접 그린다
//   html2canvas 로 화면을 찍는 대신, 어떤 기기에서 눌러도 같은 모양이 나오게 정해진 배치로 그린다.
//   그림은 같은 출처(/portraits)만 쓴다 → 저장이 막히지 않는다.
//   spec = { accent, onAccent, kicker, code, blocks: [...], cta, url, note }
// ─────────────────────────────────────────────────────────────
import { SITE_HOST } from './site.js';

export const STORY_W = 1080;
export const STORY_H = 1920;
const INK = '#18181B';
const PAPER = '#F6F2E9';
const DOT = '#DDD5C3';
const GOLD = '#FDE68A';
const MUTED = '#52525B';
const KR = '"Pretendard", "Noto Sans KR", "Apple SD Gothic Neo", sans-serif';
const ARC = '"Chakra Petch", "Pretendard", "Noto Sans KR", sans-serif';
const M = 72; // 바깥 여백
const CARD_W = STORY_W - M * 2;
const PAD = 64;
const INNER = CARD_W - PAD * 2;

const font = (size, weight = 800, fam = KR) => `${weight} ${size}px ${fam}`;

/** 낱말 단위 줄바꿈. 한 낱말이 너무 길면 글자 단위로 자른다 */
export function wrapText(ctx, text, maxWidth) {
  const lines = [];
  for (const para of String(text).split('\n')) {
    let cur = '';
    for (const word of para.split(' ')) {
      const next = cur ? `${cur} ${word}` : word;
      if (ctx.measureText(next).width <= maxWidth) {
        cur = next;
        continue;
      }
      if (cur) lines.push(cur);
      cur = '';
      for (const ch of word) {
        if (ctx.measureText(cur + ch).width > maxWidth && cur) {
          lines.push(cur);
          cur = '';
        }
        cur += ch;
      }
    }
    lines.push(cur);
  }
  return lines;
}

function fitSize(ctx, text, size, maxWidth, weight, fam, min = 28) {
  let s = size;
  while (s > min) {
    ctx.font = font(s, weight, fam);
    if (ctx.measureText(text).width <= maxWidth) break;
    s -= 2;
  }
  return s;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}
function panel(ctx, x, y, w, h, { fill = '#FFFFFF', r = 20, line = 6, shadow = 10 } = {}) {
  if (shadow) {
    ctx.fillStyle = INK;
    rr(ctx, x + shadow, y + shadow, w, h, r);
    ctx.fill();
  }
  ctx.fillStyle = fill;
  rr(ctx, x, y, w, h, r);
  ctx.fill();
  if (line) {
    ctx.lineWidth = line;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
}

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// ── 블록: 각각 { h, draw(ctx, x, y) } 를 돌려준다 ─────────────────
const BLOCKS = {
  text(ctx, b) {
    const size = b.size || 40;
    const lh = Math.round(size * (b.lh || 1.38));
    ctx.font = font(size, b.weight || 700, b.fam === 'arcade' ? ARC : KR);
    const lines = wrapText(ctx, b.text, INNER).slice(0, b.maxLines || 4);
    return {
      h: lines.length * lh,
      draw(x, y) {
        ctx.font = font(size, b.weight || 700, b.fam === 'arcade' ? ARC : KR);
        ctx.fillStyle = b.color || INK;
        ctx.textAlign = b.align || 'center';
        ctx.textBaseline = 'middle';
        const px = b.align === 'left' ? x : x + INNER / 2;
        lines.forEach((l, i) => ctx.fillText(l, px, y + lh * i + lh / 2));
      },
    };
  },
  big(ctx, b) {
    const size = fitSize(ctx, b.value, b.size || 210, INNER, 700, ARC, 90);
    const h = Math.round(size * 1.02);
    return {
      h,
      draw(x, y) {
        ctx.font = font(size, 700, ARC);
        ctx.fillStyle = b.color || INK;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.value, x + INNER / 2, y + h / 2 + size * 0.03);
      },
    };
  },
  portraits(ctx, b) {
    const n = b.items.length;
    const gap = n > 2 ? 28 : 104;
    const size = Math.min(b.size || (n === 1 ? 380 : 330), Math.floor((INNER - gap * (n - 1)) / n));
    const labelH = 62;
    const subH = b.items.some((i) => i.sub) ? 46 : 0;
    const h = size + 24 + labelH + subH;
    return {
      h,
      draw(x, y) {
        const total = size * n + gap * (n - 1);
        let px = x + (INNER - total) / 2;
        b.items.forEach((it, i) => {
          panel(ctx, px, y, size, size, { fill: it.bg || '#F4F4F5', r: 22, shadow: 8 });
          if (it.img) {
            ctx.save();
            rr(ctx, px + 3, y + 3, size - 6, size - 6, 19);
            ctx.clip();
            const s = Math.max(size / it.img.width, size / it.img.height);
            ctx.drawImage(it.img, px + (size - it.img.width * s) / 2, y, it.img.width * s, it.img.height * s);
            ctx.restore();
            ctx.lineWidth = 6;
            ctx.strokeStyle = INK;
            rr(ctx, px, y, size, size, 22);
            ctx.stroke();
          }
          else if (it.glyph) {
            ctx.font = font(Math.round(size * 0.5), 700, ARC);
            ctx.fillStyle = INK;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(it.glyph, px + size / 2, y + size / 2 + 8);
          }
          const lw = n === 1 ? INNER : size + gap * 0.9;
          const fs = fitSize(ctx, it.label, 42, lw, 900, KR, 24);
          ctx.font = font(fs, 900);
          ctx.fillStyle = INK;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(it.label, px + size / 2, y + size + 24 + labelH / 2);
          if (it.sub) {
            const ss = fitSize(ctx, it.sub, 31, lw, 700, KR, 20);
            ctx.font = font(ss, 700);
            ctx.fillStyle = MUTED;
            ctx.fillText(it.sub, px + size / 2, y + size + 24 + labelH + subH / 2 - 2);
          }
          if (b.joiner && i < n - 1) {
            const cx = px + size + gap / 2;
            const cy = y + size / 2;
            ctx.beginPath();
            ctx.arc(cx, cy, 46, 0, Math.PI * 2);
            ctx.fillStyle = GOLD;
            ctx.fill();
            ctx.lineWidth = 6;
            ctx.strokeStyle = INK;
            ctx.stroke();
            ctx.font = font(48, 700, ARC);
            ctx.fillStyle = INK;
            ctx.fillText(b.joiner, cx, cy + 3);
          }
          px += size + gap;
        });
      },
    };
  },
  pill(ctx, b) {
    const size = fitSize(ctx, b.text, b.size || 46, INNER - 80, 900, KR, 28);
    const h = size + 44;
    return {
      h,
      draw(x, y) {
        ctx.font = font(size, 900);
        const w = Math.min(INNER, ctx.measureText(b.text).width + 80);
        panel(ctx, x + (INNER - w) / 2, y, w, h, { fill: b.fill || GOLD, r: 16, line: 5, shadow: 6 });
        ctx.fillStyle = b.color || INK;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.text, x + INNER / 2, y + h / 2 + 2);
      },
    };
  },
  rows(ctx, b) {
    const rowH = b.rowH || 84;
    return {
      h: rowH * b.items.length,
      draw(x, y) {
        b.items.forEach((it, i) => {
          const cy = y + rowH * i + rowH / 2;
          if (i) {
            ctx.setLineDash([10, 10]);
            ctx.lineWidth = 3;
            ctx.strokeStyle = '#D4D4D8';
            ctx.beginPath();
            ctx.moveTo(x, y + rowH * i);
            ctx.lineTo(x + INNER, y + rowH * i);
            ctx.stroke();
            ctx.setLineDash([]);
          }
          ctx.textBaseline = 'middle';
          ctx.font = font(38, 900);
          const vw = Math.min(ctx.measureText(it.value).width, INNER * 0.5);
          ctx.textAlign = 'right';
          ctx.fillStyle = it.color || INK;
          ctx.fillText(it.value, x + INNER, cy, INNER * 0.5);
          let lx = x;
          if (it.swatch) {
            ctx.fillStyle = it.swatch;
            rr(ctx, x, cy - 6, 44, 12, 6);
            ctx.fill();
            lx += 62;
          }
          const max = INNER - vw - 40 - (lx - x);
          const ls = fitSize(ctx, it.label, 36, max, 700, KR, 24);
          ctx.font = font(ls, 700);
          ctx.textAlign = 'left';
          ctx.fillStyle = '#3F3F46';
          ctx.fillText(it.label, lx, cy);
        });
      },
    };
  },
  bars(ctx, b) {
    const rowH = 96;
    return {
      h: rowH * b.items.length,
      draw(x, y) {
        b.items.forEach((it, i) => {
          const top = y + rowH * i;
          ctx.textBaseline = 'middle';
          ctx.font = font(33, 800);
          ctx.fillStyle = INK;
          ctx.textAlign = 'left';
          ctx.fillText(it.left, x, top + 24);
          ctx.textAlign = 'right';
          ctx.fillText(it.right, x + INNER, top + 24);
          ctx.textAlign = 'center';
          ctx.fillStyle = MUTED;
          ctx.font = font(28, 700);
          ctx.fillText(it.mid || '', x + INNER / 2, top + 24);
          const segs = 10;
          const gap = 6;
          const w = (INNER - gap * (segs - 1)) / segs;
          for (let k = 0; k < segs; k += 1) {
            ctx.fillStyle = k < Math.round(it.ratio * segs) ? it.color || INK : '#E4E4E7';
            rr(ctx, x + k * (w + gap), top + 52, w, 24, 4);
            ctx.fill();
          }
        });
      },
    };
  },
  chart(ctx, b) {
    const h = b.h || 330;
    return {
      h,
      draw(x, y) {
        const all = b.series.flatMap((s) => s.values);
        const lo = Math.min(...all);
        const hi = Math.max(...all);
        const span = hi - lo || 1;
        const px = (i, n) => x + 8 + (i / (n - 1)) * (INNER - 16);
        const py = (v) => y + 14 + (1 - (v - lo) / span) * (h - 28);
        ctx.strokeStyle = '#D4D4D8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x, py(100));
        ctx.lineTo(x + INNER, py(100));
        ctx.stroke();
        for (const s of [...b.series].reverse()) {
          ctx.beginPath();
          s.values.forEach((v, i) => (i ? ctx.lineTo(px(i, s.values.length), py(v)) : ctx.moveTo(px(i, s.values.length), py(v))));
          ctx.strokeStyle = s.color;
          ctx.lineWidth = s.main ? 10 : 6;
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          ctx.stroke();
          if (s.main) {
            const n = s.values.length;
            ctx.beginPath();
            ctx.arc(px(n - 1, n), py(s.values[n - 1]), 15, 0, Math.PI * 2);
            ctx.fillStyle = s.color;
            ctx.fill();
            ctx.lineWidth = 6;
            ctx.strokeStyle = '#FFFFFF';
            ctx.stroke();
          }
        }
      },
    };
  },
  pixels(ctx, b) {
    return {
      h: b.h * b.cell,
      draw(x, y) {
        const left = x + (INNER - b.w * b.cell) / 2;
        for (const c of b.cells) {
          ctx.fillStyle = c.fill;
          ctx.fillRect(left + c.x * b.cell, y + c.y * b.cell, b.cell + 0.5, b.cell + 0.5);
        }
      },
    };
  },
  gap(_ctx, b) {
    return { h: b.h || 30, draw() {} };
  },
};

/** @returns {Promise<HTMLCanvasElement>} */
export async function renderStory(spec, doc = document) {
  try {
    await Promise.all([doc.fonts?.load(font(48, 900), '투자 궁합'), doc.fonts?.load(font(48, 700), '투자 궁합'), doc.fonts?.load(font(48, 700, ARC), '13F ARCADE 99%')]);
  } catch {
    /* 글꼴을 못 받으면 기기 글꼴로 그린다 */
  }
  const blocks = await Promise.all(
    spec.blocks.filter(Boolean).map(async (b) => (b.type === 'portraits' ? { ...b, items: await Promise.all(b.items.map(async (i) => ({ ...i, img: i.src ? await loadImage(i.src) : null }))) } : b)),
  );
  const canvas = doc.createElement('canvas');
  canvas.width = STORY_W;
  canvas.height = STORY_H;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, STORY_W, STORY_H);
  ctx.fillStyle = DOT;
  for (let y = 18; y < STORY_H; y += 36) for (let x = 18; x < STORY_W; x += 36) ctx.fillRect(x, y, 4, 4);

  // 스토리 위·아래 250px 안쪽은 앱 버튼에 가려질 수 있어 카드는 가운데 영역에만 둔다
  const laid = blocks.map((b) => ({ b, ...BLOCKS[b.type](ctx, b) }));
  const gaps = 34;
  const content = laid.reduce((s, l) => s + l.h, 0) + gaps * (laid.length - 1);
  const headH = 112;
  // 내용이 길면 카드 안에 들어가게 통째로 조금 줄인다
  const maxContent = 1370 - headH - PAD * 2;
  const k = Math.min(1, maxContent / content);
  const cardH = headH + content * k + PAD * 2;
  const ctaH = 128;
  const total = cardH + 56 + ctaH + 76;
  const top = Math.max(190, Math.round((STORY_H - total) / 2));

  panel(ctx, M, top, CARD_W, cardH, { r: 32, line: 8, shadow: 18 });
  ctx.save();
  rr(ctx, M + 4, top + 4, CARD_W - 8, headH, [28, 28, 0, 0]);
  ctx.fillStyle = spec.accent || INK;
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = INK;
  ctx.fillRect(M, top + headH, CARD_W, 8);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = spec.onAccent || '#FFFFFF';
  ctx.font = font(40, 700, ARC);
  ctx.fillText(spec.kicker || '13F ARCADE', M + 44, top + headH / 2 + 4);
  if (spec.code) {
    ctx.textAlign = 'right';
    ctx.fillText(spec.code, M + CARD_W - 44, top + headH / 2 + 4);
  }

  ctx.save();
  ctx.translate(M + PAD + (INNER * (1 - k)) / 2, top + headH + PAD);
  ctx.scale(k, k);
  let y = 0;
  for (const l of laid) {
    l.draw(0, y);
    y += l.h + gaps;
  }
  ctx.restore();

  const cy = top + cardH + 56;
  panel(ctx, M, cy, CARD_W, ctaH, { fill: INK, r: 26, line: 0, shadow: 0 });
  ctx.fillStyle = GOLD;
  ctx.textAlign = 'center';
  ctx.font = font(fitSize(ctx, spec.cta, 48, CARD_W - 80, 900, KR, 30), 900);
  ctx.fillText(spec.cta, STORY_W / 2, cy + ctaH / 2 + 2);
  ctx.fillStyle = INK;
  ctx.font = font(38, 700, ARC);
  ctx.fillText(spec.url || SITE_HOST, STORY_W / 2, cy + ctaH + 50);
  ctx.fillStyle = MUTED;
  ctx.font = font(24, 600);
  ctx.fillText(spec.note || 'SEC 공식 13F 기반 · 투자 권유 아님', STORY_W / 2, cy + ctaH + 100);
  return canvas;
}

/** 휴대폰이면 공유창(인스타·카톡에 사진으로), 아니면 파일로 저장. @returns 'shared' | 'saved' | 'cancelled' | 'failed' */
export async function shareStory(spec, { filename = '13f-arcade.png', nav = navigator, doc = document } = {}) {
  try {
    const canvas = await renderStory(spec, doc);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    if (!blob) return 'failed';
    const file = typeof File === 'function' ? new File([blob], filename, { type: 'image/png' }) : null;
    const touch = nav.maxTouchPoints > 0;
    if (touch && file && nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ files: [file] });
        return 'shared';
      } catch (e) {
        if (e?.name === 'AbortError') return 'cancelled';
      }
    }
    const url = URL.createObjectURL(blob);
    const a = doc.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return 'saved';
  } catch (e) {
    console.error('스토리 이미지 만들기 실패:', e);
    return 'failed';
  }
}
