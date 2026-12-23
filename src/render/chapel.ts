import * as THREE from 'three';
import { PILLAR_HALF, Prop } from '../sim/map';
import type { Art } from './art';
import { Shared, ps1Material } from './ps1';
import { P3, Solid } from './solid';

/** The chapel's papers, in place of its bricks. */
export const CHAPEL_LOOK = { floor: 'floor', ceil: 'ceiling', wall: 'plaster', other: [], out: 'stone' };
/** The spire's foot, on the corner of the roof. You bump into it. */
export const SPIRE: Prop = { kind: 'spire', x: 39, y: 6, z: 31, half: 0.85 };

/** Panes are drawn at a set, dim brightness: they are not lamps, and they light nothing. */
const PANES = 2.4;

/** One face of a wall: `o` on the ground, `t` along it, `n` out of it. */
interface Face { o: [number, number]; t: [number, number]; n: [number, number] }
const at = (f: Face, s: number, y: number, d: number): P3 => [f.o[0] + f.t[0] * s + f.n[0] * d, y, f.o[1] + f.t[1] * s + f.n[1] * d];
// `s` is the x or z of the world, so windows are given by where they stand.
const OUT = { n: { o: [0, 8], t: [1, 0], n: [0, -1] }, s: { o: [0, 32], t: [1, 0], n: [0, 1] }, w: { o: [12, 0], t: [0, 1], n: [-1, 0] }, e: { o: [40, 0], t: [0, 1], n: [1, 0] } } satisfies Record<string, Face>;
const IN = { n: { o: [0, 10], t: [1, 0], n: [0, 1] }, s: { o: [0, 30], t: [1, 0], n: [0, -1] }, w: { o: [14, 0], t: [0, 1], n: [1, 0] }, e: { o: [38, 0], t: [0, 1], n: [-1, 0] } } satisfies Record<string, Face>;

/** A pointed arch `w` wide, from its left foot over the point to its right foot. */
function pointed(w: number, y0: number, spring: number, steps = 6): [number, number][] {
  const left: [number, number][] = [[-w / 2, y0]];
  for (let i = 0; i <= steps; i++) { const a = (Math.PI / 3) * (i / steps); left.push([w / 2 - Math.cos(a) * w, spring + Math.sin(a) * w]); }
  return [...left, ...left.slice(0, -1).reverse().map(([s, y]): [number, number] => [-s, y])];
}

/**
 * The chapel, built and not papered: arches, painted columns, tracery, buttresses
 * and a spire. Walls and columns stand where the rules say they do. What sticks
 * out of a wall does so by less than a person's radius, so you never walk through it.
 */
export function buildChapel(shared: Shared, art: Art): THREE.Object3D {
  const root = new THREE.Group(), stone = new Solid(), glass = new Solid(), rose = new Solid(), drape = new Solid(), shaft = new Solid(), mural = new Solid();

  const frame = (f: Face, s: number, line: [number, number][], out: number, w: number, h: number, paint: 'stone' | 'pale' | 'gold' | 'red') =>
    stone.rib(line.map(([a, y]) => at(f, s + a, y, out)), [f.n[0], 0, f.n[1]], w, h, paint);

  const lancet = (f: Face, s: number, y0: number, spring: number, w: number) => {
    const line = pointed(w, y0, spring), top = spring + w * 0.87;
    const uv = line.map(([a, y]): [number, number] => [a / w + 0.5, (y - y0) / (top - y0)]);
    glass.face([...line].map(([a, y]) => at(f, s + a, y, 0.03)), at(f, s, spring, -1), uv);
    frame(f, s, line, 0.06, 0.06, 0.07, 'pale');
    // The bar down the middle, forking at the top.
    frame(f, s, [[0, y0], [0, spring]], 0.05, 0.03, 0.03, 'stone');
    for (const k of [-1, 1]) frame(f, s, [[0, spring - 0.05], [k * w * 0.14, spring + w * 0.28], [k * w * 0.3, spring + w * 0.42]], 0.05, 0.03, 0.025, 'stone');
    const a = at(f, s - w / 2 - 0.14, y0 - 0.14, 0), b = at(f, s + w / 2 + 0.14, y0, 0.2);
    stone.box(Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2]), Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2]), 'stone');
  };

  const wheel = (f: Face, s: number, y: number, r: number) => {
    const ring = (k: number, n = 16): [number, number][] => Array.from({ length: n + 1 }, (_, i) => [Math.cos((i / n) * Math.PI * 2) * k, y + Math.sin((i / n) * Math.PI * 2) * k]);
    const edge = ring(r).slice(0, -1);
    rose.face(edge.map(([a, h]) => at(f, s + a, h, 0.03)), at(f, s, y, -1), edge.map(([a, h]): [number, number] => [a / r / 2 + 0.5, (h - y) / r / 2 + 0.5]));
    frame(f, s, ring(r), 0.07, 0.07, 0.08, 'pale');
    frame(f, s, ring(r * 0.35, 8), 0.05, 0.03, 0.03, 'stone');
    for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a); frame(f, s, [[c * r * 0.35, y + d * r * 0.35], [c * r, y + d * r]], 0.05, 0.03, 0.03, 'stone'); }
  };

  const slab = (f: Face, s0: number, s1: number, y0: number, y1: number, d: number, paint: 'stone' | 'pale' | 'gold' | 'red' | 'navy', d0 = 0) => {
    const a = at(f, s0, y0, d0), b = at(f, s1, y1, d);
    stone.box(Math.min(a[0], b[0]), y0, Math.min(a[2], b[2]), Math.max(a[0], b[0]), y1, Math.max(a[2], b[2]), paint);
  };

  const buttress = (f: Face, s: number, w = 0.42) => {
    slab(f, s - w - 0.06, s + w + 0.06, 0, 0.5, 0.25, 'stone');
    slab(f, s - w, s + w, 0.5, 3.1, 0.24, 'pale');
    slab(f, s - w - 0.03, s + w + 0.03, 1.75, 1.87, 0.26, 'red');
    const cap = (y: number, d0: number, d1: number, hw: number) => stone.hexa([at(f, s - hw, y, 0), at(f, s + hw, y, 0), at(f, s + hw, y, d0), at(f, s - hw, y, d0), at(f, s - hw, y + 0.45, 0), at(f, s + hw, y + 0.45, 0), at(f, s + hw, y + 0.45, d1), at(f, s - hw, y + 0.45, d1)], 'stone');
    cap(3.1, 0.25, 0.14, w);
    slab(f, s - w * 0.7, s + w * 0.7, 3.5, 5, 0.14, 'pale');
    cap(5, 0.15, 0.02, w * 0.7);
  };

  // A pointed doorway: it closes the corners of the square opening, above your head.
  const portal = (f: Face, s: number, grand: boolean) => {
    const w = 2, spring = 1.75, arch = pointed(w, 0, spring), top = 2.6;
    for (const k of [-1, 1]) for (let i = 1; i < 7; i++) {
      const [a0, y0] = arch[i], [a1, y1] = arch[i + 1];
      if (y0 >= top) continue;
      const h1 = Math.min(y1, top), p: P3[] = [at(f, s + k * a0, y0, 0.02), at(f, s + k * a1, h1, 0.02), at(f, s + k * a1, top + 0.01, 0.02), at(f, s + k * a0, top + 0.01, 0.02)];
      stone.face(p, at(f, s, 1, -1), 'pale');
    }
    frame(f, s, pointed(w + 0.12, 0, spring), 0.08, 0.08, 0.09, 'red');
    if (!grand) return;
    frame(f, s, pointed(w + 0.5, 0, spring), 0.08, 0.1, 0.1, 'pale');
    frame(f, s, pointed(w + 0.74, 0, spring), 0.05, 0.06, 0.04, 'gold');
  };

  // Outside. -------------------------------------------------------------
  const windows = { n: [15, 30, 34, 37.6], s: [17, 21, 33, 37], w: [11, 15, 23.2, 27], e: [11, 15, 27, 30.4] };
  const props = { n: [17.4, 23.5, 27.8, 32, 35.9], s: [15, 19, 31, 35], w: [13, 17, 21.2, 25.2, 29], e: [9, 13, 17, 25] };
  for (const side of ['n', 's', 'w', 'e'] as const) {
    const f = OUT[side], long = side === 'n' || side === 's', lo = long ? 12 : 8, hi = long ? 40 : 32;
    for (const s of windows[side]) lancet(f, s, 1.9, 4.2, 1);
    for (const s of props[side]) buttress(f, s);
    for (const s of [lo + 0.5, hi - 0.5]) buttress(f, s, 0.5);
    const door = side === 's' ? 25 : side === 'e' ? 21 : null;
    for (const [a, b] of door === null ? [[lo, hi]] : [[lo, door - 1.3], [door + 1.3, hi]]) slab(f, a, b, 0, 0.4, 0.1, 'stone');
    // Corbels under the eaves, then a low battlement along the edge of the roof.
    for (let s = lo + 0.5; s < hi; s += 1) slab(f, s - 0.14, s + 0.14, 5.45, 5.7, 0.16, 'stone');
    slab(f, lo - 0.2, hi + 0.2, 5.7, 5.98, 0.2, 'red');
    slab(f, lo - 0.22, hi + 0.22, 5.94, 6, 0.22, 'gold');
    slab(f, lo - 0.1, hi + 0.1, 5.98, 6.16, 0.1, 'stone', -0.16);
    for (let s = lo + 0.5; s < hi; s += 1) slab(f, s - 0.28, s + 0.28, 6.16, 6.5, 0.08, 'pale', -0.14);
    if (door !== null) { portal(f, door, true); wheel(f, door, 4.55, 0.85); }
  }
  // A gilded cap on each corner but the spire's.
  for (const [x, z] of [[12, 8], [40, 8], [12, 32]]) stone.turned(x, z, 8, [[0.26, 5.6], [0.26, 6.9, 'pale'], [0.34, 6.95, 'stone'], [0.34, 7.1, 'stone'], [0.24, 7.15, 'stone'], [0, 8.5, 'lead'], [0.07, 8.5, 'gold'], [0.07, 8.62, 'gold'], [0, 8.8, 'gold']]);
  // The spire: four posts, a bell between them, and a tall cap of lead.
  const { x: sx, z: sz } = SPIRE, foot = 6;
  stone.box(sx - 0.85, foot, sz - 0.85, sx + 0.85, foot + 0.7, sz + 0.85, 'pale');
  for (const i of [-1, 1]) for (const j of [-1, 1]) stone.box(sx + i * 0.85 - (i > 0 ? 0.26 : 0), foot + 0.7, sz + j * 0.85 - (j > 0 ? 0.26 : 0), sx + i * 0.85 + (i > 0 ? 0 : 0.26), foot + 2.5, sz + j * 0.85 + (j > 0 ? 0 : 0.26), 'pale');
  for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    const f: Face = { o: [sx + dx * 0.8, sz + dz * 0.8], t: [dz ? 1 : 0, dz ? 0 : 1], n: [dx, dz] };
    frame(f, 0, pointed(1.15, foot + 0.7, foot + 1.5), 0, 0.09, 0.08, 'red');
  }
  stone.box(sx - 0.95, foot + 2.5, sz - 0.95, sx + 0.95, foot + 2.75, sz + 0.95, 'stone');
  stone.turned(sx, sz, 10, [[0.42, foot + 1.35], [0.3, foot + 1.55, 'gold'], [0.22, foot + 2, 'gold'], [0, foot + 2.15, 'gold']]);
  stone.turned(sx, sz, 8, [[0.92, foot + 2.75], [0.62, foot + 3.5, 'lead'], [0.04, foot + 9, 'lead'], [0.17, foot + 9.05, 'gold'], [0.17, foot + 9.25, 'gold'], [0, foot + 9.9, 'gold']]);

  // The high windows you can climb through, framed on both sides.
  const vent = (f: Face, s: number) => frame(f, s, [[-1, 3.02], [-1, 4.2], [0, 4.75], [1, 4.2], [1, 3.02], [-1, 3.02]], 0.05, 0.06, 0.08, 'red');
  vent(OUT.n, 21); vent(OUT.w, 19); vent(OUT.s, 29);

  // Inside. --------------------------------------------------------------
  // A painted curtain round the walls, but not over the wall that is false.
  const all = [stone, glass, rose, drape, shaft, mural], under = (tall: number) => { for (const q of all) q.tall = tall; };
  const hang = (f: Face, s0: number, s1: number, y: number) => {
    drape.face([at(f, s0, y, 0.015), at(f, s1, y, 0.015), at(f, s1, y + 1.3, 0.015), at(f, s0, y + 1.3, 0.015)], at(f, s0, y, -1), [[s0 / 2, 0], [s1 / 2, 0], [s1 / 2, 1], [s0 / 2, 1]]);
    slab(f, s0, s1, y + 1.3, y + 1.38, 0.05, 'gold');
  };
  // Below the gallery and on it, each storey has its own light.
  under(0);
  hang(IN.n, 32, 38, 0); hang(IN.s, 32, 38, 0); hang(IN.e, 10, 20, 0); hang(IN.e, 22, 30, 0);
  portal(IN.e, 21, false); wheel(IN.e, 21, 4.95, 0.5);
  hang(IN.e, 10, 30, 3); hang(IN.n, 32, 38, 3); hang(IN.s, 32, 38, 3);
  under(2);
  hang(IN.n, 18, 32, 0); hang(IN.w, 14, 30, 0); hang(IN.s, 14, 24, 0); hang(IN.s, 26, 32, 0);
  vent(IN.n, 21); vent(IN.w, 19); vent(IN.s, 29);
  for (const s of [17, 21]) lancet(IN.s, s, 1.9, 4.2, 1);
  for (const s of [23.2, 27, 15]) lancet(IN.w, s, 1.9, 4.2, 1);
  lancet(IN.n, 30, 1.9, 4.2, 1);
  portal(IN.s, 25, false);
  wheel(IN.s, 25, 4.3, 0.95);
  mural.face([at(IN.n, 24, 1.42, 0.03), at(IN.n, 27.5, 1.42, 0.03), at(IN.n, 27.5, 5.36, 0.03), at(IN.n, 24, 5.36, 0.03)], at(IN.n, 24, 2, -1), [[0, 0], [1, 0], [1, 1], [0, 1]]);
  // The edge of the gallery.
  stone.box(31.93, 2.56, 10, 32.06, 3.02, 30, 'red');
  stone.box(31.9, 2.94, 10, 32.1, 3.03, 30, 'gold');
  for (let z = 10.5; z < 30; z += 1) stone.turned(31.94, z, 4, [[0.13, 2.62], [0.13, 2.88, 'gold']], 0);

  // Columns fill the tile's solid square, up to the roof.
  const R = PILLAR_HALF - 0.06, S = 8, k = 1 / Math.cos(Math.PI / S), FOOT = 0.45, CAP = 3.5;
  for (const x of [19, 25, 31]) for (const z of [15, 25]) {
    stone.box(x - PILLAR_HALF, 0, z - PILLAR_HALF, x + PILLAR_HALF, 0.28, z + PILLAR_HALF, 'stone');
    stone.turned(x, z, S, [[R + 0.05, 0.28], [R, FOOT, 'red']]);
    for (let i = 0; i < S; i++) {
      const p = (j: number, y: number): P3 => { const a = ((j + 0.5) / S) * Math.PI * 2; return [x + Math.cos(a) * R * k, y, z + Math.sin(a) * R * k]; };
      const v = (CAP - FOOT) / 1.3;
      shaft.face([p(i, FOOT), p(i + 1, FOOT), p(i + 1, CAP), p(i, CAP)], [x, 2, z], [[i / 2, 0], [(i + 1) / 2, 0], [(i + 1) / 2, v], [i / 2, v]]);
    }
    stone.turned(x, z, S, [[R + 0.04, CAP], [R + 0.04, CAP + 0.1, 'gold'], [R, CAP + 0.1, 'gold'], [R + 0.2, CAP + 0.5, 'red'], [R + 0.24, CAP + 0.5, 'gold'], [R + 0.24, CAP + 0.62, 'gold'], [R - 0.04, CAP + 0.62, 'gold'], [R - 0.04, 4.9, 'pale'], [R, 4.9, 'gold'], [R, 5.0, 'gold'], [R, 5.5, 'navy'], [R + 0.05, 5.6, 'gold']]);
  }
  // Thin pointed ribs under the painted sky. You can see, shoot and climb between them.
  const spring = CAP + 0.6, high = 5.5, turn = 0.74 * Math.PI / 2;
  const vault = (x0: number, z0: number, x1: number, z1: number, paint: 'pale' | 'gold' | 'red') => {
    const line: P3[] = [], len = Math.hypot(x1 - x0, z1 - z0);
    for (let i = 0; i <= 12; i++) { const u = i / 12, t = 1 - Math.abs(1 - 2 * u); line.push([x0 + (x1 - x0) * u, spring + (high - spring) * (Math.sin(t * turn) / Math.sin(turn)), z0 + (z1 - z0) * u]); }
    stone.rib(line, [-(z1 - z0) / len, 0, (x1 - x0) / len], 0.09, 0.09, paint);
  };
  const r = 0.7;
  for (const x of [19, 25, 31]) {
    vault(x, 15 + r, x, 25 - r, 'pale');
    vault(x, 10, x, 15 - r, 'pale');
    vault(x, 25 + r, x, 30, 'pale');
  }
  for (const z of [15, 25]) { vault(14, z, 19 - r, z, 'pale'); vault(19 + r, z, 25 - r, z, 'pale'); vault(25 + r, z, 31 - r, z, 'pale'); }
  const q = r * 0.7;
  for (const x of [19, 25]) { vault(x + q, 15 + q, x + 6 - q, 25 - q, 'red'); vault(x + 6 - q, 15 + q, x + q, 25 - q, 'red'); }

  const add = (s: Solid, tex: string, fixed?: number) => root.add(new THREE.Mesh(s.build(), ps1Material(shared, art.get(tex), { fixed })));
  add(stone, 'palette'); add(drape, 'drape'); add(shaft, 'column'); add(mural, 'mural'); add(glass, 'glass', PANES); add(rose, 'rose', PANES);
  return root;
}
