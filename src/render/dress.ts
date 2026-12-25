import type * as THREE from 'three';
import type { Heist } from '../sim/heist';
import { PILLAR_HALF, ROOM, STOREY, TILE, floorAt } from '../sim/map';
import { Face, at, pointed } from './chapel';
import { P3, Solid } from './solid';

const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

/**
 * What the drawing of the map does not say: columns instead of square piers,
 * arched doorways, ribs and beams overhead, and on the outside of buildings
 * plinths, buttresses, eaves and battlements. Nothing here reaches further from a
 * wall than your shoulder does.
 */
export function dress(heist: Heist): THREE.BufferGeometry {
  const s = new Solid(), { map, light, level } = heist;
  const wall = (x: number, y: number, f: number) => map.at(x, y, f) === '#';
  const lamps = new Set(light.torches.map((t) => `${Math.floor(t.x / TILE)},${Math.floor(t.z / TILE)},${floorAt(t.y)}`));
  for (let f = 0; f < map.floors; f++) for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
    const zone = map.zone(x, y, f), c = map.at(x, y, f), base = f * STOREY;
    if (c === 'P' && zone !== 'chapel') {
      const open = map.isOpen(x, y, f), top = open ? base + STOREY : base + ROOM, cx = (x + 0.5) * TILE, cz = (y + 0.5) * TILE, R = PILLAR_HALF - 0.05;
      s.tall = !open && !f ? 0 : map.outside(x, y, f) ? 1 : f ? 0 : 2;
      s.box(cx - PILLAR_HALF, base, cz - PILLAR_HALF, cx + PILLAR_HALF, base + 0.22, cz + PILLAR_HALF, 'stone');
      s.turned(cx, cz, 16, [[R, base + 0.2], [R + 0.03, base + 0.34, 'pale'], [R - 0.08, base + 0.42, 'pale'], [R - 0.1, top - 0.5, 'stone'], [R + 0.04, top - 0.42, 'pale'], [R - 0.04, top - 0.36, 'pale'], [R + 0.05, top - 0.12, 'pale'], [R + 0.05, top, 'stone'], [0, top, 'stone']]);
      continue;
    }
    const ramp = map.ramp(x, y, f);
    if (ramp) flight(s, map, x, y, f);
    if (zone === 'scaffold' && f && c === '.') scaffold(s, map, x, y, f);
    if (zone !== 'chapel' && (c === '+' || c === 'D')) doorway(s, map, x, y, f, zone === 'house');
    // Overhead: beams in the houses, ribs in the stone rooms.
    if (zone !== 'chapel' && c !== '#' && c !== 's' && !map.outside(x, y, f) && !map.isOpen(x, y, f) && map.standable(x, y, f) && zone !== 'scaffold') {
      s.tall = 0;
      const top = base + ROOM, x0 = x * TILE, z0 = y * TILE;
      if (zone === 'house') {
        s.box(x0, top - 0.2, z0 + 0.88, x0 + TILE, top, z0 + 1.12, 'wood');
        for (const k of [0.33, 1.67]) s.box(x0 + k - 0.05, top - 0.08, z0, x0 + k + 0.05, top, z0 + TILE, 'wood');
      } else {
        if (x % 2) s.box(x0 + 0.92, top - 0.12, z0, x0 + 1.08, top, z0 + TILE, 'stone');
        if (y % 2) s.box(x0, top - 0.12, z0 + 0.92, x0 + TILE, top, z0 + 1.08, 'stone');
      }
    }
    if (c !== '#' || zone === 'chapel') continue;
    const house = zone === 'house', high = f + 1 === map.floors || (map.at(x, y, f + 1) !== '#' && map.outside(x, y, f + 1)), top = base + STOREY;
    s.tall = 1;
    SIDES.forEach(([dx, dy]) => {
      const ix = x + dx, iy = y + dy;
      if (ix < 0 || iy < 0 || ix >= map.width || iy >= map.height || wall(ix, iy, f) || map.outside(ix, iy, f) || map.zone(ix, iy, f) === 'chapel' || zone === 'house' || !map.standable(ix, iy, f)) return;
      // Indoors, in stone: a foot, a cornice, and a banner here and there.
      const F: Face = { o: [(x + 0.5) * TILE + dx, (y + 0.5) * TILE + dy], t: [-dy, dx], n: [dx, dy] };
      const open = map.isOpen(ix, iy, f), y1 = base + (open ? STOREY : ROOM);
      s.tall = open && !f ? 2 : 0;
      const strip = (a: number, b: number, h0: number, h1: number, d: number, paint: Parameters<Solid['box']>[6]) => {
        const p = at(F, a, h0, 0), q = at(F, b, h1, d);
        s.box(Math.min(p[0], q[0]), h0, Math.min(p[2], q[2]), Math.max(p[0], q[0]), h1, Math.max(p[2], q[2]), paint);
      };
      strip(-1, 1, base, base + 0.16, 0.06, 'stone');
      strip(-1, 1, y1 - 0.16, y1, 0.09, 'pale');
      // The bone house: shelves of them, sorted, all looking out.
      if (level.king && f === 1 && iy >= 14 && zone === 'crypt' && !lamps.has(`${ix},${iy},${f}`)) for (const h of (ix + iy) % 2 ? [0.62, 1.2] : [0.9, 1.5]) {
        strip(-0.92, 0.92, base + h - 0.05, base + h, 0.2, 'stone');
        for (let i = 0; i < 7; i++) {
          if ((ix * 7 + iy * 3 + i * 5 + h * 10) % 11 < 2) continue;
          const k = -0.78 + i * 0.26, r = 0.082, [sx, , sz] = at(F, k, 0, 0.1), y = base + h, t = r * 0.75;
          s.tube([[sx, y, sz], [sx, y + r * 0.7, sz], [sx, y + r * 1.4, sz], [sx, y + r * 2, sz]], [r * 0.6, r * 0.95, r, r * 0.35], 'pale', 6, 1, true);
          for (const e of [-0.032, 0.032]) { const [ax, , az] = at(F, k + e - 0.013, 0, 0.1 + t), [bx, , bz] = at(F, k + e + 0.013, 0, 0.1 + r + 0.006); s.box(Math.min(ax, bx), y + 0.076, Math.min(az, bz), Math.max(ax, bx), y + 0.098, Math.max(az, bz), 'void'); }
        }
      }
      if ((ix * 3 + iy * 5) % 4 === 0 && open && !level.frames && !lamps.has(`${ix},${iy},${f}`)) {
        // Long, thin, and torn at the foot: nobody has mended anything here for years.
        const top = y1 - 0.3, foot = top - 2.1;
        s.tube([at(F, -0.5, top, 0.1), at(F, 0.5, top, 0.1)], [0.03, 0.03], 'gold', 6);
        for (let i = 0; i < 6; i++) {
          const a0 = -0.42 + i * 0.14, a1 = a0 + 0.14, h0 = foot + Math.abs(Math.sin(i * 2.3 + x)) * 0.3, h1 = foot + Math.abs(Math.sin((i + 1) * 2.3 + x)) * 0.3, d = 0.07 + (i % 2) * 0.03;
          s.face([at(F, a0, h0, d), at(F, a1, h1, 0.17 - d), at(F, a1, top, 0.17 - d), at(F, a0, top, d)], at(F, 0, top, -1), i === 2 || i === 3 ? 'gold' : 'wine');
        }
      }
    });
    // Below ground there is no outside, only holes that go up to it.
    if (f < map.earth) continue;
    s.tall = 1;
    SIDES.forEach(([dx, dy]) => {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= map.width || ny >= map.height || wall(nx, ny, f) || !map.outside(nx, ny, f)) return;
      const cx = (x + 0.5) * TILE + dx * TILE / 2, cz = (y + 0.5) * TILE + dy * TILE / 2;
      /** A box against the wall: `a` to `b` along it, `d0` to `d1` out of it. */
      const on = (a: number, b: number, y0: number, y1: number, d0: number, d1: number, paint: Parameters<Solid['box']>[6]) => {
        const p: [number, number] = [cx - dy * a + dx * d0, cz + dx * a + dy * d0], q: [number, number] = [cx - dy * b + dx * d1, cz + dx * b + dy * d1];
        s.box(Math.min(p[0], q[0]), y0, Math.min(p[1], q[1]), Math.max(p[0], q[0]), y1, Math.max(p[1], q[1]), paint);
      };
      const way = level.exits.some((e) => (e.floor ?? 0) === f && e.x === nx && e.y === ny && e.dx === -dx && e.dy === -dy);
      if (f === map.earth && !way) on(-1, 1, base, base + 0.42, 0, 0.12, 'stone');
      // Is this the end of a face? Then it gets a corner.
      const ends = [-1, 1].filter((k) => !wall(x - dy * k, y + dx * k, f) || wall(nx - dy * k, ny + dx * k, f));
      if (house) {
        on(-1.02, 1.02, base + 2.55, base + 2.8, 0, 0.13, 'wood');
        for (const k of ends) on(k * 0.98 - 0.14, k * 0.98 + 0.14, base, top, 0, 0.14, 'wood');
        // Shuttered windows, all dark: this house is asleep.
        if (!way && (x * 5 + y * 3 + f) % 3 === 0 && !lamps.has(`${nx},${ny},${f}`) && !ends.length) {
          on(-0.42, 0.42, base + 1.15, base + 2.2, 0, 0.05, 'ink');
          for (const k of [-1, 1]) on(k * 0.42, k * 0.86, base + 1.1, base + 2.25, 0, 0.08, 'navy');
          on(-0.5, 0.5, base + 1.02, base + 1.14, 0, 0.18, 'wood');
        }
        if (high) {
          for (const k of [-0.75, -0.25, 0.25, 0.75]) on(k - 0.06, k + 0.06, top - 0.24, top - 0.08, 0, 0.42, 'wood');
          const lip = (a: number, d: number, h: number): P3 => [cx - dy * a + dx * d, h, cz + dx * a + dy * d];
          s.hexa([lip(-1.05, -0.3, top + 0.02), lip(1.05, -0.3, top + 0.02), lip(1.05, 0.55, top - 0.16), lip(-1.05, 0.55, top - 0.16), lip(-1.05, -0.3, top + 0.12), lip(1.05, -0.3, top + 0.12), lip(1.05, 0.55, top - 0.08), lip(-1.05, 0.55, top - 0.08)], 'slate');
        }
      } else {
        for (const k of ends) for (let h = 0; h < 5; h++) on(k * 0.86 - (h % 2 ? 0.3 : 0.18), k * 0.86 + (h % 2 ? 0.3 : 0.18), base + h * 0.6 + 0.02, base + h * 0.6 + 0.57, 0, 0.07, 'pale');
        // Buttresses along the great walls, and a line of blind arches above your head.
        if (f === map.earth && !way && !ends.length && (dx ? y : x) % 4 === 0 && !lamps.has(`${nx},${ny},${f}`)) {
          on(-0.42, 0.42, base, base + 1.9, 0, 0.22, 'stone');
          const slope = (a: number, d: number, h: number): P3 => [cx - dy * a + dx * d, h, cz + dx * a + dy * d];
          s.hexa([slope(-0.42, 0, base + 1.9), slope(0.42, 0, base + 1.9), slope(0.42, 0.22, base + 1.9), slope(-0.42, 0.22, base + 1.9), slope(-0.42, 0, base + 2.5), slope(0.42, 0, base + 2.5), slope(0.42, 0.06, base + 2.5), slope(-0.42, 0.06, base + 2.5)], 'pale');
        }
        if (high) {
          for (const k of [-0.5, 0.5]) on(k - 0.13, k + 0.13, top - 0.55, top - 0.25, 0, 0.18, 'stone');
          on(-1.05, 1.05, top - 0.26, top, 0, 0.22, 'pale');
          for (const k of [-0.5, 0.5]) on(k - 0.3, k + 0.3, top, top + 0.5, -0.2, 0.16, 'stone');
        }
      }
    });
  }
  return s.build();
}

/** Six treads to a tile. Their edges lie along the slope your feet follow. */
function flight(s: Solid, map: Heist['map'], x: number, y: number, f: number): void {
  const r = map.ramp(x, y, f)!, base = f * STOREY, steps = 6, rise = STOREY / r.n / steps;
  s.tall = 1;
  for (let k = 0; k < steps; k++) {
    const top = base + (r.i * steps + k + 0.6) * rise, a = (k / steps) * TILE, b = ((k + 1) / steps) * TILE;
    const [x0, x1] = r.dx > 0 ? [a, b] : r.dx < 0 ? [TILE - b, TILE - a] : [0, TILE], [z0, z1] = r.dy > 0 ? [a, b] : r.dy < 0 ? [TILE - b, TILE - a] : [0, TILE];
    s.box(x * TILE + x0, base, y * TILE + z0, x * TILE + x1, top, y * TILE + z1, 'stone');
  }
}

/** Poles at the corners, down to whatever is below, with a brace between them. */
function scaffold(s: Solid, map: Heist['map'], x: number, y: number, f: number): void {
  const deck = (a: number, b: number) => map.zone(a, b, f) === 'scaffold' && map.at(a, b, f) === '.', top = f * STOREY;
  s.tall = 1;
  s.box(x * TILE, top - 0.16, y * TILE + 0.2, (x + 1) * TILE, top - 0.02, y * TILE + 0.4, 'wood');
  s.box(x * TILE, top - 0.16, y * TILE + 1.6, (x + 1) * TILE, top - 0.02, y * TILE + 1.8, 'wood');
  for (const i of [0, 1]) for (const j of [0, 1]) {
    if (deck(x + (i ? 1 : -1), y) || deck(x, y + (j ? 1 : -1))) continue;
    const px = (x + i) * TILE + (i ? -0.09 : 0.09), pz = (y + j) * TILE + (j ? -0.09 : 0.09);
    if (map.at(i ? x + 1 : x - 1, y, f) === '#') continue;
    const foot = map.ground(px, pz, top - 0.3);
    s.tube([[px, foot, pz], [px, top + 0.9, pz]], [0.07, 0.06], 'wood', 6);
    s.tube([[px, top - 1.6, pz], [px + (i ? -1.1 : 1.1), top - 0.1, pz]], [0.04, 0.04], 'wood', 6);
  }
}

/** A pointed arch on each face of a doorway, or a heavy lintel on a house. It closes only the corners above your head. */
function doorway(s: Solid, map: Heist['map'], x: number, y: number, f: number, house: boolean): void {
  for (const [dx, dy] of SIDES) {
    const nx = x + dx, ny = y + dy, c = map.at(nx, ny, f);
    if (c === '#' || c === 's' || map.at(x + dy, y + dx, f) !== '#' || map.at(x - dy, y - dx, f) !== '#') continue;
    const base = f * STOREY, face: Face = { o: [(x + 0.5) * TILE + dx, (y + 0.5) * TILE + dy], t: [-dy, dx], n: [dx, dy] };
    s.tall = map.outside(nx, ny, f) ? 1 : 0;
    const rib = (line: [number, number][], out: number, w: number, h: number, paint: Parameters<Solid['box']>[6]) => s.rib(line.map(([a, h0]) => at(face, a, h0, out)), [dx, 0, dy], w, h, paint);
    if (house) {
      rib([[-1.25, base + 2.45], [0, base + 2.62], [1.25, base + 2.45]], 0.1, 0.1, 0.14, 'wood');
      for (const k of [-1, 1]) rib([[k * 1.08, base], [k * 1.08, base + 2.45]], 0.08, 0.08, 0.1, 'wood');
      continue;
    }
    const spring = base + 1.75, top = base + 2.6, arch = pointed(2, base, spring);
    for (const k of [-1, 1]) for (let i = 1; i < 7; i++) {
      const [a0, y0] = arch[i], [a1, y1] = arch[i + 1];
      if (y0 < top) s.face([at(face, k * a0, y0, 0.02), at(face, k * a1, Math.min(y1, top), 0.02), at(face, k * a1, top + 0.01, 0.02), at(face, k * a0, top + 0.01, 0.02)], at(face, 0, base + 1, -1), 'stone');
    }
    rib(pointed(2.12, base, spring), 0.08, 0.08, 0.1, 'pale');
    rib(pointed(2.5, base, spring), 0.06, 0.06, 0.08, 'stone');
  }
}
