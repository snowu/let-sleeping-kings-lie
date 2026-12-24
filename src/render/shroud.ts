import * as THREE from 'three';
import type { Dead } from '../sim/dead';
import { lerp, wrap } from '../sim/math';
import { P3, Solid } from './solid';

/** One of the kings' dead: very tall, wound in grave linen, with no face to look at. Faces -z. */
function body(): THREE.BufferGeometry {
  const s = new Solid();
  const width = (v: number) => 0.31 * (1 - v) ** 2.2 + 0.135 + 0.05 * Math.sin(v * Math.PI * 0.95) + (v > 0.88 ? -(v - 0.88) * 0.5 : 0);
  // The shroud, in narrow folds, trailing behind. The hem is rotten.
  s.sheet((u, v) => {
    const a = u * Math.PI * 2, back = Math.max(0, Math.sin(a)), r = width(v) + (1 - v) * 0.035 * Math.sin(a * 9 + Math.sin(a * 2));
    return [Math.cos(a) * r, 0.01 + v * 1.68 + (v === 0 ? 0.05 * Math.sin(a * 7) ** 2 : 0), Math.sin(a) * r * 0.78 + back ** 2 * (1 - v) ** 4 * 0.6 - v * v * 0.05];
  }, 40, 16, (_, v) => (v < 0.13 ? 'rot' : 'linen'));
  // Bands wound across the chest, and one that has come loose.
  for (let i = 0; i < 6; i++) {
    const y = 0.78 + i * 0.15, tilt = i % 2 ? 0.07 : -0.08, v = (y - 0.01) / 1.68, r = width(v) + 0.012;
    s.tube(Array.from({ length: 11 }, (_, k): P3 => { const a = (k / 10) * Math.PI * 2; return [Math.cos(a) * r, y + tilt * Math.cos(a), Math.sin(a) * r * 0.78 - v * v * 0.05]; }), Array(11).fill(0.012), i % 3 ? 'linen2' : 'rot', 5);
  }
  s.sheet((u, v) => [0.13 + u * 0.075 + v * 0.05, 0.95 - v * 0.75, -0.2 - 0.08 * Math.sin(v * 2.6)], 2, 5, 'linen2');
  // Shoulders, narrow and too high.
  for (const k of [-1, 1]) s.tube([[k * 0.03, 1.72, -0.04], [k * 0.15, 1.66, -0.04], [k * 0.215, 1.55, -0.04]], [0.07, 0.085, 0.06], 'linen', 9, 1, true);
  return s.build();
}
/** A cloth laid over the face and never taken off. The skull shows only as hollows in it. */
function head(): THREE.BufferGeometry {
  const s = new Solid();
  const dent = (x: number, y: number, cx: number, cy: number, w: number, h: number) => Math.exp(-(((x - cx) / w) ** 2) - ((y - cy) / h) ** 2);
  const at = (u: number, v: number): P3 => {
    const a = u * Math.PI * 2 + Math.PI / 2, y = -0.26 + v * 0.65, front = Math.max(0, -Math.sin(a)) ** 1.5, c = Math.cos(a);
    // Narrow at the jaw, full at the brow, and out over the shoulders.
    const skull = y > 0.02 ? 0.118 * Math.sqrt(Math.max(0, 1 - ((y - 0.2) / 0.195) ** 2 * (y > 0.2 ? 1 : 0.42))) : 0.099 + (0.02 - y) ** 1.25 * 0.72;
    const fold = 0.012 * Math.sin(a * 7 + y * 5) * Math.min(1, Math.max(0, 0.16 - y) * 5), r = Math.max(0.002, skull + fold), x = c * r;
    const hollow = front * (0.062 * (dent(x, y, 0.044, 0.215, 0.032, 0.034) + dent(x, y, -0.044, 0.215, 0.032, 0.034)) + 0.066 * dent(x, y, 0, 0.05, 0.03, 0.05) - 0.02 * dent(x, y, 0, 0.165, 0.014, 0.05));
    return [x, y, Math.sin(a) * r * 1.16 + hollow - 0.012];
  };
  s.sheet(at, 88, 60, (_, v) => (v < 0.16 ? 'linen2' : 'linen'));
  // Tied at the throat with cord.
  s.tube(Array.from({ length: 11 }, (_, k): P3 => { const a = (k / 10) * Math.PI * 2; return [Math.cos(a) * 0.112, -0.035 + 0.012 * Math.cos(a), -0.012 + Math.sin(a) * 0.13]; }), Array(11).fill(0.009), 'rot', 5);
  return s.build();
}
/** From the shoulder, straight down: it swings up to reach for you. */
function arm(k: number): THREE.BufferGeometry {
  const s = new Solid();
  s.tube([[0, 0, 0], [k * 0.025, -0.33, 0.01], [k * 0.01, -0.66, -0.02], [0, -0.74, -0.03]], [0.044, 0.029, 0.022, 0.02], 'linen2', 8, 1, true);
  for (const y of [-0.16, -0.36, -0.52]) s.tube([[k * 0.02, y, 0], [k * 0.02, y - 0.03, 0]], [0.038, 0.036], 'rot', 7);
  // Fingers, long and black.
  for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.019; s.tube([[x, -0.72, -0.03], [x * 1.25, -0.82, -0.028], [x * 1.3, -0.9, -0.05]], [0.008, 0.0065, 0.002], 'rot', 5); }
  return s.build();
}

let made: THREE.BufferGeometry[] | null = null;
export class Shroud {
  readonly root: THREE.Mesh;
  private readonly head: THREE.Mesh;
  private readonly arms: THREE.Mesh[];
  constructor(readonly dead: Dead, mat: THREE.Material) {
    if (!made) { made = [body(), head(), arm(-1), arm(1)]; for (const g of made) g.userData.kept = true; }
    this.root = new THREE.Mesh(made[0], mat);
    this.head = new THREE.Mesh(made[1], mat);
    this.head.position.set(0, 1.78, -0.06);
    this.arms = [-1, 1].map((k, i) => { const m = new THREE.Mesh(made![2 + i], mat); m.position.set(k * 0.215, 1.6, -0.04); return m; });
    this.root.add(this.head, ...this.arms);
    this.root.scale.setScalar(1.04);
    this.root.rotation.order = 'YXZ';
  }

  /** Slow, and all from how far they have walked, so that nothing twitches. */
  pose(alpha: number, now: number): void {
    const d = this.dead, step = (lerp(d.pwalked, d.walked, alpha) / 1.4) * Math.PI * 2, reach = lerp(d.preach, d.reach, alpha), r = reach * reach * (3 - 2 * reach), idle = Math.sin(now * 0.7 + d.name.length);
    this.root.position.set(lerp(d.px, d.x, alpha), d.y + Math.abs(Math.sin(step / 2)) * 0.025, lerp(d.pz, d.z, alpha));
    this.root.rotation.set(-0.05 - 0.07 * r, d.pyaw + wrap(d.yaw - d.pyaw) * alpha, Math.sin(step) * 0.045 + idle * 0.012);
    // The head hangs. When they listen, it comes up and leans to one side.
    this.head.rotation.set(-0.32 * (1 - r), 0, 0.06 + 0.12 * r + idle * 0.03);
    // Under the shrinking light the arms come up over the face.
    const hide = d.state === 'shrink' ? 1 : 0;
    this.arms.forEach((m, i) => { m.rotation.set((1.25 + i * 0.16) * r + hide * 1.9 + Math.sin(step + i * Math.PI) * 0.09, 0, (i ? 1 : -1) * (0.07 - 0.1 * r - hide * 0.35)); });
  }
}
