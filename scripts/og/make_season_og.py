#!/usr/bin/env python3
"""13F 공시 시즌 페이지 공유 카드 (1200x630) — public/og/season.png

X·카카오톡이 /season 주소를 미리 보여 줄 때 쓰는 그림이다. 종목 이름을 넣지 않아 분기마다 다시 만들 필요가 없다.

  python3 scripts/og/make_season_og.py <글꼴_폴더> public/og/season.png

글꼴 폴더에 필요한 파일 (Google Fonts, OFL — 저장소에는 넣지 않는다):
  NotoSansKR 500/700/900 → kr500.ttf kr700.ttf kr900.ttf
  Silkscreen 400/700     → silk400.ttf silk700.ttf
필요: Pillow
"""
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
ROSE = (225, 29, 72)
ROSE_BG = (255, 228, 230)
SKY = (3, 105, 161)
GREEN = (21, 128, 61)


def box(draw, xy, fill, radius=14, shadow=8, outline=INK, width=4):
    x0, y0, x1, y1 = xy
    if shadow:
        draw.rounded_rectangle((x0 + shadow, y0 + shadow, x1 + shadow, y1 + shadow), radius=radius, fill=INK)
    draw.rounded_rectangle(xy, radius=radius, fill=fill, outline=outline, width=width)


def render(fonts, out):
    kr5, kr7, kr9, silk4, silk7 = (fonts[k] for k in ('kr500', 'kr700', 'kr900', 'silk400', 'silk700'))
    img = Image.new('RGB', (W, H), BG)
    d = ImageDraw.Draw(img)
    for y in range(10, H, 22):
        for x in range(10, W, 22):
            d.ellipse((x, y, x + 3, y + 3), fill=DOT)

    cx0, cy0, cx1, cy1 = 48, 44, W - 60, H - 52
    box(d, (cx0, cy0, cx1, cy1), WHITE, radius=18, shadow=12)
    hb = cy0 + 70
    d.rounded_rectangle((cx0, cy0, cx1, hb), radius=18, fill=INK, outline=INK, width=4, corners=(True, True, False, False))
    hy = (cy0 + hb) // 2
    hf = ImageFont.truetype(silk7, 26)
    d.text((cx0 + 34, hy), '13F ARCADE', font=hf, fill=YELLOW, anchor='lm')
    sx = cx0 + 34 + d.textlength('13F ARCADE', font=hf) + 18
    d.rectangle((sx, hy - 4, sx + 8, hy + 4), fill=YELLOW)
    d.text((sx + 26, hy), 'FILING SEASON', font=ImageFont.truetype(silk4, 22), fill=WHITE, anchor='lm')
    # SEC 표시 (분기마다 쓰는 그림이라 LIVE 같은 말은 넣지 않는다)
    lf = ImageFont.truetype(silk7, 24)
    lw = d.textlength('SEC 13F', font=lf)
    lx1 = cx1 - 34
    d.text((lx1, hy), 'SEC 13F', font=lf, fill=WHITE, anchor='rm')
    d.ellipse((lx1 - lw - 30, hy - 8, lx1 - lw - 14, hy + 8), fill=ROSE)

    fy = cy1 - 78

    # 오른쪽: 순위 막대 (종목 이름 없이 모양만)
    rx0, rx1 = cx1 - 400, cx1 - 50
    ry = hb + 40
    box(d, (rx0, ry, rx1, ry + 300), (251, 248, 241), radius=14, shadow=8)
    d.text((rx0 + 24, ry + 30), 'TOP 10 BUYS', font=ImageFont.truetype(silk7, 24), fill=INK, anchor='lm')
    bar_font = ImageFont.truetype(silk7, 20)
    widths = [1.0, 0.92, 0.8, 0.7, 0.62]
    for i, wv in enumerate(widths):
        y = ry + 72 + i * 44
        d.text((rx0 + 36, y + 14), str(i + 1), font=bar_font, fill=INK if i < 3 else MUTED, anchor='mm')
        bx0 = rx0 + 62
        bx1 = bx0 + int((rx1 - 36 - bx0) * wv)
        d.rounded_rectangle((bx0 + 3, y + 3, bx1 + 3, y + 28 + 3), radius=6, fill=INK)
        d.rounded_rectangle((bx0, y, bx1, y + 28), radius=6, fill=ROSE if i == 0 else ROSE_BG, outline=INK, width=3)

    # 왼쪽: 제목
    lx = cx0 + 44
    max_w = rx0 - lx - 40
    y = hb + 40
    d.text((lx, y), '13F 공시 시즌 특집', font=ImageFont.truetype(kr7, 26), fill=MUTED)
    y += 52
    title_font = ImageFont.truetype(kr9, 52)
    for line in ['이번 분기', '월가 구루들이', '가장 많이 산 종목']:
        d.text((lx, y), line, font=title_font, fill=INK)
        y += 64
    # TOP10 강조
    t10 = 'TOP 10'
    tf = ImageFont.truetype(silk7, 40)
    tw = d.textlength(t10, font=tf)
    d.rounded_rectangle((lx, y + 8, lx + tw + 28, y + 62), radius=8, fill=YELLOW, outline=INK, width=3)
    d.text((lx + 14, y + 35), t10, font=tf, fill=INK, anchor='lm')
    sub = '기관별 공시일 · 제출 현황'
    d.text((lx + tw + 48, y + 35), sub, font=ImageFont.truetype(kr7, 24), fill=(63, 63, 70), anchor='lm')

    for xx in range(cx0 + 4, cx1 - 4, 16):
        d.line((xx, fy, xx + 8, fy), fill=(161, 161, 170), width=3)
    cta = '공시 시즌엔 매일 아침 갱신 ▶'
    cta_font = ImageFont.truetype(kr9, 25)
    cw = d.textlength(cta, font=cta_font) + 40
    by = fy + 15
    d.rounded_rectangle((lx + 4, by + 4, lx + cw + 4, by + 48 + 4), radius=10, fill=INK)
    d.rounded_rectangle((lx, by, lx + cw, by + 48), radius=10, fill=YELLOW, outline=INK, width=3)
    d.text((lx + 20, by + 24), cta, font=cta_font, fill=INK, anchor='lm')
    d.text((cx1 - 40, fy + 28), '13FARCADE.COM', font=ImageFont.truetype(silk7, 28), fill=INK, anchor='rm')
    d.text((cx1 - 40, fy + 58), 'SEC 공식 13F · 분기 말 보유 기준 · 투자 권유 아님', font=ImageFont.truetype(kr5, 18), fill=MUTED, anchor='rm')

    os.makedirs(os.path.dirname(out) or '.', exist_ok=True)
    img = img.quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG)
    img.save(out, optimize=True)
    return out


def main():
    if len(sys.argv) != 3:
        print(__doc__)
        sys.exit(2)
    font_dir, out = sys.argv[1:]
    fonts = {k: os.path.join(font_dir, f'{k}.ttf') for k in ('kr500', 'kr700', 'kr900', 'silk400', 'silk700')}
    for p in fonts.values():
        if not os.path.exists(p):
            sys.exit(f'글꼴이 없습니다: {p}')
    print(render(fonts, out))


if __name__ == '__main__':
    main()
