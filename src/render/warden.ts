import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CONFIG } from '../sim/config';
import type { Guard } from '../sim/guard';
import { clamp, lerp, wrap } from '../sim/math';
import { P3, Solid } from './solid';

/** Bones, in metres. */
const THIGH = 0.47, SHIN = 0.45, HIP = 0.94, UPPER = 0.3, FORE = 0.28;

const once = new Map<string, THREE.BufferGeometry>();
function made(name: string, make: (s: Solid) => void): THREE.BufferGeometry {
  let g = once.get(name);
  if (!g) { const s = new Solid(); make(s); once.set(name, (g = s.build())); g.userData.kept = true; }
  return g;
}
const smooth = (t: number): number => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };
/** Moves towards a value quickly at first, then gently. */
const ease = (v: number, to: number, rate: number, dt: number): number => to + (v - to) * Math.exp(-rate * dt);

/** Cloth: hangs as it was made, and swings from the top. Points far down it move most. */
class Cloth {
  readonly mesh: THREE.Mesh;
  private readonly rest: Float32Array;
  private readonly low: Float32Array;
  constructor(name: string, make: (s: Solid) => void, top: number, bottom: number, mat: THREE.Material) {
    // Welded, so that each point of the cloth is moved once.
    const welded = once.get(`${name}~`) ?? mergeVertices(made(name, make));
    once.set(`${name}~`, welded);
    const g = welded.clone();
    g.userData = {};
    this.mesh = new THREE.Mesh(g, mat);
    g.computeBoundingSphere();
    g.boundingSphere!.radius += 0.6;
    this.rest = (g.getAttribute('position').array as Float32Array).slice();
    this.low = new Float32Array(this.rest.length / 3).map((_, i) => clamp((top - this.rest[i * 3 + 1]) / (top - bottom), 0, 1) ** 1.6);
  }
  /** `push` says how far a point of the hem moves: across, up and back. */
  swing(push: (x: number, z: number, out: P3) => void): void {
    const at = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute, to = at.array as Float32Array, out: P3 = [0, 0, 0];
    for (let i = 0; i < this.low.length; i++) {
      const k = i * 3, l = this.low[i];
      push(this.rest[k], this.rest[k + 2], out);
      for (let j = 0; j < 3; j++) to[k + j] = this.rest[k + j] + out[j] * l;
    }
    at.needsUpdate = true;
  }
}

/**
 * A guard who has stood watch for longer than anyone alive. Tall and spare, in black
 * mail under a long coat, with a crown of iron rays that stands highest at the back,
 * so that you can tell from any side which way they face. Nothing is under the hood
 * but two eyes. Faces -z.
 */
export class Warden {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly chest = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly thighs: THREE.Group[] = [];
  private readonly shins: THREE.Group[] = [];
  private readonly feet: THREE.Group[] = [];
  /** Left, then right. */
  private readonly arms: THREE.Group[] = [];
  private readonly fores: THREE.Group[] = [];
  private readonly halberd = new THREE.Group();
  private readonly cape: Cloth;
  private readonly coat: Cloth;
  /** Where the lantern hangs, for the renderer. */
  readonly hand = new THREE.Object3D();
  private aim = 0; private armed = 0; private chase = 0; private wonder = 0; private start = 0; private pace = 0; private fall = 0;
  private drag = 0; private twist = 0; private yaw: number; private state: string;

  constructor(readonly guard: Guard, mat: THREE.Material) {
    this.state = guard.state;
    this.yaw = guard.yaw;
    const put = (name: string, make: (s: Solid) => void, into: THREE.Object3D) => into.add(new THREE.Mesh(made(name, make), mat));
    const joint = (into: THREE.Object3D, x: number, y: number, z: number) => { const g = new THREE.Group(); g.position.set(x, y, z); into.add(g); return g; };
    for (const k of [-1, 1]) {
      const thigh = joint(this.body, k * 0.1, HIP, 0), shin = joint(thigh, 0, -THIGH, 0), foot = joint(shin, 0, -SHIN, 0);
      put('thigh', thighs, thigh); put('shin', shins, shin); put('foot', feet, foot);
      this.thighs.push(thigh); this.shins.push(shin); this.feet.push(foot);
    }
    this.chest.position.set(0, 0.98, 0);
    this.body.add(this.chest);
    put('chest', chest, this.chest);
    this.head.position.set(0, 0.62, -0.03);
    this.chest.add(this.head);
    put('head', head, this.head);
    for (const k of [-1, 1]) {
      const arm = joint(this.chest, k * 0.235, 0.46, 0), fore = joint(arm, k * 0.02, -UPPER, 0);
      put(`arm${k}`, (s) => upperArm(s, k), arm); put('fore', foreArm, fore);
      this.arms.push(arm); this.fores.push(fore);
    }
    this.halberd.position.set(0, -FORE - 0.05, -0.01);
    this.fores[1].add(this.halberd);
    put('halberd', halberd, this.halberd);
    this.hand.position.set(0, -FORE - 0.06, 0);
    this.fores[0].add(this.hand);
    this.cape = new Cloth('cape', cape, 0.5, -0.86, mat);
    this.coat = new Cloth('coat', coat, 0.02, -0.72, mat);
    this.chest.add(this.cape.mesh);
    this.body.add(this.coat.mesh);
    this.coat.mesh.position.y = 0.98;
    this.body.add(this.chest);
    this.root.add(this.body);
  }

  dispose(): void { this.cape.mesh.geometry.dispose(); this.coat.mesh.geometry.dispose(); }

  /** `near`: close enough for the cloth to be worth moving. */
  pose(alpha: number, dt: number, now: number, near = true): void {
    const g = this.guard, down = g.state === 'down', yaw = g.pyaw + wrap(g.yaw - g.pyaw) * alpha, seed = g.name.length * 2.3;
    this.root.position.set(lerp(g.px, g.x, alpha), lerp(g.py, g.y, alpha), lerp(g.pz, g.z, alpha));
    this.root.rotation.y = yaw;
    if (this.state !== g.state) {
      if (g.state !== 'patrol' && g.state !== 'down') this.start = 1;
      // Sleep and death fall different ways, and each heist starts standing.
      this.state = g.state;
    }
    const hunting = g.state === 'chase';
    this.armed = ease(this.armed, hunting || g.state === 'search' ? 1 : 0, 6, dt);
    this.chase = ease(this.chase, hunting ? 1 : 0, 6, dt);
    this.wonder = ease(this.wonder, g.state === 'suspicious' ? 1 : 0, 5, dt);
    this.start = ease(this.start, 0, 5, dt);
    this.pace = ease(this.pace, clamp(g.speed / 1.5, 0, 3), 8, dt);
    this.drag = ease(this.drag, down ? 0 : g.speed, 3, dt);
    this.twist = ease(this.twist, dt > 0 ? clamp(wrap(yaw - this.yaw) / dt, -4, 4) : 0, 4, dt);
    this.yaw = yaw;
    this.fall = down ? Math.min(1, this.fall + dt / 0.55) : Math.max(0, this.fall - dt / 0.8);

    // One leg's journey takes two footfalls. The foot on the ground stays where it was put.
    const gait = lerp(g.pgait, g.gait, alpha), going = Math.min(1, this.pace * 1.4), breath = Math.sin(now * 1.3 + seed);
    const reach = lerp(CONFIG.guard.stride, CONFIG.guard.strideRun * 0.82, this.chase) / 2, sway = Math.sin(gait * Math.PI);
    const lift = lerp(0.09, 0.26, this.chase), crouch = 0.035 + 0.05 * this.armed + 0.03 * this.chase;
    const hips = HIP - (crouch + 0.028 * going * Math.cos(gait * Math.PI * 2)) * (1 - this.fall);
    const fallen = smooth(this.fall) ** 1.5, buckle = Math.sin(Math.min(1, this.fall * 1.15) * Math.PI) * 0.9;
    for (let i = 0; i < 2; i++) {
      const t = (((gait + i) % 2) + 2) % 2, planted = t < 1, s = planted ? t : t - 1;
      const z = (planted ? lerp(-reach, reach, s) : lerp(reach, -reach, smooth(s))) * going + (i ? 0.05 : -0.04) * (1 - going);
      const y = (planted ? 0 : Math.sin(s * Math.PI) * lift * (1 - 0.35 * s)) * going + 0.07;
      const [hip, knee] = legTo(z + 0.0, y - hips);
      const k = 1 - Math.min(1, this.fall * 3);
      this.thighs[i].rotation.x = hip * k + buckle * 0.7;
      this.thighs[i].position.y = hips;
      this.shins[i].rotation.x = knee * k - buckle * 1.5 - fallen * 0.12 * (i + 1);
      // Heel down first, toe off last.
      const roll = planted ? lerp(0.3, 0, Math.min(1, s * 5)) - smooth((s - 0.65) / 0.35) * 0.55 : lerp(-0.55, 0.3, smooth(s));
      this.feet[i].rotation.x = -(hip + knee) * k + roll * going * k - fallen * 0.8;
    }
    const lean = 0.03 + 0.1 * this.armed + 0.16 * this.chase;
    this.chest.position.set(sway * 0.018 * going, hips + 0.04, 0);
    this.coat.mesh.position.y = hips + 0.04;
    this.chest.rotation.set(-lean + this.start * 0.16 + breath * 0.008, sway * 0.09 * going, -sway * 0.02 * going);
    // The head keeps level, and turns where they are truly looking.
    this.head.rotation.set(lean * 0.8 - this.wonder * 0.1 + fallen * 0.3, lerp(g.phead, g.head, alpha) * (1 - this.fall) - sway * 0.09 * going, this.wonder * 0.2 + fallen * 0.35);

    // The blow is drawn back, then brought down.
    const blow = g.swing > 0 ? 1 - g.swing / CONFIG.guard.swingTime : 0, wind = smooth(blow / 0.55) * (1 - smooth((blow - 0.55) / 0.45)), cut = smooth((blow - 0.5) / 0.5);
    const up = lerp(0.02 + breath * 0.012, 0.42, this.armed) + wind * 1.7 + cut * 0.7, bend = lerp(0.78 + sway * 0.03 * going, 1.05, this.armed) - cut * 0.6 + wind * 0.3;
    this.arms[1].rotation.set(up, 0, 0.06 + 0.1 * this.armed);
    this.fores[1].rotation.x = bend;
    // Carried upright on their rounds, levelled when they hunt.
    const tilt = lerp(-0.05 + sway * 0.025 * going, -0.85 - 0.25 * this.chase, this.armed) + wind * 1.5 - cut * 0.7;
    this.halberd.rotation.x = tilt - up - bend + lean + fallen * 0.3;
    const swing = -sway * lerp(0.32, 0.75, this.chase) * going;
    // A knife drawn back over the shoulder, then flung.
    this.aim = ease(this.aim, g.aim > 0 ? 1 : 0, g.aim > 0 ? 7 : 16, dt);
    if (g.lantern >= 0) { this.arms[0].rotation.set(0.35 + swing * 0.12 + 0.2 * this.armed, 0, -0.16); this.fores[0].rotation.x = 0.95; }
    else { this.arms[0].rotation.set(swing + 0.25 * this.armed, 0, -0.09 - 0.12 * this.armed); this.fores[0].rotation.x = 0.28 + 0.5 * this.armed + Math.max(0, swing) * 0.5; }
    if (this.aim > 0.01) { this.arms[0].rotation.x += this.aim * 2.5; this.arms[0].rotation.z -= this.aim * 0.35; this.fores[0].rotation.x += this.aim * 0.9; }
    if (this.fall > 0) for (const [i, a] of this.arms.entries()) a.rotation.z += (i ? 1 : -1) * fallen * 0.7;

    // They crumple, then lie: on their face for good, on their back if they only sleep.
    const back = g.asleep > 0 ? 1 : -1;
    this.body.rotation.set(fallen * back * Math.PI * 0.5, 0, 0);
    this.body.position.set(0, fallen * (back > 0 ? 0.2 : 0.17) - buckle * 0.22, fallen * back * -0.9);
    this.cape.mesh.visible = true;
    if (!near && this.fall === 0) return;
    const { drag, twist } = this, stand = 1 - fallen;
    this.cape.swing((x, z, out) => {
      const wave = Math.sin(now * 1.7 + x * 7 + seed) * 0.018 + Math.sin(gait * Math.PI + x * 5) * 0.03 * going;
      out[0] = (-twist * 0.07 + wave * 0.4) * stand;
      out[1] = drag * 0.035 * stand;
      out[2] = (drag * 0.1 + wave) * stand - fallen * 0.18 * Math.sign(z + 0.1);
    });
    this.coat.swing((x, z, out) => {
      // The knee pushes the skirt out as it comes forward.
      const i = x > 0 ? 1 : 0, t = (((gait + i) % 2) + 2) % 2, ahead = (t < 1 ? 1 - 2 * t : -1 + 2 * smooth(t - 1)) * going, front = clamp(-z * 6, -1, 1);
      out[0] = -twist * 0.05 * stand;
      out[1] = 0;
      out[2] = (front > 0 ? -Math.max(0, ahead) * 0.17 * front : drag * 0.05 + Math.max(0, -ahead) * 0.12 * -front) * stand;
    });
  }
}

/** Hip and knee angles that put the ankle `z` behind and `y` above the hip. Knees bend forward. */
function legTo(z: number, y: number): [number, number] {
  const d = clamp(Math.hypot(z, y), 0.3, THIGH + SHIN - 0.004), to = Math.atan2(-z, -y);
  const a = Math.acos(clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d), -1, 1));
  const b = Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN), -1, 1));
  return [to + a, b - Math.PI];
}

function thighs(s: Solid): void {
  s.tube([[0, 0.05, 0], [0, -0.15, -0.005], [0, -0.36, 0], [0, -0.49, 0]], [0.098, 0.094, 0.072, 0.06], 'ink', 12);
  s.tube([[0, -0.1, -0.02], [0, -0.24, -0.028], [0, -0.37, -0.022]], [0.09, 0.09, 0.07], 'iron', 12, 0.95);
}
function shins(s: Solid): void {
  // The knee, a greave with a ridge down it, and the calf behind.
  s.tube([[0, 0.055, -0.03], [0, 0.01, -0.052], [0, -0.05, -0.032]], [0.035, 0.066, 0.04], 'steel', 12);
  s.tube([[0, 0.02, 0.005], [0, -0.13, 0.018], [0, -0.32, 0.008], [0, -0.44, 0]], [0.058, 0.066, 0.046, 0.044], 'ink', 12);
  s.tube([[0, -0.05, -0.012], [0, -0.15, -0.012], [0, -0.33, -0.01], [0, -0.41, -0.012]], [0.062, 0.066, 0.05, 0.054], 'iron', 12);
  s.tube([[0, -0.05, -0.07], [0, -0.2, -0.078], [0, -0.39, -0.062]], [0.006, 0.01, 0.006], 'steel', 6);
}
function feet(s: Solid): void {
  // A long pointed boot of three plates.
  s.tube([[0, 0.05, 0.01], [0, -0.01, 0.015], [0, -0.05, 0.03]], [0.05, 0.05, 0.046], 'ink', 12);
  s.tube([[0, -0.038, 0.075], [0, -0.03, 0], [0, -0.042, -0.09], [0, -0.055, -0.17], [0, -0.062, -0.235]], [0.02, 0.05, 0.048, 0.033, 0.004], 'iron', 12);
  s.tube([[0, -0.012, -0.03], [0, -0.022, -0.085]], [0.046, 0.045], 'steel', 12);
}

function chest(s: Solid): void {
  // Mail from the hips to the neck, and a waisted breastplate with a keel.
  s.tube([[0, -0.07, 0.005], [0, 0.06, 0], [0, 0.22, -0.005], [0, 0.4, 0], [0, 0.5, 0.005], [0, 0.57, 0], [0, 0.66, -0.01]], [0.155, 0.135, 0.168, 0.19, 0.165, 0.09, 0.066], 'ink', 18, 0.78);
  s.sheet((u, v) => {
    const a = Math.PI * (0.06 + 0.88 * u), r = [0.142, 0.158, 0.19, 0.2, 0.182, 0.13], k = v * 5, i = Math.min(4, Math.floor(k)), w = lerp(r[i], r[i + 1], smooth(k - i));
    const keel = 0.03 * Math.exp(-(((u - 0.5) * 9) ** 2)) * Math.sin(Math.PI * (0.15 + v * 0.8));
    return [Math.cos(a) * w * 1.02, 0.06 + v * 0.46 - 0.05 * Math.cos((u - 0.5) * Math.PI) * (1 - v) * 1.1, -Math.sin(a) * (w * 0.84 + keel) - 0.004];
  }, 24, 9, 'iron');
  // A belt, its buckle, and the edge of the collar.
  s.tube([[0, 0.012, 0], [0, 0.05, 0]], [0.152, 0.15], 'wood', 18, 0.8);
  s.box(-0.026, 0.008, -0.137, 0.026, 0.055, -0.12, 'steel');
  s.tube([[0, 0.53, 0], [0, 0.58, -0.006], [0, 0.615, -0.014]], [0.128, 0.092, 0.1], 'iron', 18, 0.9);
  // The mantle over the shoulders, slashed along its edge.
  s.sheet((u, v) => { const a = Math.PI * 2 * u + Math.PI / 2, side = Math.abs(Math.cos(a)), r = 0.09 + v * (0.1 + 0.1 * side); return [Math.cos(a) * r, 0.585 - v * v * 0.13 - v * 0.015 - (v > 0.85 ? 0.035 * Math.abs(Math.sin(u * 44)) : 0), Math.sin(a) * r * 0.86 + 0.012]; }, 44, 5, 'wine');
}

function upperArm(s: Solid, k: number): void {
  s.tube([[0, 0.02, 0], [k * 0.012, -0.14, 0.004], [k * 0.02, -UPPER, 0]], [0.066, 0.056, 0.047], 'ink', 12);
  // Three plates, each tucked under the one above.
  for (let i = 0; i < 3; i++) {
    const y = 0.052 - i * 0.055, r = 0.098 - i * 0.01;
    s.sheet((u, v) => { const a = Math.PI * 2 * u, w = r * Math.sin(Math.PI * (0.12 + 0.42 * v)); return [k * (0.012 + i * 0.004) + Math.cos(a) * w, y - v * 0.085 + (i ? 0 : 0.012 * (1 - v)), Math.sin(a) * w * 0.95]; }, 18, 5, (_, v) => (v > 0.8 ? 'steel' : 'iron'));
  }
}
function foreArm(s: Solid): void {
  s.tube([[0, 0.035, 0.012], [0, 0, 0.024], [0, -0.04, 0.012]], [0.03, 0.054, 0.036], 'steel', 10);
  s.tube([[0, 0.01, 0], [0, -0.14, 0], [0, -FORE, 0]], [0.047, 0.043, 0.034], 'ink', 12);
  s.tube([[0, -0.075, 0], [0, -0.14, 0], [0, -0.245, 0], [0, -0.262, 0]], [0.053, 0.05, 0.043, 0.052], 'iron', 12);
  // A gauntlet, closed round whatever it holds.
  s.tube([[0, -FORE + 0.005, 0], [0, -FORE - 0.04, 0.006], [0, -FORE - 0.085, 0.004]], [0.034, 0.042, 0.03], 'iron', 10, 0.8);
  for (let i = 0; i < 4; i++) {
    const y = -FORE - 0.022 - i * 0.021;
    s.tube([[0.028, y, 0.02], [0.036, y, -0.016], [0.012, y, -0.04], [-0.016, y, -0.034]], [0.0115, 0.0125, 0.012, 0.009], 'steel', 6);
  }
}

function halberd(s: Solid): void {
  s.tube([[0, -0.96, 0], [0, 1.16, 0]], [0.0165, 0.0155], 'wood', 8);
  s.tube([[0, -1, 0], [0, -0.93, 0]], [0.004, 0.02], 'iron', 8);
  s.tube([[0, 0.8, 0], [0, 0.86, 0], [0, 1.13, 0], [0, 1.17, 0]], [0.018, 0.024, 0.022, 0.015], 'iron', 8);
  // A long spike with a waist.
  s.tube([[0, 1.14, 0], [0, 1.19, 0], [0, 1.26, 0], [0, 1.58, 0]], [0.014, 0.012, 0.021, 0.0005], 'steel', 4);
  // The axe: narrow where it meets the shaft, flaring to a curved edge, the lower horn longer.
  for (const side of [-1, 1]) s.sheet((u, v) => {
    const t = u * 2 - 1, inner = 1.0 + t * 0.055, edge = 0.985 + t * (t < 0 ? 0.185 : 0.14), bow = 0.175 - 0.055 * t * t;
    const w = Math.pow(v, 0.8), y = lerp(inner, edge, v * v * 0.7 + v * 0.3);
    return [side * 0.011 * (1 - v) * (1 - 0.4 * t * t), y, -0.012 - bow * w];
  }, 14, 6, (_, v) => (v > 0.82 ? 'steel' : 'iron'));
  // A beak behind.
  s.tube([[0, 1.02, 0.015], [0, 1.025, 0.07], [0, 0.975, 0.16]], [0.024, 0.015, 0.001], 'iron', 6, 0.5);
}

/** From the shoulders to the calves, in deep folds, torn at the hem. */
function cape(s: Solid): void {
  s.sheet((u, v) => {
    const a = Math.PI * (-0.03 + 1.06 * u), open = 0.185 + 0.05 * Math.sqrt(v) + v * 0.1, fold = Math.sin(u * 31 + Math.sin(u * 9)) * (0.007 + 0.024 * v), torn = 0.1 * Math.abs(Math.sin(u * 17 + 0.6)) ** 0.7 + 0.05 * Math.abs(Math.sin(u * 53));
    return [Math.cos(a) * (open + 0.035 + fold), 0.54 - v * (1.42 - torn), 0.012 + Math.sin(a) * (open * 0.8 + fold) + 0.03 * Math.sin(Math.PI * Math.min(1, v * 2.4)) * Math.sin(a)];
  }, 60, 9, 'wine');
}
/** A long coat, split in front so that the legs show as they walk. */
function coat(s: Solid): void {
  s.sheet((u, v) => {
    const a = Math.PI * 2 * (0.035 + 0.93 * u) - Math.PI / 2, r = 0.148 + 0.1 * Math.pow(v, 0.8), fold = Math.sin(u * 52) * 0.011 * v;
    return [Math.cos(a) * (r + fold), 0.02 - v * (0.7 + 0.03 * Math.sin(u * 29)), Math.sin(a) * (r * 0.84 + fold)];
  }, 40, 6, 'navy');
  // Plates over the hips.
  for (const k of [-1, 1]) for (let i = 0; i < 2; i++) s.sheet((u, v) => {
    const a = (u - 0.5) * 1.5 + (k > 0 ? 0 : Math.PI) + k * 0.35 * -1, r = 0.163 + v * 0.035 + (1 - i) * 0.006;
    return [Math.cos(a) * r, 0.005 - i * 0.085 - v * (0.1 + 0.02 * Math.cos((u - 0.5) * Math.PI)), Math.sin(a) * r * 0.88];
  }, 10, 3, (_, v) => (v > 0.66 ? 'steel' : 'iron'));
}

function head(s: Solid): void {
  // The dark inside comes first; the hood is drawn round it, open in front.
  s.tube([[0, -0.03, 0.012], [0, 0.05, 0.012], [0, 0.15, 0.012], [0, 0.23, 0.02], [0, 0.265, 0.03]], [0.07, 0.092, 0.104, 0.082, 0.02], 'void', 18);
  const hood = (grow: number) => (u: number, v: number): P3 => {
    const y = 0.315 - v * 0.4, round = v < 0.42 ? Math.sqrt(1 - (1 - v / 0.42) ** 2) : 1, r = (0.126 + Math.max(0, v - 0.5) * 0.11) * round + grow;
    // The opening: a tall almond, closed over the brow and again under the chin.
    const o = 0.8 * Math.sin(Math.PI * clamp((v - 0.2) / 0.72, 0, 1)) ** 0.7, a = o + (Math.PI * 2 - 2 * o) * u, front = Math.max(0, Math.cos(a));
    return [Math.sin(a) * r * 0.94, y + 0.012 * front * (v < 0.4 ? 1 : 0), 0.02 - Math.cos(a) * r * (1 + 0.16 * front) + 0.035 * (1 - v) ** 2];
  };
  s.sheet(hood(0), 28, 13, 'wine');
  // An iron edge round the opening.
  for (const side of [0, 1]) { const line = Array.from({ length: 11 }, (_, i): P3 => hood(0.003)(side, 0.21 + i * 0.068)); s.tube(line, line.map(() => 0.0075), 'iron', 6); }
  // Two narrow eyes, set back in the dark.
  for (const k of [-1, 1]) s.tube([[k * 0.053, 0.155, -0.083], [k * 0.036, 0.147, -0.094], [k * 0.019, 0.139, -0.098]], [0.002, 0.0062, 0.0025], 'eye', 6);
  // The crown: a band, and rays that rise towards the back like a sun going down behind them.
  s.sheet((u, v) => { const a = Math.PI * 2 * u; return [Math.sin(a) * (0.128 + v * 0.004), 0.205 + v * 0.045 + 0.012 * Math.cos(a), 0.018 - Math.cos(a) * (0.138 + v * 0.004)]; }, 32, 2, 'steel');
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2, back = (1 - Math.cos(a)) / 2, c = Math.sin(a), d = -Math.cos(a), high = 0.09 + 0.27 * Math.pow(back, 1.2) - (i % 2 ? 0.045 : 0), out = 1 + 0.28 * high * 3;
    const foot: P3 = [c * 0.13, 0.245 + 0.012 * Math.cos(a), 0.018 + d * 0.14];
    s.tube([foot, [c * 0.13 * (1 + (out - 1) * 0.4), foot[1] + high * 0.5, 0.018 + d * 0.14 * (1 + (out - 1) * 0.4)], [c * 0.13 * out, foot[1] + high, 0.018 + d * 0.14 * out]], [0.0125, 0.0095, 0.0006], 'steel', 5, 0.55);
  }
}
