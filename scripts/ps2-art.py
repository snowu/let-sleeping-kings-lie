"""Paints the small, grimy textures for the PS2 look. Needs numpy and Pillow.

Each one is a height map and a colour map. The light and the dirt in the cracks are
then baked in, as they were when no console could work them out. It never overwrites a
file: delete one to draw it again.
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent / 'public' / 'art'
OUT = ROOT / 'ps2'
N = 256
yy, xx = np.mgrid[0:N, 0:N].astype(float)


def noise(seed, power=1.6, lo=1, hi=128, sx=1.0, sy=1.0, n=N):
    """Cloudy noise that tiles, 0 to 1. A higher power is smoother. sx, sy above 1 stretch it."""
    r = np.random.default_rng(seed)
    fy, fx = np.meshgrid(np.fft.fftfreq(n) * n, np.fft.fftfreq(n) * n, indexing='ij')
    f = np.hypot(fx * sx, fy * sy)
    f[0, 0] = 1
    a = np.fft.ifft2(np.fft.fft2(r.normal(size=(n, n))) * f ** -power * (f >= lo) * (f <= hi)).real
    a = (a - a.mean()) / a.std()
    return np.clip(a * 0.21 + 0.5, 0, 1)


def blur(a, s):
    f = np.hypot(*np.meshgrid(np.fft.fftfreq(a.shape[0]), np.fft.fftfreq(a.shape[1]), indexing='ij'))
    return np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * f * s) ** 2)).real


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def col(c):
    return np.array(c, float) / 255


def mix(a, b, t):
    return a + (b - a) * (t[..., None] if np.ndim(t) == 2 else t)


def bake(h, c, deep=3.6, dirt=1.3):
    """Light from the upper left, and dark wherever it is lower than what is round it."""
    dx, dy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * deep, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * deep
    lit = (dx * 0.45 + dy * 0.65 + 0.75) / np.sqrt(dx * dx + dy * dy + 1) / 0.75
    ao = np.clip(1 - dirt * np.maximum(blur(h, 5) - h, 0), 0.25, 1) * np.clip(1 - dirt * 0.7 * np.maximum(blur(h, 1.6) - h, 0), 0.4, 1)
    return c * (np.clip(lit, 0.35, 1.7) * ao)[..., None]


def courses(rows, seed, joint, ragged=0.12):
    """Rows of (height, [widths]) in shares of the whole. Gives height, and a number for each block."""
    r = np.random.default_rng(seed)
    wob = (noise(seed + 1, 1.8, 2, 40) - 0.5) * 9 * ragged * 8, (noise(seed + 2, 1.8, 2, 40) - 0.5) * 9 * ragged * 8
    px, py = (xx + wob[0]) % N, (yy + wob[1]) % N
    edge, num, y0, k = np.zeros((N, N)), np.zeros((N, N), int), 0.0, 0
    for tall, wide in rows:
        x0, y1 = r.uniform(0, N), y0 + tall * N
        for w in wide:
            u = (px - x0) % N
            inside = (u < w * N) & (py >= y0) & (py < y1)
            d = np.minimum(np.minimum(u, w * N - u), np.minimum(py - y0, y1 - py))
            edge[inside], num[inside] = d[inside], k
            x0, k = x0 + w * N, k + 1
        y0 = y1
    return step(joint * 0.4, joint * 1.9, edge), num, r


def masonry(rows, seed, base, grout, spread=0.1, joint=2.4, chip=0.5, damp=(58, 66, 42), wet=0.5, ragged=0.12):
    e, num, r = courses(rows, seed, joint, ragged)
    n = num.max() + 1
    rough, fine, big = noise(seed + 3, 1.5, 3), noise(seed + 4, 0.7, 14), noise(seed + 5, 2.0, 1, 10)
    high = r.uniform(0.75, 1.0, n)[num]
    h = e * high * 0.6 - chip * step(0.62, 0.8, rough) * 0.35 - (rough - 0.5) * 0.35 - (fine - 0.5) * 0.16
    c = col(base) * (1 + r.uniform(-spread, spread, n)[num] + r.uniform(-0.03, 0.03, (n, 3))[num].T).T
    c = c * (0.72 + 0.56 * rough + 0.3 * (fine - 0.5))[..., None]
    c = mix(col(grout) * (0.6 + 0.8 * fine)[..., None], c, e)
    # Damp and moss gather in the joints, and run down from them.
    run = noise(seed + 6, 1.7, 2, 90, 0.55, 2.6)
    c = mix(c, col(damp) * (0.5 + 0.9 * fine)[..., None], wet * step(0.5, 0.78, big * 0.6 + run * 0.5) * (1 - 0.45 * e))
    return h, c


def rows(seed, heights, wide):
    r = np.random.default_rng(seed)
    out = []
    for t in heights:
        w = r.uniform(0.75, 1.3, wide)
        out.append((t / sum(heights), list(w / w.sum())))
    return out


def planks(seed, count, base, across=False, gap=1.6):
    r = np.random.default_rng(seed)
    x = yy if across else xx
    u = x / N * count
    num = np.floor(u).astype(int) % count
    d = np.minimum(u % 1, 1 - u % 1) * N / count
    grain = np.zeros((N, N))
    for k in range(count):
        g = noise(seed + k, 1.1, 2, 128, *((3.5, 0.35)[::-1] if not across else (3.5, 0.35)))
        grain[num == k] = g[num == k]
    e = step(0.3, gap * 1.6, d)
    knots = noise(seed + 50, 1.8, 4, 30)
    h = e * r.uniform(0.7, 1, count)[num] + (grain - 0.5) * 0.4
    c = col(base) * (1 + r.uniform(-0.22, 0.2, count)[num] + (grain - 0.5) * 1.1 - 0.5 * step(0.7, 0.85, knots))[..., None]
    return h, c * (0.2 + 0.8 * e)[..., None]


def iron(h, c, mask, seed):
    """Lays ironwork over something, with rust at its edges."""
    f, soft = noise(seed, 0.9, 6), blur(mask, 1.0)
    c = mix(c, c * col((120, 74, 46)) * 1.3, np.clip(blur(mask, 6) * 1.6, 0, 0.7))
    c = c * (1 - 0.55 * np.clip(blur(np.roll(mask, (3, 2), (0, 1)), 2) - mask, 0, 1))[..., None]
    return h + soft * 0.6, mix(c, mix(col((62, 60, 62)), col((112, 66, 40)), step(0.52, 0.7, f)) * (0.6 + 0.7 * f)[..., None], step(0.3, 0.6, soft))


def drawn(make, w=N, h=N):
    k = 4
    im = Image.new('L', (w * k, h * k), 0)
    make(ImageDraw.Draw(im), k)
    return np.asarray(im.resize((w, h), Image.LANCZOS), float) / 255


def cells(seed, count):
    """Pebbles: how far each spot is from the edge of its own, and which it is."""
    r = np.random.default_rng(seed)
    p = r.uniform(0, N, (count, 2))
    a, b, who = np.full((N, N), 1e9), np.full((N, N), 1e9), np.zeros((N, N), int)
    for i, (px, py) in enumerate(p):
        d = np.hypot((xx - px + N / 2) % N - N / 2, (yy - py + N / 2) % N - N / 2)
        nearer = d < a
        b = np.where(nearer, a, np.minimum(b, d))
        who, a = np.where(nearer, i, who), np.where(nearer, d, a)
    return b - a, who, r


def turf(seed, dark, light, soil, bare):
    r, k = np.random.default_rng(seed), 2
    im = Image.new('RGB', (N * k, N * k))
    big, d = noise(seed + 1, 1.9, 1, 12), ImageDraw.Draw(im)
    base = mix(col(soil), col(dark), step(bare, bare + 0.2, big)) * (0.6 + 0.6 * noise(seed + 2, 0.8, 8))[..., None]
    im.paste(Image.fromarray((np.clip(base, 0, 1) * 255).astype('uint8')).resize((N * k, N * k)))
    for i in range(5200):
        x, y = r.uniform(0, N, 2)
        if big[int(y) % N, int(x) % N] < bare + r.uniform(0, 0.2):
            continue
        t = i / 5200
        c = mix(col(dark) * 0.7, col(light), t * r.uniform(0.4, 1.0)) * r.uniform(0.75, 1.15)
        a, n = -np.pi / 2 + r.normal(0, 0.55), r.uniform(5, 13)
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                X, Y = (x + ox) * k, (y + oy) * k
                if -30 < X < N * k + 30 and -30 < Y < N * k + 30:
                    d.line((X, Y, X + np.cos(a) * n * k, Y + np.sin(a) * n * k), fill=tuple(int(v) for v in np.clip(c * 255, 0, 255)), width=2)
    return np.asarray(im.resize((N, N), Image.LANCZOS), float) / 255


def save(name, c, size=None, alpha=None):
    path = OUT / f'{name}.webp'
    if path.exists():
        print('kept', name)
        return
    OUT.mkdir(parents=True, exist_ok=True)
    c = np.clip(c, 0, 1)
    if alpha is not None:
        c = np.dstack([c, np.clip(alpha, 0, 1)])
    im = Image.fromarray((c * 255).astype('uint8'))
    if size:
        im = im.resize(size, Image.LANCZOS)
    im.save(path, quality=88, method=6)
    print('drew', name, path.stat().st_size // 1024, 'KB')


# Walls and floors ------------------------------------------------------------
STONE, GROUT = (126, 118, 106), (62, 56, 48)
h, c = masonry(rows(1, [1, 1.25, 0.9, 1.15, 1], 4), 10, STONE, GROUT, 0.14)
save('stone', bake(h, c))
h, c = masonry(rows(2, [1, 1, 1, 1], 3), 20, (146, 132, 108), (84, 72, 56), 0.07, 1.4, 0.2, (84, 72, 46), 0.4, 0.03)
save('ashlar', bake(h, c, 4))
h, c = masonry(rows(3, [1, 1.2, 0.9], 3), 30, (108, 102, 96), (56, 52, 47), 0.13, 1.6, 0.3, (52, 52, 40), 0.35)
worn = noise(33, 1.9, 1, 8)
save('flags', bake(h, c * (0.8 + 0.45 * worn)[..., None], 3.6))

r = np.random.default_rng(40)
h, c = np.zeros((N, N)), np.zeros((N, N, 3))
for row in range(8):
    y = (yy - row * 32) % N
    u = (xx + (row % 2) * 16 + (noise(41 + row, 1.6, 2, 30) - 0.5) * 4) % N
    num, d = (u // 32).astype(int), np.minimum(u % 32, 32 - u % 32)
    m, tone, drop = y < 32, r.uniform(0.7, 1.15, 8), r.uniform(-3, 3, 8)
    hh = (y / 32) * 0.9 * step(0, 2.4, d) * step(31.5 + 0 * d, 27 + drop[num] * 0.6, y)
    h[m], c[m] = hh[m], (col((74, 78, 90)) * tone[num][..., None])[m]
f, b = noise(48, 1.2, 3), noise(49, 1.9, 1, 10)
c = mix(c * (0.6 + 0.8 * f)[..., None], col((74, 80, 46)) * (0.4 + f)[..., None], step(0.58, 0.75, b) * 0.65)
save('slates', bake(h - (f - 0.5) * 0.2, c, 4))

a, f, fine = noise(50, 1.8, 1, 30), noise(51, 1.3, 3), noise(52, 0.6, 20)
c = col((150, 134, 108)) * (0.68 + 0.5 * a + 0.24 * (f - 0.5) + 0.12 * (fine - 0.5))[..., None]
crack = step(0.018, 0.0, np.abs(noise(53, 1.7, 2, 40) - 0.5)) * step(0.45, 0.65, noise(54, 1.9, 1, 8))
c = mix(c, col((88, 68, 44)), step(0.55, 0.85, noise(55, 1.7, 1, 60, 0.5, 2.4)) * 0.5)
save('plaster', bake(f * 0.5 + fine * 0.15 - crack * 0.5, c * (1 - 0.6 * crack)[..., None], 3))

save('grass', turf(60, (38, 48, 22), (104, 112, 50), (58, 46, 30), 0.3))
save('moss', turf(70, (34, 52, 18), (92, 122, 38), (40, 44, 24), 0.05))
e, who, r = cells(80, 900)
c = mix(col((104, 90, 70)), col((150, 136, 114)), r.uniform(0, 1, 900)[who]) * r.uniform(0.65, 1.1, 900)[who][..., None]
save('gravel', bake(step(0, 4, e) * r.uniform(0.5, 1, 900)[who], c * (0.62 + 0.38 * step(0, 2.4, e))[..., None], 1.5, 0.7) * (0.75 + 0.5 * noise(81, 1.9, 1, 10))[..., None])

h, c = planks(90, 8, (104, 76, 50))
nails = drawn(lambda d, k: [d.ellipse(((x * 32 + q) * k, y * k, (x * 32 + q + 2.6) * k, (y + 2.6) * k), fill=255) for x in range(8) for q in (6, 23) for y in (30, 158)])
h, c = iron(h, c, nails, 91)
save('boards', bake(h, c, 4))

h, c = planks(100, 6, (62, 46, 36), True)
save('ceiling', bake(h, c, 4))

# Things that keep their own place ----------------------------------------------
wall_h, wall_c = masonry(rows(1, [1, 1.25, 0.9, 1.15, 1], 4), 10, STONE, GROUT, 0.14)
crack = drawn(lambda d, k: [d.line([(x * k, y * k) for x, y in line], fill=255, width=int(w * k), joint='curve') for line, w in (
    (((128, 0), (117, 34), (131, 62), (112, 96), (138, 128), (127, 170), (141, 206), (133, 256)), 6), (((112, 96), (78, 84), (56, 112), (30, 108)), 3.5),
    (((138, 128), (172, 120), (192, 146), (226, 150)), 3.5), (((127, 170), (96, 186), (84, 220)), 3), (((131, 62), (160, 48), (176, 18)), 3))])
broken = np.clip(blur(crack, 9) * 2.6, 0, 1)
jag = noise(111, 1.1, 4)
crack = step(0.35, 0.6, crack + (jag - 0.5) * 0.7 * step(0, 0.3, blur(crack, 2)))
save('cracked', bake(wall_h - broken * 0.5 * jag - crack, mix(wall_c * (1.0 + 0.3 * broken)[..., None], col((8, 7, 6)), crack), 6))

h, c = planks(120, 5, (92, 60, 36))
def straps(d, k):
    for y in (52, 188):
        d.rectangle((0, y * k, 214 * k, (y + 13) * k), fill=255)
        d.polygon([(214 * k, (y - 5) * k), (234 * k, (y + 6.5) * k), (214 * k, (y + 18) * k)], fill=255)
studs = drawn(lambda d, k: [d.ellipse(((x - 4) * k, (y - 4) * k, (x + 4) * k, (y + 4) * k), fill=255) for x in range(16, 220, 40) for y in (58.5, 194.5)] + [d.ellipse(((x - 3) * k, (y - 3) * k, (x + 3) * k, (y + 3) * k), fill=255) for x in range(24, 256, 52) for y in (20, 100, 146, 236)])
h, c = iron(h, c, drawn(straps), 121)
h, c = iron(h, c, studs, 122)
ring = drawn(lambda d, k: (d.rectangle((222 * k, 112 * k, 238 * k, 142 * k), fill=200), d.ellipse((219 * k, 122 * k, 241 * k, 148 * k), outline=255, width=4 * k)))
h, c = iron(h, c, ring, 123)
save('door', bake(h, c * (1 - 0.45 * step(200, 256, yy))[..., None], 5))

arch = drawn(lambda d, k: (d.arc((62 * k, 14 * k, 262 * k, 230 * k), 180, 236, fill=255, width=4 * k), d.arc((-6 * k, 14 * k, 194 * k, 230 * k), 304, 360, fill=255, width=4 * k), d.line((64 * k, 120 * k, 64 * k, 256 * k), fill=255, width=4 * k), d.line((192 * k, 120 * k, 192 * k, 256 * k), fill=255, width=4 * k)))
save('sealed', bake(wall_h - arch * 0.4, wall_c * (1 - 0.45 * arch)[..., None] * 0.96, 5))

beam = drawn(lambda d, k: (d.rectangle((0, 0, 9 * k, 256 * k), fill=255), d.rectangle((246 * k, 0, 256 * k, 256 * k), fill=255), d.rectangle((0, 0, 256 * k, 11 * k), fill=255), d.rectangle((0, 242 * k, 256 * k, 256 * k), fill=255), d.rectangle((118 * k, 0, 138 * k, 256 * k), fill=255), d.rectangle((0, 145 * k, 256 * k, 162 * k), fill=255), d.line((118 * k, 14 * k, 12 * k, 146 * k), fill=255, width=15 * k), d.line((138 * k, 14 * k, 244 * k, 146 * k), fill=255, width=15 * k)))
wood = noise(130, 1.1, 3, 128, 0.5, 2.6)
f = noise(131, 1.4, 3)
infill = col((142, 122, 92)) * (0.6 + 0.6 * f - 0.35 * step(0.5, 0.8, noise(132, 1.7, 1, 60, 0.5, 2.4)))[..., None]
save('timber', bake(beam * 0.8 + wood * 0.25 * beam + f * 0.2, mix(infill * (1 - 0.5 * np.clip(blur(beam, 5) * 1.4, 0, 1))[..., None], col((66, 48, 34)) * (0.4 + 1.1 * wood)[..., None], beam), 4))

# A hedge, seen from the side.
def leaves(seed, size, count, clump, dark, light, long=2.2, stalk=None):
    """Leaves laid over each other, darkest first. `clump` says how likely each spot is. Gives colour and cover."""
    r, k = np.random.default_rng(seed), 3
    im, cover = Image.new('RGB', (N * k, N * k), tuple(int(v * 0.3) for v in dark)), Image.new('L', (N * k, N * k), 0)
    d, m = ImageDraw.Draw(im), ImageDraw.Draw(cover)
    for line in stalk or []:
        d.line([(x * k, y * k) for x, y in line], fill=(54, 42, 32), width=4 * k)
        m.line([(x * k, y * k) for x, y in line], fill=255, width=4 * k)
    for i in range(count):
        while True:
            x, y = r.uniform(0, N, 2)
            if r.uniform() < clump(x, y):
                break
        t, a, n = i / count, r.uniform(0, 2 * np.pi), size * r.uniform(0.7, 1.25)
        c = mix(col(dark) * 0.55, col(light), t ** 1.3 * r.uniform(0.55, 1)) * (1.12 - 0.35 * y / N) * r.uniform(0.85, 1.1)
        u, w = np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)]) / long
        for ox in ((-N, 0, N) if stalk is None else (0,)):
            for oy in ((-N, 0, N) if stalk is None else (0,)):
                p = np.array([x + ox, y + oy])
                tip = [p, p + u * n * 0.35 + w * n * 0.5, p + u * n, p + u * n * 0.35 - w * n * 0.5]
                q = [tuple(v * k) for v in tip]
                d.polygon(q, fill=tuple(int(v) for v in np.clip(c * 255, 0, 255)))
                d.polygon([q[0], q[1], q[2]], fill=tuple(int(v) for v in np.clip(c * 255 * 0.78, 0, 255)))
                m.polygon(q, fill=255)
    return np.asarray(im.resize((N, N), Image.LANCZOS), float) / 255, np.asarray(cover.resize((N, N), Image.LANCZOS), float) / 255


c, _ = leaves(140, 17, 2600, lambda x, y: 1, (40, 56, 24), (104, 122, 50))
save('hedge', c)

# Cut-out cards: a clump of leaves, a twig with few on it, and a tuft of grass.
ball = lambda x, y: max(0.0, 1 - (np.hypot((x - 128) / 112, (y - 128) / 108)) ** 5) if np.hypot((x - 128) / 110, (y - 128) / 106) < 1 else 0
clump = leaves(150, 25, 620, ball, (36, 52, 24), (92, 108, 46), 2.2, [((128, 250), (120, 170), (90, 100)), ((122, 180), (170, 110))])
twigs = [((128, 256), (122, 190), (134, 120), (120, 40)), ((123, 185), (80, 130), (52, 70)), ((132, 130), (180, 90), (206, 40)), ((100, 155), (50, 150), (22, 120)), ((160, 106), (210, 110), (236, 84)), ((128, 90), (90, 50), (84, 16))]
spots = [p for t in twigs for p in t[1:]]
twig = leaves(151, 26, 70, lambda x, y: float(min(np.hypot(x - a, y - b) for a, b in spots) < 24 and 20 < x < 236 and 20 < y < 236), (52, 48, 26), (112, 98, 50), 2.4, twigs)
r, k = np.random.default_rng(152), 3
im, cover = Image.new('RGB', (N * k, N * k), (40, 46, 22)), Image.new('L', (N * k, N * k), 0)
for i in range(120):
    x, t = r.uniform(24, 232), i / 120
    n, lean, w = r.uniform(80, 220) * (1 - 0.35 * t), r.normal(0, 26), r.uniform(3, 6)
    c = mix(col((40, 48, 22)), col((98, 104, 48)), t * r.uniform(0.4, 1)) * 255
    q = [((x - w) * k, N * k), ((x + lean * 0.35 - w * 0.6) * k, (N - n * 0.6) * k), ((x + lean) * k, (N - n) * k), ((x + lean * 0.35 + w * 0.6) * k, (N - n * 0.6) * k), ((x + w) * k, N * k)]
    ImageDraw.Draw(im).polygon(q, fill=tuple(int(v) for v in c))
    ImageDraw.Draw(cover).polygon(q, fill=255)
tuft = [np.asarray(v.resize((N, N), Image.LANCZOS), float) / 255 for v in (im, cover)]
save('cards', np.hstack([v[0] for v in (clump, twig, tuft)]), (384, 128), np.hstack([v[1] for v in (clump, twig, tuft)]))

# What models are made of: grey, for the palette to colour. One under another, 128 px each. ----
M = {}
weave = 0.5 + 0.18 * np.sin(xx * np.pi / 2) * np.sin(yy * np.pi / 2)
M['cloth'] = bake(weave * 0.35 + noise(160, 1.8, 2, 24, 2.4, 0.6) * 0.6, np.ones((N, N, 3)) * (0.62 + 0.3 * noise(161, 1.8, 1, 24) + 0.22 * weave - 0.12 * step(0.55, 0.9, noise(162, 1.8, 2, 30)))[..., None], 2.4)
scratch = noise(163, 0.9, 4, 128, 0.25, 4) * 0.5 + noise(164, 0.9, 4, 128, 3, 0.4) * 0.5
M['metal'] = bake(scratch * 0.3 + noise(165, 1.7, 3, 40) * 0.6, np.ones((N, N, 3)) * (0.62 + 0.9 * (scratch - 0.5) - 0.4 * step(0.58, 0.75, noise(166, 1.4, 2)) + 0.12)[..., None], 2.2)
g = noise(167, 1.1, 2, 128, 0.35, 3.5).T
M['wood'] = bake(noise(167, 1.1, 2, 128, 3.5, 0.35), np.ones((N, N, 3)) * (0.35 + 0.95 * noise(167, 1.1, 2, 128, 3.5, 0.35))[..., None], 3)
f = noise(168, 1.4, 2)
M['stone'] = bake(f * 0.7 + noise(169, 0.7, 14) * 0.25, np.ones((N, N, 3)) * (0.62 + 0.28 * f + 0.1 * noise(170, 0.8, 10))[..., None], 1.7)
e, who, r = cells(171, 1500)
M['leather'] = bake(step(0, 3, e) * 0.35 + noise(172, 1.7, 2, 30) * 0.5, np.ones((N, N, 3)) * (0.55 + 0.5 * noise(173, 1.6, 1, 40))[..., None], 2.4)
mail = ((xx + (yy // 8 % 2) * 4) % 8 - 4) ** 2 + (yy % 8 - 4) ** 2
M['mail'] = bake(step(16, 9, mail) * step(1, 5, mail), np.ones((N, N, 3)) * (0.18 + 0.75 * step(17, 9, mail) * step(1, 6, mail) * (0.6 + 0.6 * noise(174, 1.6, 2, 40)))[..., None], 1.6)
save('kinds', np.vstack([np.clip(M[k] * 0.72, 0, 1) for k in ('cloth', 'metal', 'wood', 'stone', 'leather', 'mail')]), (128, 768))

# Kept from the old look, but small and dirty.
for name, size in (('mural', (192, 216)), ('drape', (160, 100)), ('glass', (64, 192)), ('rose', (128, 128)), ('brush', (256, 256))):
    im = np.asarray(Image.open(ROOT / 'style' / f'{name}.webp').convert('RGB').resize(size, Image.LANCZOS), float) / 255
    if name not in ('brush', 'glass', 'rose'):
        g = np.asarray(Image.fromarray((noise(180, 1.4, 1) * 255).astype('uint8')).resize(size), float) / 255
        grey = im.mean(2, keepdims=True)
        im = (grey + (im - grey) * 0.7) * (0.45 + 0.75 * g)[..., None] * col((255, 238, 205))
    save(name, im)
