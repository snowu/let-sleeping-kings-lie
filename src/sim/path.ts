import { CONFIG } from './config';
import { Floor, Tile, TILE, Vec, VaultMap, centre, tileOf } from './map';

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Tiles a guard can stand on. They are too tall for the tunnel, and leave the vault locked until it needs checking. */
export function guardCanEnter(map: VaultMap, x: number, y: number, floor: Floor = 0): boolean {
  if (floor) return map.at(x, y, floor) === '.' && map.standable(x, y, floor);
  if (map.at(x, y) === 's' || map.isWall(x, y) || map.isTunnel(x, y)) return false;
  const c = map.at(x, y);
  if (c === 'P' || c === 'C' || c === 'T') return false;
  return c !== 'D' || map.guardsUnlock || !map.doorAt(x, y)!.locked;
}

/** Every tile a guard can reach from `from`, with the steps to it and the tile before it. */
export function flood(map: VaultMap, from: Tile, limit = Infinity, floor: Floor = 0, until = -1): Map<number, { steps: number; prev: number }> {
  const id = (x: number, y: number) => y * map.width + x;
  const seen = new Map([[id(from.x, from.y), { steps: 0, prev: -1 }]]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const t = queue[i], steps = seen.get(id(t.x, t.y))!.steps + 1;
    if (steps > limit) continue;
    for (const [dx, dy] of STEPS) {
      const x = t.x + dx, y = t.y + dy;
      if (seen.has(id(x, y)) || !guardCanEnter(map, x, y, floor)) continue;
      seen.set(id(x, y), { steps, prev: id(t.x, t.y) });
      queue.push({ x, y });
      if (id(x, y) === until) return seen;
    }
  }
  return seen;
}

/** Points to walk through to get to `to`, or as near it as a guard can stand. */
export function findPath(map: VaultMap, from: Vec, to: Vec, floor: Floor = 0): Vec[] {
  const goal = tileOf(to.x, to.z);
  const seen = flood(map, tileOf(from.x, from.z), Infinity, floor, goal.y * map.width + goal.x);
  let end = goal.y * map.width + goal.x;
  const exact = seen.has(end);
  if (!exact) {
    let best = Infinity;
    for (const [k, v] of seen) {
      const c = centre({ x: k % map.width, y: Math.floor(k / map.width) });
      const d = Math.hypot(c.x - to.x, c.z - to.z) + v.steps * 0.001;
      if (d < best) { best = d; end = k; }
    }
  }
  const out: Vec[] = [];
  for (let k = end; k >= 0; k = seen.get(k)!.prev) out.push(centre({ x: k % map.width, y: Math.floor(k / map.width) }));
  out.reverse();
  if (out.length > 1) out.shift();
  if (exact) {
    const p = { x: to.x, z: to.z };
    map.resolve(p, CONFIG.guard.radius, false, floor);
    out[out.length - 1] = p;
  }
  return out;
}

/** Can a guard walk straight from a to b without brushing anything? */
export function walkClear(map: VaultMap, a: Vec, b: Vec, floor: Floor = 0): boolean {
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
  if (d < 0.01) return true;
  const w = CONFIG.guard.radius + 0.04, ox = (-dz / d) * w, oz = (dx / d) * w;
  if (map.blocked(a.x + ox, a.z + oz, b.x + ox, b.z + oz, true, floor) || map.blocked(a.x - ox, a.z - oz, b.x - ox, b.z - oz, true, floor)) return false;
  for (let s = 0; s < d; s += TILE / 4) {
    const t = tileOf(a.x + (dx * s) / d, a.z + (dz * s) / d);
    if (!guardCanEnter(map, t.x, t.y, floor)) return false;
  }
  return true;
}
