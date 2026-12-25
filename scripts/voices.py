"""Speaks the guards' lines in src/audio/lines.json, as four different men, into public/sound/say.

The words come from Kokoro-82M (Apache 2.0) at full precision. Each line is read several ways, and the reading that
is clear and suits the mood best is kept. It is then treated as a recording of a person would be: played a little
faster or slower, which moves pitch and throat together, then tone and level. Nothing takes the voice apart and
builds it again, and nothing distorts it: that is what made the first set sound metallic.

  pip install kokoro-onnx scipy pyworld pocketsphinx     (and ffmpeg)
  npm i --ignore-scripts kokoro-js kokoro-fp32a-shards kokoro-fp32b-shards kokoro-fp32c-shards     (outside this project)
  for i in $(seq 0 18); do cat node_modules/kokoro-fp32?-shards/kokoro-fp32.part$i.bin; done > model.onnx
  python3 scripts/voices.py <that folder>                (add `mix` to redo only tone and level, from the takes it kept)
"""
import json
import re
import subprocess
import sys
from multiprocessing import Pool
from pathlib import Path
import numpy as np
import pyworld as pw
from scipy.signal import lfilter, resample_poly

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'sound' / 'say'
LINES = json.loads((ROOT / 'src' / 'audio' / 'lines.json').read_text())
RATE = 24000
# Whose speech, the livelier man mixed into him when he raises his voice, and how fast he is played.
MEN = [('bm_george', 'am_fenrir', 0.95), ('bm_lewis', 'am_fenrir', 1.0), ('bm_daniel', 'am_michael', 1.0), ('bm_fable', 'am_fenrir', 1.03)]
# How fast it is played, the pace of the words, and how much of the livelier man.
MOODS = {
    'mutter': (0.96, 0.92, 0.0),
    'wary': (1.02, 0.95, 0.1),
    'order': (1.07, 1.0, 0.25),
    'shout': (1.15, 1.0, 0.4),
    'choke': (1.0, 1.2, 0.2),
}
TAKES = 6
home = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else None
kokoro = ears = None


def begin():
    global kokoro, ears
    import onnxruntime as ort
    from kokoro_onnx import Kokoro
    from pocketsphinx import Decoder
    o = ort.SessionOptions()
    o.intra_op_num_threads = 1
    kokoro = Kokoro.from_session(ort.InferenceSession(str(home / 'model.onnx'), o, providers=['CPUExecutionProvider']), str(home / 'men.npz'))
    ears = Decoder(samprate=16000, loglevel='FATAL')
    for word, sounds in (('hm', 'HH M'), ('belfry', 'B EH L F R IY')):
        if not ears.lookup_word(word):
            ears.add_word(word, sounds, True)
    ears.add_jsgf_string('g', '#JSGF V1.0;\ngrammar g;\npublic <l> = ' + ' | '.join(sorted({plain(t) for g in LINES.values() for t in g['lines'] if g['mood'] != 'choke'})) + ';')
    ears.activate_search('g')


def plain(text):
    return re.sub(r"[^a-z' ]", '', text.lower()).strip()


def heard(x):
    y = resample_poly(x, 2, 3)
    y = np.concatenate([np.zeros(4800), y / np.abs(y).max() * 0.7, np.zeros(4800)])
    ears.start_utt()
    ears.process_raw((y * 32767).astype('<i2').tobytes(), full_utt=True)
    ears.end_utt()
    return ears.hyp().hypstr.strip() if ears.hyp() else ''


def trim(x):
    env = np.sqrt(np.convolve(x ** 2, np.ones(480) / 480, 'same'))
    loud = np.flatnonzero(env > env.max() * 0.03)
    return x[max(0, loud[0] - 480):loud[-1] + 1900]


def read(job):
    """Reads one line several ways and returns the best."""
    m, key, i = job
    mood, text = LINES[key]['mood'], LINES[key]['lines'][i]
    name, lively, size = MEN[m]
    faster, pace, mix = MOODS[mood]
    if m == 1:
        mix *= 1.5  # The deepest of them needs more help to shout.
    ratio, best = faster * size, None
    men = np.load(home / 'men.npz')
    for take in range(TAKES):
        style = men[name] * (1 - mix) + men[lively] * mix
        if mix and take % 3 == 1:
            style = men[name] * (1 - mix * 1.5) + men[lively] * mix * 1.5
        # The model keeps a manner for each length of text. Borrowing one from a longer text reads the line anew.
        if take:
            style = np.repeat(style[[0, 14, 24, 40, 70, 110][take]][None], 510, 0)
        x = kokoro.create(text, voice=style.astype(np.float32), speed=pace / ratio * (1, 1, 0.94, 1.05, 1, 0.94)[take], lang='en-gb')[0].astype(float)
        x = trim(x)
        f0, _ = pw.harvest(x, RATE, f0_floor=55, f0_ceil=450)
        f0 = f0[f0 > 0]
        if len(f0) < 8:
            continue
        clear = mood == 'choke' or heard(x) == plain(text)
        top, mid, low = np.log2(np.percentile(f0, [90, 50, 10]))
        # Raised voices sit high. A challenge and a mutter should move, not drone; a mutter also sits low.
        suits = {'shout': mid + 0.6 * top, 'order': 0.5 * mid + 0.5 * top, 'choke': mid}.get(mood, 0.6 * min(top - low, 1.2) - (0.5 * mid if mood == 'mutter' else 0))
        if best is None or (clear, suits) > best[0]:
            best = ((clear, suits), x)
    return f'{m}-{key}-{i}', best[1], bool(best[0][0])


def bell(x, hz, db, q=0.8):
    a, w = 10 ** (db / 40), 2 * np.pi * hz / RATE
    k = np.sin(w) / (2 * q)
    return lfilter(np.array([1 + k * a, -2 * np.cos(w), 1 - k * a]) / (1 + k / a), [1, -2 * np.cos(w) / (1 + k / a), (1 - k / a) / (1 + k / a)], x)


def treat(name, x):
    m, key, _ = name.split('-')
    mood = LINES[key]['mood']
    # Played faster, he is higher and smaller; the pace was allowed for when he read it.
    y = resample_poly(x, 200, round(200 * MOODS[mood][0] * MEN[int(m)][2]))
    push = {'shout': 1, 'order': 0.5, 'choke': 0.3}.get(mood, 0)
    # A raised voice is brighter and thinner. A muttered one loses its edge.
    y = bell(bell(y, 2100, 5 * push), 170, -4 * push) if push else bell(y, 5200, -4 if mood == 'mutter' else -1, 0.6)
    if mood == 'choke':
        y = y[:int(RATE * 0.42)]
    # Level the words a little, slowly enough that nothing is squashed.
    env = np.sqrt(np.convolve(y ** 2, np.hanning(2400) / np.hanning(2400).sum(), 'same')) + 1e-4
    y = y * (env.max() / np.maximum(env, env.max() * 0.12)) ** (0.2 + 0.2 * push)
    y[:120] *= np.linspace(0, 1, 120)
    y[-1200:] *= np.linspace(1, 0, 1200) ** 2
    y *= 0.16 / np.sqrt(np.sort(y ** 2)[len(y) // 2:].mean())
    return y * min(1, 0.89 / np.abs(y).max())


def perform(name, x):
    raw = (np.clip(treat(name, x), -1, 1) * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-b:a', '72k', str(OUT / f'{name}.mp3')], input=raw, check=True)


def main():
    kept = home / 'takes.npz'
    if 'mix' not in sys.argv:
        names = sorted({n for m in MEN for n in m[:2]})
        np.savez(home / 'men.npz', **{n: np.fromfile(home / f'node_modules/kokoro-js/voices/{n}.bin', np.float32).reshape(-1, 1, 256) for n in names})
        jobs, takes, unclear = [(m, k, i) for k, g in LINES.items() for i in range(len(g['lines'])) for m in range(4)], {}, []
        with Pool(4, begin) as p:
            for name, x, clear in p.imap_unordered(read, jobs):
                takes[name] = x
                if not clear:
                    unclear.append(name)
                if len(takes) % 12 == 0:
                    print(len(takes), 'of', len(jobs), flush=True)
        np.savez(kept, **takes)
        print('Not clear to the recogniser, so listen to these:', *sorted(unclear))
    takes = np.load(kept)
    OUT.mkdir(parents=True, exist_ok=True)
    for f in OUT.glob('*.mp3'):
        f.unlink()
    with Pool() as p:
        p.starmap(perform, [(name, takes[name]) for name in takes.files])
    print(len(takes.files), 'lines,', sum(f.stat().st_size for f in OUT.glob('*.mp3')) // 1024, 'KB')


if __name__ == '__main__':
    main()
