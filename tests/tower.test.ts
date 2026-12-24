import { describe, expect, test } from 'vitest';
import { CONFIG } from '../src/sim/config';
import type { Guard } from '../src/sim/guard';
import { Heist, Input, idle } from '../src/sim/heist';
import { STOREY, floorAt, tileOf } from '../src/sim/map';
import { flood, guardCanEnter } from '../src/sim/path';
import { tower } from '../src/sim/tower';
import { play } from './bot';
import { TOWER_WAYS } from './tower-ways';

const put = (h: Heist, x: number, y: number, floor = 0) => { const p = h.player; p.x = p.px = x * 2 + 1; p.z = p.pz = y * 2 + 1; p.y = p.py = floor * STOREY; };
const only = (h: Heist, name: string): Guard => { const g = h.guards.find((o) => o.name === name)!; h.guards.splice(0, h.guards.length, g); return g; };
const run = (h: Heist, seconds: number, input: Partial<Input> = {}, each?: () => void) => { for (let i = 0; i < seconds * 60 && h.phase === 'playing'; i++) { h.step({ ...idle(h.player.yaw), ...input }); each?.(); } };

describe('the bell tower', () => {
  const level = tower(), { map } = level;
  test('torches hang on walls, guards can walk their rounds, and finds lie where you can stand', () => {
    for (const t of level.torches) {
      const at = tileOf(t.x, t.z), floor = floorAt(t.y), name = `torch ${at.x},${at.y} floor ${floor}`;
      expect(map.at(at.x - t.nx, at.y - t.nz, floor), name).toBe('#');
      expect(map.solidAt(t.x, t.z, floor), name).toBe(false);
    }
    for (const p of level.patrols) {
      const seen = flood(map, p.points[0], Infinity, p.points[0].floor);
      for (const t of [...p.points, ...(p.raised ?? [])]) expect(guardCanEnter(map, t.x, t.y, t.floor) && seen.has(map.id(t.x, t.y, t.floor)), `${p.name} ${t.x},${t.y}`).toBe(true);
    }
    for (const f of level.finds) { const t = tileOf(f.x, f.z); expect(map.standable(t.x, t.y, f.y! / STOREY), f.name).toBe(true); }
  });
  for (const [name, way] of Object.entries(TOWER_WAYS)) test(`the ${name} lead to the crown and out`, () => {
    const h = new Heist(tower());
    h.guards.length = 0;
    expect(play(h, way)).toBe(true);
    expect(h.phase).toBe('won');
  }, 20000);
  test('you walk up the stairs and down again, standing or creeping, and never into their side', () => {
    const h = new Heist(tower()), p = h.player;
    h.guards.length = 0;
    for (const crouch of [false, true]) {
      put(h, 12, 25);
      let last = 0;
      run(h, 9, { ahead: 1, yaw: 0, crouch }, () => { expect(Math.abs(p.y - last)).toBeLessThan(0.1); last = p.y; });
      expect(p.y).toBe(STOREY);
      run(h, 9, { ahead: 1, yaw: Math.PI, crouch });
      expect(p.y).toBe(0);
    }
    put(h, 10, 22);
    run(h, 3, { ahead: 1, yaw: -Math.PI / 2 });
    expect(p.y).toBe(0);
    expect(p.x).toBeLessThan(24);
  });
  test('one guard climbs from the ground to the fifth floor and comes back', () => {
    const h = new Heist(tower()), g = only(h, 'stair');
    put(h, 2, 2);
    const been = new Set<number>();
    run(h, 330, {}, () => been.add(g.floor));
    expect([...been].sort()).toEqual([0, 1, 2, 3, 4, 5]);
    expect(h.light.lanterns[g.lantern].y).toBeCloseTo(g.y, 0);
  }, 30000);
  test('a guard who sees you follows you up the stairs', () => {
    const h = new Heist(tower()), g = only(h, 'nave');
    put(h, 15, 8, 3);
    Object.assign(g, { state: 'chase', awareness: 1, lastKnown: { x: 31, y: 9, z: 17 } });
    let top = 0;
    run(h, 40, {}, () => { top = Math.max(top, g.floor); });
    expect(top).toBe(3);
    expect(h.phase).toBe('caught');
  });
  test('nobody hears you while the bell rings, and everybody can still see', () => {
    const h = new Heist(tower()), g = only(h, 'nave'), { bell } = h.level;
    put(h, 2, 2);
    let tolls = 0, warned = -1;
    run(h, bell!.first + 5, {}, () => { for (const e of h.events) { if (e.type === 'toll') tolls++; if (e.type === 'wind') warned = h.time; } });
    expect(warned).toBeCloseTo(bell!.first - bell!.warns, 1);
    expect(tolls).toBe(3);
    const was = g.awareness;
    h.makeNoise(g, CONFIG.noise.blow, 'blow');
    expect(g.awareness).toBe(was);
    run(h, bell!.lasts);
    expect(h.tolling()).toBe(0);
    h.makeNoise(g, CONFIG.noise.blow, 'blow');
    expect(g.awareness).toBeGreaterThan(was);
  });
  test('taking the crown rings the bell and brings them all up', () => {
    const h = new Heist(tower());
    // The one who never leaves the belfry would catch you at it.
    h.guards.splice(h.guards.findIndex((g) => g.name === 'watcher'), 1);
    put(h, 15, 11, 6);
    h.player.z -= 1.2; h.player.pz = h.player.z;
    h.step({ ...idle(0), crouch: true, use: true });
    expect(h.player.crown).toBe(true);
    run(h, CONFIG.pedestalTime + 0.5, { crouch: true });
    expect(h.raised).toBe(true);
    expect(h.tolling()).toBeGreaterThan(0);
    put(h, 21, 20, 8);
    run(h, 60, { crouch: true });
    expect(h.guards.filter((g) => g.floor >= 4).length).toBeGreaterThanOrEqual(5);
    expect(h.guards.filter((g) => g.name === 'yard' || g.name === 'steps').every((g) => g.floor === 0)).toBe(true);
  }, 20000);
});
