import { CONFIG } from './config';
import { Floor, STOREY, Tile, TILE, Vec, VaultMap, centre, tileOf } from './map';

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Tiles a guard can stand on. They are too tall for the tunnel, and leave the vault locked until it needs checking. */
export function guardCanEnter(map: VaultMap, x: number, y: number, floor: Floor = 0): boolean {
  if (floor) {
    const c = map.at(x, y, floor);
    return ('.K+rlu'.includes(c) || (c === 'D' && (map.guardsUnlock || !map.doorAt(x, y, floor)!.locked))) && map.standable(x, y, floor);
  }
  if ((map.at(x, y) === 's' && !map.haunted) || map.isWall(x, y) || map.isTunnel(x, y)) return false;
  const c = map.at(x, y);
  if (c === 'P' || c === 'C' || c === 'T') return false;
  return c !== 'D' || map.guardsUnlock || !map.doorAt(x, y)!.locked;
}

/** The tiles one step from here, up and down the stairs too. */
function* onward(map: VaultMap, x: number, y: number, floor: Floor): Generator<[number, number, Floor]> {
  const here = map.ramp(x, y, floor);
  for (const [dx, dy] of STEPS) {
    const nx = x + dx, ny = y + dy;
    let nf = floor;
    if (map.stairs) {
      const up = here && dx === here.dx && dy === here.dy, down = here && dx === -here.dx && dy === -here.dy;
      if (here && !up && !down) continue;
      const there = map.ramp(nx, ny, floor), below = floor ? map.ramp(nx, ny, floor - 1) : undefined;
      if (up && here.i === here.n - 1) nf = floor + 1;
      else if (there && !here && !(there.i === 0 && dx === there.dx && dy === there.dy)) continue;
      else if (below && !here) {
        if (below.i !== below.n - 1 || dx !== -below.dx || dy !== -below.dy) continue;
        nf = floor - 1;
      }
    }
    if (guardCanEnter(map, nx, ny, nf)) yield [nx, ny, nf];
  }
}

export interface Place { x: number; y: number; floor: Floor; steps: number; prev: number }

/** Every tile a guard can reach from `from`, by its id, with the steps to it and the tile before it. */
export function flood(map: VaultMap, from: Tile, limit = Infinity, floor: Floor = 0, until = -1): Map<number, Place> {
  const first: Place = { x: from.x, y: from.y, floor, steps: 0, prev: -1 };
  const seen = new Map([[map.id(from.x, from.y, floor), first]]), queue = [first];
  for (let i = 0; i < queue.length; i++) {
    const t = queue[i], steps = t.steps + 1, prev = map.id(t.x, t.y, t.floor);
    if (steps > limit) continue;
    for (const [x, y, f] of onward(map, t.x, t.y, t.floor)) {
      const id = map.id(x, y, f);
      if (seen.has(id)) continue;
      const p = { x, y, floor: f, steps, prev };
      seen.set(id, p);
      queue.push(p);
      if (id === until) return seen;
    }
  }
  return seen;
}

/** Points to walk through to get to `to`, or as near it as a guard can stand. With no stairs, their own floor is all there is. */
export function findPath(map: VaultMap, from: Vec, to: Vec): Vec[] {
  const goal = tileOf(to.x, to.z), y = from.y ?? 0, floor = map.drawnOn(from.x, from.z, y);
  const under = map.stairs ? map.ground(to.x, to.z, to.y ?? 0) : y, on = map.stairs ? map.drawnOn(to.x, to.z, under) : floor;
  let end = map.id(goal.x, goal.y, on);
  const seen = flood(map, tileOf(from.x, from.z), Infinity, floor, end), exact = seen.has(end);
  if (!exact) {
    let best = Infinity;
    for (const [k, v] of seen) {
      const c = centre(v), d = Math.hypot(c.x - to.x, c.z - to.z) + v.steps * 0.001 + Math.abs(v.floor - on) * 6;
      if (d < best) { best = d; end = k; }
    }
  }
  const out: Vec[] = [];
  for (let k = end; k >= 0; k = seen.get(k)!.prev) { const v = seen.get(k)!; out.push({ ...centre(v), y: v.floor * STOREY }); }
  out.reverse();
  if (out.length > 1) out.shift();
  if (exact) {
    const p = { x: to.x, z: to.z, y: under };
    map.resolve(p, CONFIG.guard.radius, false, on);
    out[out.length - 1] = { ...p, y: on * STOREY };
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
    if (map.ramp(t.x, t.y, floor)) return false;
    if (!guardCanEnter(map, t.x, t.y, floor)) return false;
  }
  return true;
}
