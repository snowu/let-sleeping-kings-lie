import { CONFIG } from './config';
import type { Heist } from './heist';
import { Floor, ROOM, STOREY, TILE, Tile, Vec, VaultMap, floorAt, tileOf } from './map';
import { clamp, forwardX, forwardZ } from './math';

export interface Climb {
  /** Points for your feet to pass through, in order. */
  points: Required<Vec>[];
  /** `ledge` ends standing on top, `down` on the floor below, `cling` hanging from wherever it bit. */
  kind: 'ledge' | 'down' | 'cling';
  /** Where the hook bites. */
  anchor: Required<Vec>;
  /** Seconds on the rope so far. */
  time?: number;
}

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
/** How far your feet stop from an edge, on either side of it. */
const CLEAR = 0.45;

/** An edge between somewhere to stand, above the ground, and the open air beside it. */
export interface Edge { tile: Tile; floor: Floor; dx: number; dy: number }

export function edges(map: VaultMap): Edge[] {
  const out: Edge[] = [];
  for (let floor = 1; floor <= map.floors; floor++) for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
    if (!map.standable(x, y, floor)) continue;
    for (const [dx, dy] of SIDES) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= map.width || ny >= map.height) continue;
      if (map.at(nx, ny, floor) === '_' && !map.standable(nx, ny, floor)) out.push({ tile: { x, y }, floor, dx, dy });
    }
  }
  return out;
}

/** The point on an edge nearest to (x, z), kept clear of its corners. */
function nearestOn(e: Edge, x: number, z: number): Required<Vec> {
  const cx = (e.tile.x + 0.5) * TILE, cz = (e.tile.y + 0.5) * TILE, r = TILE / 2 - 0.4, y = e.floor * STOREY;
  return e.dx ? { x: cx + e.dx * (TILE / 2), y, z: clamp(z, cz - r, cz + r) } : { x: clamp(x, cx - r, cx + r), y, z: cz + e.dy * (TILE / 2) };
}

/**
 * What the hook would do if you threw it now, looking this way. It bites
 * anything in range. A ledge near its path wins, because that is what you meant.
 */
export function aim(h: Heist, yaw: number, pitch: number): Climb | null {
  const p = h.player, c = CONFIG.hook, { map } = h;
  if (p.climb) return null;
  const head = h.head(), eye = { x: head.x, y: p.y + p.eye, z: head.z }, stood = floorAt(p.y);
  const dir = { x: forwardX(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: forwardZ(yaw) * Math.cos(pitch) };
  const all = (h.edges ??= edges(map)).filter((e) => Math.hypot((e.tile.x + 0.5) * TILE - eye.x, (e.tile.y + 0.5) * TILE - eye.z) < c.range + 2);

  // From above, looking down over an edge at your feet: let yourself down it.
  if (stood && !p.hang && pitch < -0.35) {
    let best: Climb | null = null, near = 1.7;
    for (const e of all) {
      if (e.floor !== stood) continue;
      const lip = nearestOn(e, p.x, p.z), d = Math.hypot(lip.x - p.x, lip.z - p.z);
      if (d >= near || e.dx * forwardX(yaw) + e.dy * forwardZ(yaw) < 0.5 || map.blocked(p.x, p.z, lip.x, lip.z, true, stood)) continue;
      const x = lip.x + e.dx * CLEAR, z = lip.z + e.dy * CLEAR, y = map.ground(x, z, lip.y);
      if (map.solidAt(x, z, floorAt(y)) || map.props.some((q) => (q.y ?? 0) === y && Math.abs(q.x - x) < q.half + 0.3 && Math.abs(q.z - z) < q.half + 0.3)) continue;
      near = d;
      best = { points: [{ x, y: lip.y + 0.05, z }, { x, y, z }], kind: 'down', anchor: lip };
    }
    if (best) return best;
  }

  let d = 0, bit = false;
  const at = (k: number) => ({ x: eye.x + dir.x * k, y: eye.y + dir.y * k, z: eye.z + dir.z * k });
  // The nearest it comes to each edge on its way counts, so aiming a little high still catches.
  const path = [at(0)];
  while (d < c.range) {
    const q = at(d + 0.1);
    if (map.buried(q.x, q.y, q.z)) { bit = true; break; }
    d += 0.1;
    path.push(q);
  }
  let best: Climb | null = null, near: number = c.grab;
  for (const e of all) {
    if ((p.x - (e.tile.x + 0.5) * TILE) * e.dx + (p.z - (e.tile.y + 0.5) * TILE) * e.dy < TILE / 2 + 0.1) continue;
    let lip = nearestOn(e, eye.x, eye.z), off = Infinity;
    for (let k = 0; k < path.length; k += 2) {
      const q = path[k], l = nearestOn(e, q.x, q.z), o = Math.hypot(l.x - q.x, l.z - q.z, l.y - q.y);
      if (o < off) { off = o; lip = l; }
    }
    // Not the ledge you stand level with, nor one you would have to come down to.
    if (off >= near || lip.y < p.y + 0.5 && Math.hypot(lip.x - p.x, lip.z - p.z) < 1.5) continue;
    const out = { x: lip.x + e.dx * CLEAR, y: lip.y + 0.05, z: lip.z + e.dy * CLEAR };
    // Your whole body has to fit along the way, not only your eye.
    const side = Math.hypot(out.x - p.x, out.z - p.z) || 1, ox = (-(out.z - p.z) / side) * 0.28, oz = ((out.x - p.x) / side) * 0.28;
    const fits = [0.1, 0.9].every((tall) => [-1, 1].every((s) =>
      !map.hidden({ x: p.x + ox * s, y: p.y, z: p.z + oz * s }, tall, { x: out.x + ox * s, y: out.y, z: out.z + oz * s }, tall)));
    if (!fits) continue;
    near = off;
    best = { points: [out, { x: lip.x - e.dx * CLEAR, y: lip.y, z: lip.z - e.dy * CLEAR }], kind: 'ledge', anchor: lip };
  }
  if (best || !bit || d < 0.8) return best;

  // Anywhere else: it holds, and you hang there.
  const hit = at(d);
  // Nothing to bite on past the edge of the map.
  if (hit.x <= 0 || hit.z <= 0 || hit.x >= map.width * TILE || hit.z >= map.height * TILE) return null;
  const back = at(Math.max(0, d - 0.35)), floor = floorAt(hit.y), spot = { x: back.x, y: hit.y - 0.7, z: back.z };
  map.resolve(spot, CONFIG.player.radius, true, floor);
  if (Math.hypot(spot.x - back.x, spot.z - back.z) > 0.6 || map.solidAt(spot.x, spot.z, floor)) return null;
  spot.y = clamp(spot.y, map.ground(spot.x, spot.z, hit.y), ceilingFor(map, spot.x, spot.z, floor));
  // All of you has to get there, not only your eye.
  if (map.hidden(p, 0.3, spot, 0.3)) return null;
  return { points: [spot], kind: 'cling', anchor: hit };
}

/** The highest your feet can be on this storey: room for a curled-up body under the ceiling, if there is one. */
export function ceilingFor(map: VaultMap, x: number, z: number, floor: Floor): number {
  const t = tileOf(x, z);
  if (map.isTunnel(t.x, t.y, floor)) return floor * STOREY;
  return map.isOpen(t.x, t.y, floor) ? Infinity : floor * STOREY + ROOM - 1.05;
}

/** True where there is nothing under your feet on this storey. */
export function overEdge(h: Heist, x: number, z: number, floor: Floor): boolean {
  return floor > 0 && h.map.ground(x, z, floor * STOREY) < floor * STOREY;
}
