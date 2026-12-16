#!/usr/bin/env python3
"""투자 MBTI 16유형 공유 카드 이미지 (1200x630) 만들기 — public/og/mbti/<유형>.png

X·카카오톡이 /mbti/<유형> 주소를 미리 보여 줄 때 쓰는 그림이다. 유형 문구나 롤모델이 바뀌면 다시 만든다.

  node scripts/og/mbti_types.mjs > /tmp/mbti_types.json
  python3 scripts/og/make_mbti_og.py /tmp/mbti_types.json <글꼴_폴더> public/og/mbti

글꼴 폴더에 필요한 파일 (Google Fonts, OFL — 저장소에는 넣지 않는다):
  NotoSansKR 500/700/900 → kr500.ttf kr700.ttf kr900.ttf
  Silkscreen 400/700     → silk400.ttf silk700.ttf
필요: Pillow
"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630
INK = (24, 24, 27)
BG = (246, 242, 233)
DOT = (222, 214, 196)
WHITE = (255, 255, 255)
MUTED = (82, 82, 91)
YELLOW = (253, 230, 138)
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def hex_rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def fit_font(draw, text, path, size, max_w, min_size=24):
    while size > min_size:
        f = ImageFont.truetype(path, size)
        if draw.textlength(text, font=f) <= max_w:
            return f
        size -= 2
    return ImageFont.truetype(path, min_size)


def wrap(draw, text, font, max_w):
    """띄어쓰기 기준 줄바꿈 (한국어 어절 단위)"""
    lines, cur = [], ''
    for word in text.split(' '):
        nxt = f'{cur} {word}'.strip()
        if draw.textlength(nxt, font=font) <= max_w or not cur:
            cur = nxt
        else:
            lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    return lines


def box(draw, xy, fill, radius=14, shadow=8, outline=INK, width=4):
    x0, y0, x1, y1 = xy
    if shadow:
        draw.rounded_rectangle((x0 + shadow, y0 + shadow, x1 + shadow, y1 + shadow), radius=radius, fill=INK)
    draw.rounded_rectangle(xy, radius=radius, fill=fill, outline=outline, width=width)


def render(t, fonts, out_dir):
    kr5, kr7, kr9, silk4, silk7 = (fonts[k] for k in ('kr500', 'kr700', 'kr900', 'silk400', 'silk700'))
    color = hex_rgb(t['family']['color'])
    on_color = hex_rgb(t['family']['onColor'])
    frame = hex_rgb(t['family']['frame'])

    img = Image.new('RGB', (W, H), BG)
    d = ImageDraw.Draw(img)
    for y in range(10, H, 22):
        for x in range(10, W, 22):
            d.ellipse((x, y, x + 3, y + 3), fill=DOT)

    # 카드
    cx0, cy0, cx1, cy1 = 48, 44, W - 60, H - 52
    box(d, (cx0, cy0, cx1, cy1), WHITE, radius=18, shadow=12)
    # 머리 띠 (성향 컬러)
    hb = cy0 + 70
    d.rounded_rectangle((cx0, cy0, cx1, hb), radius=18, fill=color, outline=INK, width=4, corners=(True, True, False, False))
    d.line((cx0, hb, cx1, hb), fill=INK, width=4)
    hy = (cy0 + hb) // 2
    hf = ImageFont.truetype(silk7, 26)
    d.text((cx0 + 34, hy), '13F ARCADE', font=hf, fill=on_color, anchor='lm')
    sx = cx0 + 34 + d.textlength('13F ARCADE', font=hf) + 18
    d.rectangle((sx, hy - 4, sx + 8, hy + 4), fill=on_color)
    d.text((sx + 26, hy), 'INVESTOR DNA', font=ImageFont.truetype(silk4, 22), fill=on_color, anchor='lm')
    d.text((cx1 - 34, hy), t['code'], font=ImageFont.truetype(silk7, 40), fill=on_color, anchor='rm')

    # 아래 띠 위치 (점선 위쪽이 본문)
    fy = cy1 - 78

    # 오른쪽: 롤모델 초상
    pw = 236
    px1 = cx1 - 56
    px0 = px1 - pw
    py0 = hb + 34
    box(d, (px0, py0, px1, py0 + pw), frame, radius=14, shadow=8)
    portrait = Image.open(os.path.join(ROOT, 'public', 'portraits', f"{t['role']['id']}.png")).convert('RGB')
    portrait = portrait.resize((pw - 12, pw - 12), Image.LANCZOS)
    mask = Image.new('L', portrait.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, portrait.size[0] - 1, portrait.size[1] - 1), radius=10, fill=255)
    img.paste(portrait, (px0 + 6, py0 + 6), mask)
    d.rounded_rectangle((px0, py0, px1, py0 + pw), radius=14, outline=INK, width=4)
    mid = (px0 + px1) // 2
    d.text((mid, py0 + pw + 30), 'ROLE MODEL', font=ImageFont.truetype(silk4, 19), fill=MUTED, anchor='mm')
    d.text((mid, py0 + pw + 64), t['role']['nameKr'], font=fit_font(d, t['role']['nameKr'], kr9, 32, pw + 60), fill=INK, anchor='mm')

    # 왼쪽: 유형 이름 · 한 줄 소개 · 4축 성향
    lx = cx0 + 44
    max_w = px0 - lx - 48
    y = hb + 44
    d.text((lx, y), '나의 투자 DNA', font=ImageFont.truetype(kr7, 26), fill=MUTED)
    y += 50
    name_font = fit_font(d, t['name'], kr9, 66, max_w, min_size=44)
    d.text((lx, y), t['name'], font=name_font, fill=INK)
    y += name_font.size + 34
    tag_font = ImageFont.truetype(kr5, 28)
    for line in wrap(d, t['tagline'], tag_font, max_w)[:2]:
        d.text((lx, y), line, font=tag_font, fill=(63, 63, 70))
        y += 40
    y += 22
    chip_font = ImageFont.truetype(kr7, 25)
    letter_font = ImageFont.truetype(silk7, 22)
    x = lx
    for tr in t['traits']:
        label_w = d.textlength(tr['label'], font=chip_font)
        w = 34 + 14 + label_w + 22
        d.rounded_rectangle((x + 4, y + 4, x + w + 4, y + 50 + 4), radius=10, fill=INK)
        d.rounded_rectangle((x, y, x + w, y + 50), radius=10, fill=WHITE, outline=INK, width=3)
        d.rounded_rectangle((x + 8, y + 9, x + 8 + 32, y + 41), radius=6, fill=color)
        d.text((x + 8 + 16, y + 25), tr['letter'], font=letter_font, fill=on_color, anchor='mm')
        d.text((x + 8 + 32 + 12, y + 25), tr['label'], font=chip_font, fill=INK, anchor='lm')
        x += w + 14

    # 아래 띠: 점선 · 참여 유도 · 주소 · 면책
    for xx in range(cx0 + 4, cx1 - 4, 16):
        d.line((xx, fy, xx + 8, fy), fill=(161, 161, 170), width=3)
    cta = '나와 닮은 월가 거장은?  12문항 테스트 ▶'
    cta_font = ImageFont.truetype(kr9, 25)
    cw = d.textlength(cta, font=cta_font) + 40
    by = fy + 15
    d.rounded_rectangle((lx + 4, by + 4, lx + cw + 4, by + 48 + 4), radius=10, fill=INK)
    d.rounded_rectangle((lx, by, lx + cw, by + 48), radius=10, fill=YELLOW, outline=INK, width=3)
    d.text((lx + 20, by + 24), cta, font=cta_font, fill=INK, anchor='lm')
    d.text((cx1 - 40, fy + 28), '13FARCADE.COM', font=ImageFont.truetype(silk7, 28), fill=INK, anchor='rm')
    d.text((cx1 - 40, fy + 58), 'SEC 공식 13F 기반 · 투자 권유 아님', font=ImageFont.truetype(kr5, 18), fill=MUTED, anchor='rm')

    out = os.path.join(out_dir, f"{t['code']}.png")
    img = img.quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG)
    img.save(out, optimize=True)
    return out


def main():
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(2)
    types_json, font_dir, out_dir = sys.argv[1:]
    with open(types_json, encoding='utf-8') as fh:
        types = json.load(fh)
    fonts = {k: os.path.join(font_dir, f'{k}.ttf') for k in ('kr500', 'kr700', 'kr900', 'silk400', 'silk700')}
    for k, p in fonts.items():
        if not os.path.exists(p):
            sys.exit(f'글꼴이 없습니다: {p}')
    os.makedirs(out_dir, exist_ok=True)
    for t in types:
        print(render(t, fonts, out_dir))


if __name__ == '__main__':
    main()
