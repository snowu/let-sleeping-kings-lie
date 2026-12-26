import { Heard, arrives } from '../sim/hearing';
import type { Vec } from '../sim/map';
import LINES from './lines.json';
import TAKES from './takes.json';

/**
 * Plays the recorded sounds in public/sound (see docs/credits.md). What happens in the world is placed around your head, and
 * stays where it is as you turn. An echo depends on where you stand, and a
 * limiter only catches the very loudest, so that far stays far.
 */
export const FILES = {
  ...(Object.fromEntries(Object.entries(TAKES).map(([n, c]) => [n, Array.from({ length: c }, (_, i) => `${n}-${i}`)])) as Record<keyof typeof TAKES, string[]>),
  rock: ['impactMining_000', 'impactMining_001', 'impactMining_002', 'impactMining_003'],
  metal: ['impactMetal_light_000', 'impactMetal_light_001', 'impactMetal_light_002', 'impactMetal_light_003'],
  iron: ['impactMetal_heavy_000', 'impactMetal_heavy_001', 'impactMetal_heavy_002'],
  wood: ['impactWood_medium_000', 'impactWood_medium_001', 'impactWood_medium_002', 'impactWood_medium_003'],
  thump: ['impactSoft_heavy_000', 'impactSoft_heavy_001', 'impactSoft_heavy_002'],
  punch: ['impactPunch_medium_000', 'impactPunch_medium_001', 'impactPunch_medium_002'],
  crunch: ['impactPunch_heavy_000'],
  coins: ['handleCoins', 'handleCoins2'],
  chink: ['handleCoins2'],
  click: ['metalClick'],
  mutter: ['zombie-3', 'zombie-5'],
  breath: ['breath-1', 'breath-2', 'breath-3'],
  gasp: ['gasp-1', 'gasp-2'],
  growl: ['zombie-2', 'zombie-4'],
  heart: ['heartbeat-2'],
};
/** What never stops. The places are long, and lie under everything: see scripts/foley.py. */
export const LOOPS = { fire: 'fire', pant: 'pant', night: 'crickets-2', trees: 'trees', halls: 'halls', nave: 'nave', crypt: 'crypt', heights: 'heights', river: 'river', dread: 'dread' } as const;

/** What guards say, spoken by each of four men: see scripts/voices.py. */
export type Line = keyof typeof LINES;
export type Spoken = `say/${number}-${Line}-${number}`;
export const MEN = 4;
/** All that this man may say. Under `read` is what he alone says: things a real person once said, as they said them. */
export const lines = (l: Line, man = 0): readonly string[] => { const g: { lines: string[]; read?: string[][] } = LINES[l]; return [...g.lines, ...(g.read?.[man] ?? [])]; };
export const SPOKEN = Array.from({ length: MEN }, (_, m) => (Object.keys(LINES) as Line[]).flatMap((l) => lines(l, m).map((_, i): Spoken => `say/${m}-${l}-${i}`))).flat();

export type Sample = keyof typeof FILES;
export type Loop = keyof typeof LOOPS;
export type Space = 'open' | 'room' | 'hall' | 'crypt';
export const SAMPLES = Object.keys(FILES) as Sample[];

export interface Play {
  gain?: number;
  /** Playback speed: lower is bigger and heavier. */
  rate?: number;
  /** Seconds from now. */
  after?: number;
  /** Where it reaches you from. Without it, it is your own: close and dry. */
  from?: Heard;
  /** What makes it, if that can move: a long sound goes with it, and with you. */
  by?: Vec;
  /** It keeps its full strength for this many metres. */
  reach?: number;
  /** Takes off everything above this, in Hz. */
  dull?: number;
  /** How far the speed may wander, so that no two are quite alike. */
  vary?: number;
}

/** Seconds of echo, how bright it is, how much of it there is, and how many metres to the walls. */
const SPACES: Record<Space, [number, number, number, number]> = { open: [0.6, 1600, 0.06, 14], room: [0.9, 3000, 0.17, 3], hall: [2.8, 2600, 0.34, 9], crypt: [3.4, 1500, 0.4, 4] };

/** Worked out a few hundred times a second, not for every sample. Nobody can hear the difference, and a phone can. */
const lazy = (...all: AudioParam[]): void => { for (const a of all) try { a.automationRate = 'k-rate'; } catch { /* Then for every sample. */ } };

/** So many sounds at once, and then the faint ones are left out. */
const VOICES = 24;
/** Fainter than this is not worth playing. */
const FAINT = 0.004;
/** What is left of the high notes, after walls, corners and air. */
const bright = (h: Heard | undefined): number => (h ? (15000 * 0.035 ** h.muffle) / (1 + h.far / 14) + 150 : 15000);

/** How loud the whole mix is with the slider at the top, after the limiter. */
const FULL = 1;
/** Before the limiter: how close to it an ordinary moment comes. */
const DRIVE = 1.8;
const KEY = 'kings:volume';
/** Where the slider starts, 0 to 1. */
const START = 0.6;
/** The slider as your ears take it: half way sounds half as loud. */
export const loudness = (v: number): number => FULL * v ** 2;

/** A place around your head: the shape of your ears, and a plain left and right, which deep sounds need. */
interface Spot { in: GainNode; out: GainNode; pans: PannerNode[]; ears: [GainNode, GainNode]; rest: AudioNode[] }
interface Loop3 { src: AudioBufferSourceNode[]; gain: GainNode; pan?: Spot; dull: BiquadFilterNode; used: boolean; idle: number }

/** A sound still going on, whose maker or hearer may walk off. */
interface Moving { by: Vec; o: Play; swing: number; pan: Spot; gain: GainNode; dull: BiquadFilterNode }

export class Sound {
  private voices = 0;
  private here: Space = 'open';
  private head = { x: 0, z: 0, yaw: 0 };
  private ctx: BaseAudioContext | null = null;
  private readonly out: Partial<Record<'dry' | 'echo' | 'end', GainNode>> = {};
  private readonly spaces: Partial<Record<Space, GainNode>> = {};
  private readonly made = new Map<string, AudioBuffer>();
  private readonly raw = new Map<string, Promise<ArrayBuffer>>();
  private readonly last = new Map<string, number>();
  private readonly loops = new Map<string, Loop3>();
  private readonly moving = new Set<Moving>();
  private muted = false;
  /** Where the slider stands, 0 to 1. Kept on this device. */
  volume = START;
  /** Settles once every file has been read and decoded. */
  ready: Promise<void> = Promise.resolve();

  /** Fetches the files early, so that the first step you take is already a sound. */
  fetch(base = `${import.meta.env.BASE_URL}sound/`): void {
    for (const f of [...Object.values(FILES).flat(), ...Object.values(LOOPS), ...SPOKEN]) {
      const got = fetch(`${base}${f}.mp3`).then((r) => { if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.arrayBuffer(); });
      // A missing sound is a silence, never a crash.
      got.catch((e) => console.warn('No sound', e));
      this.raw.set(f, got);
    }
  }

  /** Browsers allow sound only after a click. */
  unlock(): void {
    if (!this.ctx) this.start(new AudioContext({ latencyHint: 'balanced' }));
    const c = this.ctx as AudioContext;
    if (c.state === 'suspended') void c.resume();
  }

  /** Builds the mix. Tests give it an offline context. */
  start(c: BaseAudioContext): void {
    this.ctx = c;
    const all = c.createGain(), limit = c.createDynamicsCompressor(), dry = c.createGain(), echo = c.createGain(), end = c.createGain();
    all.gain.value = DRIVE; end.gain.value = this.level();
    limit.threshold.value = -5; limit.knee.value = 4; limit.ratio.value = 20; limit.attack.value = 0.002; limit.release.value = 0.12;
    dry.connect(all);
    all.connect(limit).connect(end).connect(c.destination);
    Object.assign(this.out, { dry, echo, end });
    for (const [name, [seconds, bright, , wide]] of Object.entries(SPACES) as [Space, [number, number, number, number]][]) {
      const send = c.createGain(), room = c.createConvolver();
      send.gain.value = name === 'open' ? SPACES.open[2] : 0;
      room.buffer = this.echoOf(seconds, bright, wide);
      send.connect(room).connect(all);
      if (name === this.here) echo.connect(send);
      this.spaces[name] = send;
    }
    this.ready = Promise.all([...this.raw].map(async ([f, got]) => {
      try { this.made.set(f, await c.decodeAudioData((await got).slice(0))); } catch { /* Said once already. */ }
    })).then(() => undefined);
  }

  private level(): number { return this.muted ? 0 : loudness(this.volume); }
  private apply(): void { this.out.end?.gain.setTargetAtTime(this.level(), this.ctx!.currentTime, 0.03); }

  toggleMute(): void { this.muted = !this.muted; this.apply(); }

  /** Reads what the slider was last set to. */
  recall(): void {
    try { const v = Number(localStorage.getItem(KEY) ?? START); if (v >= 0 && v <= 1) this.volume = v; } catch { /* A private window. */ }
  }
  /** Moves the slider. That also brings the sound back if it was off. */
  setVolume(v: number): void {
    this.volume = Math.min(1, Math.max(0, v));
    this.muted = false;
    this.apply();
    try { localStorage.setItem(KEY, String(this.volume)); } catch { /* Until you close the page, then. */ }
  }
  get silent(): boolean { return this.muted; }

  /** Plays it, and gives back a way to cut it short. */
  play(name: Sample | Spoken, o: Play = {}): (() => void) | undefined {
    const c = this.ctx;
    if (!c || (o.gain ?? 1) <= 0.002) return;
    const files = (FILES as Record<string, readonly string[]>)[name] ?? [name];
    // Never the same one twice running.
    let i = Math.floor(Math.random() * files.length);
    if (files.length > 1 && i === this.last.get(name)) i = (i + 1) % files.length;
    this.last.set(name, i);
    const buffer = this.made.get(files[i]);
    if (!buffer) return;
    const h = o.from, vary = o.vary ?? 0.06, at = c.currentTime + (o.after ?? 0) + (h ? h.far / 343 : 0);
    const level = (o.gain ?? 1) * (h ? arrives(h, o.reach ?? 2) : 1);
    if (level < FAINT || (this.voices >= VOICES && level < 0.08)) return;
    const src = c.createBufferSource(), dull = c.createBiquadFilter(), gain = c.createGain(), send = c.createGain(), pan = h && this.panner(h);
    src.buffer = buffer;
    src.playbackRate.value = (o.rate ?? 1) * (1 + (Math.random() * 2 - 1) * vary);
    dull.type = 'lowpass';
    dull.Q.value = 0.3;
    lazy(dull.frequency);
    dull.frequency.value = Math.min(o.dull ?? 15000, bright(h) * this.ahead(h));
    const swing = 1 + (Math.random() - 0.5) * 0.2;
    gain.gain.value = level * swing;
    // Farther away, or out of sight, you hear more of the place and less of the thing. The echo keeps to its side.
    send.gain.value = h ? 1 + Math.min(1.5, h.far / 12) + Math.min(1, h.muffle) : 0.7;
    src.connect(dull).connect(gain);
    if (pan) gain.connect(pan.in);
    const end = pan ? pan.out : gain;
    end.connect(this.out.dry!);
    end.connect(send).connect(this.out.echo!);
    src.start(at);
    this.voices++;
    const moves: Moving | undefined = pan && o.by && { by: o.by, o, swing, pan, gain, dull };
    if (moves && buffer.duration > 0.5) this.moving.add(moves);
    src.onended = () => { this.voices--; if (moves) this.moving.delete(moves); for (const n of [src, dull, gain, send, ...(pan ? [pan.in, pan.out, ...pan.pans, ...pan.rest] : [])]) n.disconnect(); };
    return () => { if (moves) this.moving.delete(moves); gain.gain.setTargetAtTime(0, c.currentTime, 0.02); src.stop(Math.max(at, c.currentTime) + 0.12); };
  }

  /** Keeps every long sound with whoever makes it. Once a frame. */
  follow(hear: (at: Vec) => Heard): void {
    const now = this.ctx?.currentTime ?? 0;
    for (const m of this.moving) {
      const h = hear(m.by);
      m.gain.gain.setTargetAtTime((m.o.gain ?? 1) * arrives(h, m.o.reach ?? 2) * m.swing, now, 0.08);
      m.dull.frequency.setTargetAtTime(Math.min(m.o.dull ?? 15000, bright(h) * this.ahead(h)), now, 0.08);
      this.put(m.pan, h, 0.08);
    }
  }

  /** A place around your head. How loud it is there is ours to say, not the panner's. */
  private panner(h: Heard, plain = false): Spot {
    const c = this.ctx!, p = c.createPanner(), split = c.createChannelSplitter(2), join = c.createChannelMerger(2), left = c.createGain(), right = c.createGain();
    const s: Spot = { in: c.createGain(), out: c.createGain(), pans: [p], ears: [left, right], rest: [split, join, left, right] };
    // One panner, and only one. It delays the sound a little for the far ear, so a second path beside it
    // cancels some notes and leaves the rest ringing, like a voice in a pipe.
    // A steady sound can do with left and right alone, which costs a tenth as much.
    p.panningModel = plain ? 'equalpower' : 'HRTF';
    p.rolloffFactor = 0;
    lazy(p.positionX, p.positionY, p.positionZ);
    s.in.gain.value = 0.85;
    // Your head throws a deeper shadow here than it does in life: it is all you have to go by.
    s.in.connect(p).connect(split);
    split.connect(left, 0).connect(join, 0, 0);
    split.connect(right, 1).connect(join, 0, 1);
    join.connect(s.out);
    this.put(s, h);
    return s;
  }
  /** What is behind you is a little duller. */
  private ahead(h?: Heard): number {
    if (!h) return 1;
    const dx = h.x - this.head.x, dz = h.z - this.head.z, d = Math.hypot(dx, dz);
    return d < 0.5 ? 1 : 0.7 + 0.3 * Math.min(1, 1 + (-dx * Math.sin(this.head.yaw) - dz * Math.cos(this.head.yaw)) / d);
  }
  private put(s: Spot, h: Heard, slide = 0): void {
    const now = this.ctx!.currentTime, dx = h.x - this.head.x, dz = h.z - this.head.z, d = Math.hypot(dx, dz);
    // Something at your feet is on neither side.
    const side = ((dx * Math.cos(this.head.yaw) - dz * Math.sin(this.head.yaw)) / Math.max(d, 0.01)) * Math.min(1, d / 1.2);
    s.ears.forEach((e, i) => { const v = 10 ** (((i ? side : -side) * (side > 0 === !!i ? 1 : 5)) / 20); if (slide) e.gain.setTargetAtTime(v, now, slide); else e.gain.value = v; });
    for (const p of s.pans) for (const [a, v] of [[p.positionX, h.x], [p.positionY, h.y], [p.positionZ, h.z]] as const) if (slide) a.setTargetAtTime(v, now, slide); else a.value = v;
  }

  /** Your head: where it is, and which way it faces. Once a frame, so that turning moves every sound. */
  listen(x: number, y: number, z: number, yaw: number, pitch: number): void {
    this.head = { x, z, yaw };
    const l = this.ctx?.listener;
    if (!l) return;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), c = Math.cos(pitch), s = Math.sin(pitch);
    const at = [x, y, z], way = [fx * c, s, fz * c, -fx * s, c, -fz * s];
    // Firefox still has only the old way of saying it.
    if (!l.positionX) { l.setPosition(x, y, z); l.setOrientation(way[0], way[1], way[2], way[3], way[4], way[5]); return; }
    [l.positionX, l.positionY, l.positionZ].forEach((a, i) => { a.value = at[i]; });
    [l.forwardX, l.forwardY, l.forwardZ, l.upX, l.upY, l.upZ].forEach((a, i) => { a.value = way[i]; });
  }

  /** Something that never stops, only comes and goes. Say it every frame: what is not said again fades away. With `from` it has a place; without, it is all around you. */
  loop(name: Loop, level: number, id: string = name, from?: Heard, dulled = 15000, reach = 2, slow = 0.2, plain = false): void {
    const c = this.ctx, buffer = this.made.get(LOOPS[name]);
    if (!c || !buffer) return;
    const loud = level * (from ? arrives(from, reach) : 1), tone = Math.min(dulled, bright(from) * this.ahead(from));
    let l = this.loops.get(id);
    if (!l) {
      if (loud < FAINT / 2) return;
      const gain = c.createGain(), dull = c.createBiquadFilter(), pan = from && this.panner(from, plain), whole = this.seamless(LOOPS[name], buffer), start = Math.random() * whole.duration;
      dull.type = 'lowpass';
      dull.Q.value = 0.3;
      lazy(dull.frequency);
      dull.frequency.value = tone;
      gain.gain.value = 0;
      // The weather is two different stretches of itself, one to each side.
      const src = (pan ? [0] : [-0.85, 0.85]).map((side, i) => {
        const s = c.createBufferSource();
        s.buffer = whole;
        s.loop = true;
        if (pan) s.connect(dull); else { const p = c.createStereoPanner(); p.pan.value = side; s.connect(p).connect(dull); }
        s.start(0, (start + i * whole.duration * 0.43) % whole.duration);
        return s;
      });
      dull.connect(gain);
      if (pan) { gain.connect(pan.in); pan.out.connect(this.out.dry!); } else gain.connect(this.out.dry!);
      l = { src, gain, pan, dull, used: true, idle: 0 };
      this.loops.set(id, l);
    }
    l.used = true;
    l.idle = 0;
    l.gain.gain.setTargetAtTime(loud, c.currentTime, slow);
    l.dull.frequency.setTargetAtTime(tone, c.currentTime, 0.2);
    if (l.pan && from) this.put(l.pan, from, 0.08);
  }

  /** The end of a frame: whatever was not said again dies away, and is let go. */
  settle(dt: number): void {
    for (const [id, l] of this.loops) {
      if (!l.used) {
        if (!l.idle) l.gain.gain.setTargetAtTime(0, this.ctx!.currentTime, 0.2);
        l.idle += dt;
        if (l.idle > 1.5) { for (const s of l.src) s.stop(); l.gain.disconnect(); l.pan?.out.disconnect(); this.loops.delete(id); }
      }
      l.used = false;
    }
  }

  /** Which of these is still to be read or decoded, or was not found. For tests. */
  missing(): string[] { return [...this.raw.keys()].filter((f) => !this.made.has(f)); }

  /** Where you are, for the echo. */
  space(name: Space): void {
    const c = this.ctx, was = this.spaces[this.here], now = this.spaces[name];
    if (!c || !was || !now || name === this.here) return;
    this.here = name;
    // An echo costs as much as everything else together, so only the room you are in has one.
    this.out.echo!.connect(now);
    now.gain.setTargetAtTime(SPACES[name][2], c.currentTime, 0.2);
    was.gain.setTargetAtTime(0, c.currentTime, 0.2);
    setTimeout(() => { if (this.spaces[this.here] !== was) try { this.out.echo!.disconnect(was); } catch { /* Already gone. */ } }, 1500);
  }

  /** The end of a loop faded into its own beginning, so that you never hear it come round. */
  private seamless(name: string, b: AudioBuffer): AudioBuffer {
    const key = `${name}~`, had = this.made.get(key);
    if (had) return had;
    const r = b.sampleRate, skip = Math.floor(r * 0.06), over = Math.floor(r * 1.5), n = b.length - skip * 2 - over;
    const out = this.ctx!.createBuffer(1, n, r), from = b.getChannelData(0), to = out.getChannelData(0);
    for (let i = 0; i < n; i++) {
      const k = Math.min(1, i / over);
      to[i] = from[skip + i] * Math.sqrt(k) + (k < 1 ? from[skip + n + i] * Math.sqrt(1 - k) : 0);
    }
    this.made.set(key, out);
    return out;
  }

  /** The echo of a place: noise dying away, losing its brightness first. */
  private echoOf(seconds: number, bright: number, wide: number): AudioBuffer {
    const c = this.ctx!, r = c.sampleRate, n = Math.floor(r * seconds), b = c.createBuffer(2, n, r);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let low = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n, a = 1 - Math.exp((-2 * Math.PI * bright * (1 - t * 0.8)) / r);
        low += (Math.random() * 2 - 1 - low) * a;
        // A breath of nothing first, then the walls answer.
        d[i] = low * Math.min(1, i / (r * 0.012)) * Math.exp(-6.2 * t);
      }
      // The nearest walls answer one by one, and not to both ears at once. It is how you hear the size of a room.
      for (let k = 0; k < 7; k++) {
        const at = Math.floor((r * wide * (1 + k * 0.55 + Math.random() * 0.4)) / 343), long = Math.floor(r * 0.0012);
        const loud = (k % 2 ? -1 : 1) * 0.5 * 0.72 ** k;
        for (let i = 0; i < long && at + i < n; i++) d[at + i] += loud * Math.sin((Math.PI * i) / long) * 0.35;
      }
    }
    return b;
  }
}

export const sound = new Sound();
