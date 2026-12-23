import { CONFIG } from '../src/sim/config';
import { Heist, idle } from '../src/sim/heist';
import { Vec, centre, tileOf } from '../src/sim/map';
import { Rng, yawTo } from '../src/sim/math';
import { findPath, flood, walkClear } from '../src/sim/path';

/**
 * Someone running for it: a moment late to react, choosing somewhere they can
 * reach first that is dark and out of sight, opening doors, then creeping.
 * Not clever: no arrows, no takedowns, no tunnel.
 */
export function flee(h: Heist, seconds = 60): 'caught' | 'away' | 'hunted' {
  const p = h.player, map = h.map;
  let path: Vec[] = [], think = 0, stay = 0;
  for (let t = 0; t < seconds && h.phase === 'playing'; t += CONFIG.step) {
    const awake = h.guards.filter((g) => g.state !== 'down');
    if (t > 1 && awake.every((g) => g.state === 'patrol')) return 'away';
    if (t < 0.4) { h.step(idle(p.yaw)); continue; }
    const chased = awake.some((g) => g.state === 'chase');
    const inView = awake.some((g) => !map.blocked(g.x, g.z, p.x, p.z));
    think -= CONFIG.step;
    if (think <= 0) {
      think = chased ? 0.6 : 2;
      // The guard upstairs cannot come down.
      const mine = flood(map, tileOf(p.x, p.z), 16), theirs = awake.filter((g) => !g.floor).map((g) => flood(map, tileOf(g.x, g.z)));
      let best = -Infinity, to: Vec | null = null;
      for (const [k, v] of mine) {
        const c = centre({ x: k % map.width, y: Math.floor(k / map.width) });
        const lead = Math.min(...theirs.map((f) => f.get(k)?.steps ?? 40)) - v.steps;
        if (lead <= 0) continue;
        // They know the map: the guardroom and the stub off the corridor are traps.
        const trap = c.x > 32 || (c.x > 30 && c.z > 16);
        const hidden = awake.every((g) => map.blocked(g.x, g.z, c.x, c.z));
        const score = Math.min(lead, 8) + v.steps * (chased ? 0.3 : -0.4) + (hidden ? 5 : 0) - (trap ? 8 : 0) + (1 - h.lightAt(c.x, c.z)) * 3;
        if (score > best) { best = score; to = c; }
      }
      stay = !chased && !inView ? 1 : 0;
      path = to ? findPath(map, p, to) : [];
    }
    while (path.length > 1 && walkClear(map, p, path[1])) path.shift();
    if (path[0] && Math.hypot(path[0].x - p.x, path[0].z - p.z) < 0.25) path.shift();
    const next = path[0];
    if (!next || stay) { h.step({ ...idle(p.yaw), crouch: true }); continue; }
    const yaw = yawTo(next.x - p.x, next.z - p.z), a = h.action();
    h.step({ ...idle(yaw), ahead: 1, run: chased, crouch: !chased, use: a?.kind === 'door' && !a.door.open && !a.door.locked });
  }
  return h.phase === 'caught' ? 'caught' : 'hunted';
}

/** Heists where a guard on their rounds has just spotted you in the open, between `near` and `far` metres off. */
export function* spotted(near: number, far: number, count: number): Generator<Heist> {
  const rng = new Rng(near * 100 + far);
  for (let made = 0, tries = 0; made < count && tries < count * 60; tries++) {
    const h = new Heist(undefined, tries + 1);
    h.player.x = 45; h.player.z = 13; // out of the way, in the tunnel
    for (let i = Math.floor(rng.next() * 60 * 50); i > 0; i--) h.step({ ...idle(), crouch: true });
    const spots: Vec[] = [];
    const g = h.guards[Math.floor(rng.next() * 2)];
    for (let y = 1; y < 10; y++) for (let x = 6; x < 21; x++) {
      if (!'.'.includes(h.map.at(x, y)) || (x > 15 && y < 4)) continue;
      const c = centre({ x, y }), d = Math.hypot(c.x - g.x, c.z - g.z);
      const off = Math.cos(g.yaw - yawTo(c.x - g.x, c.z - g.z));
      if (d >= near && d < far && off > 0.6 && !h.map.blocked(g.x, g.z, c.x, c.z)) spots.push(c);
    }
    if (!spots.length) continue;
    const s = spots[Math.floor(rng.next() * spots.length)], p = h.player;
    p.x = p.px = s.x; p.z = p.pz = s.z; p.yaw = yawTo(g.x - s.x, g.z - s.z);
    g.awareness = 1;
    g.lastKnown = { ...s };
    made++;
    yield h;
  }
}
