"""Draws the chapel's placeholder textures, listed in docs/art-todo.md. Needs Pillow.

It never overwrites a file: once the artist has painted one, it is theirs.
"""
import math
import random
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / 'public' / 'art' / 'chapel'
CREAM, SHADE, INK = (226, 210, 176), (204, 184, 148), (44, 32, 40)
RED, WINE, BLUE, NAVY = (170, 48, 40), (112, 28, 40), (52, 84, 150), (30, 42, 92)
GOLD, OCHRE, GREEN, ROSE = (232, 180, 70), (196, 134, 60), (72, 112, 78), (214, 130, 104)


def save(im, name):
    path = OUT / f'{name}.png'
    if path.exists():
        print('kept   ', name)
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path)
    print('drew   ', name)


def new(w, h, c):
    im = Image.new('RGB', (w, h), c)
    return im, ImageDraw.Draw(im)


def near(c, by):
    return tuple(max(0, min(255, v + by)) for v in c)


def plaster(seed=3):
    im, d = new(64, 64, CREAM)
    r = random.Random(seed)
    for _ in range(9):  # soft damp patches, wrapping round the edges
        x, y, w, h = r.randrange(64), r.randrange(64), r.randrange(8, 20), r.randrange(4, 10)
        for ox in (-64, 0, 64):
            for oy in (-64, 0, 64):
                d.ellipse((x + ox, y + oy, x + w + ox, y + h + oy), fill=near(CREAM, r.choice((-7, -4, 5))))
    return im, d


wall, d = plaster()
d.line([(40, 9), (43, 14), (42, 19), (46, 23)], fill=SHADE)
save(wall, 'plaster')

sealed, d = plaster(5)  # a doorway, plastered over long ago
for s in (-1, 1):
    d.line([(32 + s * 18, 64), (32 + s * 18, 30)] + [(32 + s * (18 - 36 * (1 - math.cos(a / 10))), 30 - 36 * math.sin(a / 10)) for a in range(11)], fill=SHADE)
d.line([(24, 40), (28, 46), (26, 55)], fill=near(SHADE, -24))
save(sealed, 'sealed')

stone, d = new(64, 64, (188, 178, 166))
for row in range(3):
    y0, y1 = row * 64 // 3, (row + 1) * 64 // 3
    for i in range(-1, 2):
        x0 = i * 42 + row * 21 % 42
        d.rectangle((x0, y0, x0 + 41, y1 - 1), fill=near((188, 178, 166), ((row * 5 + i * 3) % 4) * 4 - 6))
    d.line((0, y1 - 1, 63, y1 - 1), fill=(158, 146, 140))
for row in range(3):
    y0, y1 = row * 64 // 3, (row + 1) * 64 // 3
    for x in ((0,), (32,), (0,))[row] + ((42,), (), (42,))[row]:
        d.line((x, y0, x, y1 - 1), fill=(158, 146, 140))
save(stone, 'stone')

# Big tiles, close in tone: small bright ones flicker at a distance.
floor, d = new(64, 64, (142, 82, 58))
for j in range(2):
    for i in range(2):
        x, y, dark = i * 32, j * 32, (i + j) % 2
        base, mark = ((150, 84, 58), (178, 112, 66)) if dark else ((180, 120, 80), (152, 88, 60))
        d.rectangle((x, y, x + 30, y + 30), fill=base)
        if dark:  # a crown
            d.polygon([(x + 6, y + 21), (x + 6, y + 8), (x + 10, y + 14), (x + 15, y + 6), (x + 20, y + 14), (x + 24, y + 8), (x + 24, y + 21)], fill=mark)
            d.rectangle((x + 6, y + 23, x + 24, y + 25), fill=mark)
        else:  # a four-leafed flower
            for ox, oy in ((0, -7), (0, 7), (-7, 0), (7, 0)):
                d.ellipse((x + 10 + ox, y + 10 + oy, x + 20 + ox, y + 20 + oy), fill=mark)
            d.ellipse((x + 12, y + 12, x + 18, y + 18), fill=base)
save(floor, 'floor')

ceil, d = new(64, 64, NAVY)
for x, y, s in ((12, 12, 5), (44, 20, 4), (24, 44, 4), (54, 52, 5)):
    for a in range(8):
        k = s if a % 2 == 0 else s * 0.55
        d.line((x, y, x + math.cos(a * math.pi / 4) * k, y + math.sin(a * math.pi / 4) * k), fill=GOLD)
save(ceil, 'ceiling')

lead, d = new(64, 64, (92, 98, 116))
for x in range(0, 64, 16):
    d.line((x, 0, x, 63), fill=(128, 134, 150))
    d.line((x + 1, 0, x + 1, 63), fill=(66, 70, 88))
for x in range(0, 64, 16):
    y = 20 if x % 32 else 52
    d.line((x + 2, y, x + 15, y), fill=(72, 78, 96))
save(lead, 'lead')

drape, d = new(64, 40, RED)  # a curtain painted on the plaster, under a border
d.rectangle((0, 0, 63, 9), fill=NAVY)
d.line((0, 0, 63, 0), fill=GOLD)
d.line((0, 9, 63, 9), fill=GOLD)
for x in range(0, 64, 16):
    d.arc((x, 2, x + 8, 10), 180, 360, fill=GOLD)
    d.arc((x + 8, -1, x + 16, 7), 0, 180, fill=GOLD)
    d.rectangle((x + 3, 6, x + 4, 7), fill=ROSE)
    d.rectangle((x + 11, 2, x + 12, 3), fill=ROSE)
for x in range(0, 64, 16):
    for y in range(10, 40):
        sag = int(3 * math.sin(min(1, (y - 10) / 12) * math.pi / 2))
        d.line((x + 1, y, x + 3, y), fill=WINE)
        d.point((x + 5 + sag, y), fill=WINE)
        d.point((x + 12 - sag // 2, y), fill=near(RED, 26))
    d.rectangle((x + 7, 20, x + 9, 22), fill=GOLD)
    d.arc((x, 6, x + 15, 15), 0, 180, fill=GOLD)
d.line((0, 37, 63, 37), fill=GOLD)
save(drape, 'drape')

column, d = new(32, 32, CREAM)
for y in range(32):
    for x in range(32):
        k = (x + y) % 32
        column.putpixel((x, y), RED if k < 12 else GOLD if k in (13, 30) else CREAM)
save(column, 'column')


def king_in(d, x, y, s, robe, awake=True):
    """A little crowned figure standing on (x, y), s pixels to a head."""
    d.polygon([(x - 2 * s, y), (x - 1.2 * s, y - 5 * s), (x + 1.2 * s, y - 5 * s), (x + 2 * s, y)], fill=robe)
    d.line((x, y - 5 * s, x, y), fill=GOLD, width=max(1, int(s / 2)))
    d.ellipse((x - s, y - 7 * s, x + s, y - 5 * s), fill=CREAM)
    d.polygon([(x - s, y - 6.6 * s), (x - s, y - 8.4 * s), (x - s / 2, y - 7.6 * s), (x, y - 8.8 * s), (x + s / 2, y - 7.6 * s), (x + s, y - 8.4 * s), (x + s, y - 6.6 * s)], fill=GOLD)


glass, d = new(32, 96, BLUE)
for y in range(-32, 128, 8):
    for x in range(0, 32, 8):
        c = (BLUE, NAVY, (60, 116, 150), WINE)[(x // 8 * 3 + y // 8) % 4]
        d.polygon([(x + 4, y), (x + 8, y + 4), (x + 4, y + 8), (x, y + 4)], fill=c)
for cy, robe in ((60, RED), (92, GREEN)):
    d.rectangle((5, cy - 30, 26, cy), fill=NAVY, outline=GOLD)
    king_in(d, 15.5, cy - 1, 3, robe)
for y in (28, 61, 94):
    d.line((0, y, 31, y), fill=INK)
d.line((0, 0, 0, 95), fill=INK)
d.line((31, 0, 31, 95), fill=INK)
save(glass, 'glass')

rose, d = new(64, 64, NAVY)
for ring, (r, n) in enumerate(((31, 12), (20, 12), (10, 6))):
    for i in range(n):
        a = 360 / n * i
        d.pieslice((32 - r, 32 - r, 31 + r, 31 + r), a, a + 360 / n, fill=((RED, BLUE), (GOLD, WINE), (BLUE, ROSE))[ring][i % 2], outline=INK)
d.ellipse((27, 27, 36, 36), fill=GOLD, outline=INK)
save(rose, 'rose')

door, d = new(64, 64, (110, 58, 40))
for x in range(0, 64, 11):
    d.line((x, 0, x, 63), fill=(70, 36, 32))
    d.line((x + 1, 0, x + 1, 63), fill=(136, 76, 50))
for y in (14, 46):  # iron hinges that curl like a vine
    d.line((0, y, 52, y), fill=INK, width=3)
    for x in (14, 30, 46):
        d.arc((x - 5, y - 10, x + 5, y), 90, 330, fill=INK, width=2)
        d.arc((x - 5, y, x + 5, y + 10), 30, 270, fill=INK, width=2)
d.ellipse((53, 27, 60, 34), outline=GOLD, width=2)
save(door, 'door')

# The king asleep under his own roof: what the game is called for.
mural, d = new(128, 144, GOLD)
d.rectangle((3, 3, 124, 140), fill=WINE)
for i in range(0, 118, 8):
    for x, y in ((4 + i, 4), (4 + i, 136)):
        d.polygon([(x + 3, y), (x + 6, y + 2), (x + 3, y + 4), (x, y + 2)], fill=OCHRE)
for i in range(8, 132, 8):
    for x in (4, 118):
        d.polygon([(x + 3, y0 := 4 + i), (x + 6, y0 + 2), (x + 3, y0 + 4), (x, y0 + 2)], fill=OCHRE)
d.rectangle((12, 12, 115, 131), fill=NAVY, outline=GOLD)
r = random.Random(2)
for _ in range(26):
    x, y = r.randrange(15, 112), r.randrange(15, 70)
    d.point((x, y), fill=GOLD)
    if r.random() < 0.3:
        d.line((x - 1, y, x + 1, y), fill=GOLD)
        d.line((x, y - 1, x, y + 1), fill=GOLD)
d.ellipse((84, 18, 104, 38), fill=CREAM)
d.ellipse((79, 15, 98, 34), fill=NAVY)
for s in (0, 1):  # a pointed canopy
    d.line([(20 + s, 122), (20 + s, 62), (30, 44), (44, 33), (64, 24 + s), (84, 33), (98, 44), (107 - s, 62), (107 - s, 122)], fill=GOLD, width=3)
d.rectangle((18, 112, 110, 127), fill=OCHRE, outline=INK)  # the bed
for x in range(24, 108, 14):
    d.arc((x, 113, x + 11, 132), 180, 360, fill=INK)
d.rounded_rectangle((22, 92, 50, 113), 6, fill=CREAM, outline=INK)
d.polygon([(44, 112), (46, 92), (60, 82), (84, 84), (104, 98), (106, 112)], fill=RED, outline=INK)  # the blanket
for x, y in ((56, 102), (68, 92), (72, 106), (84, 98), (94, 107)):
    d.polygon([(x, y - 3), (x + 3, y), (x, y + 3), (x - 3, y)], fill=GOLD)
d.polygon([(44, 96), (60, 98), (54, 112), (42, 112)], fill=(196, 196, 196), outline=INK)  # his beard
d.ellipse((30, 84, 50, 106), fill=ROSE, outline=INK)
d.arc((38, 92, 45, 97), 0, 180, fill=INK, width=1)  # one shut eye
d.polygon([(33, 88), (22, 84), (27, 78), (22, 70), (33, 74), (38, 64), (42, 75), (52, 73), (47, 85)], fill=GOLD, outline=INK)
king_in(d, 76, 82, 2.6, CREAM)
king_in(d, 92, 88, 2.6, CREAM)
save(mural, 'mural')
