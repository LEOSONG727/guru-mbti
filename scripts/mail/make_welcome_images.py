#!/usr/bin/env python3
"""v20 웰컴 메일 그림 만들기 → public/mail/

  python3 scripts/mail/make_welcome_images.py <글꼴_폴더>

  - welcome-hero.jpg : 'SELECT YOUR GURU' 캐릭터 선택 화면 (1200px, 메일 폭의 2배)
  - guru/<id>.jpg    : 구루 초상 47장 (240px). 메일 앱이 webp·svg 를 못 그리는 경우가 있어 JPG 로 둔다.

글꼴 폴더: Silkscreen 700 → silk700.ttf (Google Fonts, OFL — 저장소에는 넣지 않는다). 필요: Pillow
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
PORTRAITS = os.path.join(ROOT, 'public', 'portraits')
OUT = os.path.join(ROOT, 'public', 'mail')

INK = (24, 24, 27)
WHITE = (255, 255, 255)
YELLOW = (253, 230, 138)
ROSE = (225, 29, 72)
LINE = (63, 63, 70)

# 캐릭터 선택 화면에 앉힐 자리 (7칸 × 3줄, 가운데가 선택된 1P)
GRID = [
    ['andreas-halvorsen', 'cathie-wood', 'christopher-hohn', 'joel-greenblatt', 'george-soros', 'bill-ackman', 'saudi-pif'],
    ['howard-marks', 'nps', 'michael-burry', 'warren-buffett', 'dragoneer', 'ray-dalio', 'philippe-laffont'],
    ['two-sigma', 'baillie-gifford', 'stanley-druckenmiller', 'chase-coleman', 'li-lu', 'seth-klarman', 'terry-smith'],
]


def portrait(guru_id, size):
    return Image.open(os.path.join(PORTRAITS, f'{guru_id}.png')).convert('RGB').resize((size, size), Image.LANCZOS)


def text(d, xy, s, font, fill, shadow=None, offset=6, anchor='mm'):
    if shadow:
        d.text((xy[0] + offset, xy[1] + offset), s, font=font, fill=shadow, anchor=anchor)
    d.text(xy, s, font=font, fill=fill, anchor=anchor)


def hero(font_path):
    w, h = 1200, 740
    tile, gap = 148, 14
    img = Image.new('RGB', (w, h), INK)
    d = ImageDraw.Draw(img)
    for y in range(0, h, 20):  # 은은한 격자
        d.line((0, y, w, y), fill=(32, 32, 37), width=2)
    text(d, (w // 2, 70), 'NEW PLAYER JOINED!', ImageFont.truetype(font_path, 72), YELLOW, shadow=ROSE)
    text(d, (w // 2, 142), 'SELECT YOUR GURU', ImageFont.truetype(font_path, 40), WHITE)

    x0 = (w - (7 * tile + 6 * gap)) // 2
    y0 = 206
    selected = None
    for r, row in enumerate(GRID):
        for c, guru_id in enumerate(row):
            x, y = x0 + c * (tile + gap), y0 + r * (tile + gap)
            if (r, c) == (1, 3):
                selected = (x, y, guru_id)
                continue
            d.rectangle((x - 5, y - 5, x + tile + 4, y + tile + 4), fill=LINE)
            img.paste(portrait(guru_id, tile), (x, y))
    # 선택된 캐릭터: 크게 튀어나오고 노란 테두리 + 1P 표시
    x, y, guru_id = selected
    grow = 34
    x, y, size = x - grow, y - grow, tile + grow * 2
    d.rectangle((x - 12, y - 12, x + size + 21, y + size + 21), fill=INK)
    d.rectangle((x - 12, y - 12, x + size + 11, y + size + 11), fill=YELLOW)
    img.paste(portrait(guru_id, size), (x, y))
    d.rectangle((x - 12, y - 12, x + 84, y + 40), fill=ROSE)
    text(d, (x + 36, y + 12), '1P', ImageFont.truetype(font_path, 44), WHITE)
    return img


def main():
    font_path = os.path.join(sys.argv[1], 'silk700.ttf')
    os.makedirs(os.path.join(OUT, 'guru'), exist_ok=True)
    hero(font_path).save(os.path.join(OUT, 'welcome-hero.jpg'), quality=84, optimize=True, progressive=True)
    for name in sorted(os.listdir(PORTRAITS)):
        guru_id, ext = os.path.splitext(name)
        if ext == '.png' and not guru_id.startswith('bonus-'):
            portrait(guru_id, 240).save(os.path.join(OUT, 'guru', f'{guru_id}.jpg'), quality=82, optimize=True)


if __name__ == '__main__':
    main()
