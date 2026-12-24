"""Works the picture taken by dream-painting.cjs over in oils: flat strokes, with the edges kept hard.
Run: python3 scripts/dream-painting.py noon.png"""
import sys
import numpy as np
from PIL import Image

a = np.asarray(Image.open(sys.argv[1]).convert('RGB').resize((900, 1200)), float) / 255


def mean(c, r, dy, dx):
    """The mean of the square of side r + 1 that lies up or down, left or right of each spot."""
    n, h, w = r + 1, *c.shape
    t = np.pad(np.pad(c, r, mode='edge').cumsum(0).cumsum(1), ((1, 0), (1, 0)))
    y0, x0 = (0 if dy < 0 else r), (0 if dx < 0 else r)
    cut = lambda y, x: t[y:y + h, x:x + w]
    return (cut(y0 + n, x0 + n) - cut(y0, x0 + n) - cut(y0 + n, x0) + cut(y0, x0)) / (n * n)


def strokes(img, r):
    """Kuwahara: each spot takes the colour of whichever quarter round it is most of one piece."""
    lum, best, out = img.mean(2), None, None
    for dy in (-1, 1):
        for dx in (-1, 1):
            m = np.stack([mean(img[..., k], r, dy, dx) for k in range(3)], 2)
            v = mean(lum ** 2, r, dy, dx) - mean(lum, r, dy, dx) ** 2
            out = m if out is None else np.where((v < best)[..., None], m, out)
            best = v if best is None else np.minimum(v, best)
    return out


def blur(c, sy, sx):
    for s, axis in ((sy, 0), (sx, 1)):
        k = np.exp(-np.arange(-9, 10) ** 2 / (2 * s * s))
        c = np.apply_along_axis(np.convolve, axis, c, k / k.sum(), 'same')
    return c


img = strokes(a, 2) * 0.6 + a * 0.4
# Weave and ridges of paint, seen by a raking light.
rng = np.random.default_rng(5)
ridge = blur(rng.normal(size=a.shape[:2]), 1.1, 3.2) * 3.2 + blur(rng.normal(size=a.shape[:2]), 0.8, 0.8)
img *= 1 + 0.045 * (ridge - np.roll(ridge, 1, 0))[..., None]
grey = img.mean(2, keepdims=True)
img = grey + (img - grey) * 1.12
img = np.clip(img, 0, 1) ** 1.06 * np.array([1.05, 1.0, 0.92])
Image.fromarray((np.clip(img, 0, 1) * 255).astype('uint8')).save('public/art/paintings/noon.webp', quality=88)
