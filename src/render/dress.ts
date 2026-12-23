import type * as THREE from 'three';
import type { Heist } from '../sim/heist';
import { PILLAR_HALF, ROOM, STOREY, TILE, floorAt } from '../sim/map';
import { P3, Solid } from './solid';

const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

/**
 * What the drawing of the map does not say: columns instead of square piers, and
 * on the outside of buildings plinths, posts, eaves and battlements. Nothing here
 * reaches further from a wall than your shoulder does.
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
    if (c !== '#' || zone === 'chapel') continue;
    const house = zone === 'house', high = f + 1 === map.floors || map.at(x, y, f + 1) !== '#', top = base + STOREY;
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
      const way = !f && level.exits.some((e) => e.x === nx && e.y === ny && e.dx === -dx && e.dy === -dy);
      if (!f && !way) on(-1, 1, 0, 0.42, 0, 0.12, 'stone');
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
