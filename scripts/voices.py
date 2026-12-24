"""Speaks the guards' lines in src/audio/lines.json, as four different men, into public/sound/say.

The words come from Kokoro-82M (Apache 2.0), which reads them calmly. Then its speech is taken apart into
pitch, throat and breath, and put together again as a mutter, a challenge or a shout, by a bigger or a smaller man.

  pip install kokoro-onnx pyworld scipy soundfile     (and ffmpeg)
  npm i kokoro-js kokoro-q8-shards                    (somewhere outside this project: the model, and its voices)
  cat node_modules/kokoro-q8-shards/*.part?.bin > model.onnx
  python3 scripts/voices.py <that folder>             (add `mix` to redo only the acting, from the speech it kept)
"""
import json
import subprocess
import sys
from multiprocessing import Pool
from pathlib import Path
import numpy as np
import pyworld as pw
from scipy.signal import butter, sosfiltfilt

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'sound' / 'say'
LINES = json.loads((ROOT / 'src' / 'audio' / 'lines.json').read_text())
RATE = 24000
# Whose speech, how big his throat is (over 1 is smaller), and the pitch he talks at.
MEN = [('bm_george', 0.95, 100), ('bm_lewis', 0.91, 82), ('bm_daniel', 1.0, 114), ('bm_fable', 1.05, 128)]
# Pitch, how far it wanders, how hard he pushes (0 to 1), breath, and pace.
MOODS = {
    'mutter': (0.92, 0.75, -0.35, 0.30, 0.95),
    'wary': (1.08, 1.0, 0.1, 0.10, 0.95),
    'order': (1.28, 0.9, 0.5, 0.0, 1.0),
    'shout': (1.85, 0.65, 1.0, 0.0, 0.9),
    'choke': (1.15, 0.9, 0.35, 0.45, 1.3),
}


def speak(home, kept):
    from kokoro_onnx import Kokoro
    names = [m[0] for m in MEN]
    np.savez(home / 'men.npz', **{n: np.fromfile(home / f'node_modules/kokoro-js/voices/{n}.bin', np.float32).reshape(-1, 1, 256) for n in names})
    k, said = Kokoro(str(home / 'model.onnx'), str(home / 'men.npz')), {}
    for m, name in enumerate(names):
        for key, group in LINES.items():
            for i, text in enumerate(group['lines']):
                said[f'{m}-{key}-{i}'] = k.create(text, voice=name, speed=MOODS[group['mood']][4], lang='en-gb')[0]
    np.savez(kept, **said)


def act(x, throat, base, mood, seed):
    pitch, wander, push, breath, _ = MOODS[mood]
    x = x.astype(float)
    f0, t = pw.harvest(x, RATE, f0_floor=55, f0_ceil=400)
    f0 = pw.stonemask(x, f0, t, RATE)
    sp, ap = pw.cheaptrick(x, f0, t, RATE), pw.d4c(x, f0, t, RATE)
    voiced = f0 > 0
    r = np.random.default_rng(seed)
    if voiced.any():
        mid = np.median(f0[voiced])
        # A shout starts high and is let fall; nobody holds a note quite still.
        n = len(f0)
        fall = 1 + 0.12 * max(push, 0) * np.cos(np.pi * np.arange(n) / n)
        shake = 1 + (0.006 + 0.012 * max(push, 0)) * np.interp(np.arange(n), np.arange(0, n + 5, 5), r.normal(size=len(np.arange(0, n + 5, 5))))
        f0 = np.where(voiced, base * pitch * (np.maximum(f0, 1) / mid) ** wander * fall * shake, 0)
    # The size of the throat, and a jaw that opens wider when he shouts.
    bins, hz = np.arange(sp.shape[1]), np.arange(sp.shape[1]) * RATE / 2 / (sp.shape[1] - 1)
    k = throat * (1 + 0.05 * max(push, 0))
    logs = np.log(sp + 1e-16)
    logs = np.stack([np.interp(bins / k, bins, row) for row in logs])
    # Pushing puts the strength between 1 and 4 kHz and takes it from the chest. Muttering does the opposite.
    lift = push * (11 * np.exp(-(np.log2(np.maximum(hz, 50) / 2300) / 1.0) ** 2) - 7 * np.exp(-(np.maximum(hz, 50) / 320) ** 2))
    sp = np.exp(logs + lift * np.log(10) / 10)
    ap = np.clip(ap + breath * (1 - ap) * np.clip(hz / 3000, 0, 1), 0, 1)
    y = pw.synthesize(f0, np.ascontiguousarray(sp), np.ascontiguousarray(ap), RATE)
    # Trim the quiet at both ends.
    env = np.sqrt(np.convolve(y ** 2, np.ones(480) / 480, 'same'))
    loud = np.flatnonzero(env > env.max() * 0.03)
    y = y[max(0, loud[0] - 360):loud[-1] + 1200]
    if mood == 'choke':
        y = y[:int(RATE * 0.38)]
    y = sosfiltfilt(butter(2, 90 + 60 * max(push, 0), 'high', fs=RATE, output='sos'), y)
    y /= np.sqrt(np.sort(y ** 2)[len(y) // 2:].mean())
    if push > 0:
        # A strained voice is squeezed, and a little rough.
        y = np.tanh(y * (0.5 + 0.5 * push)) / (0.5 + 0.5 * push)
    y[:240] *= np.linspace(0, 1, 240)
    y[-900:] *= np.linspace(1, 0, 900) ** 2
    y *= 0.16 / np.sqrt(np.sort(y ** 2)[len(y) // 2:].mean())
    return y * min(1, 0.89 / np.abs(y).max())


def perform(name, x, seed):
    m, key, _ = name.split('-')
    y = act(x, MEN[int(m)][1], MEN[int(m)][2], LINES[key]['mood'], seed)
    raw = (np.clip(y, -1, 1) * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-b:a', '48k', str(OUT / f'{name}.mp3')], input=raw, check=True)


def main():
    home = Path(sys.argv[1]).resolve()
    kept = home / 'said.npz'
    if 'mix' not in sys.argv:
        speak(home, kept)
    said = np.load(kept)
    OUT.mkdir(parents=True, exist_ok=True)
    for f in OUT.glob('*.mp3'):
        f.unlink()
    with Pool() as p:
        p.starmap(perform, [(name, said[name], j) for j, name in enumerate(said.files)])
    print(len(said.files), 'lines,', sum(f.stat().st_size for f in OUT.glob('*.mp3')) // 1024, 'KB')


if __name__ == '__main__':
    main()
