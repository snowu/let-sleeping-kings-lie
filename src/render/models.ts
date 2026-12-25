import * as THREE from 'three';
import type { ArrowKind } from '../sim/arrows';
import { Rng } from '../sim/math';
import { arrowParts } from './arms';
import { CROWNS, cushion } from './crowns';
import { P3, Solid } from './solid';

const once = new Map<string, THREE.BufferGeometry>();
/** Models are the same in every heist, so each is only made once. */
function made(name: string, make: (s: Solid) => void): THREE.BufferGeometry {
  let g = once.get(name);
  if (!g) { const s = new Solid(); make(s); once.set(name, (g = s.build())); g.userData.kept = true; }
  return g;
}

/** Things that stand about, by name. One unit tall or so; the game scales them. */
export function model(name: string): THREE.BufferGeometry {
  const make = MODELS[name];
  if (!make) throw new Error(`No model called ${name}`);
  return made(name, make);
}

const cup = (s: Solid) => s.turned(0, 0, 14, [[0.2, 0], [0.18, 0.05, 'gold'], [0.04, 0.14, 'gold'], [0.04, 0.36, 'gold'], [0.09, 0.4, 'gold'], [0.04, 0.44, 'gold'], [0.2, 0.56, 'gold'], [0.24, 0.85, 'gold'], [0.2, 0.85, 'gold'], [0.05, 0.6, 'wine']]);
/** Found arrows stand point up, two together. */
const arrows = (kind: ArrowKind) => (s: Solid) => {
  for (const k of [-1, 1]) s.placed((p) => [k * (0.05 - p[2] * 0.13) + p[0] * 2.6, 0.98 + p[2] * 1.3, p[1] * 2.6 + k * (0.05 - p[2] * 0.13)], () => arrowParts(s, kind));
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
  ...CROWNS,
  /** Low, old, and leaning. */
  grave: (s) => {
    s.hexa([[-0.3, 0, -0.12], [0.3, 0, -0.12], [0.3, 0, 0.06], [-0.3, 0, 0.06], [-0.27, 0.72, -0.17], [0.31, 0.68, -0.17], [0.31, 0.68, -0.02], [-0.27, 0.72, -0.02]], 'stone');
    s.hexa([[-0.27, 0.72, -0.17], [0.31, 0.68, -0.17], [0.31, 0.68, -0.02], [-0.27, 0.72, -0.02], [-0.09, 0.9, -0.17], [0.15, 0.88, -0.17], [0.15, 0.88, -0.03], [-0.09, 0.9, -0.03]], 'stone');
    s.box(-0.14, 0.4, -0.03, 0.17, 0.44, 0.06, 'ink'); s.box(-0.01, 0.22, -0.03, 0.04, 0.6, 0.06, 'ink');
  },
  /** A stone chest with a king lying on it, his hands together. */
  coffin: (s) => {
    s.box(-0.48, 0, -0.44, 0.48, 0.1, 0.44, 'pale'); s.box(-0.42, 0.1, -0.38, 0.42, 0.56, 0.38, 'stone'); s.box(-0.48, 0.56, -0.44, 0.48, 0.66, 0.44, 'pale');
    for (const x of [-0.24, 0, 0.24]) for (const k of [-1, 1]) s.box(x - 0.07, 0.18, k * 0.385 - 0.01, x + 0.07, 0.48, k * 0.385 + 0.01, 'ink');
    s.tube([[-0.42, 0.68, 0], [-0.1, 0.72, 0], [0.14, 0.74, 0], [0.22, 0.73, 0]], [0.09, 0.13, 0.14, 0.05], 'stone', 8, 0.8, true);
    s.tube([[0.22, 0.75, 0], [0.31, 0.77, 0], [0.4, 0.75, 0]], [0.05, 0.075, 0.05], 'stone', 8, 1, true);
    s.tube([[0.02, 0.84, 0], [0.12, 0.92, 0]], [0.035, 0.015], 'pale', 6, 1, true);
  },
  /** It faces away from its back, towards -x. */
  throne: (s) => {
    s.box(-0.5, 0, -0.55, 0.4, 0.42, 0.55, 'stone'); s.box(-0.62, 0, -0.65, 0.42, 0.12, 0.65, 'pale');
    s.box(0.2, 0.42, -0.5, 0.42, 1.9, 0.5, 'stone'); s.box(0.17, 1.9, -0.56, 0.45, 2.0, 0.56, 'pale');
    for (const k of [-1, 1]) { s.box(-0.42, 0.42, k * 0.46 - 0.08, 0.2, 0.78, k * 0.46 + 0.08, 'stone'); s.box(-0.46, 0.78, k * 0.46 - 0.1, 0.2, 0.86, k * 0.46 + 0.1, 'pale'); s.tube([[0.31, 2, k * 0.42], [0.31, 2.2, k * 0.42], [0.31, 2.42, k * 0.42]], [0.09, 0.07, 0.01], 'stone', 6); }
    s.tube([[0.31, 2, 0], [0.31, 2.3, 0], [0.31, 2.55, 0]], [0.13, 0.1, 0.01], 'stone', 6);
  },
  brazier: (s) => {
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; s.tube([[Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3], [Math.cos(a) * 0.13, 0.36, Math.sin(a) * 0.13], [Math.cos(a) * 0.24, 0.7, Math.sin(a) * 0.24]], [0.022, 0.018, 0.018], 'iron', 5); }
    s.turned(0, 0, 9, [[0.09, 0.5], [0.24, 0.6, 'iron'], [0.3, 0.76, 'iron'], [0.32, 0.78, 'iron'], [0.27, 0.78, 'iron'], [0.2, 0.7, 'ink'], [0, 0.7, 'ink']]);
    for (let i = 0; i < 6; i++) { const a = i * 1.05; s.tube([[Math.cos(a) * 0.2, 0.72, Math.sin(a) * 0.2], [-Math.cos(a + 0.5) * 0.12, 0.84, -Math.sin(a + 0.5) * 0.12]], [0.028, 0.022], 'bark', 5); }
  },
  stump: (s) => { s.tube([[0, -0.05, 0], [0, 0.12, 0], [0, 0.66, 0], [0, 0.67, 0]], [0.42, 0.31, 0.29, 0.001], 'bark', 14, 1, true); s.turned(0, 0, 14, [[0.28, 0.66], [0.27, 0.69, 'wood'], [0, 0.69, 'wood']]); },
  apple: (s) => { s.tube([-1, -0.92, -0.5, 0.15, 0.7, 0.95, 0.8].map((k): P3 => [0, 0.2 + k * 0.16, 0]), [0.03, 0.08, 0.15, 0.18, 0.14, 0.07, 0.01], 'gold', 18, 1, true); s.tube([[0, 0.32, 0], [0.01, 0.4, 0], [0.04, 0.47, 0]], [0.012, 0.009, 0.013], 'yew', 6); s.face([[0.02, 0.4, 0], [0.1, 0.47, 0.05], [0.2, 0.43, 0.02], [0.1, 0.42, -0.05]], [0, 0, 0], 'leaf2'); },
  cushion: (s) => cushion(s, 'feather'),
  /** For a crown nobody saw you take. */
  'cushion-ghost': (s) => cushion(s, 'bone'),
  ic_key: (s) => { s.tube(Array.from({ length: 13 }, (_, i): P3 => [Math.cos(i / 12 * Math.PI * 2) * 0.17, 0.78 + Math.sin(i / 12 * Math.PI * 2) * 0.17, 0]), Array(13).fill(0.035), 'gold', 6); s.tube([[0, 0.62, 0], [0, 0.05, 0]], [0.035, 0.035], 'gold', 8); s.box(0, 0.08, -0.02, 0.18, 0.16, 0.02, 'gold'); s.box(0, 0.22, -0.02, 0.14, 0.3, 0.02, 'gold'); },
  sconce: (s) => { s.box(-0.1, 0.1, -0.12, 0.1, 0.62, -0.06, 'ink'); s.tube([[0, 0.3, -0.06], [0, 0.26, 0.08], [0, 0.42, 0.12]], [0.03, 0.03, 0.04], 'ink', 8); s.tube([[0, 0.4, 0.12], [0, 0.55, 0.12], [0, 0.7, 0.12]], [0.06, 0.14, 0.17], 'ink', 10); s.tube([[0, 0.45, 0.12], [0, 0.74, 0.12]], [0.05, 0.06], 'wood', 8); },
  lantern: (s) => {
    s.box(-0.15, 0.12, -0.15, 0.15, 0.17, 0.15, 'ink'); s.box(-0.09, 0.2, -0.09, 0.09, 0.46, 0.09, 'glow');
    for (const i of [-1, 1]) for (const j of [-1, 1]) s.box(i * 0.13 - 0.018, 0.15, j * 0.13 - 0.018, i * 0.13 + 0.018, 0.54, j * 0.13 + 0.018, 'ink');
    s.turned(0, 0, 4, [[0.17, 0.52], [0.17, 0.55, 'ink'], [0.03, 0.7, 'ink'], [0.03, 0.76, 'ink']]);
    s.tube([[0, 0.74, 0], [0, 0.9, 0]], [0.012, 0.012], 'ink', 6);
  },
  proj_arrow_frost: arrows('water'), proj_arrow_moss: arrows('moss'), proj_arrow_holy: arrows('noise'), proj_arrow_fire: arrows('fire'), proj_arrow_shadow: arrows('sleep'),
  /** Flies point first along +z. */
  knife: (s) => { s.tube([[0, 0, -0.16], [0, 0, -0.04]], [0.013, 0.015], 'wood', 8); s.box(-0.045, -0.008, -0.045, 0.045, 0.008, -0.03, 'iron'); s.tube([[0, 0, -0.03], [0, 0, 0.1], [0, 0, 0.22]], [0.02, 0.018, 0.0005], 'steel', 4, 0.35); },
  ic_boots: (s) => { for (const k of [-0.14, 0.14]) { s.tube([[k, 0.55, 0], [k, 0.1, 0]], [0.09, 0.08], 'wood', 10); s.tube([[k, 0.08, 0.03], [k, 0.07, 0.25]], [0.09, 0.05], 'wood', 10); } },
  ic_chalice: cup, ic_idol: cup, ic_ring: cup, ic_amulet: cup, ic_candelabra: cup, ic_tome: cup, ic_gold: cup, ic_gem: cup,
};

/** Two cards across each other: the way a console grew leaves. */
export function clump(s: Solid, cell: number, at: P3, size: number, rng: Rng, n: P3 = [0, 1, 0], planes = 2): void {
  const turn = rng.next() * Math.PI;
  for (let i = 0; i < planes; i++) {
    const a = turn + (i / planes) * Math.PI, t = cell === 2 ? 0 : (rng.next() - 0.5) * 0.7;
    s.card(cell, at, [Math.cos(a) * size, 0, Math.sin(a) * size], [-Math.sin(a) * t * size, size * (cell === 2 ? 0.7 : 1), Math.cos(a) * t * size], n);
  }
}


/** A tile of brush, two metres across and as high as your chest. */
export function bush(kind: number): THREE.BufferGeometry {
  return made(`bush${kind}`, (s) => {
    const rng = new Rng(40 + kind);
    for (const [x, z, y, r] of [[-0.5, -0.5, 0.5, 0.62], [0.5, -0.45, 0.6, 0.66], [-0.45, 0.5, 0.55, 0.6], [0.55, 0.45, 0.48, 0.6], [0, 0, 0.72, 0.68], [0.05, -0.75, 0.35, 0.45], [-0.75, 0.05, 0.38, 0.45], [0.72, 0, 0.4, 0.45], [0, 0.75, 0.35, 0.45]]) clump(s, 0, [x, y, z], r, rng, [x * 0.8, 0.7, z * 0.8], 3);
  });
}

/** A bent old tree, nearly bare. */
export function tree(kind: number): THREE.BufferGeometry {
  return made(`tree${kind}`, (s) => {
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
      if (left === 1) clump(s, 1, [line[3][0], line[3][1] + 0.1, line[3][2]], 0.75, rng);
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
