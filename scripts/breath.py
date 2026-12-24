"""Makes the breath of the dead from noise, into public/sound: breath-1..3 (in and out) and gasp-1..2 (they heard you).

  pip install numpy scipy     (and ffmpeg)
  python3 scripts/breath.py
"""
import subprocess
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt

OUT = Path(__file__).resolve().parent.parent / 'public' / 'sound'
RATE = 24000


def throat(n, rng, bands, rasp, rate):
    """Air through a dry throat: a few narrow bands of noise, broken up by something loose in it."""
    t = np.arange(n) / RATE
    air = rng.normal(size=n)
    y = sum(g * sosfilt(butter(2, [f * 0.8, f * 1.25], 'band', fs=RATE, output='sos'), air) for f, g in bands)
    beat = np.cumsum(rate * (1 + 0.35 * np.interp(t, np.arange(0, t[-1] + 0.1, 0.06), rng.normal(size=len(np.arange(0, t[-1] + 0.1, 0.06)))))) / RATE
    return y * (1 - rasp + rasp * np.exp(-6 * (beat % 1)) * 2.2)


def swell(n, up, down):
    u = np.linspace(0, 1, n)
    return np.minimum(1, u / up) ** 1.5 * np.minimum(1, (1 - u) / down) ** 1.7


def save(name, y, loud):
    y = y / np.sqrt(np.mean(y ** 2)) * loud
    y = np.tanh(y * 1.5) / 1.5
    raw = (np.clip(y, -1, 1) * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-b:a', '56k', str(OUT / f'{name}.mp3')], input=raw, check=True)


for i in range(3):
    r = np.random.default_rng(40 + i)
    a, gap, b = int(RATE * (0.75 + i * 0.1)), int(RATE * 0.16), int(RATE * (1.15 - i * 0.08))
    drawn = throat(a, r, [(700, 0.5), (1700, 1), (3100, 0.7)], 0.45, 26) * swell(a, 0.6, 0.15)
    let = throat(b, r, [(330, 1), (850, 0.9), (1900, 0.4)], 0.7, 17 - i) * swell(b, 0.12, 0.8)
    save(f'breath-{i + 1}', np.concatenate([drawn * 0.7, np.zeros(gap), let]), 0.13)
for i in range(2):
    r = np.random.default_rng(60 + i)
    n = int(RATE * (0.55 + i * 0.12))
    save(f'gasp-{i + 1}', throat(n, r, [(900, 0.6), (2000, 1), (3600, 0.8)], 0.55, 34) * swell(n, 0.75, 0.08), 0.16)
