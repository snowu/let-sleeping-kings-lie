import { CONFIG } from './config';
import type { Heist } from './heist';
import { Floor, STOREY, TILE, Tile, Vec, floorAt, tileOf } from './map';
import { clamp, forwardX, forwardZ } from './math';

export interface Climb {
  /** Points for your feet to pass through, in order. */
  points: Required<Vec>[];
  down: boolean;
  /** Where the hook bites. */
  anchor: Required<Vec>;
}

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
/** How far your feet stop from an edge, on either side of it. */
const CLEAR = 0.45;

/** An edge between an upper floor tile and an opening beside it. */
export interface Edge { floor: Tile; dx: number; dy: number }

function edges(h: Heist): Edge[] {
  const { map } = h, out: Edge[] = [];
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
    if (!'.v'.includes(map.at(x, y, 1))) continue;
    for (const [dx, dy] of SIDES) if (map.at(x + dx, y + dy, 1) === '_') out.push({ floor: { x, y }, dx, dy });
  }
  return out;
}

/** The point on an edge nearest to `to`, kept clear of its corners. */
function nearestOn(e: Edge, to: Vec): Vec {
  const cx = (e.floor.x + 0.5) * TILE, cz = (e.floor.y + 0.5) * TILE, r = TILE / 2 - 0.4;
  return e.dx
    ? { x: cx + e.dx * (TILE / 2), z: clamp(to.z, cz - r, cz + r) }
    : { x: clamp(to.x, cx - r, cx + r), z: cz + e.dy * (TILE / 2) };
}

/** What the hook would do if you threw it now, looking this way. */
export function aim(h: Heist, yaw: number, pitch: number): Climb | null {
  const p = h.player, c = CONFIG.hook;
  if (p.climb) return null;
  const eye = { x: h.head().x, y: p.y + p.eye, z: h.head().z };
  const dir = { x: forwardX(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: forwardZ(yaw) * Math.cos(pitch) };
  const all = h.edges ??= edges(h);

  // From above, looking down over an edge at your feet: let yourself down it.
  if (floorAt(p.y) && pitch < -0.35) {
    let best: Climb | null = null, near = 1.7;
    for (const e of all) {
      const lip = nearestOn(e, p), dx = lip.x - p.x, dz = lip.z - p.z, d = Math.hypot(dx, dz);
      if (d >= near || e.dx * forwardX(yaw) + e.dy * forwardZ(yaw) < 0.5) continue;
      if (h.map.blocked(p.x, p.z, lip.x, lip.z, true, 1)) continue;
      const x = lip.x + e.dx * CLEAR, z = lip.z + e.dy * CLEAR;
      if (h.map.solidAt(x, z) || h.map.props.some((q) => !q.y && Math.abs(q.x - x) < q.half + 0.3 && Math.abs(q.z - z) < q.half + 0.3)) continue;
      near = d;
      best = { points: [{ x, y: STOREY + 0.05, z }, { x, y: 0, z }], down: true, anchor: { ...lip, y: STOREY } };
    }
    return best;
  }

  let d = 0;
  const at = (k: number) => ({ x: eye.x + dir.x * k, y: eye.y + dir.y * k, z: eye.z + dir.z * k });
  while (d < c.range && !h.map.buried(at(d + 0.1).x, at(d + 0.1).y, at(d + 0.1).z)) d += 0.1;
  // The nearest it comes to each edge on its way, so aiming a little high still catches.
  const path: Required<Vec>[] = [];
  for (let k = 0; k <= d + 0.01; k += 0.2) path.push(at(k));
  path.push(at(d));
  let best: Climb | null = null, near: number = c.grab;
  for (const e of all) {
    let lip = nearestOn(e, eye), off = Infinity;
    for (const q of path) {
      const l = nearestOn(e, q), o = Math.hypot(l.x - q.x, l.z - q.z, STOREY - q.y);
      if (o < off) { off = o; lip = l; }
    }
    if (off >= near || Math.hypot(lip.x - eye.x, lip.z - eye.z) > c.range) continue;
    // You come up through the opening, so you must be on its side of the edge.
    const out = { x: lip.x + e.dx * CLEAR, y: STOREY + 0.05, z: lip.z + e.dy * CLEAR };
    if ((p.x - lip.x) * e.dx + (p.z - lip.z) * e.dy < 0.1) continue;
    // Your whole body has to fit along the way, not only your eye.
    const side = Math.hypot(out.x - p.x, out.z - p.z) || 1, ox = (-(out.z - p.z) / side) * 0.28, oz = ((out.x - p.x) / side) * 0.28;
    const fits = [0.1, 0.9].every((tall) => [-1, 1].every((s) =>
      !h.map.hidden({ x: p.x + ox * s, y: p.y, z: p.z + oz * s }, tall, { x: out.x + ox * s, y: out.y, z: out.z + oz * s }, tall)));
    if (!fits) continue;
    near = off;
    best = { points: [out, { x: lip.x - e.dx * CLEAR, y: STOREY, z: lip.z - e.dy * CLEAR }], down: false, anchor: { ...lip, y: STOREY } };
  }
  return best;
}

/** True while over an opening in the upper floor. */
export function overEdge(h: Heist, x: number, z: number, floor: Floor): boolean {
  const t = tileOf(x, z);
  return floor === 1 && h.map.isOpen(t.x, t.y);
}
