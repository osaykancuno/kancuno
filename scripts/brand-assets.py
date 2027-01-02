"""Generate the site's icons and share image from the K4NCUN0 logo.

    python scripts/brand-assets.py

Inputs : public/kancuno-logo.png (the 3D logo render)
         Archivo + JetBrains Mono fonts: taken from .next/static/media after a
         `npm run build` (next/font downloads them), else Arial Black / Consolas.
Outputs: src/app/icon.svg        flat vector mark (browser tab icon; replaces icon.png)
         src/app/favicon.ico     16/32/48 px, drawn from the same flat mark
         src/app/apple-icon.png  180 px, the 3D logo (home-screen icon)
         public/og.png           1200x630 share image (X, Telegram, WhatsApp...)
         public/icons/           192/512 px, home-screen icons on Android (kancuno.webmanifest)
         src/app/klab/icon.png, apple-icon.png, public/klab/favicon.ico, icon-*.png, maskable-512.png
                                 the icons of k1n0.art (THE K.LAB's own mark; klab/klab.webmanifest)

    python scripts/brand-assets.py lab   # only the icons of THE K.LAB

The share images of THE K.LAB, one a page, are made by scripts/og-cards.cjs.
"""

import glob
import math
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
YELLOW = (251, 197, 0)
INK = (21, 18, 14)
PINK = (252, 152, 202)
PURPLE = (149, 89, 187)

# Flat mark, same geometry as src/components/experience/LogoMark.tsx (32-unit box)
CUBES = [
    (9.3, 0.8, INK), (16.3, 0.8, INK),
    (5.8, 6.4, INK), (12.8, 6.4, PURPLE), (19.8, 6.4, INK),
    (9.3, 12.0, PINK), (16.3, 12.0, PINK),
]
CUBE, CUBE_R = 6.4, 1.3
ARMS = [((7.5, 17.5), (24.5, 30.0)), ((24.5, 17.5), (7.5, 30.0))]
ARM_W = 4.6
# Square viewBox around the mark, with breathing room
VB_X, VB_Y, VB_S = -1.6, -1.2, 35.2


def hexc(c):
    return '#%02x%02x%02x' % c


def write_svg():
    cubes = '\n'.join(
        f'  <rect x="{x}" y="{y}" width="{CUBE}" height="{CUBE}" rx="{CUBE_R}" fill="{hexc(c)}"/>'
        for x, y, c in CUBES
    )
    arms = ' '.join(f'M{a[0]} {a[1]} L{b[0]} {b[1]}' for a, b in ARMS)
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="{VB_X} {VB_Y} {VB_S} {VB_S}">
  <rect x="{VB_X}" y="{VB_Y}" width="{VB_S}" height="{VB_S}" rx="8" fill="{hexc(YELLOW)}"/>
  <path d="{arms}" stroke="{hexc(INK)}" stroke-width="{ARM_W}" stroke-linecap="round"/>
{cubes}
</svg>
'''
    with open(os.path.join(ROOT, 'src/app/icon.svg'), 'w', encoding='utf-8') as f:
        f.write(svg)


def draw_mark(size, rounded=True):
    """Rasterise the flat mark at `size` px (drawn 8x larger, then downsampled)."""
    big = size * 8
    k = big / VB_S
    to = lambda x, y: ((x - VB_X) * k, (y - VB_Y) * k)
    img = Image.new('RGBA', (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((0, 0, big - 1, big - 1), radius=(8 * k if rounded else 0), fill=YELLOW)
    w = ARM_W * k
    for a, b in ARMS:
        pa, pb = to(*a), to(*b)
        d.line([pa, pb], fill=INK, width=round(w))
        for p in (pa, pb):
            d.ellipse((p[0] - w / 2, p[1] - w / 2, p[0] + w / 2, p[1] + w / 2), fill=INK)
    for x, y, c in CUBES:
        x0, y0 = to(x, y)
        d.rounded_rectangle((x0, y0, x0 + CUBE * k, y0 + CUBE * k), radius=CUBE_R * k, fill=c)
    return img.resize((size, size), Image.LANCZOS)


def write_favicon():
    sizes = [16, 32, 48]
    base = draw_mark(256)
    base.save(os.path.join(ROOT, 'src/app/favicon.ico'), sizes=[(s, s) for s in sizes])


def logo_cut(scale):
    """The 3D logo at `scale`, with the mask that lifts the figure and its whole shadow off the render's
    yellow (no crop edge); the frame's corner bars fade out."""
    logo = Image.open(os.path.join(ROOT, 'public/kancuno-logo.png')).convert('RGB')
    logo = logo.resize((round(logo.width * scale), round(logo.height * scale)), Image.LANCZOS)
    mask = Image.new('L', logo.size)
    px, mp, c = logo.load(), mask.load(), 200 * scale
    for y in range(logo.height):
        for x in range(logo.width):
            r, g, b = px[x, y]
            key = (((r - 251) ** 2 + (g - 197) ** 2 + b ** 2) ** 0.5 - 22) * 4
            frame = (272 - (abs(x - c) + abs(y - c)) / scale) / 32  # the bars start 280 px from the centre
            mp[x, y] = round(max(0, min(255, key)) * max(0, min(1, frame)))
    return logo, mask


def logo_square(side, height):
    """The 3D logo on its yellow, the figure `height` (0-1) of the side."""
    s = side * height / 344  # the figure is 344 px tall in the render, its middle at (200, 190)
    fig, mask = logo_cut(s)
    canvas = Image.new('RGB', (side, side), YELLOW)
    canvas.paste(fig, (round(side / 2 - 200 * s), round(side / 2 - 190 * s)), mask)
    return canvas


def write_apple_icon():
    logo_square(360, 0.86).resize((180, 180), Image.LANCZOS).save(os.path.join(ROOT, 'src/app/apple-icon.png'), optimize=True)


def write_app_icons():
    """The home-screen icons of kancuno.com on Android (public/kancuno.webmanifest)."""
    out = os.path.join(ROOT, 'public/icons')
    os.makedirs(out, exist_ok=True)
    big = logo_square(512, 0.86)
    rounded(big).save(os.path.join(out, 'icon-512.png'), optimize=True)
    rounded(big.resize((192, 192), Image.LANCZOS)).save(os.path.join(out, 'icon-192.png'), optimize=True)
    logo_square(512, 0.66).save(os.path.join(out, 'maskable-512.png'), optimize=True)  # Android cuts it to a circle


def rounded(img, r=0.22):
    """The same picture with round corners, as the mark in the sites' own headers."""
    w = img.width
    m = Image.new('L', (w * 4, w * 4), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, w * 4 - 1, w * 4 - 1), radius=r * w * 4, fill=255)
    out = img.convert('RGBA')
    out.putalpha(m.resize((w, w), Image.LANCZOS))
    return out


def font(kind, size, weight=900, width=125):
    media = glob.glob(os.path.join(ROOT, '.next/static/media/*.p.woff2'))
    for path in media:
        try:
            f = ImageFont.truetype(path, size)
        except OSError:
            continue
        family = f.getname()[0]
        if kind == 'display' and family.startswith('Archivo'):
            f.set_variation_by_axes([weight, width])
            return f
        if kind == 'mono' and family.startswith('JetBrains'):
            f.set_variation_by_axes([weight])
            return f
    fallback = 'C:/Windows/Fonts/ariblk.ttf' if kind == 'display' else 'C:/Windows/Fonts/consolab.ttf'
    return ImageFont.truetype(fallback, size)


def write_og():
    W, H = 1200, 630
    img = Image.new('RGB', (W, H), YELLOW)

    # The 3D figure on the right, 520 px tall, with its whole shadow
    s = 520 / 344
    fig, mask = logo_cut(s)
    fig = fig.filter(ImageFilter.UnsharpMask(radius=1.2, percent=50))
    img.paste(fig, (round(W - 96 - 312 * s), round(55 - 18 * s)), mask)

    d = ImageDraw.Draw(img)
    x0 = 72
    mono = font('mono', 22, 700)
    d.text((x0, 84), 'K4NCUN0  —  ARTIST & BUILDER ON-CHAIN', font=mono, fill=INK)

    big = font('display', 92)
    d.text((x0, 160), 'OSAY', font=big, fill=INK)
    d.text((x0, 256), 'KANCUNO', font=big, fill=INK)

    # pink + purple tag squares, as in the site's chapter index
    sq = 16
    d.rounded_rectangle((x0, 432, x0 + sq, 432 + sq), radius=4, fill=PURPLE)
    d.rounded_rectangle((x0 + sq + 6, 432, x0 + 2 * sq + 6, 432 + sq), radius=4, fill=PINK)
    small = font('mono', 22, 700)
    d.text((x0 + 2 * sq + 22, 427), 'BUILDING SOMETHING NEW', font=small, fill=INK)

    url = font('display', 30, 800, 112)
    d.text((x0, 520), 'kancuno.com', font=url, fill=INK)

    img.save(os.path.join(ROOT, 'public/og.png'), optimize=True)


# The flat K of THE K.LAB, same numbers as src/lib/lab/base.ts (100-unit canvas)
LAB_HEAD = [(38.5, 23, INK), (50.5, 23, INK), (32.5, 33, INK), (44.5, 33, PURPLE), (56.5, 33, INK),
            (38.5, 43, PINK), (50.5, 43, PINK)]
LAB_BAR = dict(cx=50, cy=63, length=44, thickness=7.75, angle=36)
LAB_BG = (15, 13, 10)
CREAM = (255, 246, 220)
LIME = (200, 240, 74)


def draw_lab_k(size):
    """The original K of THE K.LAB (lattice diamond, flat figure) at `size` px."""
    big = size * 4
    k = big / 100
    img = Image.new('RGB', (big, big), YELLOW)
    d = ImageDraw.Draw(img)
    h, w = 57.6 * k, 5.3 * k
    c = 50 * k
    pts = [(c, c - h), (c + h, c), (c, c + h), (c - h, c), (c, c - h)]
    d.line(pts, fill=INK, width=round(w), joint='curve')
    r = LAB_BAR['thickness'] / 2
    half = LAB_BAR['length'] / 2 - r
    for s in (1, -1):
        a = math.radians(s * LAB_BAR['angle'])
        dx, dy = math.cos(a) * half, math.sin(a) * half
        p1 = ((LAB_BAR['cx'] - dx) * k, (LAB_BAR['cy'] - dy) * k)
        p2 = ((LAB_BAR['cx'] + dx) * k, (LAB_BAR['cy'] + dy) * k)
        d.line([p1, p2], fill=INK, width=round(LAB_BAR['thickness'] * k))
        for px, py in (p1, p2):
            d.ellipse((px - r * k, py - r * k, px + r * k, py + r * k), fill=INK)
    for x, y, col in LAB_HEAD:
        d.rounded_rectangle((x * k, y * k, (x + 11) * k, (y + 10) * k), radius=1.6 * k, fill=col)
    return img.resize((size, size), Image.LANCZOS)


def figure_mask(fig):
    """Alpha mask of the figure in a crop of the logo artwork."""
    w, h = fig.size
    px = fig.load()
    a = [[0.0] * w for _ in range(h)]
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            dist = abs(r - YELLOW[0]) + abs(g - YELLOW[1]) + abs(b - YELLOW[2])
            a[y][x] = min(1.0, max(0.0, (dist - 18) / 70))
    keep = [[False] * w for _ in range(h)]
    stack = [(w // 2, h // 2)]
    while stack:
        x, y = stack.pop()
        if x < 0 or y < 0 or x >= w or y >= h or keep[y][x] or a[y][x] < 0.12:
            continue
        keep[y][x] = True
        stack += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
    m = Image.new('L', (w, h), 0)
    mp = m.load()
    for y in range(h):
        for x in range(w):
            if keep[y][x]:
                edge = min(x, y, w - 1 - x, h - 1 - y)  # the shadow runs past the crop: fade it out
                mp[x, y] = round(a[y][x] * min(1.0, edge / 10) * 255)
    return m.filter(ImageFilter.GaussianBlur(0.6))


LAB_MARK = os.path.join(ROOT, 'public/klab/k1n0-mark.png')  # THE K.LAB's logo on its black, 960 px, drawn from public/klab/logo.svg; not the K4NCUN0 logo


def lab_mark(size, crop=False):
    """The mark of THE K.LAB at `size` px; crop=True frames the figure tighter (small icons)."""
    m = Image.open(LAB_MARK).convert('RGB')
    if crop:
        w = m.size[0]
        c = round(w * 0.88)  # the figure fills 0.7 of the picture's height, centred
        o = (w - c) // 2
        m = m.crop((o, o, o + c, o + c))
    return m.resize((size, size), Image.LANCZOS)


# The mark for the browser's tab: the logo in its own proportions (public/klab/logo.svg: blocks 6 by 4, 1.5 apart, over an
# X whose bars are 24 by 5.6 and cross at 24.6), as large as the square allows. At 16 px its blocks go to whole pixels.
LOGO_BLOCKS = [(5.25, 4, CREAM), (12.75, 4, CREAM), (1.5, 9.5, CREAM), (9, 9.5, PINK), (16.5, 9.5, CREAM), (5.25, 15, LIME), (12.75, 15, LIME)]
LOGO_TALL = 30.7  # from the top of the head to the feet of the X


def tab_mark(size):
    """THE K.LAB's mark at `size` px, for a browser's tab."""
    s = max(1, 768 // size)  # drawn large, then brought down
    k = size / 16 * 0.49 if size == 16 else size * 0.94 / LOGO_TALL
    x0, y0 = (7.5 - 12 * k, 10.7 - 24.6 * k) if size == 16 else (size / 2 - 12 * k, size * 0.03 - 4 * k)
    blocks = [(x0 + x * k, y0 + y * k, 6 * k, 4 * k, c) for x, y, c in LOGO_BLOCKS]
    if size == 16:
        blocks = [(x, y, 3, 2, c) for (x, y), (_, _, c) in zip([(4, 0), (8, 0), (2, 3), (6, 3), (10, 3), (4, 6), (8, 6)], LOGO_BLOCKS)]
    img = Image.new('RGB', (size * s, size * s), LAB_BG)
    d = ImageDraw.Draw(img)
    cx, cy, a, b, r = x0 + 12 * k, y0 + 24.6 * k, 12 * k, 2.8 * k, 1 * k
    h = 2 ** -0.5
    for g in (1, -1):  # the two bars, with their round ends
        for u, v in ((a, b - r), (a - r, b)):
            d.polygon([((cx + (p * u - g * q * v) * h) * s, (cy + (g * p * u + q * v) * h) * s) for p, q in ((-1, -1), (1, -1), (1, 1), (-1, 1))], fill=CREAM)
        for p in (-1, 1):
            for q in (-1, 1):
                x, y = cx + (p * (a - r) - g * q * (b - r)) * h, cy + (g * p * (a - r) + q * (b - r)) * h
                d.ellipse(((x - r) * s, (y - r) * s, (x + r) * s, (y + r) * s), fill=CREAM)
    line = 1 if size == 16 else k  # the dark line around the head, which lies on the X
    top = min(y for _, y, _, _, _ in blocks)
    left, right = min(x for x, _, _, _, _ in blocks), max(x + w for x, _, w, _, _ in blocks)
    low = max(y + q for _, y, _, q, _ in blocks)
    mid = [q for q in blocks if q[4] != LIME]
    d.rectangle((left * s, top * s, right * s, max(y + q for _, y, _, q, _ in mid) * s + line * s), fill=LAB_BG)
    for x, y, w, q, _ in blocks:
        d.rounded_rectangle(((x - line) * s, (y - line) * s, (x + w + line) * s, (y + q + line) * s), radius=(k + line) * s, fill=LAB_BG)
    for x, y, w, q, c in blocks:
        d.rounded_rectangle((x * s, y * s, (x + w) * s - 1, (y + q) * s - 1), radius=(0.6 if size == 16 else k) * s, fill=c)
    return img.resize((size, size), Image.BOX)


def write_lab_icons():
    """The icons of THE K.LAB: the browser tab, iPhone's and Android's home screens."""
    pub = os.path.join(ROOT, 'public/klab')
    rounded(tab_mark(256)).save(os.path.join(ROOT, 'src/app/klab/icon.png'), optimize=True)
    lab_mark(180, crop=True).save(os.path.join(ROOT, 'src/app/klab/apple-icon.png'), optimize=True)
    tabs = [rounded(tab_mark(s)) for s in (48, 32, 16)]
    tabs[0].save(os.path.join(pub, 'favicon.ico'), sizes=[t.size for t in tabs], append_images=tabs[1:])
    for s in (192, 512):
        rounded(lab_mark(s, crop=True)).save(os.path.join(pub, f'icon-{s}.png'), optimize=True)
    lab_mark(512).save(os.path.join(pub, 'maskable-512.png'), optimize=True)  # Android cuts it to a circle


if __name__ == '__main__':
    if sys.argv[1:] == ['lab']:
        write_lab_icons()
        print('the icons of THE K.LAB written')
        sys.exit(0)
    write_lab_icons()
    write_svg()
    write_favicon()
    write_apple_icon()
    write_app_icons()
    write_og()
    print('icons and og.png written')
