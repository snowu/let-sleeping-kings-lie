import * as THREE from 'three';
import type { ArrowKind } from '../sim/arrows';
import type { Heist } from '../sim/heist';
import { approach, clamp } from '../sim/math';
import { Colour, P3, Solid } from './solid';

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const between = (a: P3, b: P3, t: number): P3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** A smooth line through a few points. */
function bend(points: P3[], n: number): P3[] {
  const c = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  return Array.from({ length: n + 1 }, (_, i) => c.getPoint(i / n).toArray() as P3);
}

/** A gloved finger, with a sewn leather pad from the last joint to a round tip. */
function finger(s: Solid, points: P3[], r: number): void {
  const n = 18, line = bend(points, n), cut = Math.round(n * 0.66);
  // Thicker at the joints, slimmer between them.
  const thick = (i: number) => r * (1.08 - 0.26 * (i / n)) * (1 + 0.05 * Math.cos((i / n) * Math.PI * 6));
  const end = line[n], before = line[n - 1], l = Math.hypot(end[0] - before[0], end[1] - before[1], end[2] - before[2]) || 1, last = thick(n);
  const cap = [0.35, 0.62, 0.82, 0.95, 1], beyond = cap.map((c): P3 => [0, 1, 2].map((k) => end[k] + ((end[k] - before[k]) / l) * c * last) as P3);
  s.tube(line.slice(0, cut + 1), line.slice(0, cut + 1).map((_, i) => thick(i)), 'hide', 12);
  s.tube([...line.slice(cut), ...beyond], [...line.slice(cut).map((_, i) => thick(i + cut) * 1.05), ...cap.map((c) => last * 1.05 * Math.sqrt(Math.max(0.0004, 1 - c * c)))], 'leather', 14, 1, true);
}

/** A shape with an oval cut at each stop: where it is, and half its width and height there. */
function loft(s: Solid, stops: { at: P3; w: number; h: number }[], paint: Colour, turn = 0): void {
  const pick = (v: number) => { const t = clamp(v, 0, 1) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(t)), k = t - i, e = k * k * (3 - 2 * k), a = stops[i], b = stops[i + 1]; return { at: between(a.at, b.at, k), w: mix(a.w, b.w, e), h: mix(a.h, b.h, e) }; };
  s.sheet((u, v) => {
    const p = pick(v), a = u * Math.PI * 2, x = Math.cos(a) * p.w, y = Math.sin(a) * p.h;
    return [p.at[0] + x * Math.cos(turn) - y * Math.sin(turn), p.at[1] + x * Math.sin(turn) + y * Math.cos(turn), p.at[2]];
  }, 18, (stops.length - 1) * 5, paint);
}

/** Wrist to elbow: a glove's cuff, a laced leather bracer, and the sleeve it is tied over. */
function forearm(s: Solid, wrist: P3, elbow: P3): void {
  const at = (t: number) => between(wrist, elbow, t);
  s.tube([at(-0.06), at(0.1), at(0.13)], [0.026, 0.034, 0.031], 'hide', 16);
  s.tube([at(0.1), at(0.25), at(0.5), at(0.52)], [0.031, 0.034, 0.041, 0.036], 'leather', 16);
  for (const t of [0.14, 0.27, 0.4]) s.tube([at(t), at(t + 0.012), at(t + 0.03), at(t + 0.042)], [0.03, 0.037 + t * 0.012, 0.037 + t * 0.012, 0.03], 'hide', 16);
  // The sleeve, in folds.
  const n = 14;
  s.tube(Array.from({ length: n + 1 }, (_, i) => at(0.48 + (i / n) * 0.62)), Array.from({ length: n + 1 }, (_, i) => 0.038 + 0.02 * Math.min(1, i / 5) + 0.0035 * Math.sin(i * 2.3)), 'cloth', 16);
}

/** A left hand round an upright bar at the origin. The far side is -z, and the arm goes to `elbow`. */
function fist(s: Solid, bar: number, elbow: P3): void {
  const r = 0.0112, out = bar + r;
  for (let i = 0; i < 4; i++) {
    const y = 0.033 - i * 0.0218, k = [1, 1.06, 1, 0.86][i];
    finger(s, [[-out - 0.017, y, 0.026], [-out - 0.013, y, -out * 0.35], [-out * 0.55, y - 0.001, -out - 0.007], [out * 0.45, y - 0.002, -out - 0.003], [out + 0.001, y - 0.004, -out * 0.35 + (1 - k) * -0.03], [out * 0.93, y - 0.005, out * 0.3 * k]], r * k);
  }
  // The back of the hand, then the ball of the thumb, and the thumb over the top.
  loft(s, [{ at: [-0.004, -0.012, 0.112], w: 0.024, h: 0.029 }, { at: [-0.012, -0.004, 0.08], w: 0.023, h: 0.038 }, { at: [-out + 0.002, 0, 0.042], w: 0.0195, h: 0.045 }, { at: [-out - 0.013, 0, 0.018], w: 0.0125, h: 0.043 }], 'hide');
  s.tube(bend([[0, -0.008, 0.095], [0.013, 0.008, 0.06], [0.013, 0.022, 0.034]], 8), [0.017, 0.02, 0.021, 0.021, 0.02, 0.018, 0.016, 0.014, 0.008], 'hide', 12);
  finger(s, [[0.012, 0.012, 0.055], [out * 0.95, 0.032, 0.026], [out + 0.004, 0.042, -0.006], [out * 0.6, 0.045, -0.034]], 0.0125);
  // Stitched ridges along the back.
  for (const y of [0.022, 0, -0.022]) s.tube(bend([[-0.034, y * 0.75 - 0.003, 0.08], [-out - 0.02, y, 0.042], [-out - 0.027, y, 0.024]], 6), [0.001, 0.003, 0.0035, 0.0035, 0.0035, 0.003, 0.001], 'leather', 6);
  forearm(s, [-0.003, -0.012, 0.108], elbow);
}

/** A right hand with three fingers hooked on a string at the origin, one above the arrow and two below. */
function hook(s: Solid, elbow: P3): void {
  const r = 0.0108;
  [0.021, -0.017, -0.038].forEach((y, i) => finger(s, [[0.03, y * 0.95, 0.062], [0.031, y, 0.03], [0.021, y, 0.0], [0.005, y, -0.0125], [-0.011, y, -0.005], [-0.014, y, 0.008]], r * [1, 1.04, 0.98][i]));
  finger(s, [[0.03, -0.055, 0.066], [0.032, -0.06, 0.038], [0.018, -0.062, 0.022], [0.006, -0.06, 0.033], [0.008, -0.058, 0.046]], r * 0.86);
  loft(s, [{ at: [0.012, -0.016, 0.158], w: 0.023, h: 0.029 }, { at: [0.016, -0.014, 0.125], w: 0.022, h: 0.038 }, { at: [0.024, -0.013, 0.085], w: 0.019, h: 0.046 }, { at: [0.029, -0.014, 0.058], w: 0.012, h: 0.044 }], 'hide');
  s.tube(bend([[0.006, -0.012, 0.14], [0.002, 0, 0.11], [0.006, 0.01, 0.085]], 6), [0.016, 0.019, 0.02, 0.019, 0.017, 0.014, 0.006], 'hide', 12);
  finger(s, [[0.004, 0.004, 0.1], [-0.002, 0.018, 0.072], [0.004, 0.018, 0.045], [0.012, 0.01, 0.026]], 0.0118);
  for (const y of [0.012, -0.012, -0.036]) s.tube(bend([[0.038, y * 0.8, 0.125], [0.044, y, 0.085], [0.042, y, 0.064]], 6), [0.001, 0.003, 0.0035, 0.0035, 0.0035, 0.003, 0.001], 'leather', 6);
  forearm(s, [0.012, -0.016, 0.155], elbow);
}

const HALF = 0.47;
/** Where a limb runs, `t` from the grip to the tip, for a bow drawn by `d`. It bends towards you, and its tip flicks away. */
function limb(t: number, d: number): { y: number; z: number } {
  const curve = 0.1 + d * 0.11;
  return { y: HALF * (t - (0.05 + d * 0.13) * t ** 3), z: -0.028 * Math.sin(Math.PI * Math.min(1, t * 2.2)) + curve * t * t - 0.055 * (1 - d * 0.55) * clamp((t - 0.76) / 0.24, 0, 1) ** 1.6 };
}
const tip = (d: number) => limb(0.965, d);

function bow(d: number): THREE.BufferGeometry {
  const s = new Solid();
  for (const k of [-1, 1]) {
    // Two layers, dark horn behind pale wood, wide and flat, narrowing to the tip.
    for (const [paint, off] of [['yew', 0.004], ['horn', -0.004]] as [Colour, number][]) s.sheet((u, v) => {
      const t = 0.1 + v * 0.9, p = limb(t, d), a = u * Math.PI * 2, w = mix(0.0165, 0.0065, t ** 1.4), h = mix(0.0068, 0.0036, t);
      return [Math.cos(a) * w, k * p.y, p.z + off * (1 - t * 0.5) + Math.sin(a) * h];
    }, 10, 26, paint);
    // Bindings, and a horn nock where the string sits.
    for (const t of [0.28, 0.31, 0.56, 0.58, 0.82]) { const a = limb(t, d), b = limb(t + 0.012, d); s.tube([[0, k * a.y, a.z], [0, k * a.y, a.z], [0, k * b.y, b.z], [0, k * b.y, b.z]], [0.006, mix(0.0205, 0.0098, t), mix(0.0205, 0.0098, t), 0.006], 'brass', 14, 0.85); }
    const a = tip(d), b = limb(1, d);
    s.tube([[0, k * a.y, a.z], [0, k * b.y, b.z], [0, k * (b.y + 0.012), b.z - 0.012]], [0.0085, 0.0075, 0.001], 'bone', 8);
  }
  // The grip: wood swelling into a leather wrap.
  loftUp(s, [[-0.115, 0.013, 0.012, -0.012], [-0.07, 0.0165, 0.019, -0.012], [-0.045, 0.0145, 0.0165, 0], [0.04, 0.0145, 0.0165, 0], [0.065, 0.0165, 0.02, -0.01], [0.115, 0.013, 0.012, -0.012]], 'yew');
  for (let i = 0; i < 9; i++) { const y = -0.042 + i * 0.0098; s.tube([[0, y, 0], [0, y + 0.001, 0], [0, y + 0.008, 0], [0, y + 0.009, 0]], [0.013, 0.0168, 0.0168, 0.013], 'leather', 12, 1.12); }
  return s.build();
}
/** Ovals stacked up the y axis: height, half width, half depth, and how far back. */
function loftUp(s: Solid, rings: [number, number, number, number][], paint: Colour): void {
  s.sheet((u, v) => {
    const t = clamp(v, 0, 1) * (rings.length - 1), i = Math.min(rings.length - 2, Math.floor(t)), k = t - i, a = rings[i], b = rings[i + 1], w = u * Math.PI * 2;
    return [Math.cos(w) * mix(a[1], b[1], k), mix(a[0], b[0], k), mix(a[3], b[3], k) + Math.sin(w) * mix(a[2], b[2], k)];
  }, 14, 20, paint);
}

export const SHAFT = 0.74;
/** One head for each kind, told apart by shape first. Each has its tip at the origin and points along +z. */
const HEADS: Record<ArrowKind, (s: Solid) => void> = {
  // A glass drop of water in a brass collar.
  water: (s) => { s.tube([[0, 0, -0.082], [0, 0, -0.074], [0, 0, -0.056], [0, 0, -0.036], [0, 0, -0.016], [0, 0, 0]], [0.006, 0.013, 0.0205, 0.018, 0.008, 0.0005], 'aqua', 14); s.tube([[0, 0, -0.1], [0, 0, -0.096], [0, 0, -0.076], [0, 0, -0.072]], [0.006, 0.01, 0.0125, 0.008], 'brass', 12); },
  // A soft clod of moss, bound with cord.
  moss: (s) => {
    for (let i = 0; i < 26; i++) { const a = i * 2.4, v = (i + 0.5) / 26, y = 1 - 2 * v, c = Math.sqrt(1 - y * y), at: P3 = [Math.cos(a) * c * 0.017, Math.sin(a) * c * 0.017, -0.036 + y * 0.028]; s.tube([[at[0] * 0.3, at[1] * 0.3, at[2]], at, [at[0] * 1.5, at[1] * 1.5, at[2] + y * 0.006]], [0.012, 0.0095, 0.001], i % 3 ? 'mossy' : 'leaf', 6); }
    s.tube([[0, 0, -0.082], [0, 0, -0.078], [0, 0, -0.066], [0, 0, -0.062]], [0.006, 0.0105, 0.0105, 0.006], 'bone', 10);
  },
  // A brass whistle: a hollow bulb with dark slots.
  noise: (s) => {
    s.tube([[0, 0, -0.094], [0, 0, -0.084], [0, 0, -0.066], [0, 0, -0.046], [0, 0, -0.028], [0, 0, -0.018], [0, 0, 0]], [0.006, 0.012, 0.019, 0.0195, 0.014, 0.007, 0.0005], 'brass', 16);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.5, c = Math.cos(a), d = Math.sin(a); s.tube([[c * 0.013, d * 0.013, -0.074], [c * 0.0175, d * 0.0175, -0.056], [c * 0.0135, d * 0.0135, -0.034]], [0.001, 0.0055, 0.001], 'ink', 8); }
  },
  // Pitch-soaked cloth in an iron cage.
  fire: (s) => {
    for (let i = 0; i < 6; i++) s.tube([[0, 0, -0.088 + i * 0.011], [0, 0, -0.085 + i * 0.011], [0, 0, -0.078 + i * 0.011]], [0.009, 0.0145 + Math.sin(i * 0.6) * 0.0025, 0.009], i % 2 ? 'cloth' : 'ember', 10);
    s.tube([[0, 0, -0.026], [0, 0, -0.02], [0, 0, 0]], [0.004, 0.009, 0.0005], 'steel', 4);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a); s.tube([[c * 0.007, d * 0.007, -0.096], [c * 0.0195, d * 0.0195, -0.055], [c * 0.006, d * 0.006, -0.02]], [0.0022, 0.0022, 0.0022], 'iron', 5); }
  },
  // A long needle through a phial of violet smoke.
  sleep: (s) => { s.tube([[0, 0, -0.1], [0, 0, -0.03], [0, 0, 0]], [0.004, 0.0038, 0.0003], 'steel', 8); s.tube([[0, 0, -0.092], [0, 0, -0.082], [0, 0, -0.058], [0, 0, -0.048]], [0.005, 0.0145, 0.0145, 0.004], 'violet', 6); s.tube([[0, 0, -0.1], [0, 0, -0.098], [0, 0, -0.09]], [0.006, 0.0115, 0.0115], 'brass', 10); },
};

export function arrowParts(s: Solid, kind: ArrowKind): void {
  HEADS[kind](s);
  s.tube([[0, 0, -0.08], [0, 0, -SHAFT + 0.01]], [0.0042, 0.0042], 'yew', 8);
  s.tube([[0, 0, -SHAFT + 0.012], [0, 0, -SHAFT]], [0.0048, 0.0055], 'bone', 8);
  for (const z of [0.19, 0.045]) s.tube([[0, 0, -SHAFT + z], [0, 0, -SHAFT + z - 0.012]], [0.005, 0.005], 'leather', 8);
  // Three feathers, cut high at the back; the odd one stands away from the bow.
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI, c = Math.cos(a), d = Math.sin(a);
    s.sheet((u, v) => { const h = 0.004 + v * 0.017 * Math.min(1, (1 - u) * 1.15) ** 0.6 * Math.min(1, u * 9 + 0.35), z = -SHAFT + 0.04 + u * 0.14 - v * 0.012 + 0.0015 * Math.sin(u * 60) * v; return [c * h, d * h, z]; }, 12, 2, i ? 'bone' : 'feather');
  }
}

const cache = new Map<string, THREE.BufferGeometry>();
function kept(name: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = cache.get(name);
  if (!g) { cache.set(name, (g = make())); g.userData.kept = true; }
  return g;
}
const solid = (make: (s: Solid) => void) => () => { const s = new Solid(); make(s); return s.build(); };
export const arrowModel = (kind: ArrowKind) => kept(`arrow ${kind}`, solid((s) => arrowParts(s, kind)));

const BENDS = 14;
/** Which way the bow leans, so that you see past it. */
const CANT = -0.62;

/** Your hands, and what is in them. They hang from the camera and read the light you stand in. */
export class Arms {
  readonly root = new THREE.Group();
  /** Where flames sit on them, for the renderer to draw: the torch's, and a fire arrow's. */
  readonly torchTip = new THREE.Object3D();
  readonly arrowTip = new THREE.Object3D();
  torchUp = 0;
  private readonly archer = new THREE.Group();
  private readonly bow: THREE.Mesh;
  private readonly draw: THREE.Mesh;
  private readonly arrow: THREE.Mesh;
  private readonly strings: THREE.Mesh[];
  private readonly torch: THREE.Group;
  private raised = 0; private pull = 0; private after = 0; private twang = 0; private kind: ArrowKind = 'water';
  private readonly a = new THREE.Vector3(); private readonly b = new THREE.Vector3();

  constructor(private readonly mat: THREE.ShaderMaterial, private readonly torchMat: THREE.ShaderMaterial) {
    const add = (to: THREE.Object3D, g: THREE.BufferGeometry, m = mat) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; to.add(o); return o; };
    this.bow = add(this.archer, kept('bow 0', () => bow(0)));
    // The arm is set for the bow's lean, so that it comes from below however the bow is held.
    add(this.archer, kept('bow hand', solid((s) => fist(s, 0.0165, [0.03, -0.26, 0.3]))));
    this.arrow = add(this.archer, arrowModel('water'));
    this.arrow.rotation.y = Math.PI;
    this.arrow.add(this.arrowTip);
    this.arrowTip.position.z = -0.05;
    this.draw = add(this.archer, kept('draw hand', solid((s) => hook(s, [0.2, -0.06, 0.4]))));
    const cord = kept('cord', solid((s) => s.tube([[0, 0, 0], [0, 0, 1]], [0.0017, 0.0017], 'bone', 6)));
    this.strings = [add(this.archer, cord), add(this.archer, cord)];
    this.torch = new THREE.Group();
    add(this.torch, kept('torch', solid((s) => {
      s.tube([[0, -0.15, 0], [0, 0.05, 0], [0, 0.17, 0]], [0.0125, 0.0145, 0.0165], 'yew', 14);
      for (let i = 0; i < 7; i++) s.tube([[0, -0.052 + i * 0.0155, 0], [0, -0.05 + i * 0.0155, 0], [0, -0.0385 + i * 0.0155, 0], [0, -0.0365 + i * 0.0155, 0]], [0.013, 0.0158, 0.0158, 0.013], 'leather', 14);
      for (let i = 0; i < 5; i++) { const y = 0.153 + i * 0.0135, r = 0.0235 + Math.sin((i + 0.6) * 0.62) * 0.007; s.tube([0, 1, 2, 3, 4, 5, 6].map((k): P3 => [0.0015 * Math.sin(i * 2), y + k * 0.0028, 0]), [0, 1, 2, 3, 4, 5, 6].map((k) => r - 0.0075 * ((k - 3) / 3) ** 2), i % 2 ? 'horn' : 'cloth', 16, 1, true); }
      s.tube([[0, 0.142, 0], [0, 0.143, 0], [0, 0.153, 0], [0, 0.154, 0]], [0.016, 0.0225, 0.0225, 0.016], 'brass', 16);
      for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4, c = Math.cos(a), d = Math.sin(a); s.tube([[c * 0.021, 0.146, d * 0.021], [c * 0.033, 0.185, d * 0.033], [c * 0.029, 0.226, d * 0.029]], [0.0028, 0.0026, 0.0012], 'iron', 6); }
    })), torchMat);
    // The same hand as the bow's, seen in a mirror.
    add(this.torch, kept('torch hand', solid((s) => fist(s, 0.0155, [-0.07, -0.2, 0.33]))), torchMat).scale.x = -1;
    this.torch.add(this.torchTip);
    this.torchTip.position.y = 0.2;
    this.root.add(this.archer, this.torch);
  }

  pose(h: Heist, dt: number, sway: number, dip: number): void {
    const p = h.player, held = p.drawn > 0;
    if (held) { this.after = 0.32; this.kind = p.arrow; } else this.after = Math.max(0, this.after - dt);
    if (this.pull > 0.15 && !held && this.twang === 0) this.twang = 1;
    if (held) this.twang = 0;
    this.twang = this.twang > 0 ? Math.max(0.0001, this.twang * Math.exp(-dt * 11)) : 0;
    this.raised = approach(this.raised, held || this.after > 0 ? 1 : 0, dt * (held ? 7 : 4));
    // The string jumps home the moment you let go.
    this.pull = held ? p.drawn : approach(this.pull, 0, dt * 22);
    this.mat.uniforms.uFixed.value = h.gem();
    const up = this.raised * this.raised * (3 - 2 * this.raised), d = this.pull * (2 - this.pull);
    this.archer.visible = this.raised > 0;
    if (this.archer.visible) {
      const bent = Math.round(d * BENDS);
      this.bow.geometry = kept(`bow ${bent}`, () => bow(bent / BENDS));
      // At full draw your arm tires a little: slow, not a shake.
      const tired = p.drawn >= 1 ? Math.sin(performance.now() / 420) * 0.0016 : 0;
      this.archer.position.set(0.035 - sway * 0.6, -0.125 - dip * 0.6 - (1 - up) * 0.42 + tired, -0.63 + (1 - up) * 0.12);
      this.archer.rotation.set(0.1 - (1 - up) * 0.5, 0.06 + tired, CANT - (1 - up) * 0.35);
      const end = tip(bent / BENDS), nock = mix(0.075, 0.335, d) + this.twang * 0.02 * Math.sin(performance.now() / 14) * (held ? 0 : 1), y = 0.026;
      this.strings.forEach((m, i) => {
        this.a.set(0, (i ? 1 : -1) * end.y, end.z + 0.004); this.b.set(0, y, nock);
        m.position.copy(this.a);
        m.quaternion.setFromUnitVectors(FORWARD, this.b.clone().sub(this.a).normalize());
        m.scale.set(1, 1, this.a.distanceTo(this.b));
      });
      this.arrow.visible = held;
      this.arrow.geometry = arrowModel(this.kind);
      // It rests on the knuckle, its nock on the string.
      this.arrow.position.set(0.0215, 0.052, nock - SHAFT);
      this.arrow.rotation.set(0.03, Math.PI + 0.033, 0);
      this.draw.position.set(0, y, held ? nock : nock + 0.05 * (1 - this.after / 0.32));
      this.draw.visible = held || this.after > 0.05;
    }
    this.torchUp = approach(this.torchUp, p.torch ? 1 : 0, dt * 5);
    const t = this.torchUp * this.torchUp * (3 - 2 * this.torchUp);
    this.torch.visible = t > 0;
    this.torchMat.uniforms.uFixed.value = 0.8;
    this.torch.position.set(0.27 - sway * 0.6, -0.2 - dip * 0.6 - (1 - t) * 0.45, -0.56);
    this.torch.rotation.set(-0.12 + (1 - t) * 0.5, 0.1, -0.1);
  }

  get aflame(): boolean { return this.archer.visible && this.arrow.visible && this.kind === 'fire'; }
}
const FORWARD = new THREE.Vector3(0, 0, 1);
