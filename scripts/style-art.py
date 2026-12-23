"""Paints the placeholder textures for the art direction try-outs. Needs Pillow.

Each is laid out flat, then painted over with thousands of brush strokes that take
their colour from the layout. All of them tile. It never overwrites a file.
"""
import math
import random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent.parent / 'public' / 'art' / 'style'
N = 512
CREAM, RED, WINE, NAVY, BLUE, GOLD, INK = (214, 198, 168), (150, 48, 42), (92, 28, 40), (32, 42, 78), (56, 88, 140), (214, 164, 70), (30, 26, 34)


def mix(a, b, t):
    return tuple(int(x + (y - x) * t) for x, y in zip(a, b))


def near(c, by, r):
    k = r.uniform(-by, by)
    return tuple(max(0, min(255, int(v + k + r.uniform(-by, by) * 0.35))) for v in c)


def paint(layout, seed, sizes=((26, 900), (12, 3200), (5, 5200)), lay=None, by=12, wrap=True):
    """Big strokes first, then finer ones. `lay` gives the direction of a stroke at a point."""
    r, w, h = random.Random(seed), *layout.size
    src, im = layout.load(), layout.filter(ImageFilter.GaussianBlur(5))
    d = ImageDraw.Draw(im)
    for wide, count in sizes:
        for _ in range(int(count * w * h / N / N)):
            x, y = r.randrange(w), r.randrange(h)
            a = (lay(x, y) if lay else 0.5) + r.gauss(0, 0.45)
            n, c = wide * r.uniform(1.2, 2.8), near(src[x, y], by, r)
            dx, dy, k = math.cos(a) * n / 2, math.sin(a) * n / 2, max(2, int(wide * r.uniform(0.35, 0.7)))
            for ox in ((-w, 0, w) if wrap else (0,)):
                for oy in ((-h, 0, h) if wrap else (0,)):
                    if -60 < x + ox < w + 60 and -60 < y + oy < h + 60:
                        d.line((x + ox - dx, y + oy - dy, x + ox + dx, y + oy + dy), fill=c, width=k)
    return im.filter(ImageFilter.GaussianBlur(0.7))


def save(im, name):
    path = OUT / f'{name}.webp'
    if path.exists():
        print('kept   ', name)
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, quality=82, method=6)
    print('drew   ', name, path.stat().st_size // 1024, 'KB')


def new(c, w=N, h=N):
    im = Image.new('RGB', (w, h), c)
    return im, ImageDraw.Draw(im)


def blocks(rows, cols, stone, joint, seed, spread=18, ragged=0.25, gap=5):
    """Courses of unequal stones, lighter along the top edge and darker below."""
    r, (im, d) = random.Random(seed), new(joint)
    edges = [0]
    for _ in range(rows):
        edges.append(edges[-1] + r.uniform(1 - ragged, 1 + ragged))
    edges = [e / edges[-1] * N for e in edges]
    for y0, y1 in zip(edges, edges[1:]):
        cuts = [0]
        for _ in range(cols):
            cuts.append(cuts[-1] + r.uniform(1 - ragged * 1.6, 1 + ragged * 1.6))
        cuts, shift = [c / cuts[-1] * N for c in cuts], r.uniform(0, N)
        for x0, x1 in zip(cuts, cuts[1:]):
            c = near(stone, spread, r)
            for o in (-N, 0, N):
                a, b = x0 + shift + o - (N if shift > N else 0), x1 + shift + o - (N if shift > N else 0)
                box = [a + gap, y0 + gap, b - gap, y1 - gap]
                d.rounded_rectangle(box, 12, fill=mix(c, INK, 0.4))
                d.rounded_rectangle([box[0], box[1], box[2] - 5, box[3] - 8], 12, fill=mix(c, CREAM, 0.22))
                d.rounded_rectangle([box[0] + 7, box[1] + 9, box[2] - 7, box[3] - 11], 10, fill=c)
    return im


def scatter(base, colours, seed, count, lo, hi):
    r, (im, d) = random.Random(seed), new(base)
    for _ in range(count):
        x, y, s, c = r.randrange(N), r.randrange(N), r.uniform(lo, hi), r.choice(colours)
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                d.ellipse((x + ox - s, y + oy - s * 0.7, x + ox + s, y + oy + s * 0.7), fill=c)
    return im


level, upright = lambda x, y: 0.05, lambda x, y: math.pi / 2
if __name__ == '__main__':
    save(paint(blocks(5, 4, (122, 116, 122), (62, 56, 66), 1), 1, lay=level), 'stone')
    save(paint(blocks(4, 3, (178, 164, 146), (128, 114, 106), 2, 12, 0.18, 3), 2, lay=level), 'ashlar')
    save(paint(blocks(3, 3, (108, 100, 104), (52, 46, 56), 3, 16, 0.3, 6), 3, lay=lambda x, y: x * 0.012), 'flags')
    save(paint(blocks(9, 6, (74, 78, 98), (38, 38, 56), 4, 14, 0.1, 3), 4, lay=upright), 'slates')
    save(paint(scatter((186, 166, 134), [(198, 180, 148), (172, 150, 120), (160, 138, 112)], 5, 60, 30, 90), 5, lay=lambda x, y: y * 0.01), 'plaster')
    save(paint(scatter((42, 66, 48), [(54, 84, 52), (34, 54, 50), (70, 92, 50), (30, 46, 44)], 6, 260, 14, 46), 6, ((16, 2600), (6, 9000)), upright, 14), 'grass')
    save(paint(scatter((46, 78, 44), [(62, 98, 50), (36, 62, 42), (84, 110, 54)], 7, 420, 10, 26), 7, ((12, 4000), (5, 7000)), lambda x, y: x * 0.03 + y * 0.02, 16), 'moss')
    save(paint(scatter((110, 90, 72), [(132, 110, 88), (92, 74, 62), (148, 126, 102), (78, 64, 58)], 8, 1500, 5, 15), 8, ((7, 4200),), level, 10), 'gravel')

    def planks(n, c, seed):
        r, (im, d) = random.Random(seed), new(INK)
        for i in range(n):
            k = near(c, 14, r)
            d.rectangle((i * N / n + 2, 0, (i + 1) * N / n - 3, N), fill=k)
            for _ in range(5):
                x = r.uniform(i * N / n + 8, (i + 1) * N / n - 8)
                d.line((x, 0, x, N), fill=mix(k, INK, 0.3), width=3)
        return im
    boards = planks(8, (112, 74, 50), 9)
    save(paint(boards, 9, ((14, 2600), (5, 6000)), upright), 'boards')

    # Plaster between dark timbers.
    im, d = new((190, 166, 130))
    for x in (0, N // 2, N):
        d.rectangle((x - 22, 0, x + 22, N), fill=(70, 46, 38))
    for y in (0, int(N * 0.62), N):
        d.rectangle((0, y - 20, N, y + 20), fill=(78, 52, 42))
    d.line((22, int(N * 0.6), N // 2 - 22, 22), fill=(74, 48, 40), width=34)
    d.line((N // 2 + 22, 22, N - 22, int(N * 0.6)), fill=(74, 48, 40), width=34)
    save(paint(im, 10), 'timber')

    # Dark panels with a gilt moulding, for the king's own rooms.
    im, d = new((58, 40, 46))
    for x in range(0, N, 128):
        d.rectangle((x + 12, 26, x + 116, N - 60), fill=(44, 34, 48), outline=(170, 122, 58), width=5)
        d.rectangle((x + 28, 44, x + 100, N - 78), fill=(74, 40, 50))
    d.rectangle((0, N - 44, N, N - 30), fill=(176, 128, 60))
    save(paint(im, 11, ((14, 2600), (6, 6000)), upright), 'panel')

    im, d = new((38, 42, 78))
    r = random.Random(4)
    for _ in range(26):
        x, y, s = r.randrange(40, N - 40), r.randrange(40, N - 40), r.uniform(7, 16)
        pts = [(x + math.cos(i * math.pi / 8) * s * (1 if i % 4 == 0 else 0.62 if i % 2 == 0 else 0.25), y + math.sin(i * math.pi / 8) * s * (1 if i % 4 == 0 else 0.62 if i % 2 == 0 else 0.25)) for i in range(16)]
        d.polygon(pts, fill=GOLD)
    save(paint(im, 12, ((22, 500), (6, 2600)), lambda x, y: x * 0.01), 'ceiling')

    # Pictures, shown once each.
    im = planks(7, (104, 58, 42), 13)
    d = ImageDraw.Draw(im)
    for y in (110, 370):
        d.line((0, y, 430, y), fill=INK, width=22)
        for x in (110, 240, 370):
            for s, a, b in ((-1, 90, 330), (1, 30, 270)):
                d.arc((x - 42, y - 40 + s * 40, x + 42, y + 40 + s * 40), a, b, fill=INK, width=14)
    d.ellipse((430, 226, 486, 282), outline=GOLD, width=12)
    save(paint(im, 13, ((8, 3000), (4, 7000)), upright, 9), 'door')

    im, d = new((186, 166, 134))
    arch = [(120, N), (120, 250)] + [(392 - 272 * math.cos(a / 12 * math.pi / 3), 250 - 272 * math.sin(a / 12 * math.pi / 3)) for a in range(13)]
    d.line(arch + [(N - x, y) for x, y in arch[::-1]], fill=(140, 120, 100), width=9)
    d.line([(190, 330), (220, 380), (206, 440)], fill=(120, 100, 88), width=5)
    save(paint(im, 14, lay=upright), 'sealed')
    im = blocks(5, 4, (122, 116, 122), (62, 56, 66), 1)
    d = ImageDraw.Draw(im)
    for path in ([(250, 0), (220, 110), (290, 210), (240, 330), (270, 512)], [(290, 210), (400, 260), (470, 380)], [(220, 110), (110, 170), (60, 300)], [(240, 330), (150, 420)]):
        d.line(path, fill=(14, 10, 16), width=15, joint='curve')
    save(paint(im, 15, ((8, 3000), (4, 7000)), upright, 9), 'cracked')

    im, d = new(RED, N, 320)
    for x in range(0, N, 64):
        for k in range(32):
            c = mix(WINE, (178, 62, 50), 0.5 + 0.5 * math.sin(k / 32 * math.tau))
            d.line((x + k * 2, 70, x + k * 2 + 6, 320), fill=c, width=3)
    d.rectangle((0, 0, N, 72), fill=NAVY)
    for y in (4, 68, 300):
        d.line((0, y, N, y), fill=GOLD, width=7)
    for x in range(0, N, 128):
        d.arc((x, 16, x + 64, 80), 180, 360, fill=GOLD, width=7)
        d.arc((x + 64, -8, x + 128, 56), 0, 180, fill=GOLD, width=7)
    save(paint(im, 16, ((10, 1800), (5, 7000)), upright, 10), 'drape')

    def king(d, x, y, s, robe):
        d.polygon([(x - 2 * s, y), (x - 1.5 * s, y - 3 * s), (x - 1.1 * s, y - 5 * s), (x + 1.1 * s, y - 5 * s), (x + 1.5 * s, y - 3 * s), (x + 2 * s, y)], fill=robe)
        d.polygon([(x - 0.3 * s, y), (x - 0.2 * s, y - 5 * s), (x + 0.2 * s, y - 5 * s), (x + 0.3 * s, y)], fill=GOLD)
        d.ellipse((x - 0.8 * s, y - 7 * s, x + 0.8 * s, y - 4.8 * s), fill=CREAM)
        d.polygon([(x - s, y - 6.4 * s), (x - 1.2 * s, y - 8.4 * s), (x - 0.5 * s, y - 7.4 * s), (x, y - 9 * s), (x + 0.5 * s, y - 7.4 * s), (x + 1.2 * s, y - 8.4 * s), (x + s, y - 6.4 * s)], fill=GOLD)
    im, d = new(BLUE, 192, 576)
    r = random.Random(1)
    for y in range(-48, 600, 48):
        for x in range(-24, 200, 48):
            o = 24 if y // 48 % 2 else 0
            d.polygon([(x + 24 + o, y), (x + 48 + o, y + 48), (x + 24 + o, y + 96), (x + o, y + 48)], fill=r.choice([BLUE, NAVY, (58, 120, 140), WINE, (120, 70, 60)]), outline=INK)
    for cy, robe in ((360, RED), (560, (58, 100, 74))):
        d.rounded_rectangle((26, cy - 182, 166, cy), 60, fill=NAVY, outline=INK, width=7)
        king(d, 96, cy - 4, 17, robe)
    save(paint(im, 18, ((5, 5000),), upright, 14, False), 'glass')
    im, d = new(NAVY)
    for ring, (q, n) in enumerate(((252, 12), (166, 12), (86, 6))):
        for i in range(n):
            a = 360 / n * i
            d.pieslice((256 - q, 256 - q, 256 + q, 256 + q), a, a + 360 / n, fill=((RED, BLUE), (GOLD, WINE), (BLUE, (196, 120, 90)))[ring][i % 2], outline=INK, width=7)
    d.ellipse((220, 220, 292, 292), fill=GOLD, outline=INK, width=7)
    save(paint(im, 19, ((6, 6000),), lambda x, y: math.atan2(y - 256, x - 256), 14, False), 'rose')

    # The king asleep under the night, with his two sleepless guards.
    W, H = 640, 720
    im, d = new(NAVY, W, H)
    for y in range(H):
        d.line((0, y, W, y), fill=mix((22, 26, 58), (84, 84, 120), y / H))
    r = random.Random(2)
    for _ in range(70):
        x, y, s = r.randrange(W), r.randrange(int(H * 0.55)), r.uniform(1.5, 4)
        d.ellipse((x - s, y - s, x + s, y + s), fill=CREAM)
    d.ellipse((430, 60, 560, 190), fill=(232, 222, 190))
    d.ellipse((396, 44, 520, 168), fill=(30, 34, 68))
    for x, h in ((60, 250), (130, 330), (200, 220), (470, 300), (560, 360)):  # towers
        d.rectangle((x - 24, 430 - h // 2, x + 24, 520), fill=(38, 40, 72))
        d.polygon([(x - 32, 432 - h // 2), (x, 432 - h), (x + 32, 432 - h // 2)], fill=(30, 32, 60))
    king(d, 420, 500, 24, (190, 176, 150))
    king(d, 540, 520, 24, (190, 176, 150))
    d.rectangle((40, 580, 600, 680), fill=(94, 58, 42))
    d.rounded_rectangle((60, 470, 250, 600), 40, fill=(206, 196, 176))
    d.polygon([(190, 590), (230, 480), (330, 420), (470, 440), (580, 520), (596, 600)], fill=RED)
    for x in range(250, 590, 44):
        d.line((x, 600, x - 14, 470), fill=WINE, width=9)
    d.polygon([(180, 520), (290, 510), (270, 610), (160, 600)], fill=(196, 192, 186))
    d.ellipse((110, 440, 220, 560), fill=(206, 150, 120))
    d.arc((150, 482, 196, 510), 10, 170, fill=INK, width=6)
    d.polygon([(112, 470), (62, 440), (96, 420), (70, 360), (130, 394), (160, 330), (182, 394), (240, 384), (212, 452)], fill=GOLD)
    d.rectangle((0, 0, W - 1, H - 1), outline=(120, 84, 44), width=22)
    d.rectangle((18, 18, W - 19, H - 19), outline=GOLD, width=7)
    save(paint(im, 20, ((14, 900), (7, 5200), (4, 5200)), lambda x, y: 0.4 + math.sin(y * 0.02) * 0.6, 10, False), 'mural')

    # Bare brushwork in grey: breaks up flat colour and the edges of light.
    save(paint(scatter((128, 128, 128), [(150,) * 3, (106,) * 3, (170,) * 3, (92,) * 3], 21, 200, 14, 60), 21, ((30, 700), (14, 2600)), lambda x, y: 0.6 + math.sin(x / N * math.tau) * 0.7, 26), 'brush')
