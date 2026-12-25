import { Heard, fall, kept } from './hearing';
import LINES from './lines.json';

/**
 * Plays the recorded sounds in public/sound (see docs/credits.md), and a few made
 * here from noise. What happens in the world is placed around your head, and
 * stays where it is as you turn. An echo depends on where you stand, and a
 * limiter only catches the very loudest, so that far stays far.
 */
const FILES = {
  stone: ['footstep_concrete_000', 'footstep_concrete_001', 'footstep_concrete_002', 'footstep_concrete_003', 'footstep_concrete_004'],
  grass: ['footstep_grass_000', 'footstep_grass_001', 'footstep_grass_002', 'footstep_grass_003', 'footstep_grass_004'],
  gravel: ['footstep_snow_000', 'footstep_snow_001', 'footstep_snow_002', 'footstep_snow_003', 'footstep_snow_004'],
  boards: ['footstep_wood_000', 'footstep_wood_001', 'footstep_wood_002', 'footstep_wood_003', 'footstep_wood_004'],
  soft: ['footstep_carpet_000', 'footstep_carpet_001', 'footstep_carpet_002', 'footstep_carpet_003', 'footstep_carpet_004'],
  leaves: ['leaves-1', 'leaves-3', 'leaves-5'],
  rock: ['impactMining_000', 'impactMining_001', 'impactMining_002', 'impactMining_003'],
  plate: ['impactPlate_light_000', 'impactPlate_light_001', 'impactPlate_light_002', 'impactPlate_light_003'],
  metal: ['impactMetal_light_000', 'impactMetal_light_001', 'impactMetal_light_002', 'impactMetal_light_003'],
  iron: ['impactMetal_heavy_000', 'impactMetal_heavy_001', 'impactMetal_heavy_002'],
  wood: ['impactWood_medium_000', 'impactWood_medium_001', 'impactWood_medium_002', 'impactWood_medium_003'],
  thump: ['impactSoft_heavy_000', 'impactSoft_heavy_001', 'impactSoft_heavy_002'],
  punch: ['impactPunch_medium_000', 'impactPunch_medium_001', 'impactPunch_medium_002'],
  crunch: ['impactPunch_heavy_000'],
  bell: ['impactBell_heavy_000', 'impactBell_heavy_001'],
  cloth: ['cloth1', 'cloth2', 'cloth3', 'cloth4'],
  belt: ['clothBelt'],
  creak: ['creak1', 'creak2'],
  string: ['creak3'],
  open: ['doorOpen_1', 'doorOpen_2'],
  shut: ['doorClose_1', 'doorClose_2', 'doorClose_4'],
  leather: ['handleSmallLeather', 'handleSmallLeather2'],
  coins: ['handleCoins', 'handleCoins2'],
  chink: ['handleCoins2'],
  blade: ['knifeSlice', 'knifeSlice2'],
  latch: ['metalLatch'],
  click: ['metalClick'],
  thunk: ['chop'],
  splash: ['splash-1', 'splash-2', 'splash-5'],
  chain: ['chain-2', 'chain-4'],
  mutter: ['zombie-3', 'zombie-5'],
  breath: ['breath-1', 'breath-2', 'breath-3'],
  gasp: ['gasp-1', 'gasp-2'],
  growl: ['zombie-2', 'zombie-4'],
  heart: ['heartbeat-2'],
  puff: ['whoosh-2'],
  whoosh: ['whoosh-4'],
  unlock: ['unlock-3'],
} as const;
const LOOPS = { fire: 'campfire-1', wind: 'wind-4', night: 'crickets-2' } as const;
/** Made here, once, from noise: a flame drowned, a flame caught, stone sliding over stone, a string let go. */
const MADE = ['hiss', 'catch', 'grind', 'twang'] as const;

/** What guards say, spoken by each of four men: see scripts/voices.py. */
export type Line = keyof typeof LINES;
export type Spoken = `say/${number}-${Line}-${number}`;
export const MEN = 4;
export const lines = (l: Line): readonly string[] => LINES[l].lines;
export const SPOKEN = Array.from({ length: MEN }, (_, m) => (Object.keys(LINES) as Line[]).flatMap((l) => lines(l).map((_, i): Spoken => `say/${m}-${l}-${i}`))).flat();

export type Sample = keyof typeof FILES | (typeof MADE)[number];
export type Loop = keyof typeof LOOPS;
export type Space = 'open' | 'room' | 'hall';
export const SAMPLES = [...Object.keys(FILES), ...MADE] as Sample[];

export interface Play {
  gain?: number;
  /** Playback speed: lower is bigger and heavier. */
  rate?: number;
  /** Seconds from now. */
  after?: number;
  /** Where it reaches you from. Without it, it is your own: close and dry. */
  from?: Heard;
  /** It keeps its full strength for this many metres. */
  reach?: number;
  /** Takes off everything above this, in Hz. */
  dull?: number;
  /** How far the speed may wander, so that no two are quite alike. */
  vary?: number;
}

/** Seconds of echo, how bright it is, and how much of it there is. */
const SPACES: Record<Space, [number, number, number]> = { open: [0.5, 1800, 0.06], room: [0.8, 3000, 0.16], hall: [2.6, 2600, 0.34] };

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
interface Spot { in: GainNode; out: GainNode; pans: PannerNode[] }
interface Loop3 { src: AudioBufferSourceNode[]; gain: GainNode; pan?: Spot; dull: BiquadFilterNode; used: boolean; idle: number }

export class Sound {
  private voices = 0;
  private head = { x: 0, z: 0, yaw: 0 };
  private ctx: BaseAudioContext | null = null;
  private readonly out: Partial<Record<'dry' | 'echo' | 'end', GainNode>> = {};
  private readonly spaces: Partial<Record<Space, GainNode>> = {};
  private readonly made = new Map<string, AudioBuffer>();
  private readonly raw = new Map<string, Promise<ArrayBuffer>>();
  private readonly last = new Map<string, number>();
  private readonly loops = new Map<string, Loop3>();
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
    if (!this.ctx) this.start(new AudioContext());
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
    for (const [name, [seconds, bright]] of Object.entries(SPACES) as [Space, [number, number, number]][]) {
      const send = c.createGain(), room = c.createConvolver();
      send.gain.value = name === 'open' ? SPACES.open[2] : 0;
      room.buffer = this.echoOf(seconds, bright);
      echo.connect(send).connect(room).connect(all);
      this.spaces[name] = send;
    }
    for (const m of MADE) this.made.set(m, this.make(m));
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
    const at = c.currentTime + (o.after ?? 0), vary = o.vary ?? 0.06, h = o.from;
    const level = (o.gain ?? 1) * (h ? fall(h.far, o.reach ?? 2) * kept(h.muffle) : 1);
    if (level < FAINT || (this.voices >= VOICES && level < 0.08)) return;
    const src = c.createBufferSource(), dull = c.createBiquadFilter(), gain = c.createGain(), send = c.createGain(), pan = h && this.panner(h);
    src.buffer = buffer;
    src.playbackRate.value = (o.rate ?? 1) * (1 + (Math.random() * 2 - 1) * vary);
    dull.type = 'lowpass';
    dull.Q.value = 0.3;
    dull.frequency.value = Math.min(o.dull ?? 15000, bright(h) * this.ahead(h));
    gain.gain.value = level * (1 + (Math.random() - 0.5) * 0.2);
    // Farther away you hear a little more of the place. The echo keeps to its side.
    send.gain.value = h ? 1 + Math.min(1, h.far / 18) : 0.7;
    src.connect(dull).connect(gain);
    if (pan) gain.connect(pan.in);
    const end = pan ? pan.out : gain;
    end.connect(this.out.dry!);
    end.connect(send).connect(this.out.echo!);
    src.start(at);
    this.voices++;
    src.onended = () => { this.voices--; for (const n of [src, dull, gain, send, ...(pan ? [pan.in, pan.out, ...pan.pans] : [])]) n.disconnect(); };
    return () => { gain.gain.setTargetAtTime(0, c.currentTime, 0.02); src.stop(Math.max(at, c.currentTime) + 0.12); };
  }

  /** A place around your head. How loud it is there is ours to say, not the panner's. */
  private panner(h: Heard): Spot {
    const c = this.ctx!, p = c.createPanner(), s: Spot = { in: c.createGain(), out: c.createGain(), pans: [p] };
    // One panner, and only one. It delays the sound a little for the far ear, so a second path beside it
    // cancels some notes and leaves the rest ringing, like a voice in a pipe.
    p.panningModel = 'HRTF';
    p.rolloffFactor = 0;
    s.in.gain.value = 0.85;
    s.in.connect(p).connect(s.out);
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
    const now = this.ctx!.currentTime;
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
  loop(name: Loop, level: number, id: string = name, from?: Heard, dulled = 15000, reach = 2): void {
    const c = this.ctx, buffer = this.made.get(LOOPS[name]);
    if (!c || !buffer) return;
    const loud = level * (from ? fall(from.far, reach) * kept(from.muffle) : 1), tone = Math.min(dulled, bright(from) * this.ahead(from));
    let l = this.loops.get(id);
    if (!l) {
      if (loud < FAINT / 2) return;
      const gain = c.createGain(), dull = c.createBiquadFilter(), pan = from && this.panner(from), whole = this.seamless(LOOPS[name], buffer), start = Math.random() * whole.duration;
      dull.type = 'lowpass';
      dull.Q.value = 0.3;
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
    l.gain.gain.setTargetAtTime(loud, c.currentTime, 0.2);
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

  /** Where you are, for the echo. */
  space(name: Space): void {
    for (const s of Object.keys(SPACES) as Space[]) this.spaces[s]?.gain.setTargetAtTime(s === name ? SPACES[s][2] : 0, this.ctx!.currentTime, 0.2);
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
  private echoOf(seconds: number, bright: number): AudioBuffer {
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
    }
    return b;
  }

  private make(what: (typeof MADE)[number]): AudioBuffer {
    const c = this.ctx!, r = c.sampleRate, seconds = { hiss: 1.1, catch: 0.9, grind: 2.6, twang: 0.5 }[what], n = Math.floor(r * seconds);
    const b = c.createBuffer(1, n, r), d = b.getChannelData(0);
    let low = 0, lower = 0, bump = 0;
    const string = new Float32Array(Math.floor(r / 88)).map(() => Math.random() * 2 - 1);
    for (let i = 0; i < n; i++) {
      const t = i / r, k = i / n, white = Math.random() * 2 - 1;
      const pass = (hz: number) => { low += (white - low) * (1 - Math.exp((-2 * Math.PI * hz) / r)); return low; };
      if (what === 'hiss') { const l = pass(1800); d[i] = (white - l) * 0.28 * Math.min(1, t / 0.01) * Math.exp(-t * 5.5) + l * 0.3 * Math.exp(-t * 14); }
      if (what === 'catch') d[i] = pass(260 + 900 * Math.sin(Math.PI * k)) * 1.6 * Math.sin(Math.PI * Math.min(1, k * 1.6)) ** 2 * (1 - k);
      if (what === 'grind') {
        // Stone catches and slips: a rumble that comes in uneven bites.
        if (Math.random() < 14 / r) bump = 0.5 + Math.random();
        bump *= 1 - 9 / r;
        lower += (pass(420) - lower) * 0.08;
        d[i] = (lower * 2.6 + low * 0.5) * (0.45 + bump) * Math.min(1, k * 8) * Math.min(1, (1 - k) * 6);
      }
      if (what === 'twang') { const j = i % string.length, was = string[j]; string[j] = (was + string[(j + 1) % string.length]) * 0.482; d[i] = was * 0.5 * Math.exp(-t * 9); }
    }
    return b;
  }
}

export const sound = new Sound();
