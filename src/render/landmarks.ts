import type * as THREE from 'three';
import type { Prop } from '../sim/map';
import { Solid } from './solid';

/** What each kind of landmark looks like. Where they stand is the level's business: you bump into them. */
type Build = (s: Solid, x: number, y: number, z: number) => void;

const slit = (s: Solid, x: number, z: number, r: number, y: number, turn: number) => {
  for (let i = 0; i < 4; i++) {
    const a = turn + (i * Math.PI) / 2, c = Math.cos(a), d = Math.sin(a), px = x + c * r, pz = z + d * r, w = 0.09, t = 0.05;
    s.box(px - (Math.abs(c) > 0.5 ? t : w), y, pz - (Math.abs(d) > 0.5 ? t : w), px + (Math.abs(c) > 0.5 ? t : w), y + 0.95, pz + (Math.abs(d) > 0.5 ? t : w), 'ink');
  }
};

/** A shaft with a gallery under a tall, thin cap. */
function tower(s: Solid, x: number, z: number, foot: number, eaves: number, top: number, r: number, sides = 8): void {
  s.turned(x, z, sides, [[r * 1.08, foot], [r * 1.08, foot + 0.5, 'stone'], [r, foot + 0.6, 'stone'], [r * 0.96, eaves - 1.5, 'stone'], [r * 1.22, eaves - 1, 'pale'], [r * 1.22, eaves, 'stone'], [r * 1.34, eaves, 'slate'], [r * 0.62, eaves + (top - eaves) * 0.32, 'slate'], [r * 0.26, eaves + (top - eaves) * 0.68, 'slate'], [0.03, top, 'slate']]);
  s.turned(x, z, 6, [[0.03, top - 0.2], [0.1, top, 'gold'], [0.02, top + 0.15, 'gold'], [0, top + 0.9, 'gold']]);
  for (let y = Math.max(foot + 1.4, eaves - 7); y < eaves - 2.4; y += 3.2) slit(s, x, z, r * 0.99, y, 0);
}

const chimney = (h: number, w: number): Build => (s, x, y, z) => {
  s.box(x - w, y, z - w, x + w, y + 0.5, z + w, 'stone');
  s.box(x - w * 0.8, y + 0.5, z - w * 0.8, x + w * 0.8, y + h, z + w * 0.8, 'stone');
  s.box(x - w, y + h - 0.35, z - w, x + w, y + h - 0.1, z + w, 'pale');
  for (const k of [-0.42, 0.42]) s.turned(x + k * w, z, 8, [[w * 0.24, y + h], [w * 0.2, y + h + 0.7, 'wood'], [w * 0.27, y + h + 0.75, 'wood'], [w * 0.27, y + h + 0.85, 'wood'], [0, y + h + 0.85, 'ink']]);
};

const KINDS: Record<string, Build> = {
  // They grow out of the corners of the walls, from the ground up.
  turret: (s, x, y, z) => tower(s, x, z, 0, y + 4.6, y + 11, 1.14),
  stair: (s, x, y, z) => tower(s, x, z, 0, y + 2.6, y + 8.4, 1.1),
  // The keep's own tower: you can see it from everywhere, and find your way by it.
  tower: (s, x, y, z) => {
    tower(s, x, z, y, y + 13, y + 25, 1.5);
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; s.turned(x + Math.cos(a) * 1.75, z + Math.sin(a) * 1.75, 6, [[0.02, y + 9.6], [0.36, y + 11, 'pale'], [0.36, y + 13.6, 'stone'], [0.46, y + 13.6, 'slate'], [0, y + 17.4, 'slate']]); }
  },
  chimney: chimney(2.6, 0.55),
  stack: chimney(5, 0.9),
  // Eight sides of slate over the stone stage, with a small spire at each corner.
  steeple: (s, x, y, z) => {
    s.turned(x, z, 8, [[8.6, y], [8.6, y + 0.7, 'pale'], [7.2, y + 1.1, 'slate'], [3.4, y + 13, 'slate'], [1.1, y + 25, 'slate'], [0.1, y + 31, 'slate']]);
    s.turned(x, z, 6, [[0.05, y + 30.6], [0.3, y + 31.2, 'gold'], [0.04, y + 31.8, 'gold'], [0, y + 33.5, 'gold']]);
    for (const i of [-1, 1]) for (const j of [-1, 1]) s.turned(x + i * 8, z + j * 8, 6, [[0.85, y], [0.85, y + 2.4, 'stone'], [1.05, y + 2.4, 'slate'], [0, y + 8, 'slate']]);
  },
  cupola: (s, x, y, z) => {
    s.box(x - 1.2, y, z - 1.2, x + 1.2, y + 1.1, z + 1.2, 'wood');
    for (const i of [-1, 1]) for (const j of [-1, 1]) s.box(x + i * 1.05 - 0.13, y + 1.1, z + j * 1.05 - 0.13, x + i * 1.05 + 0.13, y + 2.3, z + j * 1.05 + 0.13, 'wood');
    s.turned(x, z, 4, [[1.45, y + 2.3], [0.85, y + 3.2, 'slate'], [0.05, y + 6.4, 'slate']]);
    s.turned(x, z, 6, [[0.03, y + 6.3], [0.02, y + 7.4, 'gold'], [0, y + 7.5, 'gold']]);
  },
  // A roof on posts over each corner of the ramparts. You walk under it.
  watch: (s, x, y, z) => {
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      s.box(x + i * 2.72 - 0.12, y, z + j * 2.72 - 0.12, x + i * 2.72 + 0.12, y + 2.8, z + j * 2.72 + 0.12, 'wood');
      s.tube([[x + i * 2.72, y + 1.8, z + j * 2.72], [x + i * 1.9, y + 2.8, z + j * 1.9]], [0.08, 0.08], 'wood', 6);
    }
    s.turned(x, z, 4, [[3.3, y + 2.75], [3.3, y + 2.95, 'wood'], [1.7, y + 5, 'slate'], [0.05, y + 10.5, 'slate']]);
    s.turned(x, z, 6, [[0.04, y + 10.4], [0.02, y + 11.6, 'gold'], [0, y + 11.7, 'gold']]);
  },
};

/** Hung by its crown, so that it turns about the beam. */
export function greatBell(): THREE.BufferGeometry {
  const s = new Solid();
  s.box(-0.3, -0.25, -3, 0.3, 0.3, 3, 'wood');
  s.turned(0, 0, 28, [[0, -0.2, 'gold'], [0.45, -0.22, 'gold'], [0.95, -0.45, 'gold'], [1.12, -0.9, 'gold'], [1.2, -1.9, 'gold'], [1.42, -2.6, 'gold'], [1.85, -3.1, 'gold'], [1.95, -3.25, 'pale'], [1.8, -3.25, 'ink'], [1.3, -2.4, 'ink'], [0, -0.5, 'ink']]);
  s.tube([[0, -0.6, 0], [0, -2.7, 0], [0, -3.05, 0], [0, -3.4, 0]], [0.07, 0.09, 0.26, 0.1], 'iron', 10);
  return s.build();
}

export const isLandmark = (kind: string): boolean => kind in KINDS || kind === 'spire' || kind === 'bell';

export function buildLandmarks(props: readonly Prop[]): THREE.BufferGeometry {
  const s = new Solid();
  s.tall = 1;
  for (const p of props) KINDS[p.kind]?.(s, p.x, p.y ?? 0, p.z);
  return s.build();
}

