"""Paints the chapel's wall painting, its two window lights and its rose, for public/art/ps2.

  g++ -O3 -march=native -ffast-math -pthread scripts/paintings/paint.cpp -o paint
  ./paint mural 576 14 mural.ppm && python3 scripts/chapel-art.py mural.ppm

Needs numpy, scipy and Pillow. It never overwrites a file: delete one to draw it again.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

OUT = Path(__file__).resolve().parent.parent / 'public' / 'art' / 'ps2'


def cloud(shape, seed, scale, octaves=4):
    r, out, amp = np.random.default_rng(seed), np.zeros(shape), 1.0
    for _ in range(octaves):
        g = r.normal(size=(int(shape[0] / scale) + 4, int(shape[1] / scale) + 4))
        z = nd.zoom(g, scale, order=3)[int(scale):, int(scale):]
        out += amp * z[:shape[0], :shape[1]]
        amp *= 0.55
        scale = max(1.0, scale / 2)
    out = (out - out.mean()) / out.std()
    return np.clip(out * 0.21 + 0.5, 0, 1)


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t[..., None]


def col(*c):
    return np.array(c, float) / 255


def save(name, c, size):
    path = OUT / f'{name}.webp'
    if path.exists():
        print('kept', name)
        return
    Image.fromarray((np.clip(c, 0, 1) * 255).astype('uint8')).resize(size, Image.LANCZOS).save(path, quality=90, method=6)
    print('drew', name, path.stat().st_size // 1024, 'KB')


# The wall painting ---------------------------------------------------------------
def fresco(path):
    im = np.asarray(Image.open(path).convert('RGB'), float) / 255
    h, w = im.shape[:2]
    grey = im @ np.array([0.35, 0.5, 0.15])
    # Contours drawn in dark earth, as a wall painter does.
    soft = nd.gaussian_filter(im, (1.1, 1.1, 0))
    edge = np.sqrt(sum(nd.sobel(soft[..., i], 0) ** 2 + nd.sobel(soft[..., i], 1) ** 2 for i in range(3)))
    # Earth colours: less red, and every shadow a brown one.
    im = mix(np.repeat(grey[..., None], 3, 2) * col(255, 226, 184), im, np.full((h, w), 0.66))
    im = np.clip((im - 0.01) * 1.25, 0, 1) ** 0.68
    im = mix(im, np.broadcast_to(col(30, 18, 14), im.shape), step(0.45, 1.5, edge) * 0.72)
    # A border: a dark red band between two worn gold lines, with lozenges.
    yy, xx = np.mgrid[0:h, 0:w]
    d = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy)).astype(float)
    along = np.where(np.minimum(xx, w - 1 - xx) < np.minimum(yy, h - 1 - yy), yy, xx)
    loz = np.abs((along % 36) - 18) / 18 + np.abs(d - 18) / 9
    band = np.broadcast_to(col(74, 22, 17), im.shape).copy()
    band[loz < 1] = col(150, 108, 46)
    band[loz < 0.45] = col(28, 34, 46)
    band[(d > 30) | (d < 5)] = col(140, 100, 44)
    band[(d > 34) | ((d > 28.5) & (d < 30.5))] = col(24, 15, 12)
    im = np.where((d < 36)[..., None], band, im)
    # Age: smoke from below, damp, fine cracks, and plaster gone where it was weakest.
    stain, fine = cloud((h, w), 3, 150), cloud((h, w), 4, 9, 3)
    im = im * (0.62 + 0.5 * stain + 0.3 * (fine - 0.5))[..., None]
    im = im * (1 - 0.35 * step(0.72, 1.0, yy / h))[..., None]
    r = np.random.default_rng(8)
    pts = r.uniform(0, 1, (150, 2)) * (h, w)
    jy, jx = yy + (cloud((h, w), 5, 30) - 0.5) * 46, xx + (cloud((h, w), 6, 30) - 0.5) * 46
    dist = np.stack([np.hypot(jy - a, jx - b) for a, b in pts])
    dist.partition(1, axis=0)
    crack = step(1.9, 0.4, dist[1] - dist[0]) * step(0.42, 0.62, cloud((h, w), 7, 110))
    im = im * (1 - 0.6 * crack)[..., None]
    # Less is lost in the middle: you can still see who he was.
    mid = np.exp(-(((xx / w - 0.42) / 0.36) ** 2 + ((yy / h - 0.52) / 0.33) ** 2))
    head = np.exp(-(((xx / w - 0.2) / 0.13) ** 2 + ((yy / h - 0.545) / 0.09) ** 2)) + 0.7 * np.exp(-(((xx / w - 0.5) / 0.09) ** 2 + ((yy / h - 0.33) / 0.09) ** 2))
    gone = cloud((h, w), 11, 90, 5) + 0.12 * (fine - 0.5) - 0.17 * mid - 0.3 * head + 0.1 * step(50, 0, d)
    lost = step(0.70, 0.715, gone)
    lip = np.clip(nd.shift(lost, (3, 3), order=1) - lost, 0, 1)
    plaster = col(120, 106, 84) * (0.55 + 0.6 * cloud((h, w), 12, 14))[..., None]
    im = mix(im, plaster, lost)
    under = np.clip(lost - nd.shift(lost, (4, 3), order=1), 0, 1)
    return im * (1 - 0.7 * under)[..., None] + lip[..., None] * 0.07


# Glass -----------------------------------------------------------------------------
K = 640          # pixels to a metre while drawing
LEAD = 0.014


class Panel:
    """Pieces of coloured glass, the leads between them, and lines painted on them."""
    def __init__(self, w, h):
        self.w, self.h = w, h
        size = int(w * K), int(h * K)
        self.im, self.lead, self.ink = Image.new('RGB', size), Image.new('L', size), Image.new('L', size)
        self.dc, self.dl, self.di = (ImageDraw.Draw(i) for i in (self.im, self.lead, self.ink))

    def px(self, pts):
        return [((x + self.w / 2) * K, (self.h - y) * K) for x, y in pts]

    def piece(self, pts, c, lead=LEAD):
        p = self.px(pts)
        # What it covers loses its leads and its lines.
        self.dl.polygon(p, fill=0)
        self.di.polygon(p, fill=0)
        self.dc.polygon(p, fill=c)
        if lead:
            self.dl.line(p + p[:2], fill=255, width=int(lead * K), joint='curve')

    def cut(self, pts, lead=LEAD):
        self.dl.line(self.px(pts), fill=255, width=int(lead * K), joint='curve')

    def line(self, pts, w=0.007, a=255):
        self.di.line(self.px(pts), fill=a, width=max(1, int(w * K)), joint='curve')

    def disc(self, x, y, r, c, n=28, lead=LEAD):
        self.piece([(x + np.cos(i / n * 2 * np.pi) * r, y + np.sin(i / n * 2 * np.pi) * r) for i in range(n)], c, lead)

    def glaze(self, seed):
        """Old glass: every pane its own depth, streaked, seeded with bubbles, and dirty along the leads."""
        c, lead, ink = np.asarray(self.im, float) / 255, np.asarray(self.lead, float) / 255, np.asarray(self.ink, float) / 255
        r = np.random.default_rng(seed)
        flat = np.asarray(self.im).astype(int) @ np.array([65536, 256, 1])
        num, n = np.zeros(flat.shape, int), 0
        for v in np.unique(flat):
            part, k = nd.label((flat == v) & (lead < 0.5))
            num[part > 0] = part[part > 0] + n
            n += k
        tone, lean = r.uniform(0.62, 1.2, n + 1)[num], r.uniform(-1, 1, (n + 1, 3))[num]
        near = nd.distance_transform_edt(lead < 0.5) / K
        streak = cloud(flat.shape, seed + 1, 40, 4)
        c = c * (tone * (0.55 + 0.75 * streak) * (0.42 + 0.58 * step(0.0, 0.035, near)))[..., None] * (1 + 0.1 * lean)
        c *= 1 - 0.5 * step(0.62, 0.8, cloud(flat.shape, seed + 2, 90))[..., None]
        c *= 1 - 0.86 * nd.gaussian_filter(ink, 1.2)[..., None]
        ridge = nd.gaussian_filter(lead, 2.0)
        came = col(20, 20, 22) * (0.6 + 1.4 * np.clip(ridge - nd.shift(ridge, (3, 3), order=1), 0, 1))[..., None]
        return mix(c, came, step(0.3, 0.7, lead))


BLUE, NIGHT, RUBY, WINE, GOLD, WHITE, FLESH = (38, 78, 170), (20, 38, 104), (176, 22, 26), (96, 14, 28), (222, 158, 44), (186, 184, 160), (196, 150, 112)
GREEN, SMOKE, STEEL, BLACK, GREY = (34, 92, 62), (52, 50, 74), (132, 146, 158), (10, 10, 14), (150, 148, 140)
W, H = 1.0, 3.17


def light(king):
    p = Panel(W, H)
    r = np.random.default_rng(3 if king else 4)
    p.dc.rectangle((0, 0, 9999, 9999), fill=NIGHT)
    # The ground: small lozenges of deep blue, a few of them ruby.
    a, b = 0.125, 0.19
    for j in range(-1, 36):
        for i in range(-5, 6):
            x, y = (i + (j % 2) * 0.5) * a, j * b / 2
            u = r.uniform()
            p.piece([(x - a / 2, y), (x, y + b / 2), (x + a / 2, y), (x, y - b / 2)], (NIGHT if u < 0.55 else BLUE if u < 0.9 else WINE) if king else (WINE if u < 0.6 else RUBY if u < 0.85 else SMOKE), 0.009)
    # A canopy of white glass over the figure.
    for k in (-1, 1):
        p.piece([(k * 0.42, 0.5), (k * 0.33, 0.5), (k * 0.33, 2.12), (k * 0.42, 2.12)], WHITE)
        for y in (0.9, 1.3, 1.7):
            p.cut([(k * 0.42, y), (k * 0.33, y)])
        p.line([(k * 0.375, 0.55), (k * 0.375, 2.08)], 0.008, 200)
        p.piece([(k * 0.44, 2.12), (k * 0.31, 2.12), (k * 0.375, 2.5)], GOLD)
    arch = [(-0.33, 2.02)] + [(-0.33 + 0.33 * np.sin(t * np.pi / 2) ** 1.2, 2.02 + 0.3 * np.sin(t * np.pi / 2) ** 0.8) for t in np.linspace(0, 1, 9)]
    arch += [(-x, y) for x, y in arch[::-1]]
    p.piece(arch + [(0.33, 2.2), (0, 2.78), (-0.33, 2.2)], WHITE)
    p.piece([(-0.1, 2.42), (0, 2.6), (0.1, 2.42), (0, 2.36)], RUBY if king else NIGHT)
    for k in (-1, 1):
        p.line([(k * 0.29, 2.2), (0, 2.71)], 0.009)
        for t in np.linspace(0.12, 0.85, 6):
            x, y = 0.33 * (1 - t), 2.2 + 0.58 * t
            p.disc(k * (x + 0.02), y + 0.02, 0.02, GOLD, 10, 0.006)
    p.disc(0, 2.84, 0.045, GOLD, 14)
    # The floor he stands on, and the panel below.
    p.piece([(-0.42, 0.42), (0.42, 0.42), (0.42, 0.56), (-0.42, 0.56)], GREEN if king else SMOKE)
    for x in (-0.21, 0, 0.21):
        p.cut([(x, 0.42), (x * 0.8, 0.56)])
    p.piece([(-0.42, 0.08), (0.42, 0.08), (0.42, 0.4), (-0.42, 0.4)], WINE if king else NIGHT)
    for x in (-0.28, 0.0, 0.28):
        q = [(x + np.cos(t) * (0.1 + 0.035 * np.cos(4 * t)), 0.24 + np.sin(t) * (0.1 + 0.035 * np.cos(4 * t))) for t in np.linspace(0, 2 * np.pi, 40)[:-1]]
        p.piece(q, BLUE if king else RUBY)
        p.piece([(x - 0.045, 0.21), (x - 0.055, 0.285), (x - 0.022, 0.25), (x, 0.3), (x + 0.022, 0.25), (x + 0.055, 0.285), (x + 0.045, 0.21)], GOLD, 0.008)
    if king:
        robe = [(-0.25, 0.5), (-0.27, 0.95), (-0.235, 1.35), (-0.2, 1.6), (-0.08, 1.7), (0.08, 1.7), (0.2, 1.6), (0.235, 1.35), (0.27, 0.95), (0.25, 0.5)]
        p.piece(robe, RUBY)
        # The tunic, seen where the mantle falls open.
        p.piece([(-0.09, 0.53), (-0.075, 1.0), (-0.1, 1.4), (-0.05, 1.66), (0.05, 1.66), (0.1, 1.4), (0.075, 1.0), (0.09, 0.53)], BLUE)
        p.piece([(-0.092, 1.1), (0.092, 1.1), (0.098, 1.16), (-0.098, 1.16)], GOLD)
        for k in (-1, 1):
            p.piece([(k * 0.09, 0.5), (k * 0.075, 1.0), (k * 0.1, 1.4), (k * 0.055, 1.66), (k * 0.085, 1.66), (k * 0.135, 1.4), (k * 0.11, 1.0), (k * 0.125, 0.5)], WHITE)
            for y in np.arange(0.6, 1.62, 0.11):
                x = 0.093 + 0.025 * np.clip((y - 1.0) / 0.4, 0, 1)
                p.line([(k * x, y), (k * (x + 0.006), y + 0.035)], 0.014)
            # The folds are cut where they fall.
            p.cut([(k * 0.13, 0.95), (k * 0.26, 1.05)], 0.011)
            p.cut([(k * 0.17, 1.62), (k * 0.17, 1.32), (k * 0.26, 1.2)], 0.011)
            for dx, y0, y1 in ((0.15, 0.52, 0.93), (0.185, 0.52, 0.99), (0.222, 0.52, 0.9), (0.15, 1.0, 1.28), (0.2, 1.06, 1.24)):
                p.line([(k * dx, y0), (k * (dx + 0.012), (y0 + y1) / 2), (k * (dx - 0.004), y1)], 0.009, 230)
            p.piece([(k * 0.2, 1.56), (k * 0.235, 1.33), (k * 0.16, 1.22), (k * 0.03, 1.29), (k * 0.035, 1.36), (k * 0.14, 1.34), (k * 0.14, 1.58)], WINE)
            p.line([(k * 0.2, 1.36), (k * 0.1, 1.315)], 0.008, 220)
        # Point down between his feet, both hands on the hilt.
        p.piece([(-0.02, 1.26), (0.02, 1.26), (0.016, 0.62), (0, 0.55), (-0.016, 0.62)], STEEL)
        p.line([(0, 1.24), (0, 0.62)], 0.006, 200)
        p.piece([(-0.1, 1.255), (0.1, 1.255), (0.1, 1.29), (-0.1, 1.29)], GOLD, 0.008)
        p.piece([(-0.05, 1.295), (0.05, 1.295), (0.055, 1.38), (-0.055, 1.38)], FLESH, 0.009)
        for x in (-0.03, -0.01, 0.01, 0.03):
            p.line([(x, 1.305), (x, 1.36)], 0.006)
        p.disc(0, 1.41, 0.024, GOLD, 12, 0.008)
        # Hair and beard, then the face between them, with eyes shut.
        p.piece([(-0.1, 1.66), (-0.115, 1.85), (-0.085, 1.97), (0.085, 1.97), (0.115, 1.85), (0.1, 1.66), (0.05, 1.56), (0, 1.5), (-0.05, 1.56)], GREY)
        p.piece([(-0.066, 1.8), (-0.068, 1.95), (0.068, 1.95), (0.066, 1.8), (0.04, 1.755), (-0.04, 1.755)], FLESH, 0.009)
        for k in (-1, 1):
            p.line([(k * 0.016, 1.868), (k * 0.035, 1.858), (k * 0.054, 1.868)], 0.008)
            p.line([(k * 0.012, 1.9), (k * 0.036, 1.91), (k * 0.058, 1.897)], 0.008)
            p.line([(k * 0.014, 1.79), (k * 0.045, 1.768)], 0.009)
            for x in (0.02, 0.045, 0.07):
                p.line([(k * x, 1.74), (k * x * 0.6, 1.58)], 0.007, 220)
            for y in (1.72, 1.8, 1.88):
                p.line([(k * 0.088, y + 0.05), (k * 0.096, y)], 0.007, 200)
        p.line([(0.004, 1.89), (0.012, 1.83), (-0.006, 1.824)], 0.007)
        p.piece([(-0.095, 1.945), (-0.115, 2.1), (-0.062, 2.03), (-0.045, 2.13), (0, 2.045), (0.045, 2.13), (0.062, 2.03), (0.115, 2.1), (0.095, 1.945)], GOLD)
        p.line([(-0.09, 1.972), (0.09, 1.972)], 0.008)
        for x in (-0.055, 0, 0.055):
            p.disc(x, 1.995, 0.009, RUBY, 8, 0.004)
    else:
        # The halberd first, behind the hand that holds it.
        p.piece([(0.225, 0.52), (0.25, 0.52), (0.25, 1.95), (0.225, 1.95)], (112, 74, 40), 0.009)
        p.piece([(0.2, 1.8), (0.2375, 2.12), (0.275, 1.8)], STEEL, 0.009)
        p.piece([(0.225, 1.84), (0.12, 1.92), (0.125, 1.72), (0.225, 1.76)], STEEL, 0.009)
        cloak = [(-0.27, 0.5), (-0.24, 1.0), (-0.21, 1.4), (-0.17, 1.6), (-0.06, 1.72), (0.06, 1.72), (0.16, 1.6), (0.19, 1.4), (0.18, 1.0), (0.2, 0.5)]
        p.piece(cloak, GREEN)
        p.piece([(-0.1, 0.53), (-0.06, 1.0), (-0.03, 1.55), (0.03, 1.55), (0.05, 1.0), (0.07, 0.53)], SMOKE)
        p.cut([(-0.24, 1.0), (-0.06, 1.08)], 0.011); p.cut([(0.05, 0.98), (0.18, 1.06)], 0.011); p.cut([(-0.2, 1.42), (-0.04, 1.36)], 0.011)
        for x, y0, y1 in ((-0.22, 0.54, 0.96), (-0.18, 0.54, 1.0), (-0.135, 0.54, 1.02), (-0.18, 1.06, 1.36), (-0.12, 1.1, 1.34), (-0.07, 1.42, 1.62), (0.11, 0.54, 0.98), (0.15, 0.54, 1.0), (0.1, 1.05, 1.3), (-0.05, 0.56, 1.4), (0.0, 0.56, 1.45), (0.03, 0.56, 1.2)):
            p.line([(x, y0), (x + 0.012, (y0 + y1) / 2), (x + 0.004, y1)], 0.009, 230)
        p.piece([(0.15, 1.6), (0.2, 1.42), (0.27, 1.37), (0.265, 1.3), (0.17, 1.28), (0.08, 1.42), (0.07, 1.6)], GREEN)
        p.piece([(0.205, 1.3), (0.275, 1.31), (0.275, 1.375), (0.21, 1.37)], STEEL, 0.009)
        for y in (1.325, 1.345):
            p.line([(0.215, y), (0.27, y + 0.004)], 0.005)
        # A hood, and nothing in it but two sparks.
        p.piece([(-0.15, 1.6), (-0.125, 1.82), (-0.07, 1.96), (0, 2.02), (0.07, 1.96), (0.125, 1.82), (0.15, 1.6), (0.05, 1.53), (-0.05, 1.53)], GREEN)
        p.piece([(-0.07, 1.68), (-0.08, 1.82), (-0.045, 1.91), (0, 1.935), (0.045, 1.91), (0.08, 1.82), (0.07, 1.68), (0, 1.61)], BLACK, 0.01)
        for k in (-1, 1):
            p.piece([(k * 0.018, 1.805), (k * 0.05, 1.822), (k * 0.044, 1.8)], (255, 90, 40), 0)
            p.line([(k * 0.1, 1.64), (k * 0.108, 1.8), (k * 0.06, 1.94)], 0.008, 220)
        for i in range(-3, 4):
            t = i * 0.3
            p.piece([(np.sin(t - 0.1) * 0.112, 1.875 + np.cos(t - 0.1) * 0.112), (np.sin(t) * (0.215 if i % 2 == 0 else 0.18), 1.875 + np.cos(t) * (0.235 if i % 2 == 0 else 0.19)), (np.sin(t + 0.1) * 0.112, 1.875 + np.cos(t + 0.1) * 0.112)], WHITE, 0.007)
    # A border of small panes, all the way round: straight, then along both arcs.
    def rim(s, d):
        if s < 2.3:
            return -0.5 + d, s
        t = min((s - 2.3) / 1.0472, 1.0) * np.pi / 3
        return 0.5 - np.cos(t) * (1 - d), 2.3 + np.sin(t) * (1 - d)
    n = 40
    for i in range(n):
        s0, s1 = i * 3.3472 / n, (i + 1) * 3.3472 / n
        c = (RUBY, WHITE, BLUE, GOLD)[i % 4] if king else (NIGHT, WHITE, GREEN, WHITE)[i % 4]
        q = [rim(s0, 0), rim(s1, 0), rim(s1, 0.055), rim(s0, 0.055)]
        for k in (1, -1):
            p.piece([(x * k, y) for x, y in q], c, 0.009)
    p.piece([(-0.5, 0), (0.5, 0), (0.5, 0.06), (-0.5, 0.06)], NIGHT)
    return p.glaze(21 if king else 27)


def rose():
    p = Panel(2.0, 2.0)
    P = lambda a, r: (np.cos(a) * r, 1 + np.sin(a) * r)
    arc = lambda a0, a1, r, n=8: [P(t, r) for t in np.linspace(a0, a1, n)]
    p.dc.rectangle((0, 0, 9999, 9999), fill=NIGHT)
    s = np.pi / 4
    for i in range(8):
        m, ruby = i * s, i % 2 == 0
        a0, a1 = m - s / 2, m + s / 2
        # The field of each petal, in small panes.
        for j, (r0, r1) in enumerate(((0.35, 0.5), (0.5, 0.65), (0.65, 0.8), (0.8, 0.9))):
            n = 2 + j
            for k in range(n):
                b0, b1 = a0 + (a1 - a0) * k / n, a0 + (a1 - a0) * (k + 1) / n
                p.piece(arc(b0, b1, r0, 4) + arc(b1, b0, r1, 4), ((WINE, RUBY) if ruby else (NIGHT, BLUE))[(j + k) % 2], 0.014)
        for k in range(6):
            b0, b1 = a0 + (a1 - a0) * k / 6, a0 + (a1 - a0) * (k + 1) / 6
            p.piece(arc(b0, b1, 0.9, 3) + arc(b1, b0, 1.0, 3), WHITE if k % 2 else (GREEN if ruby else WINE), 0.014)
        # A roundel in each: his crown, and the moon he sleeps by.
        cx, cy = P(m, 0.69)
        p.disc(cx, cy, 0.18, WHITE, 32, 0.02)
        p.disc(cx, cy, 0.145, NIGHT if ruby else WINE, 32, 0.014)
        if ruby:
            p.piece([(cx + x, cy + y) for x, y in ((-0.08, -0.06), (-0.1, 0.06), (-0.045, 0.005), (0, 0.085), (0.045, 0.005), (0.1, 0.06), (0.08, -0.06))], GOLD, 0.012)
            p.line([(cx - 0.075, cy - 0.032), (cx + 0.075, cy - 0.032)], 0.01)
        else:
            t = np.linspace(-2.2, 2.2, 20)
            moon = [(cx + 0.015 - np.cos(a) * 0.105, cy + np.sin(a) * 0.105) for a in t] + [(cx + 0.055 - np.cos(a) * 0.082, cy + np.sin(a) * 0.082) for a in t[::-1] * 0.93]
            p.piece(moon, GOLD, 0.012)
            p.disc(cx + 0.075, cy, 0.022, WHITE, 8, 0.009)
        p.piece([P(m, 0.37), P(m - 0.13, 0.44), P(m, 0.52), P(m + 0.13, 0.44)], GOLD, 0.014)
    for i in range(16):
        p.piece([P(i * s / 2, 0.16)] + arc((i - 0.5) * s / 2, (i + 0.5) * s / 2, 0.35, 5), RUBY if i % 2 else BLUE, 0.014)
    for i in range(8):
        p.piece([P(i * s, 0.09), P((i - 0.5) * s, 0.16), P(i * s, 0.27), P((i + 0.5) * s, 0.16)], WHITE, 0.014)
    p.disc(0, 1, 0.1, RUBY, 24, 0.018)
    p.disc(0, 1, 0.045, GOLD, 16, 0.012)
    return p.glaze(33)


if __name__ == '__main__':
    save('glass', np.hstack([light(True), light(False)]), (256, 408))
    save('rose', rose(), (256, 256))
    if len(sys.argv) > 1:
        save('mural', fresco(sys.argv[1]), (288, 324))
