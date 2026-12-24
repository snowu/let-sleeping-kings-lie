import * as THREE from 'three';
import type { Heist } from '../sim/heist';
import { TILE, centre } from '../sim/map';
import { Rng } from '../sim/math';
import { clump } from './models';
import { surround } from './gallery';
import { Colour, P3, Solid } from './solid';

/** Marks a face as a leaf, for the light to come through. */
const LEAF = 3;
const HEDGE = 3;

/** An old fruit tree, in full leaf. Its lowest boughs are above anybody's head, so that only the trunk hides you. */
export function fruitTree(kind: number): THREE.BufferGeometry {
  const s = new Solid(), rng = new Rng(300 + kind), j = () => rng.next() - 0.5;
  const top: P3 = [j() * 0.5, 2.1, j() * 0.5];
  s.tube([[0, -0.1, 0], [j() * 0.1, 0.35, 0], [top[0] * 0.8, 1.2, top[2] * 0.4], top], [0.42, 0.28, 0.21, 0.13], 'bark', 11, 1, true);
  for (let i = 0; i < 5; i++) { const a = i * 1.257 + kind; s.tube([[Math.cos(a) * 0.62, -0.06, Math.sin(a) * 0.62], [Math.cos(a) * 0.3, 0.1, Math.sin(a) * 0.3], [0, 0.5, 0]], [0.03, 0.11, 0.17], 'bark', 6); }
  const lumps: [P3, number][] = [[[top[0], 4.1, top[2]], 1.25]];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + j() * 0.5, r = 1.15 + rng.next() * 0.55, c: P3 = [Math.cos(a) * r, 3.35 + rng.next() * 0.8, Math.sin(a) * r];
    lumps.push([c, 0.78 + rng.next() * 0.3]);
    s.tube([[top[0] * 0.75, 1.15, top[2] * 0.4], [top[0] + c[0] * 0.12, 2.0, top[2] + c[2] * 0.12], [c[0] * 0.5 + j() * 0.3, 2.65 + rng.next() * 0.3, c[2] * 0.5], c], [0.13, 0.13, 0.08, 0.03], 'bark', 7);
  }
  for (const [c, r] of lumps) {
    s.tall = LEAF;
    for (let i = 0; i < 7; i++) { const a = rng.next() * Math.PI * 2, y = rng.next() * 1.4 - 0.6, m: P3 = [Math.cos(a) * 0.6, y, Math.sin(a) * 0.6], z = r * (0.62 + rng.next() * 0.2); clump(s, 0, [c[0] + m[0] * r, Math.max(2.45 + z * 0.75, c[1] + y * r * 0.7), c[2] + m[2] * r], z, rng, [m[0] * 0.8, 0.6 + y * 0.4, m[2] * 0.8]); }
    s.tall = 1;
    for (let i = 0; i < 4; i++) { const a = rng.next() * Math.PI * 2, x = c[0] + Math.cos(a) * r * 0.9, z = c[2] + Math.sin(a) * r * 0.9, y = Math.max(2.4, c[1] - r * 0.5 + rng.next() * 0.5); s.tube([-1, -0.6, 0.1, 0.75, 1].map((k): P3 => [x, y + k * 0.055, z]), [0.01, 0.04, 0.058, 0.04, 0.012], i % 3 ? 'red' : 'gold', 7, 1, true); }
  }
  return s.build();
}

/** Everything in the dream that stands still: clipped hedges, grass and flowers, and the frame you came in by. */
export function orchard(heist: Heist): THREE.BufferGeometry {
  const { map } = heist, s = new Solid(), rng = new Rng(77);
  const solid = (x: number, y: number) => map.at(x, y) === '#', inside = (x: number, y: number) => x >= 0 && y >= 0 && x < map.width && y < map.height;
  s.tall = LEAF;
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) if (solid(x, y)) {
    const c = centre({ x, y });
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      if (!inside(x + dx, y + dy) || solid(x + dx, y + dy)) continue;
      for (let i = 0; i < 5; i++) { const a = (i + rng.next()) * 0.4 - 1; clump(s, 0, [c.x + dx * 0.95 - dy * a, i % 2 ? HEDGE - 0.05 : rng.next() * 2.6, c.z + dy * 0.95 + dx * a], 0.26 + rng.next() * 0.12, rng, [dx * 0.8, 0.5, dy * 0.8]); }
    }
  }
  // Grass stands up off the ground, longest where nobody walks.
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
    const g = map.at(x, y);
    if (g !== ',' && g !== 'T') continue;
    for (let i = 0; i < 5; i++) clump(s, 2, [(x + rng.next()) * TILE, 0.1, (y + rng.next()) * TILE], 0.16 + rng.next() * 0.12, rng);
    for (let i = 0; i < 4; i++) if (Math.sin(x * 1.7 + y * 2.3) > 0.1) {
      const px = (x + rng.next()) * TILE, pz = (y + rng.next()) * TILE, h = 0.16 + rng.next() * 0.12, r = 0.035, paint = (['bone', 'bone', 'red', 'gold'] as const)[Math.floor(rng.next() * 4)];
      for (let k = 0; k < 5; k++) { const a = k * 1.257, q = a + 0.6; s.shaped([[px, h, pz], [px + Math.cos(a) * r, h + 0.012, pz + Math.sin(a) * r], [px + Math.cos(q) * r, h + 0.012, pz + Math.sin(q) * r]], [0, 1, 0], paint); }
    }
  }
  s.tall = 1;
  // An empty gilt frame against the hedge, with the dark hall in it.
  const at = centre(map.start), f = { o: [at.x, at.z + 1] as [number, number], t: [1, 0] as [number, number], n: [0, -1] as [number, number] };
  s.placed(([x, y, z]) => [x, y - 0.62, z], () => surround(s, f, 'brass'));
  s.box(at.x - 1.13, 0.17, at.z + 0.84, at.x + 1.13, 3.2, at.z + 0.86, 'void');
  return s.build();
}

/**
 * A dreamer: a tall robe with nobody much in it, and a white mask, so that from any
 * distance you can tell whether you are looked at. Red ones stand. Yellow ones walk. Faces -z.
 */
function robe(paint: Colour): THREE.BufferGeometry {
  const s = new Solid();
  const width = (v: number) => 0.33 * (1 - v) ** 1.9 + 0.17 + 0.05 * Math.sin(v * Math.PI) + (v > 0.86 ? -(v - 0.86) * 0.75 : 0);
  s.sheet((u, v) => {
    const a = u * Math.PI * 2, y = v * 1.78, folds = (1 - v) ** 0.7 * (0.042 * Math.sin(a * 11 + Math.sin(a * 3) * 1.5) + 0.02 * Math.sin(a * 23 + 1)), r = width(v) + folds, train = Math.max(0, Math.sin(a)) ** 2 * (1 - v) ** 3 * 0.35;
    return [Math.cos(a) * r * 1.05, y + 0.01, Math.sin(a) * (r * 0.8 + train)];
  }, 88, 22, paint);
  // Long sleeves, the hands folded away in them.
  for (const k of [-1, 1]) {
    s.tube([[k * 0.15, 1.66, 0.02], [k * 0.27, 1.5, 0], [k * 0.31, 1.24, -0.03], [k * 0.2, 1.1, -0.19], [k * 0.03, 1.12, -0.25]], [0.06, 0.085, 0.075, 0.085, 0.105], paint, 14, 1, true);
    s.tube([[k * 0.05, 1.08, -0.26], [k * 0.08, 0.72, -0.27], [k * 0.07, 0.36, -0.28]], [0.1, 0.075, 0.01], paint, 10, 0.5, true);
  }
  // A cord round the waist, and a long mantle over the shoulders.
  s.tube(Array.from({ length: 25 }, (_, i): P3 => { const a = (i / 24) * Math.PI * 2; return [Math.cos(a) * 0.255, 1.0 + 0.02 * Math.sin(a), Math.sin(a) * 0.2]; }), Array(25).fill(0.02), 'brass', 7);
  s.sheet((u, v) => { const a = u * Math.PI * 2, r = 0.12 + 0.2 * v ** 0.7 + 0.014 * Math.sin(a * 13) * v; return [Math.cos(a) * r * 1.08, 1.84 - v * v * 0.36 - 0.1 * v, Math.sin(a) * r * 0.86]; }, 60, 7, paint);
  return s.build();
}
function hood(paint: Colour): THREE.BufferGeometry {
  const s = new Solid();
  // About the neck, so that it bows. Open in front, and drawn to a point behind.
  s.sheet((u, v) => {
    const a = -Math.PI / 2 + 0.62 + u * (Math.PI * 2 - 1.24), b = v * Math.PI * 0.5, c = Math.cos(b) ** 0.75, back = Math.max(0, Math.sin(a));
    return [Math.cos(a) * 0.19 * c, 0.02 + Math.sin(b) * 0.47 + v * back * 0.05, Math.sin(a) * 0.215 * c + back * 0.1 * v + 0.03];
  }, 40, 12, paint);
  // The dark inside it, and the mask.
  s.tube([[0, 0.02, 0.03], [0, 0.2, 0.03], [0, 0.38, 0.05], [0, 0.43, 0.06]], [0.1, 0.165, 0.13, 0.01], 'void', 16, 1, true);
  s.sheet((u, v) => { const x = (u * 2 - 1), y = v * 2 - 1, w = 0.118 * Math.sqrt(Math.max(0, 1 - y * y)) * (1 - 0.22 * Math.max(0, -y)); return [x * w, 0.215 + y * 0.175, -0.165 - 0.05 * (1 - x * x) * (1 - y * y * 0.6) - 0.018 * Math.exp(-x * x * 40) * Math.exp(-((y + 0.12) ** 2) * 14)]; }, 18, 18, 'bone');
  for (const k of [-1, 1]) s.tube([[k * 0.022, 0.236, -0.2085], [k * 0.05, 0.243, -0.2045], [k * 0.08, 0.234, -0.189]], [0.002, 0.0085, 0.002], 'void', 6);
  s.tube([[0, 0.115, -0.206], [0, 0.075, -0.19]], [0.004, 0.001], 'red', 6);
  // Thin rays, standing highest at the back: they are the king's own, even here.
  for (let i = 0; i < 9; i++) { const a = ((i / 8) * 2 - 1) * 1.35, l = 0.17 + 0.13 * Math.cos(a); s.tube([[Math.sin(a) * 0.17, 0.3 + Math.cos(a) * 0.15, 0.1], [Math.sin(a) * (0.17 + l), 0.3 + Math.cos(a) * (0.15 + l), 0.15]], [0.011, 0.001], 'brass', 6); }
  return s.build();
}
let made: Record<string, THREE.BufferGeometry> | null = null;
export function dreamer(walks: boolean): { body: THREE.BufferGeometry; head: THREE.BufferGeometry } {
  if (!made) { made = { rs: robe('crimson'), hs: hood('crimson'), rw: robe('ochre'), hw: hood('ochre') }; for (const g of Object.values(made)) g.userData.kept = true; }
  return walks ? { body: made.rw, head: made.hw } : { body: made.rs, head: made.hs };
}
