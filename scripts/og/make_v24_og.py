#!/usr/bin/env python3
"""v24 새해 투자 카드 공유 이미지 (1200x630): 대표 1장 + 유형 16장

  node scripts/og/newyear_cards.mjs > /tmp/v24_cards.json
  python3 scripts/og/make_v24_og.py /tmp/v24_cards.json <글꼴_폴더> public/og

글꼴과 준비물은 make_v23_og.py 와 같다.
"""
import json
import os
import sys

from make_v23_og import Card, GOLD, H, INK, MUTED, ROSE, S, W, WHITE, rgb

FUN = '재미로 보는 새해 카드 · 투자 권유 아님'


def sheep(c, art, x, y, cell):
    for p in art['cells']:
        x0, y0 = (x + p['x'] * cell) * S, (y + p['y'] * cell) * S
        c.d.rectangle((x0, y0, x0 + cell * S - 1, y0 + cell * S - 1), fill=rgb(p['fill']))


def back(c, x, y, w, h, year, art=None):
    """뒤집힌 카드 한 장"""
    c.box(x, y, x + w, y + h, ROSE, r=14, shadow=7)
    c.d.rounded_rectangle(((x + 10) * S, (y + 10) * S, (x + w - 10) * S, (y + h - 10) * S), 9 * S, outline=GOLD, width=3 * S)
    r = w * 0.3
    cx, cy = x + w / 2, y + h * 0.42
    c.d.ellipse(((cx - r) * S, (cy - r) * S, (cx + r) * S, (cy + r) * S), fill=GOLD)
    if art:
        cell = r * 1.42 / art['w']
        sheep(c, art, cx - art['w'] * cell / 2, cy - art['h'] * cell / 2, cell)
    c.text(cx, y + h * 0.8, str(year), c.font('arc', w * 0.17), GOLD)


def main():
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    d = json.load(open(sys.argv[1], encoding='utf-8'))
    fd, out = sys.argv[2], sys.argv[3]
    fonts = {'bold': 'Pretendard-Bold.otf', 'extra': 'Pretendard-ExtraBold.otf', 'black': 'Pretendard-Black.otf', 'arc': 'ChakraPetch-700.ttf'}
    fonts = {k: os.path.join(fd, v) for k, v in fonts.items()}
    year, art = d['year'], d['sheep']

    c = Card(fonts)
    c.frame(ROSE, WHITE, f'13F ARCADE · NEW YEAR {year}', '3 CARDS')
    for i in range(3):
        back(c, 88 + i * 158, 160, 136, 218, year, art)
    c.text(872, 188, d['label'], c.font('extra', 30), ROSE)
    c.text(872, 250, '새해 투자 카드', c.font('black', 60))
    c.text(872, 326, '한 장 뽑아 볼래?', c.font('black', 50))
    c.pill((W - 12) / 2, 446, '올해의 미션 + 나를 도와줄 거장', 36, max_w=900)
    c.foot(FUN)
    c.save(os.path.join(out, 'newyear.png'))

    for k in d['cards']:
        c = Card(fonts)
        c.frame(ROSE, WHITE, f'13F ARCADE · NEW YEAR {year}', k['file'])
        c.portrait(k['helper']['id'], 88, 144, 248, k['helper']['frame'])
        sheep(c, art, W - 60 - 170, 130, 8)
        c.text(380, 176, f"{k['me']['name']}형의 {year}", c.fit(f"{k['me']['name']}형의 {year}", 'extra', 32, 520), ROSE, 'lm')
        c.text(380, 238, '올해 도와줄 거장은', c.font('black', 46), INK, 'lm')
        c.text(380, 312, k['helper']['name'], c.fit(k['helper']['name'], 'black', 68, 700), INK, 'lm')
        c.text(380, 374, f"조심할 습관: {k['watch']}", c.fit(f"조심할 습관: {k['watch']}", 'bold', 27, 730, 18), MUTED, 'lm')
        c.pill((W - 12) / 2, 462, '너는 무슨 카드가 나올까?', 36, max_w=900)
        c.foot(FUN)
        c.save(os.path.join(out, 'newyear', f"{k['file']}.png"))
    print(f"새해 카드 {len(d['cards'])}장 · 대표 1장")


if __name__ == '__main__':
    main()
