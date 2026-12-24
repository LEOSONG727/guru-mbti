#!/usr/bin/env python3
"""v23 공유 카드 이미지 (1200x630): 투자 궁합 136쌍 + 초대장 16장 + 궁합·예측 게임·타임머신 대표 이미지

  node scripts/og/duo_cards.mjs > /tmp/v23_cards.json
  python3 scripts/og/make_v23_og.py /tmp/v23_cards.json <글꼴_폴더> public/og

글꼴 폴더에 필요한 파일 (OFL — 저장소에는 넣지 않는다):
  Pretendard-Bold.otf Pretendard-ExtraBold.otf Pretendard-Black.otf  (npm: pretendard)
  ChakraPetch-700.ttf                                                (npm: @fontsource/chakra-petch 를 TTF 로 변환)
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
GOLD = (253, 230, 138)
ROSE = (225, 29, 72)
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FUN = '재미로 보는 투자 성향 궁합 · 투자 권유 아님'
S = 2  # 두 배로 그려 줄인다 (모서리·글자 매끈하게)


def rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


class Card:
    def __init__(self, fonts):
        self.fonts = fonts
        self.img = Image.new('RGB', (W * S, H * S), BG)
        self.d = ImageDraw.Draw(self.img)
        for y in range(10, H, 22):
            for x in range(10, W, 22):
                self.d.ellipse((x * S, y * S, (x + 3) * S, (y + 3) * S), fill=DOT)

    def font(self, key, size):
        return ImageFont.truetype(self.fonts[key], int(size * S))

    def fit(self, text, key, size, max_w, low=20):
        while size > low and self.d.textlength(text, font=self.font(key, size)) > max_w * S:
            size -= 1
        return self.font(key, size)

    def box(self, x0, y0, x1, y1, fill, r=16, line=4, shadow=8, corners=None):
        kw = {'corners': corners} if corners else {}
        if shadow:
            self.d.rounded_rectangle(((x0 + shadow) * S, (y0 + shadow) * S, (x1 + shadow) * S, (y1 + shadow) * S), r * S, fill=INK, **kw)
        self.d.rounded_rectangle((x0 * S, y0 * S, x1 * S, y1 * S), r * S, fill=fill, outline=INK if line else None, width=line * S, **kw)

    def text(self, x, y, s, font, fill=INK, anchor='mm'):
        self.d.text((x * S, y * S), s, font=font, fill=fill, anchor=anchor)

    def portrait(self, gid, x, y, size, frame):
        self.box(x, y, x + size, y + size, rgb(frame), r=16)
        im = Image.open(os.path.join(ROOT, 'public', 'portraits', f'{gid}.png')).convert('RGBA')
        n = (size - 8) * S
        k = n / min(im.size)
        im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
        im = im.crop(((im.width - n) // 2, 0, (im.width - n) // 2 + n, n))
        mask = Image.new('L', (n, n), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, n - 1, n - 1), 12 * S, fill=255)
        base = Image.new('RGBA', (n, n), rgb(frame) + (255,))
        base.alpha_composite(im)
        self.img.paste(base.convert('RGB'), ((x + 4) * S, (y + 4) * S), mask)
        self.d.rounded_rectangle((x * S, y * S, (x + size) * S, (y + size) * S), 16 * S, outline=INK, width=4 * S)

    def frame(self, color, on, left, right):
        self.box(44, 40, W - 56, H - 52, WHITE, r=20, shadow=12)
        self.box(44, 40, W - 56, 108, color, r=20, shadow=0, corners=(True, True, False, False))
        f = self.font('arc', 27)
        self.text(78, 75, left, f, on, 'lm')
        self.text(W - 90, 75, right, f, on, 'rm')

    def pill(self, cx, cy, s, size=38, fill=GOLD, max_w=680):
        f = self.fit(s, 'black', size, max_w)
        w = self.d.textlength(s, font=f) / S + 52
        self.box(cx - w / 2, cy - 33, cx + w / 2, cy + 33, fill, r=12, shadow=5)
        self.text(cx, cy + 1, s, f)

    def foot(self, note='SEC 공식 13F 기반 · 투자 권유 아님'):
        self.text(W - 90, H - 80, '13farcade.com', self.font('arc', 24), MUTED, 'rm')
        self.text(78, H - 80, note, self.font('bold', 19), MUTED, 'lm')

    def save(self, path):
        out = self.img.resize((W, H), Image.LANCZOS)
        out = out.quantize(colors=72, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        out.save(path, compress_level=9)


def joiner(c, cx, cy, r=34):
    c.d.ellipse(((cx - r) * S, (cy - r) * S, (cx + r) * S, (cy + r) * S), fill=GOLD, outline=INK, width=4 * S)
    k = 11
    for a, b in (((-k, -k), (k, k)), ((-k, k), (k, -k))):
        c.d.line(((cx + a[0]) * S, (cy + a[1]) * S, (cx + b[0]) * S, (cy + b[1]) * S), fill=INK, width=7 * S)


def pair(p, fonts, out):
    c = Card(fonts)
    c.frame(rgb(p['color']), rgb(p['onColor']), '13F ARCADE · INVESTOR DUO', f"RANK {p['grade']}")
    for t, x in ((p['a'], 96), (p['b'], W - 108 - 252)):
        c.portrait(t['id'], x, 146, 252, t['frame'])
        c.text(x + 126, 434, t['name'], c.fit(t['name'], 'black', 31, 270))
        c.text(x + 126, 470, t['type'], c.fit(t['type'], 'bold', 21, 280, 15), MUTED)
    cx = (W - 12) / 2
    c.text(cx, 182, '투자 궁합', c.font('extra', 30), MUTED)
    c.text(cx, 290, f"{p['score']}%", c.font('arc', 150))
    c.pill(cx, 428, p['title'], 36, max_w=350)
    c.foot(FUN)
    c.save(os.path.join(out, 'duo', f"{p['file']}.png"))


def invite(t, fonts, out):
    c = Card(fonts)
    c.frame(rgb(t['color']), rgb(t['onColor']), '13F ARCADE · INVESTOR DUO', t['code'])
    c.portrait(t['id'], 88, 140, 210, t['frame'])
    c.text(193, 380, t['name'], c.fit(t['name'], 'black', 29, 240))
    c.box(400, 140, 610, 350, GOLD, r=16)
    c.text(505, 248, '?', c.font('arc', 120))
    c.text(505, 380, '너는 어떤 형?', c.font('black', 29))
    joiner(c, 349, 245)
    c.text(900, 176, '투자 궁합 신청', c.font('extra', 32), ROSE)
    c.text(900, 236, '우리 투자 궁합', c.font('black', 54))
    c.text(900, 304, '몇 %일까?', c.font('black', 54))
    c.text(900, 366, '12문항이면 바로 나와요', c.font('bold', 26), MUTED)
    c.pill((W - 12) / 2, 462, f"친구는 {t['type']}", 34, max_w=900)
    c.foot(FUN)
    c.save(os.path.join(out, 'duo', f"{t['file']}.png"))


def main():
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    cards = json.load(open(sys.argv[1], encoding='utf-8'))
    fd, out = sys.argv[2], sys.argv[3]
    fonts = {'bold': 'Pretendard-Bold.otf', 'extra': 'Pretendard-ExtraBold.otf', 'black': 'Pretendard-Black.otf', 'arc': 'ChakraPetch-700.ttf'}
    fonts = {k: os.path.join(fd, v) for k, v in fonts.items()}
    for p in fonts.values():
        if not os.path.exists(p):
            sys.exit(f'글꼴이 없습니다: {p}')
    for p in cards['pairs']:
        pair(p, fonts, out)
    for t in cards['invites']:
        invite(t, fonts, out)

    # 대표 이미지 3장
    mid = (W - 12) / 2
    c = Card(fonts)
    c.frame(ROSE, WHITE, '13F ARCADE · INVESTOR DUO', '16 TYPES')
    c.portrait('warren-buffett', 96, 150, 240, '#D9F5E1')
    c.portrait('cathie-wood', W - 108 - 240, 150, 240, '#DCE8FD')
    c.text(mid, 196, '투자 MBTI 궁합', c.font('extra', 32), ROSE)
    c.text(mid, 264, '우리 투자 궁합', c.font('black', 56))
    c.text(mid, 336, '몇 %일까?', c.font('black', 56))
    c.text(216, 422, '워런 버핏형', c.font('black', 30))
    c.text(W - 228, 422, '캐시 우드형', c.font('black', 30))
    c.pill(mid, 440, '12문항 · 2분 · 무료', 32)
    c.foot(FUN)
    c.save(os.path.join(out, 'duo.png'))

    c = Card(fonts)
    c.frame(ROSE, WHITE, '13F ARCADE · 13F PREDICT', 'LOCK IN')
    for i, (gid, name, fr) in enumerate((('warren-buffett', '버핏', '#D9F5E1'), ('nps', '국민연금', '#FCEBC8'), ('bill-ackman', '애크먼', '#FDDDE3'))):
        x = 88 + i * 172
        c.portrait(gid, x, 152, 150, fr)
        c.text(x + 75, 334, name, c.font('black', 25))
    c.text(888, 178, '13F 예측 게임', c.font('extra', 32), ROSE)
    c.text(888, 244, '거장들의', c.font('black', 58))
    c.text(888, 318, '다음 매매는?', c.font('black', 58))
    c.pill(mid, 440, '공시 전에 맞히고, 공시 뜨면 자동 채점', 36, max_w=900)
    c.foot()
    c.save(os.path.join(out, 'predict.png'))

    c = Card(fonts)
    c.frame(INK, GOLD, '13F ARCADE · TIME MACHINE', '1 YEAR AGO')
    c.portrait('warren-buffett', 96, 150, 250, '#D9F5E1')
    c.text(221, 432, '버핏을 따라 샀다면?', c.font('black', 27))
    c.text(410, 186, '13F 따라사기 타임머신', c.font('extra', 32), ROSE, 'lm')
    c.text(410, 258, '1년 전 내 1,000만 원,', c.font('black', 58), INK, 'lm')
    c.text(410, 334, '지금은 얼마일까?', c.font('black', 58), INK, 'lm')
    c.pill(745, 432, '45일 늦은 공시의 값까지 계산', 34)
    c.foot()
    c.save(os.path.join(out, 'timemachine.png'))
    print(f"궁합 {len(cards['pairs'])}장 · 초대장 {len(cards['invites'])}장 · 대표 이미지 3장")


if __name__ == '__main__':
    main()
