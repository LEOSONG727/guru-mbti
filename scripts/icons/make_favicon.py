"""사이트 로고(검은 둥근 사각형 + 노란 픽셀 '13F' + 빨간 그림자)와 같은 모양의 탭 아이콘을 만든다.

  python3 scripts/icons/make_favicon.py

만드는 파일 (public/):
  favicon.svg           브라우저 탭 (투명 배경)
  favicon.ico           예전 브라우저·검색 결과용 16/32/48
  apple-touch-icon.png  아이폰 홈 화면 180x180 (크림색 배경)
  icon-192.png / icon-512.png  안드로이드 홈 화면 (site.webmanifest)
글꼴 파일 없이 픽셀 글자를 직접 그려서 어디서나 똑같이 보인다.
"""
from pathlib import Path
from PIL import Image, ImageDraw

INK, YELLOW, RED, CREAM = '#18181B', '#FDE68A', '#F43F5E', '#F6F2E9'
GLYPHS = {
    '1': ['.X.', 'XX.', '.X.', '.X.', 'XXX'],
    '3': ['XXX.', '...X', '.XX.', '...X', 'XXX.'],
    'F': ['XXXX', 'X...', 'XXX.', 'X...', 'X...'],
}
TEXT = '13F'

# 64 단위 격자: 그림자 6칸, 상자 56칸, 글자 한 칸 3
BOX, SHADOW, RADIUS, UNIT = 56, 6, 9, 3


def pixels():
    """(x, y) 글자 칸 목록과 글자 전체 너비·높이."""
    out, x = [], 0
    for i, ch in enumerate(TEXT):
        rows = GLYPHS[ch]
        for y, row in enumerate(rows):
            for dx, c in enumerate(row):
                if c == 'X':
                    out.append((x + dx, y))
        x += len(rows[0]) + (1 if i < len(TEXT) - 1 else 0)
    return out, x, 5


def layout(offset=0):
    cells, w, h = pixels()
    ox = offset + (BOX - w * UNIT) // 2  # 정수 칸에 맞춰 글자가 번지지 않게
    oy = offset + (BOX - h * UNIT) // 2
    return cells, ox, oy


def svg():
    cells, ox, oy = layout()
    rects = ''.join(
        f'<rect x="{ox + x * UNIT:g}" y="{oy + y * UNIT:g}" width="{UNIT}" height="{UNIT}"/>' for x, y in cells
    )
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" shape-rendering="crispEdges">'
        f'<rect x="{SHADOW}" y="{SHADOW}" width="{BOX}" height="{BOX}" rx="{RADIUS}" fill="{RED}" shape-rendering="geometricPrecision"/>'
        f'<rect width="{BOX}" height="{BOX}" rx="{RADIUS}" fill="{INK}" shape-rendering="geometricPrecision"/>'
        f'<g fill="{YELLOW}">{rects}</g></svg>\n'
    )


def raster(size, bg=None, pad=0.0):
    """64 격자를 size 픽셀로. pad는 가장자리 여백 비율(홈 화면 아이콘용)."""
    big = 1024
    img = Image.new('RGBA', (big, big), bg or (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    inner = big * (1 - 2 * pad)
    s = inner / 64
    o = big * pad + (inner - (BOX + SHADOW) * s) / 2  # 그림자까지 가운데
    r = RADIUS * s
    d.rounded_rectangle([o + SHADOW * s, o + SHADOW * s, o + (SHADOW + BOX) * s, o + (SHADOW + BOX) * s], r, fill=RED)
    d.rounded_rectangle([o, o, o + BOX * s, o + BOX * s], r, fill=INK)
    cells, ox, oy = layout()
    for x, y in cells:
        x0, y0 = o + (ox + x * UNIT) * s, o + (oy + y * UNIT) * s
        d.rectangle([x0, y0, x0 + UNIT * s - 1, y0 + UNIT * s - 1], fill=YELLOW)
    return img.resize((size, size), Image.LANCZOS)


def main():
    pub = Path(__file__).resolve().parents[2] / 'public'
    (pub / 'favicon.svg').write_text(svg())
    raster(48).save(pub / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])
    raster(180, bg=CREAM, pad=0.12).convert('RGB').save(pub / 'apple-touch-icon.png', optimize=True)
    for n in (192, 512):
        raster(n, bg=CREAM, pad=0.12).convert('RGB').save(pub / f'icon-{n}.png', optimize=True)
    print('ok')


if __name__ == '__main__':
    main()
