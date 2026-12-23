import { CONFIG } from './config';
import type { Heist } from './heist';
import { TILE, tileOf } from './map';

/**
 * Water puts flames out. Moss grows a quiet patch of floor. Noise rattles where
 * it lands, and can be picked up again. Fire burns a guard, lights a torch, or
 * burns on the floor for a while.
 */
export const ARROWS = ['water', 'moss', 'noise', 'fire'] as const;
export type ArrowKind = (typeof ARROWS)[number];

export interface Arrow {
  kind: ArrowKind;
  x: number; y: number; z: number;
  px: number; py: number; pz: number;
  vx: number; vy: number; vz: number;
  /** Lying where it fell. Only a noise arrow survives its landing. */
  rest: boolean;
  /** Seconds of rattling left. */
  rattle: number;
  gone: boolean;
}

/** The height of the ceiling, or of the lintel over a door or a tunnel. */
function roof(h: Heist, x: number, z: number): number {
  const t = tileOf(x, z);
  if (h.map.isTunnel(t.x, t.y)) return 1.2;
  const door = h.map.doorAt(t.x, t.y);
  if (!door) return 2.6;
  const through = door.ns ? z - (t.y + 0.5) * TILE : x - (t.x + 0.5) * TILE;
  return Math.abs(through) < 0.25 ? 2.1 : 2.6;
}

/** Moves an arrow in steps shorter than a door is thick, so it cannot skip through one. */
export function fly(h: Heist, a: Arrow, dt: number): void {
  a.px = a.x; a.py = a.y; a.pz = a.z;
  if (a.rest) {
    if (a.rattle <= 0) return;
    const before = Math.ceil(a.rattle / CONFIG.bow.rattleEvery);
    a.rattle -= dt;
    if (Math.ceil(a.rattle / CONFIG.bow.rattleEvery) < before) h.rattle(a);
    return;
  }
  a.vy -= CONFIG.bow.gravity * dt;
  const speed = Math.hypot(a.vx, a.vy, a.vz), n = Math.ceil((speed * dt) / 0.05), s = dt / n;
  for (let i = 0; i < n; i++) {
    const x = a.x + a.vx * s, y = a.y + a.vy * s, z = a.z + a.vz * s;
    const guard = h.guards.find((g) => g.state !== 'down' && y < 1.9 && Math.hypot(g.x - x, g.z - z) < 0.42);
    const prop = h.map.props.some((q) => y < 0.8 && Math.abs(q.x - x) < q.half && Math.abs(q.z - z) < q.half);
    if (guard || prop || y <= 0.03 || y >= roof(h, x, z) || h.map.solidAt(x, z)) {
      // It stops at the last clear point, so whatever it makes is on this side of the wall.
      h.land(a, guard ?? null);
      return;
    }
    a.x = x; a.y = y; a.z = z;
  }
}
