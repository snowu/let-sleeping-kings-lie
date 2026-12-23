import * as THREE from 'three';
import { CONFIG } from '../sim/config';
import type { Guard } from '../sim/guard';
import { Rng, approach, lerp, wrap } from '../sim/math';
import { Colour, P3, Solid } from './solid';

const once = new Map<string, THREE.BufferGeometry>();
/** Models are the same in every heist, so each is only made once. */
function made(name: string, make: (s: Solid) => void): THREE.BufferGeometry {
  let g = once.get(name);
  if (!g) { const s = new Solid(); make(s); once.set(name, (g = s.build())); g.userData.kept = true; }
  return g;
}

/** Points round a crown, on a head at the origin. */
function crown(s: Solid, y: number, r: number, spikes: number, high: (i: number) => number, paint: Colour, flare = 0.35): void {
  s.tube([[0, y - 0.03, 0], [0, y + 0.045, 0]], [r, r * 1.06], paint, 16);
  for (let i = 0; i < spikes; i++) {
    const a = (i / spikes) * Math.PI * 2 - Math.PI / 2, h = high(i), c = Math.cos(a), d = Math.sin(a);
    s.tube([[c * r, y, d * r], [c * r * (1 + flare * 0.5), y + h * 0.55, d * r * (1 + flare * 0.5)], [c * r * (1 + flare * 0.4), y + h, d * r * (1 + flare * 0.4)]], [0.02, 0.014, 0.001], paint, 5);
  }
}

/**
 * A guard who has stood watch for longer than anyone alive: gaunt, stooped, in a
 * long coat and a torn cape, with a tall crown of iron thorns and no face but two
 * eyes. The cape is all you see from behind. Faces -z.
 */
export class Warden {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly legs: THREE.Group[] = [];
  private readonly arm = new THREE.Group();
  private readonly head = new THREE.Group();
  private lean = 0;
  private raise = 0;
  private hop = 0;
  private look = 0;
  private state: string;

  constructor(readonly guard: Guard, mat: THREE.Material) {
    this.state = guard.state;
    const put = (name: string, make: (s: Solid) => void, into: THREE.Object3D) => into.add(new THREE.Mesh(made(name, make), mat));
    for (const k of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(k * 0.11, 0.98, 0);
      put('leg', (s) => {
        s.tube([[0, 0.05, 0], [0, -0.45, -0.04], [0, -0.86, 0.02]], [0.1, 0.07, 0.05], 'ink');
        s.tube([[0, -0.5, -0.03], [0, -0.84, 0.02], [0, -0.96, 0]], [0.085, 0.066, 0.07], 'wood');
        s.tube([[0, -0.92, 0.07], [0, -0.93, -0.08], [0, -0.96, -0.24]], [0.06, 0.06, 0.02], 'wood');
      }, leg);
      this.legs.push(leg);
      this.body.add(leg);
    }
    put('body', torso, this.body);
    this.head.position.set(0, 1.62, -0.1);
    put('head', head, this.head);
    this.arm.position.set(0.31, 1.5, -0.02);
    put('arm', (s) => {
      s.tube([[0, 0, 0], [0.09, -0.3, 0.02], [0.05, -0.42, -0.24]], [0.075, 0.055, 0.045], 'navy');
      s.tube([[0.07, -0.37, -0.12], [0.04, -0.43, -0.27]], [0.066, 0.06], 'steel');
      s.tube([[0.04, -0.43, -0.25], [0.04, -0.44, -0.35]], [0.045, 0.03], 'ink');
      halberd(s, 0.04, -0.44, -0.32);
    }, this.arm);
    if (guard.lantern >= 0) put('lantern arm', (s) => s.tube([[-0.3, 1.5, -0.02], [-0.42, 1.24, -0.08], [-0.42, 1.2, -0.3]], [0.075, 0.055, 0.04], 'navy'), this.body);
    else put('free arm', (s) => { s.tube([[-0.3, 1.5, -0.02], [-0.4, 1.2, 0.02], [-0.36, 0.92, -0.08]], [0.075, 0.055, 0.045], 'navy'); s.tube([[-0.36, 0.95, -0.07], [-0.35, 0.8, -0.1]], [0.045, 0.02], 'ink'); }, this.body);
    this.body.add(this.head, this.arm);
    this.root.add(this.body);
  }

  pose(alpha: number, dt: number, now: number): void {
    const g = this.guard, down = g.state === 'down';
    this.root.position.set(lerp(g.px, g.x, alpha), g.y, lerp(g.pz, g.z, alpha));
    this.root.rotation.y = g.pyaw + wrap(g.yaw - g.pyaw) * alpha;
    this.body.position.set(0, 0, 0);
    this.body.rotation.set(0, 0, 0);
    if (down) {
      // On their face for good, or on their back and only asleep.
      const asleep = g.asleep > 0;
      this.body.rotation.x = asleep ? Math.PI / 2 : -Math.PI / 2;
      this.body.position.set(0, asleep ? 0.3 : 0.22, asleep ? 1 : -0.9);
      this.arm.rotation.set(asleep ? 0 : 0.4, 0, asleep ? 0 : 0.9);
      this.head.rotation.set(0, asleep ? 0 : 0.7, 0);
      for (const l of this.legs) l.rotation.x = 0;
      return;
    }
    if (this.state !== g.state) {
      if (g.state !== 'patrol') this.hop = 1;
      this.state = g.state;
    }
    const chase = g.state === 'chase', armed = chase || g.state === 'search';
    this.hop = approach(this.hop, 0, dt * 4);
    this.lean = approach(this.lean, chase ? -0.26 : armed ? -0.12 : 0, dt);
    this.raise = approach(this.raise, armed ? 1 : 0, dt * 4);
    this.look = approach(this.look, g.state === 'suspicious' ? 1 : 0, dt * 3);
    const w = g.walked * (chase ? 3.4 : 4.6), stride = Math.sin(w), going = g.px !== g.x || g.pz !== g.z ? 1 : 0;
    this.legs.forEach((l, i) => { l.rotation.x = (i ? stride : -stride) * (chase ? 0.75 : 0.42) * going; });
    this.body.position.y = Math.abs(Math.cos(w)) * 0.03 * going + Math.sin(this.hop * Math.PI) * 0.07;
    this.body.rotation.set(this.lean, 0, stride * 0.03 * going);
    this.head.rotation.set(-this.look * 0.12 - this.lean * 0.7, Math.sin(now * 0.9 + g.name.length * 2.3) * (armed ? 0.35 : 0.16), this.look * 0.22);
    // Upright on its rounds, levelled when it hunts. The blow is drawn back, then brought down.
    const blow = g.swing > 0 ? 1 - g.swing / CONFIG.guard.swingTime : 0;
    this.arm.rotation.set(blow > 0 ? (blow < 0.6 ? 1.1 * (blow / 0.6) : 1.1 - 6 * (blow - 0.6)) : -0.9 * this.raise, 0, 0.12 * this.raise);
  }
}

function halberd(s: Solid, x: number, y: number, z: number): void {
  s.tube([[x, y - 1, z], [x, y + 1.25, z]], [0.02, 0.018], 'wood', 8);
  s.tube([[x, y + 1.2, z], [x, y + 1.32, z], [x, y + 1.75, z]], [0.02, 0.036, 0.001], 'steel', 4, 0.4);
  // A long crescent blade, and a hook behind it.
  s.sheet((u, v) => { const a = (u - 0.5) * 2.1, r = 0.12 + v * (0.17 + 0.05 * Math.cos(a * 1.4)); return [x + (1 - v) * 0.008 * Math.sign(u - 0.5), y + 1.02 + Math.sin(a) * r * 1.25, z + 0.06 - Math.cos(a) * r]; }, 12, 2, 'steel');
  s.tube([[x, y + 1.05, z], [x, y + 1.08, z + 0.12], [x, y + 0.98, z + 0.24]], [0.03, 0.02, 0.001], 'steel', 5, 0.4);
  s.tube([[x, y + 0.7, z], [x, y + 0.84, z]], [0.03, 0.03], 'gold', 8);
}

function torso(s: Solid): void {
  s.tube([[0, 0.88, 0.01], [0, 1.05, 0], [0, 1.25, 0], [0, 1.45, 0], [0, 1.56, -0.01], [0, 1.64, -0.05]], [0.16, 0.15, 0.19, 0.25, 0.2, 0.09], 'navy', 14, 0.72);
  s.tube([[0, 1.0, 0], [0, 1.07, 0]], [0.168, 0.168], 'gold', 14, 0.75);
  // A long coat, open at the front so that the legs show.
  s.sheet((u, v) => { const a = Math.PI * 2 * (0.06 + 0.88 * u) - Math.PI / 2, r = 0.16 + v * 0.16 + Math.sin(u * 40) * 0.012 * v; return [Math.cos(a) * r, 1.04 - v * (0.72 + 0.03 * Math.sin(u * 23)), Math.sin(a) * r * 0.85]; }, 36, 6, (_, v) => (v > 0.9 ? 'gold' : 'navy'));
  // The cape: hangs from the shoulders, torn along the bottom.
  s.sheet((u, v) => {
    const a = Math.PI * (0.02 + 0.96 * u), r = 0.27 + v * v * 0.15, fold = Math.sin(u * 34) * 0.022 * v, torn = 0.09 * Math.abs(Math.sin(u * 19)) + 0.07 * Math.abs(Math.sin(u * 47 + 1));
    return [Math.cos(a) * (r + fold), 1.56 - v * (1.42 - torn), 0.02 + Math.sin(a) * (r * 0.75 + fold)];
  }, 44, 10, 'red');
  s.sheet((u, v) => { const a = Math.PI * 2 * u, r = 0.1 + v * 0.21; return [Math.cos(a) * r, 1.64 - v * 0.13 + 0.02 * Math.sin(a * 5) * v, Math.sin(a) * r * 0.8 - 0.02]; }, 24, 4, 'wine');
  for (const k of [-1, 1]) {
    s.tube([[k * 0.18, 1.6, 0], [k * 0.28, 1.59, 0], [k * 0.37, 1.51, 0], [k * 0.4, 1.43, 0]], [0.05, 0.12, 0.1, 0.03], 'steel', 12);
    s.tube([[k * 0.31, 1.6, 0.02], [k * 0.4, 1.74, 0.04]], [0.03, 0.001], 'steel', 6);
  }
}

function head(s: Solid): void {
  // A hood with nothing in it but the dark.
  s.tube([[0, -0.03, 0.05], [0, 0.08, 0.04], [0, 0.2, 0.02], [0, 0.3, 0.03], [0, 0.35, 0.06]], [0.1, 0.135, 0.14, 0.1, 0.02], 'wine', 16);
  s.tube([[0, 0.15, -0.06], [0, 0.155, -0.13], [0, 0.15, -0.165]], [0.12, 0.112, 0.085], 'wine', 16, 1.15);
  s.tube([[0, 0.15, -0.163], [0, 0.15, -0.168]], [0.086, 0.001], 'ink', 16, 1.15);
  for (const k of [-1, 1]) s.tube([[k * 0.058, 0.186, -0.173], [k * 0.037, 0.174, -0.18], [k * 0.02, 0.168, -0.176]], [0.004, 0.0105, 0.005], 'eye', 6);
  // The crown of thorns, taller behind than before.
  crown(s, 0.27, 0.132, 9, (i) => 0.3 + 0.2 * Math.abs(Math.sin(i * 2.4)) + (i === 0 ? 0.12 : 0), 'gold', 0.75);
}

/** Things that stand about, by the name of the sprite they take the place of. One unit tall or so; the game scales them. */
export function model(name: string): THREE.BufferGeometry | null {
  const make = MODELS[name];
  return make ? made(name, make) : null;
}

const cup = (s: Solid) => s.turned(0, 0, 14, [[0.2, 0], [0.18, 0.05, 'gold'], [0.04, 0.14, 'gold'], [0.04, 0.36, 'gold'], [0.09, 0.4, 'gold'], [0.04, 0.44, 'gold'], [0.2, 0.56, 'gold'], [0.24, 0.85, 'gold'], [0.2, 0.85, 'gold'], [0.05, 0.6, 'wine']]);
/** Drawn in the plane of the old picture, pointing up and to the right. */
const arrow = (head: Colour, wide: number) => (s: Solid) => {
  const p = (t: number): P3 => [-0.42 + t * 0.84, 0.08 + t * 0.84, 0];
  s.tube([p(0), p(0.86)], [0.014, 0.014], 'wood', 6);
  s.tube([p(0.8), p(0.86), p(1)], [0.014, wide, 0.001], head, 8);
  for (const k of [-1, 1]) s.tube([p(0.03), [p(0.09)[0] - k * 0.05, p(0.09)[1] + k * 0.05, 0], p(0.22)], [0.012, 0.012, 0.004], 'red', 5);
};
const MODELS: Record<string, (s: Solid) => void> = {
  barrel: (s) => {
    s.tube([[0, 0, 0], [0, 0.16, 0], [0, 0.42, 0], [0, 0.68, 0], [0, 0.84, 0], [0, 0.84, 0]], [0.25, 0.3, 0.325, 0.3, 0.25, 0.001], 'wood', 18);
    for (const y of [0.1, 0.26, 0.58, 0.74]) s.tube([[0, y - 0.025, 0], [0, y + 0.025, 0]], [0.3 + (y > 0.2 && y < 0.6 ? 0.022 : -0.005), 0.3 + (y > 0.2 && y < 0.6 ? 0.022 : -0.005)], 'steel', 18);
  },
  urn: (s) => s.tube([[0, 0, 0], [0, 0.06, 0], [0, 0.12, 0], [0, 0.4, 0], [0, 0.66, 0], [0, 0.8, 0], [0, 0.88, 0], [0, 0.9, 0]], [0.2, 0.19, 0.11, 0.3, 0.27, 0.13, 0.19, 0.12], 'stone', 18),
  chest: (s) => {
    s.box(-0.42, 0, -0.26, 0.42, 0.36, 0.26, 'wood');
    s.sheet((u, v) => { const a = Math.PI * v; return [-0.42 + u * 0.84, 0.36 + Math.sin(a) * 0.2, Math.cos(a) * 0.26]; }, 1, 10, 'wood');
    for (const x of [-0.36, 0, 0.36]) { s.box(x - 0.035, 0, -0.275, x + 0.035, 0.37, 0.275, 'gold'); s.sheet((u, v) => { const a = Math.PI * v; return [x - 0.035 + u * 0.07, 0.36 + Math.sin(a) * 0.215, Math.cos(a) * 0.275]; }, 1, 10, 'gold'); }
    s.box(-0.07, 0.26, 0.26, 0.07, 0.42, 0.3, 'steel');
  },
  crown: (s) => { crown(s, 0.12, 0.34, 9, (i) => (i % 3 ? 0.42 : 0.62), 'gold', 0.2); s.tube([[0, 0.05, 0], [0, 0.12, 0]], [0.36, 0.36], 'gold', 20); },
  ic_key: (s) => { s.tube(Array.from({ length: 13 }, (_, i): P3 => [Math.cos(i / 12 * Math.PI * 2) * 0.17, 0.78 + Math.sin(i / 12 * Math.PI * 2) * 0.17, 0]), Array(13).fill(0.035), 'gold', 6); s.tube([[0, 0.62, 0], [0, 0.05, 0]], [0.035, 0.035], 'gold', 8); s.box(0, 0.08, -0.02, 0.18, 0.16, 0.02, 'gold'); s.box(0, 0.22, -0.02, 0.14, 0.3, 0.02, 'gold'); },
  sconce: (s) => { s.box(-0.1, 0.1, -0.12, 0.1, 0.62, -0.06, 'ink'); s.tube([[0, 0.3, -0.06], [0, 0.26, 0.08], [0, 0.42, 0.12]], [0.03, 0.03, 0.04], 'ink', 8); s.tube([[0, 0.4, 0.12], [0, 0.55, 0.12], [0, 0.7, 0.12]], [0.06, 0.14, 0.17], 'ink', 10); s.tube([[0, 0.45, 0.12], [0, 0.74, 0.12]], [0.05, 0.06], 'wood', 8); },
  lantern: (s) => {
    s.box(-0.15, 0.12, -0.15, 0.15, 0.17, 0.15, 'ink'); s.box(-0.09, 0.2, -0.09, 0.09, 0.46, 0.09, 'glow');
    for (const i of [-1, 1]) for (const j of [-1, 1]) s.box(i * 0.13 - 0.018, 0.15, j * 0.13 - 0.018, i * 0.13 + 0.018, 0.54, j * 0.13 + 0.018, 'ink');
    s.turned(0, 0, 4, [[0.17, 0.52], [0.17, 0.55, 'ink'], [0.03, 0.7, 'ink'], [0.03, 0.76, 'ink']]);
    s.tube([[0, 0.74, 0], [0, 0.9, 0]], [0.012, 0.012], 'ink', 6);
  },
  vm_torch: (s) => { s.tube([[0.02, -0.4, 0], [0, 0.3, 0], [-0.02, 0.56, 0]], [0.045, 0.05, 0.06], 'wood', 10); s.tube([[-0.02, 0.5, 0], [-0.02, 0.56, 0], [-0.02, 0.72, 0]], [0.06, 0.095, 0.08], 'ink', 10); s.tube([[0.09, 0.02, 0.05], [0, 0.08, 0.09], [-0.08, 0.02, 0.06]], [0.05, 0.07, 0.04], 'wine', 8); },
  vm_bow: (s) => {
    const line: P3[] = [], r: number[] = [];
    for (let i = 0; i <= 20; i++) { const v = i / 20, k = Math.abs(v - 0.5) * 2; line.push([-0.25 + 0.42 * Math.cos(k * 1.45) - 0.05 * Math.cos(k * 1.45) ** 8 - (k > 0.9 ? (k - 0.9) * 0.5 : 0), 0.0625 + v * 0.875, 0]); r.push(0.022 - k * 0.012); }
    s.tube(line, r, 'wood', 8);
    s.tube([[0.115, 0.43, 0], [0.12, 0.5, 0], [0.115, 0.57, 0]], [0.034, 0.036, 0.034], 'wine', 8);
  },
  proj_arrow_frost: arrow('navy', 0.05), proj_arrow_moss: arrow('leaf', 0.055), proj_arrow_holy: arrow('gold', 0.05), proj_arrow_fire: arrow('eye', 0.045), proj_arrow_shadow: arrow('wine', 0.05),
  ic_boots: (s) => { for (const k of [-0.14, 0.14]) { s.tube([[k, 0.55, 0], [k, 0.1, 0]], [0.09, 0.08], 'wood', 10); s.tube([[k, 0.08, 0.03], [k, 0.07, 0.25]], [0.09, 0.05], 'wood', 10); } },
  ic_chalice: cup, ic_idol: cup, ic_ring: cup, ic_amulet: cup, ic_candelabra: cup, ic_tome: cup, ic_gold: cup, ic_gem: cup,
};

/** A leaf: two triangles about a bent spine. */
function leaf(s: Solid, at: P3, dir: P3, size: number, paint: Colour, rng: Rng): void {
  const a = rng.next() * Math.PI * 2, side: P3 = [Math.cos(a) * size * 0.3, (rng.next() - 0.5) * size * 0.3, Math.sin(a) * size * 0.3];
  const tip: P3 = [at[0] + dir[0] * size, at[1] + dir[1] * size, at[2] + dir[2] * size], mid: P3 = [at[0] + dir[0] * size * 0.45, at[1] + dir[1] * size * 0.45, at[2] + dir[2] * size * 0.45];
  s.face([at, [mid[0] + side[0], mid[1] + side[1], mid[2] + side[2]], tip, [mid[0] - side[0], mid[1] - side[1], mid[2] - side[2]]], [at[0], at[1] - 5, at[2]], paint);
}

const GREENS: Colour[] = ['leaf', 'leaf2', 'leaf3'];

/** A tile of brush, two metres across and as high as your chest. */
export function bush(kind: number): THREE.BufferGeometry {
  return made(`bush${kind}`, (s) => {
    const rng = new Rng(40 + kind);
    for (let i = 0; i < 520; i++) {
      const lump = i % 5, cx = [-0.5, 0.5, -0.45, 0.55, 0][lump], cz = [-0.5, -0.45, 0.5, 0.45, 0][lump], r = [0.55, 0.5, 0.52, 0.56, 0.6][lump], h = [0.95, 1.1, 1.0, 0.9, 1.2][lump];
      const a = rng.next() * Math.PI * 2, t = rng.next(), up = Math.sqrt(t), out = Math.sqrt(1 - t);
      const n: P3 = [Math.cos(a) * out, up, Math.sin(a) * out];
      leaf(s, [cx + n[0] * r, 0.05 + n[1] * h * (0.72 + rng.next() * 0.3), cz + n[2] * r], [n[0] * 0.8 + (rng.next() - 0.5) * 0.7, n[1] * 0.6 + 0.35, n[2] * 0.8 + (rng.next() - 0.5) * 0.7], 0.2 + rng.next() * 0.16, GREENS[Math.floor(rng.next() * 2.99)], rng);
    }
  });
}

/** A bent old tree. In the mist it is nearly bare; painted, it is in leaf. */
export function tree(kind: number, leafy: boolean): THREE.BufferGeometry {
  return made(`tree${kind}${leafy}`, (s) => {
    const rng = new Rng(90 + kind);
    const grow = (from: P3, dir: P3, len: number, r: number, left: number) => {
      const line: P3[] = [from], radii = [r];
      let p = from, d = dir;
      for (let i = 1; i <= 4; i++) {
        const k = left > 3 ? 0.12 : 0.34;
        d = [d[0] + (rng.next() - 0.5) * k, d[1] + (rng.next() - 0.42) * k, d[2] + (rng.next() - 0.5) * k];
        const l = Math.hypot(...d);
        d = [d[0] / l, d[1] / l, d[2] / l];
        p = [p[0] + d[0] * len / 4, p[1] + d[1] * len / 4, p[2] + d[2] * len / 4];
        line.push(p);
        radii.push(r * (1 - (i / 4) * (left ? 0.38 : 0.95)));
      }
      s.tube(line, radii, 'bark', left > 2 ? 9 : 5);
      if (left <= 1) for (let i = 0; i < (leafy ? 9 : 2); i++) { const q = line[1 + Math.floor(rng.next() * 4)]; leaf(s, [q[0] + (rng.next() - 0.5) * 0.4, q[1] + (rng.next() - 0.5) * 0.3, q[2] + (rng.next() - 0.5) * 0.4], [rng.next() - 0.5, rng.next() * 0.7 - 0.2, rng.next() - 0.5], leafy ? 0.5 + rng.next() * 0.35 : 0.22, GREENS[Math.floor(rng.next() * 2.99)], rng); }
      if (!left) return;
      for (let i = 0, n = left > 3 ? 4 : 3; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rng.next() * 1.2, wide = 0.55 + rng.next() * 0.5;
        grow(line[i === n - 1 ? 4 : 3], [d[0] * 0.7 + Math.cos(a) * wide, d[1] * 0.6 + 0.12, d[2] * 0.7 + Math.sin(a) * wide], len * (0.58 + rng.next() * 0.16), radii[i === n - 1 ? 4 : 3] * 0.72, left - 1);
      }
    };
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + kind; s.tube([[Math.cos(a) * 0.62, -0.05, Math.sin(a) * 0.62], [Math.cos(a) * 0.25, 0.14, Math.sin(a) * 0.25], [0, 0.6, 0]], [0.03, 0.1, 0.16], 'bark', 6); }
    grow([0, 0, 0], [(rng.next() - 0.5) * 0.3, 1, (rng.next() - 0.5) * 0.3], 2.4, 0.26, 4);
  });
}

/** Spires and hills far beyond the walls. Nobody goes there. */
export function skyline(): THREE.BufferGeometry {
  return made('skyline', (s) => {
    const rng = new Rng(11);
    const spire = (a: number, d: number, w: number, h: number) => {
      const x = Math.cos(a) * d, z = Math.sin(a) * d, b = h * 0.55;
      s.turned(x, z, 8, [[w, -6], [w * 0.92, b, 'ink'], [w * 1.16, b + w * 0.3, 'ink'], [w * 1.16, b + w * 0.7, 'ink'], [w * 0.95, b + w * 0.7, 'ink'], [w * 0.45, b + (h - b) * 0.4, 'ink'], [0, h, 'ink']]);
      for (let i = 0; i < 4; i++) { const t = (i / 4) * Math.PI * 2; s.turned(x + Math.cos(t) * w, z + Math.sin(t) * w, 5, [[w * 0.2, b * 0.8], [w * 0.2, b + w * 0.8, 'ink'], [0, b + w * 2.1, 'ink']]); }
    };
    // The old capital, to the north-east, and lesser towers all round.
    for (let i = 0; i < 17; i++) spire(-0.95 + (i - 8) * 0.052 + rng.next() * 0.02, 132 + rng.next() * 14, 2.4 + rng.next() * 2.6, 26 + 36 * Math.exp(-(((i - 8) / 4) ** 2)) + rng.next() * 9);
    for (let i = 0; i < 26; i++) spire(rng.next() * Math.PI * 2, 135 + rng.next() * 18, 1.6 + rng.next() * 1.8, 17 + rng.next() * 15);
    s.sheet((u, v) => { const a = u * Math.PI * 2; return [Math.cos(a) * 150, -6 + v * (12 + 4 * Math.sin(a * 3) + 3 * Math.sin(a * 7 + 1) + Math.sin(a * 23)), Math.sin(a) * 150]; }, 120, 1, 'ink');
  });
}
