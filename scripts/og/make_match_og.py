#!/usr/bin/env python3
"""닮은 구루 찾기 공유 카드 이미지 (1200x630) 만들기 — public/og/match/<거장 id>.png

X·카카오톡이 /match/<거장 id> 주소를 미리 보여 줄 때 쓰는 그림이다.
친구의 종목은 담지 않는다 (주소에도 없다). 거장 이름·회사·초상과 "나도 찾아보기" 안내만 들어간다.
분기마다 바뀌는 숫자(보유 종목·비중)도 넣지 않아 다시 만들 일이 적다. 거장을 새로 추가하면 다시 만든다.

  python3 scripts/og/make_match_og.py scripts/og/match_gurus.json public/og/match

  * match_gurus.json: [{"id", "nameKr", "firmName"}] — 닮은 구루 1등으로 나올 수 있는 거장
    (category guru · 13F 보유 종목 있음 · 초대형 퀀트 제외). public/portraits/<id>.png 가 있어야 한다.
  * 이미지를 만든 거장 id 목록은 src/lib/matchOgIds.js 에 함께 적는다 (없는 거장은 기본 카드 이미지).
  * 글꼴: 한글 WenQuanYi Zen Hei, 숫자·영문 Inter, 픽셀 글자 GNU Unifont (리눅스 fonts-wqy-zenhei · fonts-inter · fonts-unifont)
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
CORAL = (225, 29, 72)
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

KR = os.environ.get('MATCH_OG_KR_FONT', '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc')
LATIN = os.environ.get('MATCH_OG_LATIN_FONT', '/usr/share/fonts/opentype/inter/Inter-Black.otf')
PIXEL = os.environ.get('MATCH_OG_PIXEL_FONT', '/usr/share/fonts/opentype/unifont/unifont.otf')


def kr(size):
    return ImageFont.truetype(KR, size)


def fit(draw, text, path, size, max_w, min_size=24, stroke=0):
    while size > min_size:
        f = ImageFont.truetype(path, size)
        if draw.textlength(text, font=f) + stroke * 2 <= max_w:
            return f
        size -= 2
    return ImageFont.truetype(path, min_size)


def box(draw, xy, fill, radius=14, shadow=8, width=4):
    x0, y0, x1, y1 = xy
    if shadow:
        draw.rounded_rectangle((x0 + shadow, y0 + shadow, x1 + shadow, y1 + shadow), radius=radius, fill=INK)
    draw.rounded_rectangle(xy, radius=radius, fill=fill, outline=INK, width=width)


def bold(draw, xy, text, font, fill, stroke=1, **kw):
    """Zen Hei 는 굵기가 하나라 같은 색 외곽선으로 굵게 보이게 한다"""
    draw.text(xy, text, font=font, fill=fill, stroke_width=stroke, stroke_fill=fill, **kw)


def render(g, out_dir):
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
    pix = ImageFont.truetype(PIXEL, 32)
    d.text((cx0 + 34, hy), '13F ARCADE', font=pix, fill=WHITE, anchor='lm')
    sx = cx0 + 34 + d.textlength('13F ARCADE', font=pix) + 18
    d.rectangle((sx, hy - 4, sx + 8, hy + 4), fill=YELLOW)
    d.text((sx + 26, hy), 'GURU MATCH', font=pix, fill=YELLOW, anchor='lm')
    d.text((cx1 - 34, hy), '1P WIN', font=pix, fill=YELLOW, anchor='rm')

    fy = cy1 - 78

    # 오른쪽: 거장 초상
    pw = 236
    px1 = cx1 - 56
    px0 = px1 - pw
    py0 = hb + 34
    box(d, (px0, py0, px1, py0 + pw), YELLOW, radius=14, shadow=8)
    portrait = Image.open(os.path.join(ROOT, 'public', 'portraits', f"{g['id']}.png")).convert('RGB')
    portrait = portrait.resize((pw - 12, pw - 12), Image.LANCZOS)
    mask = Image.new('L', portrait.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, portrait.size[0] - 1, portrait.size[1] - 1), radius=10, fill=255)
    img.paste(portrait, (px0 + 6, py0 + 6), mask)
    d.rounded_rectangle((px0, py0, px1, py0 + pw), radius=14, outline=INK, width=4)
    mid = (px0 + px1) // 2
    d.text((mid, py0 + pw + 30), 'YOUR MATCH', font=ImageFont.truetype(PIXEL, 22), fill=MUTED, anchor='mm')

    # 왼쪽: 질문 · 거장 이름 · 회사 · 겹침 막대(장식)
    lx = cx0 + 44
    max_w = px0 - lx - 48
    y = hb + 44
    bold(d, (lx, y), '친구의 포트폴리오와 가장 닮은 월가 거장', kr(28), MUTED)
    y += 58
    name_font = fit(d, g['nameKr'], KR, 72, max_w, min_size=44, stroke=2)
    bold(d, (lx, y), g['nameKr'], name_font, INK, stroke=2)
    y += name_font.size + 22
    firm_font = fit(d, g['firmName'], LATIN.replace('Black', 'Bold'), 30, max_w, min_size=20)
    d.text((lx, y), g['firmName'], font=firm_font, fill=(63, 63, 70))
    y += 62
    # 겹침 막대: 숫자는 넣지 않는다 (친구마다 다르다)
    bw = min(max_w, 420)
    d.rounded_rectangle((lx + 4, y + 4, lx + bw + 4, y + 30 + 4), radius=6, fill=INK)
    d.rounded_rectangle((lx, y, lx + bw, y + 30), radius=6, fill=(228, 228, 231), outline=INK, width=3)
    for i in range(7):
        x = lx + 6 + i * 34
        d.rectangle((x, y + 6, x + 26, y + 24), fill=CORAL)
    d.text((lx + bw + 18, y + 15), 'MATCH', font=ImageFont.truetype(PIXEL, 26), fill=CORAL, anchor='lm')
    y += 54
    bold(d, (lx, y), '보유 미국 주식만 넣으면 SEC 13F로 바로 비교', kr(24), MUTED)

    # 아래 띠
    for xx in range(cx0 + 4, cx1 - 4, 16):
        d.line((xx, fy, xx + 8, fy), fill=(161, 161, 170), width=3)
    cta = '나와 닮은 거장은?  내 종목으로 찾기 ▶'
    cta_font = kr(25)
    cw = d.textlength(cta, font=cta_font) + 42
    by = fy + 15
    d.rounded_rectangle((lx + 4, by + 4, lx + cw + 4, by + 48 + 4), radius=10, fill=INK)
    d.rounded_rectangle((lx, by, lx + cw, by + 48), radius=10, fill=YELLOW, outline=INK, width=3)
    bold(d, (lx + 20, by + 24), cta, cta_font, INK, anchor='lm')
    d.text((cx1 - 40, fy + 28), '13FARCADE.COM', font=ImageFont.truetype(PIXEL, 32), fill=INK, anchor='rm')
    d.text((cx1 - 40, fy + 58), 'SEC 공식 13F 기반 · 투자 권유 아님', font=kr(18), fill=MUTED, anchor='rm')

    out = os.path.join(out_dir, f"{g['id']}.png")
    img.quantize(colors=128, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(out, optimize=True)
    return out


def main():
    src, out_dir = sys.argv[1], sys.argv[2]
    gurus = json.load(open(src, encoding='utf-8'))
    os.makedirs(out_dir, exist_ok=True)
    done = []
    for g in gurus:
        if not os.path.exists(os.path.join(ROOT, 'public', 'portraits', f"{g['id']}.png")):
            print(f"초상 없음, 건너뜀: {g['id']}")
            continue
        render(g, out_dir)
        done.append(g['id'])
    ids = ',\n'.join(f"  '{i}'" for i in sorted(done))
    with open(os.path.join(ROOT, 'src', 'lib', 'matchOgIds.js'), 'w', encoding='utf-8') as f:
        f.write(
            '// 자동 생성: scripts/og/make_match_og.py — 공유 카드 이미지(public/og/match/<id>.png)가 있는 거장\n'
            '// 직접 고치지 말고 스크립트를 다시 돌린다. 여기 없는 거장은 기본 카드 이미지(/og-image.png)를 쓴다.\n'
            f'export const MATCH_OG_IDS = [\n{ids},\n];\n'
        )
    print(f'{len(done)}장 → {out_dir}')


if __name__ == '__main__':
    main()
