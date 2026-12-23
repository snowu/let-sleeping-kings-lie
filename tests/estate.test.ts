import { describe, expect, test } from 'vitest';
import { CONFIG } from '../src/sim/config';
import { estate } from '../src/sim/estate';
import { Heist, idle } from '../src/sim/heist';
import { STOREY, TILE, floorAt, tileOf } from '../src/sim/map';
import { flood, guardCanEnter } from '../src/sim/path';

describe('the estate', () => {
  const level = estate(), { map } = level;
  test('every torch hangs on a wall and lights open air', () => {
    for (const t of level.torches) {
      const at = tileOf(t.x, t.z), floor = floorAt(t.y), name = `${at.x},${at.y} floor ${floor}`;
      expect(map.at(at.x - t.nx, at.y - t.nz, floor), name).toBe('#');
      expect(map.solidAt(t.x, t.z, floor), name).toBe(false);
    }
  });
  test('every guard can walk their whole round', () => {
    for (const p of level.patrols) {
      const seen = flood(map, p.points[0], Infinity, p.floor);
      for (const t of [...p.points, ...(p.raised ?? [])]) {
        expect(guardCanEnter(map, t.x, t.y, p.floor), `${p.name} ${t.x},${t.y}`).toBe(true);
        expect(seen.has(t.y * map.width + t.x), `${p.name} reaches ${t.x},${t.y}`).toBe(true);
      }
    }
  });
  test('every find lies somewhere you can stand', () => {
    for (const f of level.finds) {
      const t = tileOf(f.x, f.z);
      expect(map.standable(t.x, t.y, f.y! / STOREY), f.name).toBe(true);
    }
  });
  test('ten minutes of quiet: nobody gets stuck, nobody starts at nothing', () => {
    const h = new Heist(estate()), went = h.guards.map(() => new Set<string>());
    h.player.x = 4.5 * TILE;
    for (let i = 0; i < 600 / CONFIG.step; i++) {
      h.step(idle());
      if (i % 30 === 0) h.guards.forEach((g, k) => { expect(g.state, g.name).toBe('patrol'); const t = tileOf(g.x, g.z); went[k].add(`${t.x},${t.y}`); });
    }
    level.patrols.forEach((p, k) => { for (const t of p.points) expect(went[k].has(`${t.x},${t.y}`), `${p.name} got to ${t.x},${t.y}`).toBe(true); });
  }, 60000);
});
