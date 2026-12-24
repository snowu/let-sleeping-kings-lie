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
        expect(seen.has(map.id(t.x, t.y, p.floor)), `${p.name} reaches ${t.x},${t.y}`).toBe(true);
      }
    }
  });
  test('every find lies somewhere you can stand', () => {
    for (const f of level.finds) {
      const t = tileOf(f.x, f.z);
      expect(map.standable(t.x, t.y, f.y! / STOREY), f.name).toBe(true);
    }
  });
  test('the chapel echoes', () => {
    const h = new Heist(estate());
    h.makeNoise({ x: 22, z: 22 }, 5, 'step');
    expect(h.noise.radius).toBe(5 * CONFIG.noise.echoFactor);
    h.makeNoise({ x: 42, z: 80 }, 5, 'step');
    expect(h.noise.radius).toBe(5);
  });
  test('a hearth cannot be put out, and a lantern can', () => {
    const h = new Heist(estate());
    const shoot = (t: { x: number; y: number; z: number }) => h.land({ kind: 'water', x: t.x, y: t.y + 1.45, z: t.z, px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0, rest: false, rattle: 0, gone: false }, null);
    const hearth = h.light.torches.find((t) => t.hearth)!, [lantern] = h.light.lanterns;
    shoot(hearth); shoot(lantern);
    expect(hearth.lit).toBe(true);
    expect(lantern.lit).toBe(false);
  });
  test('a lantern lights the rafters over it, moves with its bearer, and leaves no light behind', () => {
    const h = new Heist(estate()), k = h.guards.findIndex((g) => g.name === 'chapel'), g = h.guards[k];
    expect(h.light.at(g.x, g.z, 1)).toBeGreaterThan(0.2);
    for (let i = 0; i < 20 / CONFIG.step; i++) h.step(idle());
    const t = h.light.lanterns[g.lantern];
    expect(Math.hypot(t.x - g.x, t.z - g.z)).toBeLessThan(CONFIG.light.cell);
    // The same as if it had been baked here from the start.
    const now = h.light.total.slice();
    h.light.sources.forEach((_, i) => h.light.rebake(i));
    expect(h.light.total.every((v, i) => v === now[i])).toBe(true);
    g.takeDown();
    h.step(idle());
    expect(t.lit).toBe(false);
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
