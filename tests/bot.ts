import { CONFIG } from '../src/sim/config';
import { Action, Heist, Input, idle } from '../src/sim/heist';
import { centre } from '../src/sim/map';
import { yawTo } from '../src/sim/math';
import { vault01 } from '../src/sim/vault-01';

/** One thing for the bot to do. Tiles are map tiles; `ox`, `oz` shift within one, in metres. */
export type Order =
  | { go: [number, number]; ox?: number; oz?: number; gait?: 'crouch' | 'walk' | 'run' }
  | { use: Action['kind']; at: [number, number] }
  | { wait: number }
  | { torch: true }
  /** Throw the hook at an upper tile's edge, or let yourself down into an opening. */
  | { hook: [number, number]; floor?: number } | { lower: [number, number] }
  /** Bite the wall this way, this steeply, and hang there. */
  | { cling: [number, number]; pitch: number };

/** Seconds to wait before an order, and how fast to go, by the order's place in the list. */
export interface Timing { waits: Record<number, number>; gaits: Record<number, string> }
/** The orders of a way, with its timing put in. */
export const timed = (orders: Order[], t: Timing): Order[] => orders.flatMap((o, i): Order[] => {
  const paced = t.gaits[i] ? ({ ...o, gait: t.gaits[i] } as Order) : o;
  return t.waits[i] ? [{ wait: t.waits[i] }, paced] : [paced];
});

/** A vault with its guards sent home, for checking routes on their own. */
export function emptyVault(): Heist {
  const h = new Heist(vault01());
  h.guards.length = 0;
  return h;
}

/** Plays through the same Input a person uses. Returns false if it gets stuck or caught. */
export function play(h: Heist, orders: Order[], watch?: (h: Heist) => boolean): boolean {
  let crouch = h.player.crouched, yaw = h.player.yaw;
  const step = (input: Partial<Input>): boolean => {
    h.step({ ...idle(yaw), crouch, ...input });
    return h.phase !== 'caught' && (!watch || watch(h));
  };
  for (const o of orders) {
    if ('wait' in o) {
      for (let i = Math.round(o.wait / CONFIG.step); i > 0; i--) if (!step({})) return false;
    } else if ('torch' in o) {
      if (!step({ torch: true })) return false;
    } else if ('hook' in o || 'lower' in o) {
      const down = 'lower' in o, to = down ? o.lower : o.hook, c = centre({ x: to[0], y: to[1] });
      yaw = yawTo(c.x - h.player.x, c.z - h.player.z);
      // Where the edge is: a metre short of the middle of the tile.
      const d = Math.max(0.3, Math.hypot(c.x - h.player.x, c.z - h.player.z) - 1);
      const pitch = down ? -0.9 : Math.atan2(('floor' in o ? o.floor ?? 1 : 1) * 3 - h.player.y - h.player.eye, d);
      crouch = true;
      if (!step({ hook: true, pitch }) || !h.player.climb) return false;
      while (h.player.climb) if (!step({})) return false;
    } else if ('cling' in o) {
      const c = centre({ x: o.cling[0], y: o.cling[1] });
      yaw = yawTo(c.x - h.player.x, c.z - h.player.z);
      if (!step({ hook: true, pitch: o.pitch }) || !h.player.climb) return false;
      while (h.player.climb) if (!step({})) return false;
    } else if ('go' in o) {
      const c = centre({ x: o.go[0], y: o.go[1] }), to = { x: c.x + (o.ox ?? 0), z: c.z + (o.oz ?? 0) };
      const gait = o.gait ?? 'crouch';
      crouch = gait === 'crouch';
      let ticks = 0;
      while (Math.hypot(to.x - h.player.x, to.z - h.player.z) > 0.12) {
        yaw = yawTo(to.x - h.player.x, to.z - h.player.z);
        if (!step({ ahead: 1, run: gait === 'run' }) || ++ticks > 60 * 60) return false;
      }
    } else {
      const c = centre({ x: o.at[0], y: o.at[1] });
      yaw = yawTo(c.x - h.player.x, c.z - h.player.z);
      if (!step({})) return false;
      if (h.action()?.kind !== o.use) return false;
      if (!step({ use: true })) return false;
      // A door takes a moment to swing and an arm a moment to draw back.
      for (let i = 0; i < 45 && h.phase === 'playing'; i++) if (!step({})) return false;
    }
  }
  return true;
}
