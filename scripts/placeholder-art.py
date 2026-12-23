"""Draws the placeholder sprites listed in docs/art-todo.md. Needs Pillow.

It never overwrites a file: once the artist has painted one, it is theirs.
Delete a placeholder first if you want it redrawn.
"""
from pathlib import Path
from PIL import Image

ART = Path(__file__).resolve().parent.parent / 'public' / 'art'
front = Image.open(ART / 'enemies/skeleton_0.png').convert('RGBA')
swing = Image.open(ART / 'enemies/skeleton_atk.png').convert('RGBA')
INK, BONE, SHADE = front.getpixel((11, 3)), front.getpixel((11, 4)), front.getpixel((11, 6))
SPINE = front.getpixel((15, 14))
STEEL, STEEL_DARK = front.getpixel((25, 8)), front.getpixel((26, 8))
BLANK = (0, 0, 0, 0)


def save(image, name):
    path = ART / name
    if path.exists():
        print('kept   ', name)
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path)
    print('drew   ', name)


def back(src):
    """The front view turned round: no face, no eyes, a long spine, sword in the other hand."""
    im = src.transpose(Image.FLIP_LEFT_RIGHT)
    for y in range(4, 13):
        for x in range(9, 23):
            if im.getpixel((x, y))[3] and not (y >= 11 and x in (10, 21)):
                im.putpixel((x, y), BONE)
    for y in range(3, 13):  # a round skull with an outline and a shaded nape
        half = {3: 5, 4: 6, 11: 5, 12: 4}.get(y, 7)
        for x in range(8, 24):
            inside = 16 - half <= x < 16 + half
            edge = x in (16 - half - 1, 16 + half)
            if inside:
                im.putpixel((x, y), INK if y in (3, 12) else SHADE if y >= 10 or x > 20 else BONE)
            elif edge and 3 < y < 12:
                im.putpixel((x, y), INK)
            elif y < 12 and 8 <= x <= 23:
                im.putpixel((x, y), BLANK)
    for x, y in ((13, 6), (14, 7), (14, 8)):  # an old crack
        im.putpixel((x, y), SHADE)
    for y in range(12, 24):
        im.putpixel((15, y), BONE if y % 2 else SPINE)
        im.putpixel((16, y), SPINE if y % 2 else SHADE)
    return im


SIDE = """
................................
................................
................................
...........000000000............
..........0bbbbbbbbb0...........
.........0bbbbbbbbbbb0..........
.........0bbbbbbbbbbbb0.........
.........0bbbbbbbb000b0.........
.........0sbbbbbbb0*0b0.........
.........0ssbbbbbb000bb0........
..........0ssbbbbbbbb00.........
...........00sbbb0b0b0..........
.............0sb0bbb0...........
.............0s000000...........
............0bbbbb0.............
............0b0bss0.............
...........0sbbbbbb0............
...........0s0b00s0.............
...........0sb0bbbb0............
...........0s00b000.............
............0s0bbb0.............
............0ssb0bbb0...........
.............0s000bbb0..........
............0bbbb0000...........
............0bbbs0..............
............0sb0b0..............
.............0b0sb0.............
.............0b00b0.............
............0sb00sb0............
............0b0.0b0.............
............0bbb0bbb0...........
............00000000............
"""


def side(raised):
    """Facing right. The game mirrors it for the left."""
    rows = SIDE.strip('\n').split('\n')
    im = Image.new('RGBA', (32, 32), BLANK)
    eye = front.getpixel((12, 8))
    for y, row in enumerate(rows):
        for x, c in enumerate(row):
            im.putpixel((x, y), {'0': INK, 'b': BONE, 's': SHADE, '*': eye}.get(c, BLANK))
    # The sword: held out in front, or lifted over the head.
    x = 22 if not raised else 24
    top, bottom = (13, 24) if not raised else (2, 13)
    for y in range(top, bottom):
        im.putpixel((x, y), STEEL)
        im.putpixel((x + 1, y), STEEL_DARK)
    for dx in (-1, 0, 1, 2):
        im.putpixel((x + dx, bottom - 1), INK)
    if raised:
        for i in range(5):
            im.putpixel((18 + i, 17 - i), BONE)
            im.putpixel((18 + i, 18 - i), INK)
        im.putpixel((23, 13), BONE)
    return im


def grid(text, colours):
    rows = text.strip('\n').split('\n')
    im = Image.new('RGBA', (len(rows[0]), len(rows)), BLANK)
    for y, row in enumerate(rows):
        for x, c in enumerate(row):
            if c != '.':
                im.putpixel((x, y), colours[c])
    return im


CROWN = """
................
................
.......00.......
......0rr0......
.00...0rr0...00.
0gg0.0hggd0.0gd0
0ghd00hggd00hgd0
0hggdhhggddhggd0
0hggghhgggdhggd0
0hgggggggggggdd0
0hgggggggggggdd0
0hrghgbbghgrgdd0
0hrghgbbghgrgdd0
0hggggggggggddd0
.00000000000000.
................
"""
save(back(front), 'enemies/skeleton_back_0.png')
save(back(swing), 'enemies/skeleton_back_atk.png')
save(side(False), 'enemies/skeleton_side_0.png')
save(side(True), 'enemies/skeleton_side_atk.png')
save(grid(CROWN, {'0': (28, 16, 8, 255), 'g': (222, 172, 52, 255), 'h': (255, 230, 130, 255), 'd': (150, 98, 28, 255),
                  'r': (196, 40, 44, 255), 'b': (70, 120, 210, 255)}), 'props/crown.png')

BOOTS = """
................
..000...000.....
..0l0...0l0.....
..0l0...0l0.....
..0l0...0l0.....
..0ld0..0ld0....
..0ld0..0ld0....
..0ld0..0ld0....
..0ld00.0ld00...
..0lldd00lldd0..
..0llldd0llldd0.
..0000000000000.
..0ff0000ff0000.
................
................
................
"""
save(grid(BOOTS, {'0': (24, 18, 22, 255), 'l': (104, 74, 96, 255), 'd': (70, 48, 66, 255), 'f': (150, 130, 110, 255)}), 'icons/ic_boots.png')


def boards():
    """Four planks, nailed, with their ends staggered. Tiles in both directions."""
    im = Image.new('RGBA', (32, 32), BLANK)
    tones = [(92, 60, 34), (82, 52, 30), (98, 66, 38), (86, 56, 32)]
    for y in range(32):
        for x in range(32):
            plank, row = y // 8, y % 8
            end = (plank * 13 + 5) % 32
            r, g, b = tones[plank]
            if row == 7:
                r, g, b = 34, 22, 16
            elif x == end:
                r, g, b = 40, 26, 18
            elif row == 0:
                r, g, b = r + 22, g + 14, b + 8
            elif (x * 7 + y * 13 + plank * 5) % 29 < 3 and row not in (1, 6):
                r, g, b = r - 20, g - 14, b - 8
            if row in (2, 5) and x in ((end + 2) % 32, (end - 2) % 32):
                r, g, b = 128, 128, 138
            im.putpixel((x, y), (r, g, b, 255))
    return im


save(boards(), 'textures/floor_boards.png')


def leafy(size, blobs, trunk=None, seed=3):
    """Clumps of leaves, lit from the upper right, over a trunk if there is one."""
    import random
    rng = random.Random(seed)
    im = Image.new('RGBA', (size, size), BLANK)
    if trunk:
        x0, x1, y0 = trunk
        for y in range(y0, size):
            grow = 1 if y > size - 4 else 0
            for x in range(x0 - grow, x1 + grow + 1):
                im.putpixel((x, y), (44, 30, 20, 255) if x < (x0 + x1) / 2 else (78, 54, 34, 255))
    for cx, cy, r in blobs:
        for y in range(max(0, cy - r), min(size, cy + r + 1)):
            for x in range(max(0, cx - r), min(size, cx + r + 1)):
                d = ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5
                if d > r - rng.random() * 1.6:
                    continue
                s = (x - cx - (y - cy)) / (2 * r)
                k = 0 if s < -0.25 else 1 if s < 0.2 else 2
                if rng.random() < 0.18:
                    k = max(0, k - 1)
                im.putpixel((x, y), [(18, 40, 26), (32, 66, 36), (56, 98, 48)][k] + (255,))
    return im


def moon():
    im = Image.new('RGBA', (32, 32), BLANK)
    for y in range(32):
        for x in range(32):
            if (x - 15.5) ** 2 + (y - 15.5) ** 2 > 200:
                continue
            crater = any((x - a) ** 2 + (y - b) ** 2 < c for a, b, c in ((10, 11, 12), (20, 18, 18), (13, 22, 6), (21, 8, 5)))
            im.putpixel((x, y), (188, 192, 204, 255) if crater else (226, 228, 232, 255))
    return im


save(leafy(64, [(20, 30, 13), (44, 30, 13), (32, 40, 12), (32, 14, 13), (18, 20, 9), (46, 19, 9), (32, 27, 14)], (29, 34, 38)), 'props/tree.png')
save(leafy(24, [(7, 16, 7), (17, 16, 7), (12, 11, 8), (12, 18, 6)], None, 5), 'props/bush.png')
save(moon(), 'props/moon.png')


def lantern():
    rows = ['...oooo...', '..o....o..', '..o....o..', '.oooooooo.', '.oyyyyyyo.', '.oywwwwyo.', '.oywwwwyo.', '.oywwwwyo.', '.oyyyyyyo.', '.oyyyyyyo.', '.oooooooo.', '..oooooo..']
    ink = {'o': (52, 44, 40, 255), 'y': (240, 160, 50, 250), 'w': (255, 236, 170, 250)}
    im = Image.new('RGBA', (16, 16), BLANK)
    for y, row in enumerate(rows):
        for x, c in enumerate(row):
            if c in ink:
                im.putpixel((x + 3, y + 4), ink[c])
    return im


save(lantern(), 'props/lantern.png')


def moss_arrow():
    """The frost arrow with a green head."""
    im = Image.open(ART / 'props/proj_arrow_frost.png').convert('RGBA')
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = im.getpixel((x, y))
            if a and b > r + 20:
                im.putpixel((x, y), (r * 3 // 4, g, r // 3, 255))
    return im


save(moss_arrow(), 'props/proj_arrow_moss.png')


def bow():
    """A bow held upright, seen from behind the string. The game draws the string and the arrow."""
    im = Image.new('RGBA', (48, 48), BLANK)
    wood, light, dark, wrap = (112, 70, 38, 255), (156, 104, 58, 255), (72, 42, 24, 255), (150, 40, 40, 255)
    for y in range(2, 46):
        t = (y - 23.5) / 21.5
        cx = 30 - round(18 * t * t)
        half = 2 if abs(t) < 0.75 else 1
        for x in range(cx - half - 1, cx + half + 2):
            edge = x in (cx - half - 1, cx + half + 1) or y in (2, 45)
            c = INK if edge else wrap if abs(t) < 0.16 else light if x < cx else dark if x > cx else wood
            im.putpixel((x, y), c)
    return im


save(bow(), 'viewmodels/vm_bow.png')


def held_torch():
    """A plain stick with a pitch-soaked head. The flame is drawn over it by the game."""
    im = Image.new('RGBA', (48, 48), BLANK)
    wood, light, dark = (122, 78, 42, 255), (160, 108, 60, 255), (78, 46, 26, 255)
    pitch, glow = (52, 34, 26, 255), (214, 104, 34, 255)
    for y in range(12, 48):
        cx, half = 22 + (y - 12) // 6, 4 if y < 22 else 3
        for x in range(cx - half - 1, cx + half + 2):
            edge = x in (cx - half - 1, cx + half + 1) or y == 12
            if y < 22:
                c = INK if edge else glow if y < 15 else pitch if (x + y) % 4 else dark
            else:
                c = INK if edge else light if x < cx - 1 else dark if x > cx + 1 else wood
            im.putpixel((x, y), c)
    return im


save(held_torch(), 'viewmodels/vm_torch.png')
