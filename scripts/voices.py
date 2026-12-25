"""Speaks the guards' lines in src/audio/lines.json, as four different men, into public/sound/say.

What they mutter on a quiet round is real: sentences those four people read out for the VCTK corpus
(CC BY 4.0), which happened to suit. They are the lines under `read`.

The rest come from Chatterbox (MIT), which can raise its voice, modelled on the same four, who were
recorded so that voices could be made this way. A take is only kept if a listener that
knows real recordings hears a person in the right mood, and another can make out the words. Otherwise he says it again.

  uv venv -p 3.11 venv && uv pip install -p venv/bin/python chatterbox-tts "setuptools<81" "numpy<2" pyarrow==17.0.0 pyworld soundfile
  From huggingface.co, into that same folder:
    m/      ResembleAI/chatterbox: ve, t3_cfg and s3gen .safetensors, tokenizer.json, conds.pt
    wh/     openai/whisper-small.en          clap/   laion/clap-htsat-unfused
    v*.arrow   kth-tmh/vctk, parts 00, 04, 10 and 14 of 27
  venv/bin/python scripts/voices.py <that folder>      (it carries on where it stopped; add
    `mix` to redo only tone and level, or `again 3-chase-1 ...` for another go at those lines)
"""
import difflib
import io
import json
import re
import subprocess
import sys
from multiprocessing import get_context
from pathlib import Path
import numpy as np
from scipy.signal import lfilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'sound' / 'say'
LINES = json.loads((ROOT / 'src' / 'audio' / 'lines.json').read_text())
RATE = 24000
# From Cumbria, Dublin, Yorkshire and Newcastle.
MEN = [('p227', 'v00'), ('p245', 'v04'), ('p270', 'v10'), ('p286', 'v14')]
# Which of his readings to follow, how much feeling, how closely to keep to his pace, and how often he may try.
MOODS = {
    'mutter': ('calm', 0.8, 0.3, 3),
    'wary': ('calm', 1.0, 0.3, 3),
    'order': ('calm', 1.15, 0.3, 3),
    'shout': ('fired', 1.4, 0.3, 4),
}
# What the listener may choose from. The first of each is what is hoped for. Checked on short clips of real people:
# they come out at about 0.75 on the second list, and the synthetic lines this replaced at 0.13.
SHOUTS = ['a man shouting angrily', 'a man yelling a warning', 'a man speaking calmly', 'a man muttering quietly', 'a robotic synthetic voice', 'a real person talking']
SPEECH = ['a recording of a real human voice', 'a robotic synthetic voice', 'a computer-generated voice', 'a man talking to himself', 'a person speaking naturally', 'a man shouting']
home = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else None
S = {}


def reference(m):
    """His calmest and his liveliest sentences, about seven seconds of each."""
    import pyarrow as pa
    import pyworld as pw
    import soundfile as sf
    import soxr
    who, part = MEN[m]
    t = pa.ipc.open_stream(pa.memory_map(str(home / f'{part}.arrow'))).read_all()
    audio, said = t.column('audio'), []
    for i, (s, f) in enumerate(zip(t.column('speaker_id').to_pylist(), t.column('file').to_pylist())):
        if s != who or 'mic2' in f or len(said) >= 80:
            continue
        x, r = sf.read(io.BytesIO(audio[i].as_py()['bytes']))
        x = trim(soxr.resample(x.astype(float), r, RATE), 0.05)
        f0, _ = pw.harvest(x[::2].copy(), RATE // 2, f0_floor=60, f0_ceil=350, frame_period=10)
        low, mid, high = np.percentile(np.log2(f0[f0 > 0]), [10, 60, 90])
        if 1.6 < len(x) / RATE < 5:
            said.append((mid + 0.7 * (high - low), x))
    said.sort(key=lambda s: s[0])
    for name, order in (('calm', said[len(said) // 10:]), ('fired', said[::-1])):
        out = []
        for _, x in order:
            out += [x * 0.12 / np.sqrt((x ** 2).mean()), np.zeros(4000)]
            if sum(map(len, out)) > 7 * RATE:
                break
        out = np.concatenate(out)
        sf.write(home / 'ref' / f'{m}-{name}.wav', out * min(1, 0.95 / np.abs(out).max()), RATE)


def read(m):
    """The lines he really said, cut out of the corpus."""
    import pyarrow as pa
    import soundfile as sf
    import soxr
    who, part = MEN[m]
    t = pa.ipc.open_stream(pa.memory_map(str(home / f'{part}.arrow'))).read_all()
    rows = {}
    for i, (s, f, x) in enumerate(zip(t.column('speaker_id').to_pylist(), t.column('file').to_pylist(), t.column('text').to_pylist())):
        if s == who and 'mic2' not in f:
            rows.setdefault(x.strip(), i)
    for key, g in LINES.items():
        for j, line in enumerate(g['read'][m] if 'read' in g else []):
            x, r = sf.read(io.BytesIO(t.column('audio')[rows[line]].as_py()['bytes']))
            np.save(home / 'takes' / f"{m}-{key}-{len(g['lines']) + j}.npy", trim(soxr.resample(x.astype(float), r, RATE), 0.04).astype(np.float32))
    return m


def trim(x, floor=0.03):
    env = np.sqrt(np.convolve(x ** 2, np.ones(480) / 480, 'same'))
    loud = np.flatnonzero(env > env.max() * floor)
    return x[max(0, loud[0] - 480):loud[-1] + 1900]


def begin():
    import torch
    from chatterbox.tts import ChatterboxTTS
    from transformers import ClapModel, ClapProcessor, WhisperForConditionalGeneration, WhisperProcessor
    S.update(torch=torch, tts=ChatterboxTTS.from_local(home / 'm', 'cpu'), wp=WhisperProcessor.from_pretrained(home / 'wh'), wm=WhisperForConditionalGeneration.from_pretrained(home / 'wh'),
             cp=ClapProcessor.from_pretrained(home / 'clap'), cm=ClapModel.from_pretrained(home / 'clap'), men={})
    speak, flow = S['tts'].t3.inference, S['tts'].s3gen.flow.inference

    def short(*a, **k):
        return speak(*a, **{**k, 'max_new_tokens': S['most']})

    def quick(*a, **k):
        with torch.autocast('cpu', dtype=torch.bfloat16):
            mel, *rest = flow(*a, **k)
        return (mel.float(), *rest)
    S['tts'].t3.inference, S['tts'].s3gen.flow.inference = short, quick


def plain(text):
    return re.sub(r"[^a-z ]", '', text.lower()).strip()


def listen(x, loud):
    """What was said, and how much it sounds like a man shouting, or simply like a man."""
    import soxr
    torch = S['torch']
    with torch.no_grad():
        ids = S['wm'].generate(S['wp'](soxr.resample(x, RATE, 16000).astype(np.float32), sampling_rate=16000, return_tensors='pt').input_features, max_new_tokens=40)
        p = S['cm'](**S['cp'](text=SHOUTS if loud else SPEECH, audio=[soxr.resample(x, RATE, 48000).astype(np.float32)], sampling_rate=48000, return_tensors='pt', padding=True)).logits_per_audio.softmax(-1)[0].numpy()
    return S['wp'].batch_decode(ids, skip_special_tokens=True)[0], float(p[0] + p[1] if loud else p[0] + p[3] + p[4])


def record(job):
    m, key, i = job
    name, mood, text = f'{m}-{key}-{i}', LINES[key]['mood'], LINES[key]['lines'][i]
    ref, feeling, close, tries = MOODS[mood]
    if (m, ref) not in S['men']:
        S['tts'].prepare_conditionals(str(home / 'ref' / f'{m}-{ref}.wav'), exaggeration=feeling)
        S['men'][m, ref] = S['tts'].conds
    S['tts'].conds, S['most'] = S['men'][m, ref], 34 + 4 * len(text)
    best, had, first = None, home / 'takes' / f'{name}.npy', 0
    if had.exists():
        # Another go at a line he has said before: with more in it, and only kept if it is better.
        x = np.load(had).astype(float)
        words, real = listen(x, mood == 'shout')
        same = difflib.SequenceMatcher(None, plain(words), plain(text)).ratio()
        best, first, feeling = (1.6 * same + 0.9 * real, x, same, real, -1, words), 10, feeling + 0.2
    for take in range(first, first + tries):
        S['torch'].manual_seed(take * 1000 + m * 100 + i)
        more = feeling + (take - first) * (0.15 if mood == 'shout' else 0.1 if first else 0.2)
        x = trim(S['tts'].generate(text, exaggeration=more, cfg_weight=close)[0].numpy().astype(float))
        words, real = listen(x, mood == 'shout')
        same = difflib.SequenceMatcher(None, plain(words), plain(text)).ratio()
        # Words that run on, or trail off into a mumble, are a slip.
        slip = max(0, len(x) / RATE - 0.9 - 0.11 * len(text))
        good = 1.6 * same - slip * 0.5 + 0.9 * real
        if best is None or good > best[0]:
            best = (good, x, same, real, take, words)
        if same > 0.85 and not slip and real > (0.7 if mood == 'shout' else 0.55):
            break
    np.save(home / 'takes' / f'{name}.npy', best[1].astype(np.float32))
    return f'{name:16} take {best[4]} of {take + 1}  words {best[2]:.2f}  real {best[3]:.2f}  {best[5].strip()}'


def bell(x, hz, db, q=0.8):
    a, w = 10 ** (db / 40), 2 * np.pi * hz / RATE
    k = np.sin(w) / (2 * q)
    return lfilter(np.array([1 + k * a, -2 * np.cos(w), 1 - k * a]) / (1 + k / a), [1, -2 * np.cos(w) / (1 + k / a), (1 - k / a) / (1 + k / a)], x)


def treat(name, x):
    mood = LINES[name.split('-')[1]]['mood']
    y = np.asarray(x, float)
    # He is across a yard or a hall, not at a microphone: less chest, and a mutter loses its edge.
    y = bell(y, 140, -4)
    if mood == 'mutter':
        y = bell(y, 5200, -3, 0.6)
    env = np.sqrt(np.convolve(y ** 2, np.hanning(2400) / np.hanning(2400).sum(), 'same')) + 1e-4
    y = y * (env.max() / np.maximum(env, env.max() * 0.12)) ** 0.25
    y[:120] *= np.linspace(0, 1, 120)
    y[-1200:] *= np.linspace(1, 0, 1200) ** 2
    y *= 0.16 / np.sqrt(np.sort(y ** 2)[len(y) // 2:].mean())
    return y * min(1, 0.89 / np.abs(y).max())


def perform(name):
    raw = (np.clip(treat(name, np.load(home / 'takes' / f'{name}.npy')), -1, 1) * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-b:a', '64k', str(OUT / f'{name}.mp3')], input=raw, check=True)


def main():
    (home / 'takes').mkdir(exist_ok=True)
    # What a man gets out with an arm round his neck is no line to read: scripts/foley.py takes that from recordings.
    jobs = [(m, k, i) for k, g in LINES.items() if g['mood'] in MOODS for i in range(len(g['lines'])) for m in range(len(MEN))]
    if 'mix' not in sys.argv:
        if not (home / 'ref' / f'{len(MEN) - 1}-fired.wav').exists():
            (home / 'ref').mkdir(exist_ok=True)
            with get_context('spawn').Pool(4) as p:
                p.map(reference, range(len(MEN)))
        left = [j for j in sorted(jobs, key=lambda j: LINES[j[1]]['mood'] != 'shout') if '{}-{}-{}'.format(*j) in sys.argv or not (home / 'takes' / '{}-{}-{}.npy'.format(*j)).exists()]
        with get_context('spawn').Pool(2) as p:
            p.map(read, range(len(MEN)))
        if left:
            begin()
        for j in left:
            print(record(j), flush=True)
    OUT.mkdir(parents=True, exist_ok=True)
    for f in OUT.glob('*.mp3'):
        if '-hurt-' not in f.name:
            f.unlink()
    with get_context('fork').Pool(4) as p:
        p.map(perform, ['{}-{}-{}'.format(*j) for j in jobs] + [f"{m}-{k}-{len(g['lines']) + i}" for k, g in LINES.items() for m, l in enumerate(g.get('read', [])) for i in range(len(l))])
    print(len(jobs), 'lines,', sum(f.stat().st_size for f in OUT.glob('*.mp3')) // 1024, 'KB')


if __name__ == '__main__':
    main()
