import * as THREE from 'three';
import { CONFIG } from '../sim/config';
import type { Guard } from '../sim/guard';
import { approach, lerp, wrap } from '../sim/math';
import type { Art } from './art';
import { Shared, ps1Material } from './ps1';
import { Colour, P3, Solid } from './solid';

/**
 * One of the king's sleepless guards: a tall robe, a pale mask and a crown.
 * Modelled, so its shape tells you which way it faces from any side. The front
 * is cream with a gold stripe and lit eyes; from behind it is all dark red cape.
 * It faces -z, as everything here does at yaw 0.
 */
export class Royal {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly arm = new THREE.Group();
  private readonly heap: THREE.Mesh;
  private readonly mat: THREE.ShaderMaterial;
  private lean = 0;
  private raise = 0;
  private hop = 0;
  private state: string;

  constructor(readonly guard: Guard, shared: Shared, art: Art) {
    this.state = guard.state;
    this.mat = ps1Material(shared, art.get('palette'), { sprite: true, model: true });
    const mesh = (s: Solid) => new THREE.Mesh(s.build(), this.mat);
    this.body.add(mesh(robe()));
    this.arm.position.set(0.36, 1.32, -0.12);
    this.arm.add(mesh(halberd()));
    this.body.add(this.arm);
    this.heap = mesh(heap());
    this.root.add(this.body, this.heap);
  }

  pose(alpha: number, dt: number): void {
    const g = this.guard, down = g.state === 'down', asleep = down && g.asleep > 0;
    this.root.position.set(lerp(g.px, g.x, alpha), g.y, lerp(g.pz, g.z, alpha));
    this.root.rotation.y = g.pyaw + wrap(g.yaw - g.pyaw) * alpha;
    this.heap.visible = down && !asleep;
    this.body.visible = !this.heap.visible;
    this.body.position.set(0, 0, 0);
    this.body.rotation.set(0, 0, 0);
    if (asleep) {
      // Laid out flat like the king on a tomb. This one will get up.
      this.body.rotation.x = Math.PI / 2;
      this.body.position.set(0, 0.32, 1);
      this.arm.rotation.set(0, 0, 0);
      return;
    }
    if (this.state !== g.state) {
      if (g.state !== 'patrol') this.hop = 1;
      this.state = g.state;
    }
    const chase = g.state === 'chase', armed = chase || g.state === 'search';
    this.hop = approach(this.hop, 0, dt * 4);
    this.lean = approach(this.lean, chase ? -0.2 : armed ? -0.08 : 0, dt);
    this.raise = approach(this.raise, armed ? 1 : 0, dt * 4);
    const stride = Math.sin(g.walked * (chase ? 3.4 : 4.6));
    this.body.position.y = Math.abs(stride) * 0.025 + Math.sin(this.hop * Math.PI) * 0.12;
    this.body.rotation.set(this.lean, 0, stride * (chase ? 0.05 : 0.025));
    // Upright on its rounds, levelled when it hunts. The blow is drawn back, then brought down.
    const blow = g.swing > 0 ? 1 - g.swing / CONFIG.guard.swingTime : 0;
    this.arm.rotation.set(blow > 0 ? (blow < 0.6 ? 0.75 * (blow / 0.6) : 0.75 - 5.2 * (blow - 0.6)) : -0.95 * this.raise, 0, -0.1 * this.raise);
  }

  dispose(): void {
    this.root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.mat.dispose();
  }
}

function robe(): Solid {
  const s = new Solid(), S = 10;
  // Each side of the robe is front or back: cream before, cape behind.
  const rings: [number, number][] = [[0.43, 0], [0.4, 0.1], [0.31, 0.55], [0.24, 1.05], [0.29, 1.35], [0.25, 1.5], [0.1, 1.58]];
  const at = (r: number, y: number, i: number): P3 => { const a = ((i + 0.5) / S) * Math.PI * 2; return [Math.cos(a) * r * 1.05, y, Math.sin(a) * r * 0.95]; };
  for (let j = 1; j < rings.length; j++) for (let i = 0; i < S; i++) {
    const [r0, y0] = rings[j - 1], [r1, y1] = rings[j], mid = ((i + 1) / S) * Math.PI * 2, front = Math.sin(mid) < -0.5;
    const paint: Colour = j === 1 ? 'gold' : front ? 'cream' : j % 2 ? 'wine' : 'red';
    s.face([at(r0, y0, i), at(r0, y0, i + 1), at(r1, y1, i + 1), at(r1, y1, i)], [0, (y0 + y1) / 2, 0], paint);
  }
  // A gold stripe and collar.
  for (let j = 1; j < rings.length - 1; j++) {
    const z = (r: number) => -r * 0.99 - 0.012, [r0, y0] = rings[j], [r1, y1] = rings[j + 1];
    s.face([[-0.045, y0, z(r0)], [0.045, y0, z(r0)], [0.045, y1, z(r1)], [-0.045, y1, z(r1)]], [0, y0, 0], 'gold');
  }
  s.turned(0, 0, S, [[0.27, 1.44], [0.31, 1.47, 'gold'], [0.27, 1.55, 'gold'], [0.1, 1.6, 'cream']]);
  // The sun on its back.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, b = 0.16, p = (t: number, r: number): P3 => [Math.cos(t) * r, 1.08 + Math.sin(t) * r, 0.3];
    s.face([p(a - 0.25, 0.06), p(a, b), p(a + 0.25, 0.06)], [0, 1, 0], 'gold');
  }
  s.face(Array.from({ length: 8 }, (_, i): P3 => [Math.cos((i / 8) * Math.PI * 2) * 0.075, 1.08 + Math.sin((i / 8) * Math.PI * 2) * 0.075, 0.302]), [0, 1, 0], 'gold');
  // A long, narrow head: a pale mask before, dark hair behind.
  const face: [number, number][] = [[0.05, 1.56], [0.1, 1.64], [0.125, 1.78], [0.12, 1.92]];
  for (let j = 1; j < face.length; j++) for (let i = 0; i < 8; i++) {
    const [r0, y0] = face[j - 1], [r1, y1] = face[j], q = (r: number, y: number, n: number): P3 => { const a = ((n + 0.5) / 8) * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r * 1.1]; };
    s.face([q(r0, y0, i), q(r0, y0, i + 1), q(r1, y1, i + 1), q(r1, y1, i)], [0, 1.75, 0], Math.sin(((i + 1) / 8) * Math.PI * 2) < 0.1 ? 'skin' : 'ink');
  }
  for (const k of [-1, 1]) {
    s.box(k * 0.055 - 0.034, 1.765, -0.146, k * 0.055 + 0.034, 1.825, -0.12, 'ink');
    s.box(k * 0.055 - 0.02, 1.775, -0.152, k * 0.055 + 0.02, 1.815, -0.13, 'eye');
  }
  s.box(-0.012, 1.7, -0.155, 0.012, 1.78, -0.12, 'skin');
  s.box(-0.03, 1.655, -0.13, 0.03, 1.67, -0.1, 'ink');
  // A tall crown.
  s.turned(0, 0, 8, [[0.13, 1.88], [0.145, 1.9, 'gold'], [0.15, 1.99, 'gold']]);
  for (let i = 0; i < 8; i++) {
    const p = (n: number, r: number, y: number): P3 => { const a = ((n + 0.5) / 8) * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r]; }, tip = i % 2 ? 2.13 : 2.25;
    const tri = [p(i, 0.16, 1.99), p(i + 1, 0.16, 1.99), p(i + 0.5, 0.18, tip)];
    s.face(tri, [0, 1.9, 0], 'gold');
    s.face(tri, p(i + 0.5, 3, 2), 'wine');
  }
  // Long sleeves, hanging open from the wrists.
  for (const k of [-1, 1]) {
    const a: P3 = [k * 0.26, 1.42, 0], b: P3 = [k * 0.37, 1.18, -0.2];
    s.hexa([[a[0] - 0.08, 1.3, 0.08], [a[0] + 0.08, 1.3, 0.08], [b[0] + 0.07, 0.86, -0.16], [b[0] - 0.07, 0.86, -0.16], [a[0] - 0.07, 1.5, 0.06], [a[0] + 0.06, 1.48, 0.06], [b[0] + 0.05, 1.24, -0.24], [b[0] - 0.05, 1.24, -0.24]], 'red');
    s.box(b[0] - 0.035, 1.12, -0.32, b[0] + 0.035, 1.2, -0.2, 'skin');
  }
  return s;
}

/** Held at the origin, blade up. */
function halberd(): Solid {
  const s = new Solid(), z = -0.14, y = -0.16;
  s.turned(0, z, 5, [[0.022, y - 1], [0.022, y + 1.15, 'wood']]);
  s.turned(0, z, 4, [[0.035, y + 1.1], [0.05, y + 1.2, 'steel'], [0.0, y + 1.6, 'steel']]);
  s.hexa([[-0.012, y + 0.86, z], [0.012, y + 0.86, z], [0.004, y + 0.78, z - 0.27], [-0.004, y + 0.78, z - 0.27], [-0.012, y + 1.08, z], [0.012, y + 1.08, z], [0.004, y + 1.2, z - 0.27], [-0.004, y + 1.2, z - 0.27]], 'steel');
  s.hexa([[-0.012, y + 0.93, z], [0.012, y + 0.93, z], [0.004, y + 0.9, z + 0.17], [-0.004, y + 0.9, z + 0.17], [-0.012, y + 1.03, z], [0.012, y + 1.03, z], [0.004, y + 0.93, z + 0.17], [-0.004, y + 0.93, z + 0.17]], 'steel');
  s.turned(0, z, 6, [[0.03, y + 0.74], [0.045, y + 0.8, 'gold'], [0.03, y + 0.86, 'gold']]);
  return s;
}

/** What is left once one is taken down: an empty robe, and the crown on top. */
function heap(): Solid {
  const s = new Solid();
  // Cloth in folds: every other point of the hem is drawn in, and the whole lies long.
  const N = 14, fold = [1, 0.62, 0.95, 0.7, 1.15, 0.66, 0.9, 0.72, 1.1, 0.6, 1, 0.74, 1.2, 0.64], rings: [number, number][] = [[0.62, 0.01], [0.58, 0.05], [0.36, 0.14], [0.17, 0.24], [0.02, 0.2]];
  const at = (r: number, y: number, i: number): P3 => { const a = (i / N) * Math.PI * 2, k = 1 + (fold[i % N] - 1) * Math.min(1, r * 2); return [Math.cos(a) * r * k * 1.25, y * (1.6 - k * 0.6), Math.sin(a) * r * k * 0.85]; };
  for (let j = 1; j < rings.length; j++) for (let i = 0; i < N; i++) {
    const a = at(...rings[j - 1], i), b = at(...rings[j - 1], i + 1), c = at(...rings[j], i + 1), d = at(...rings[j], i), paint: Colour = j === 1 ? 'gold' : i % 7 < 2 ? 'cream' : i % 2 ? 'wine' : 'red';
    s.face([a, b, c], [0, -1, 0], paint);
    s.face([a, c, d], [0, -1, 0], paint);
  }
  s.turned(0.28, -0.1, 8, [[0.13, 0.12], [0.15, 0.32, 'gold']]);
  for (let i = 0; i < 8; i++) {
    const p = (n: number, y: number): P3 => { const a = ((n + 0.5) / 8) * Math.PI * 2; return [0.28 + Math.cos(a) * 0.16, y, -0.1 + Math.sin(a) * 0.16]; }, tri = [p(i, 0.32), p(i + 1, 0.32), p(i + 0.5, 0.5)];
    s.face(tri, [0.28, 0.2, -0.1], 'gold');
    s.face(tri, [0.28 + (tri[2][0] - 0.28) * 9, 0.4, -0.1 + (tri[2][2] + 0.1) * 9], 'wine');
  }
  s.box(-0.95, 0.02, 0.3, 0.9, 0.06, 0.34, 'wood');
  return s;
}
