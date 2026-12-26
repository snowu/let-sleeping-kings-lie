"""Cuts and layers the recordings in public/sound (all but the guards' lines, see voices.py).

Each entry below says which recordings a sound is made of, and what was done to them. Sources are real recordings,
CC0 or CC BY: numbers are Freesound clips, as kept in the FSD50K dataset; names are files from OpenGameArt.
docs/credits.md is written from them.

  python3 scripts/foley.py <folder>     fsd/w/<number>.wav and fsd/i.pkl from FSD50K, oga/ unpacked, cb/oga/y the yells
"""
import json
import subprocess
import sys
from multiprocessing import Pool
from pathlib import Path
import numpy as np
from scipy.signal import butter, lfilter, resample_poly, sosfiltfilt

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'sound'
HOME = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path('.')
R = 44100
OGA = {
    'fz': 'oga/Fantozzi-footsteps/Fantozzi-footsteps/flac/Fantozzi-{}.flac',
    'ms': 'oga/metal_steps_48k24b/metal_steps_{}.wav',
    'arm': 'oga/arm/footsteps/step_{}.ogg',
    'yell': 'cb/oga/y/yelling sounds/{}.wav',
    'zom': 'oga/zom/zombies/{}.wav',
    'oga': 'oga/{}.ogg',
}


def load(src):
    if ':' in str(src):
        kind, n = src.split(':')
        path = HOME / OGA[kind].format(n)
    else:
        path = HOME / f'fsd/w/{src}.wav'
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', '1', '-ar', str(R), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(float)


def pas(x, kind, hz, order=2):
    return sosfiltfilt(butter(order, hz, kind, fs=R, output='sos'), x) if len(x) > 30 else x


def rate(x, k):
    return x if k == 1 else resample_poly(x, 100, round(100 * k))


def env(x, ms=5):
    n = max(1, int(R * ms / 1000))
    return np.sqrt(np.convolve(x ** 2, np.ones(n) / n, 'same') + 1e-14)


def loud(x):
    """How loud the loudest tenth of a second is, roughly as an ear hears it. Bass counts for less, but it counts: on headphones it is a boom."""
    y = pas(pas(x, 'highpass', 150), 'lowpass', 9000)
    return max(env(y, 100).max(), 0.8 * env(pas(x, 'highpass', 40), 100).max())


def fade(x, a=0.002, b=0.05):
    x = x.copy()
    n, m = min(len(x) // 2, max(1, int(a * R))), min(len(x) // 2, max(1, int(b * R)))
    x[:n] *= np.linspace(0, 1, n)
    x[-m:] *= np.linspace(1, 0, m) ** 2
    return x


def trim(x, floor=0.02):
    e = env(x)
    on = np.flatnonzero(e > e.max() * floor)
    return x[max(0, on[0] - 60):on[-1] + int(0.03 * R)]


def hits(x, n, most=0.6, least=0.12, apart=0.16):
    """Cuts single sounds out of a long recording: the clearest, which start sharply and stand alone."""
    e = env(pas(x, 'highpass', 90), 12)
    floor, out, i, last = np.percentile(e, 20), [], 0, -R
    hop = R // 200
    q = e[::hop]
    peak = np.percentile(q, 98)
    for k in range(3, len(q) - 3):
        if q[k] > peak * 0.35 and q[k] == q[max(0, k - 12):k + 13].max() and k * hop - last > apart * R:
            a = k
            while a > 0 and q[a] > max(q[k] * 0.12, floor * 1.5) and k - a < 24:
                a -= 1
            out.append([a * hop, k * hop])
            last = k * hop
    cut = []
    for j, (a, k) in enumerate(out):
        end = min(len(x), a + int(most * R), out[j + 1][0] if j + 1 < len(out) else len(x))
        if end - a < least * R:
            continue
        y = x[a:end]
        before = env(x[max(0, a - R // 20):a + 1], 5).mean() / (e[k] + 1e-9)
        cut.append((before + 0.4 * abs(np.log(e[k] / peak)), a, y))
    cut.sort(key=lambda c: c[0])
    return [fade(trim(y), 0.002, 0.06) for _, _, y in sorted(cut[:n], key=lambda c: c[1])]


# name: [loudness, [takes], how]. A take is a source, or (source, from, to) in seconds, or (source, how many hits).
# Loudness is what the ear gets at full gain; the game sets the rest. `on` lays a second set over the first.
T = {
    # What is underfoot.
    'stone': [0.065, ['fz:StoneL1', 'fz:StoneR1', 'fz:StoneL2', 'fz:StoneR2', 'fz:StoneL3', 'fz:StoneR3'], dict(hp=60)],
    'boot': [0.085, [(243794, 9)], dict(hp=150, on=(0.55, ['ms:02', 'ms:05', 'ms:08', 'ms:11', 'ms:14', 'ms:17', 'ms:20', 'ms:23', 'ms:24'], dict(lp=5200)))],
    'grass': [0.065, ['fz:SandL1', 'fz:SandR1', 'fz:SandL2', 'fz:SandR2', 'fz:SandL3', 'fz:SandR3'], dict(hp=70)],
    'gravel': [0.07, [(401346, 4), (398778, 4)], dict(hp=80)],
    'boards': [0.065, [(405112, 6), (412785, 3)], dict(hp=50)],
    'soft': [0.06, [(353799, 6)], dict(hp=50, lp=1500)],
    'leaves': [0.06, [(421791, 6)], dict(hp=120)],
    'wade': [0.11, [(328168, 7)], dict(hp=90, most=0.7)],
    'splash': [0.14, [404829, (164595, 1.0, 2.3)], dict(hp=60)],
    # What they wear and carry.
    'mail': [0.085, [(431156, 8)], dict(hp=500, lp=9000, rate=0.72, on=(0.7, ['arm:metal', 'arm:metal (2)', 'arm:metal (3)', 'arm:metal (4)'], {}))],
    'keys': [0.08, [411179, (433669, 4)], dict(hp=300)],
    'cloth': [0.1, [(97167, 6)], dict(hp=90, most=0.55)],
    'leather': [0.09, [145031, (396429, 3)], dict(hp=120, lp=7000)],
    # Doors, stone and iron.
    'open': [0.15, [(403353, 0, 1.5), (402464, 1.2, 3.4)], dict(hp=60)],
    'creak': [0.15, [(273466, 0.1, 1.9), (273466, 2.4, 4.4), (403353, 1.5, 3.2)], dict(hp=110)],
    'shut': [0.17, [403355, 411790, 428347], dict(hp=40, rate=0.92)],
    'latch': [0.085, [(257050, 0, 1.1), (423823, 0, 0.5)], dict(hp=150)],
    'unlock': [0.09, [423823], dict(hp=150, rate=0.9)],
    'gate': [0.14, [(394673, 0.3, 3.8), 399453], dict(hp=100)],
    'timber': [0.12, [(234202, 0, 2.2), (234202, 2.2, 4.4), (379288, 3)], dict(hp=60, rate=0.6, most=0.9)],
    'chop': [0.15, [(218463, 0.9, 1.5), (218462, 1)], dict(hp=60, lp=8000, on=(0.5, [387478, 387479], dict(lp=3000)))],
    'grind': [0.13, [390858, 'oga:stone_door'], dict(hp=50, rate=0.85)],
    # Bow, blade and rope.
    'string': [0.1, [145032], dict(hp=200, rate=0.85)],
    'twang': [0.15, [(65733, 0, 0.7), (65734, 0, 0.6)], dict(hp=90)],
    'flight': [0.13, [394181, 422511, 422505], dict(hp=120)],
    'swing': [0.14, [422498, 422496, 422503, 422505], dict(hp=60, rate=0.85)],
    'steel': [0.13, [394338, (245204, 0.5, 1.7)], dict(hp=300)],
    'rope': [0.1, [(411087, 4)], dict(hp=80, most=1.1)],
    # Fire.
    'hiss': [0.12, [133448, (405753, 0, 2.2)], dict(hp=150)],
    'catch': [0.15, [386385, 426208, 386379], dict(hp=40, lp=6000)],
    'fire~': [0.053, [420930], dict(hp=60, seconds=15)],
    # You, when it goes badly.
    'scared': [0.14, [270504, 270505, 270507, 270508, 270509], dict(hp=110)],
    'pant~': [0.10, [367321], dict(hp=100, seconds=9)],
    # Men on a long night. No words.
    'cough': [0.17, [(433639, 0.3, 2.0), (399627, 0.7, 2.3), (432380, 0.3, 1.0)], dict(hp=90)],
    'throat': [0.14, [386527, (399618, 0.9, 1.9), (399619, 0.4, 1.5), 432095], dict(hp=90)],
    'sniff': [0.1, [(412854, 0.4, 1.3), 416863], dict(hp=200)],
    'yawn': [0.13, [(399634, 1.4, 3.1), (396877, 2.6, 4.6)], dict(hp=100)],
    'sigh': [0.11, [(399641, 1.0, 2.2), (399642, 1.2, 2.5), (411068, 0.5, 1.6)], dict(hp=120)],
    # Real shouts: far off when the alarm goes, and what a man gets out with an arm round his neck.
    'arms': [0.2, [419320], dict(hp=110)],
    # Far away, and never where a guard would be.
    'owl': [0.14, [(398734, 0.2, 3.9), (429150, 0, 2.6)], dict(hp=200, lp=2500)],
    'dog': [0.14, [433697, 158974], dict(hp=200, lp=2200)],
    'drip': [0.14, [(433887, 4), (102953, 3)], dict(hp=250, most=1.4)],
    'rat': [0.10, [(143125, 0.2, 1.1), (217767, 0, 0.7), (217767, 2.9, 4.0)], dict(hp=900, rate=0.9)],
    'wings': [0.12, [390552, 390556, 390558], dict(hp=120)],
    'whistle': [0.10, [422863, 422864, 422865, 422866], dict(hp=150)],
    'settle': [0.12, [390858, 'oga:stone_door'], dict(hp=70, rate=0.7)],
    # The dead: feet that do not lift, and what is left of a voice.
    'drag': [0.1, [(428981, 3), (221650, 3)], dict(hp=70, lp=3200, rate=0.8, most=0.9)],
    'moan': [0.16, [('oga:hungry-ghoul_0', 0, 2.4), ('oga:hungry-ghoul_0', 4, 6.5), (396898, 0.2, 2.2)], dict(hp=60, lp=1900, rate=0.72)],
}
# Places. Each is laid out of long pieces, every one of them faded over its own join, so that none comes round alike.
BEDS = {
    'trees': [0.1, 26, [(422859, 1.0, dict(hp=130)), (211604, 0.5, dict(hp=130, lp=1400)), (386667, 0.22, dict(hp=250, lp=3500))]],
    'halls': [0.1, 24, [(211604, 1.0, dict(hp=130, lp=1300)), (127976, 0.12, dict(hp=70))]],
    'nave': [0.1, 27, [(211604, 0.8, dict(hp=130, lp=1600, rate=0.8)), (422864, 0.35, dict(hp=150, rate=0.7)), (127976, 0.12, dict(hp=70))]],
    'crypt': [0.1, 29, [(392668, 0.8, dict(hp=200, lp=7000)), (127976, 0.3, dict(rate=0.8, hp=60)), ('oga:dungeon_ambient_1_0', 0.6, dict(hp=110, lp=2500))]],
    'heights': [0.1, 28, [(179900, 0.9, dict(hp=110, lp=4000)), (256862, 0.8, dict(hp=130, lp=2500)), (422863, 0.25, dict(hp=150))]],
    'river': [0.1, 15, [(130368, 1.0, dict(hp=80)), (405137, 0.5, dict(hp=120))]],
}


def cut(take, how):
    if not isinstance(take, tuple):
        got = [fade(trim(load(take)), 0.002, 0.08)]
    elif len(take) == 2:
        got = hits(load(take[0]), take[1], how.get('most', 0.6))
    else:
        got = [fade(trim(load(take[0])[int(take[1] * R):int(take[2] * R)]), 0.008, 0.12)]
    out = []
    for x in got:
        x = rate(x, how.get('rate', 1))
        if 'hp' in how:
            x = pas(x, 'highpass', how['hp'])
        if 'lp' in how:
            x = pas(x, 'lowpass', how['lp'])
        out.append(x)
    return out


def seamless(x, n, over):
    """n samples of x that run on from their own end."""
    x = x[int(0.05 * R):len(x) - int(0.05 * R)]
    while len(x) < n + over:
        o = min(over, len(x) // 3)
        k = np.linspace(0, 1, o)
        x = np.concatenate([x[:-o], x[-o:] * np.sqrt(1 - k) + x[:o] * np.sqrt(k), x[o:]])
    y, k = x[:n].copy(), np.linspace(0, 1, over)
    y[:over] = y[:over] * np.sqrt(k) + x[n:n + over] * np.sqrt(1 - k)
    return y


def write(name, x, target, kbps=80):
    x = x * target / loud(x)
    x = x * min(1, 0.92 / np.abs(x).max())
    raw = (np.clip(x, -1, 1) * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(R), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-b:a', f'{kbps}k', str(OUT / f'{name}.mp3')], input=raw, check=True)
    return len(x) / R


def make(name):
    target, takes, how = T[name]
    got = [x for t in takes for x in cut(t, how)]
    if name.endswith('~'):
        n = int(how['seconds'] * R)
        return name[:-1], 0, write(name[:-1], seamless(got[0], min(n, len(got[0]) - 2 * R // 3), R // 2), target, 96)
    if 'on' in how:
        share, over, more = how['on']
        top = [x for t in over for x in cut(t, {**how, 'rate': 1, **more})]
        for i, x in enumerate(got):
            y = top[i % len(top)]
            y = y * loud(x) / loud(y) * share
            n = max(len(x), len(y))
            got[i] = np.pad(x, (0, n - len(x))) + np.pad(y, (0, n - len(y)))
    sizes = [write(f'{name}-{i}', fade(x, 0.002, 0.04), target) for i, x in enumerate(got)]
    return name, len(sizes), max(sizes)


def bed(name):
    target, seconds, layers = BEDS[name]
    n = int(seconds * R)
    out = np.zeros(n)
    for i, (src, share, how) in enumerate(layers):
        x = cut((src, 0, 60), how)[0]
        y = seamless(x, n, min(2 * R, len(x) // 3))
        out += np.roll(y / np.sqrt((y ** 2).mean()) * share, int(i * 3.7 * R))
    return name, 0, write(name, out, target, 96)


def bell(_):
    """The great bell, from the way a bell rings: a hum below the note, a minor third above, each fading at its own pace."""
    t = np.arange(int(9 * R)) / R
    out = np.zeros(len(t))
    for ratio, size, lasts in ((0.5, 0.8, 7), (1, 0.9, 4.5), (1.19, 0.75, 3.2), (1.5, 0.35, 2.4), (2, 1, 2.8), (2.52, 0.3, 1.4), (3.01, 0.4, 1.2), (4.17, 0.3, 0.7), (5.43, 0.22, 0.45), (6.8, 0.15, 0.3), (8.2, 0.1, 0.2)):
        for off, half in ((1, 0.55), (1.0016 + 0.0008 * ratio, 0.45)):
            out += half * size * np.sin(2 * np.pi * 98 * ratio * off * t + ratio * 7) * np.exp(-t * 3 / lasts)
    clap = rate(cut(386213, dict(hp=200, lp=5000))[0], 0.6)
    out[:len(clap)] += clap / np.abs(clap).max() * 0.5
    write('toll-0', fade(out * np.minimum(1, t / 0.004), 0.001, 1), 0.16, 96)
    bowl = load(415136)
    write('bowl-0', fade(pas(bowl, 'highpass', 90)[:int(6 * R)], 0.002, 2.5), 0.13)
    return 'toll', 1, 9


def dread(_):
    """Under everything when they are close to you: a cello and a room of voices, slowed until they stop being either."""
    n, size = 30 * R, 16384 * 2
    rng, out = np.random.default_rng(4), np.zeros(30 * R + 16384 * 2)
    win = (1 - np.linspace(-1, 1, size) ** 2) ** 1.25
    for src, share, k in ((77763, 1, 0.75), (417301, 0.55, 0.7), (77760, 0.4, 0.749)):
        x = rate(load(src), k)
        x = x[R:-R]
        x /= np.sqrt((x ** 2).mean())
        for j, at in enumerate(range(0, n, size // 4)):
            a = int((at / n) * (len(x) - size))
            s = np.abs(np.fft.rfft(x[a:a + size] * win)) * np.exp(2j * np.pi * rng.random(size // 2 + 1))
            out[at:at + size] += np.fft.irfft(s) * win * share
    out = pas(pas(out, 'lowpass', 900), 'highpass', 75)
    return 'dread', 0, write('dread', seamless(out[size:], 26 * R, 2 * R), 0.1, 96)


def yelp(m):
    """What each man gets out as your arm goes round his neck: four real men, cut short."""
    got = [['1yell1', '1yell6'], ['3grunt1', '3grunt3'], ['2yell1', '2yell5'], ['yell5', 'yell8']][m]
    for i, n in enumerate(got):
        x = trim(load(f'yell:{n}'), 0.05)[:int(0.36 * R)]
        write(f'say/{m}-hurt-{i}', fade(pas(x, 'highpass', 120), 0.004, 0.14), 0.2, 64)
    return f'hurt {m}', 2, 0


def run(job):
    try:
        return globals()[job[0]](job[1])
    except Exception as e:
        return job[1], repr(e), 0


def main():
    jobs = [('make', n) for n in T] + [('bed', n) for n in BEDS] + [('bell', 0), ('dread', 0)] + [('yelp', m) for m in range(4)]
    with Pool(2) as p:
        got = p.map(run, jobs, 1)
    counts = {n: c for n, c, _ in got if n in T}
    # The game reads how many takes there are of each.
    (ROOT / 'src' / 'audio' / 'takes.json').write_text(json.dumps({**{n: c for n, c in counts.items() if c}, 'toll': 1, 'bowl': 1}, indent=1) + '\n')
    print(counts, [g for g in got if not isinstance(g[1], int)], {n: round(s, 1) for n, _, s in got if s > 2.4})


if __name__ == '__main__':
    main()
