import { Heist, idle } from '../src/sim/heist';
import { centre } from '../src/sim/map';
import { yawTo } from '../src/sim/math';
import { testDead } from '../src/sim/test-dead';

/** How someone crosses the room. `patient`: they stop dead while one of the dead is listening for them, and step round one that is near. */
export interface Way { pace: 'run' | 'walk' | 'creep'; torch?: boolean; patient?: boolean; wait?: number; limit?: number; noGuard?: boolean;
  /** Lights the braziers on the way in. */
  braziers?: boolean }

export function cross(w: Way, seed: number): Heist & { by?: string } {
  const h = new Heist(testDead(), seed) as Heist & { by?: string }, p = h.player;
  if (w.noGuard) h.guards[0].takeDown();
  let k = 0;
  const line = [...[3, 5, 7, 9, 11, 13, 15, 17, 19.2]], ways = [...line, ...[...line].reverse(), 1].map((x, i) => ({ x, y: w.braziers && i < line.length && (x === 7 || x === 15) ? 7 : 6 }));
  while (h.phase === 'playing' && h.time < (w.limit ?? 240)) {
    const to = centre(ways[Math.min(k, ways.length - 1)]);
    const crownNext = k === line.length && !p.crown;
    if (!crownNext && k < ways.length - 1 && Math.hypot(to.x - p.x, to.z - p.z) < 0.9) { k++; continue; }
    let dx = to.x - p.x, dz = to.z - p.z, still = h.time < (w.wait ?? 0);
    if (w.patient) for (const d of h.dead) {
      const ax = p.x - d.x, az = p.z - d.z, far = Math.hypot(ax, az);
      if (far < 6 && (d.state === 'hunt' || d.state === 'grope')) still = true;
      // Seen, or heard, close by: go round.
      else if (far < 4) { const l = Math.hypot(dx, dz) || 1, push = (4 - far) * 0.9; dx = dx / l + (ax / far) * push; dz = dz / l + (az / far) * push; }
    }
    const act = h.action(), cold = w.braziers && p.torch ? h.light.torches.find((t) => t.brazier && !t.lit && Math.hypot(t.x - p.x, t.z - p.z) < 2.6) : undefined;
    if (cold) { dx = cold.x - p.x; dz = cold.z - p.z; }
    const aim = crownNext ? centre(h.map.crown) : null;
    h.step({ ...idle(aim ? yawTo(aim.x - p.x, aim.z - p.z) : yawTo(dx, dz)), ahead: still || (aim && act?.kind === 'crown') ? 0 : 1, run: w.pace === 'run', crouch: w.pace === 'creep', torch: !!w.torch && h.time === 0, use: act?.kind === 'crown' || act?.kind === 'exit' || (!!w.braziers && act?.kind === 'light') });
    for (const e of h.events) if (e.type === 'taken') h.by = 'dead'; else if (e.type === 'caught') h.by = 'guard';
  }
  return h;
}
