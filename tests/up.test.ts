import { describe, expect, test } from 'vitest';
import { CONFIG } from '../src/sim/config';
import { Heist, idle } from '../src/sim/heist';
import { Vec, centre } from '../src/sim/map';
import { yawTo } from '../src/sim/math';
import { emptyVault, play } from './bot';

const place = (e: Vec, p: Vec, y = 0) => { e.x = p.x; e.z = p.z; e.y = y; };
const at = (x: number, y: number, up = false) => ({ ...centre({ x, y }), y: up ? 3 : 0 });

describe('the floor above', () => {
  test('you see between floors only through an opening', () => {
    const { map } = emptyVault();
    // From the open hall up to the balcony's edge; but not to someone standing over your head.
    expect(map.hidden(at(9, 1), 1.6, at(6, 1, true), 1.4)).toBe(false);
    expect(map.hidden(at(9, 3), 1.6, at(9, 3, true), 1.4)).toBe(true);
    expect(map.hidden(at(2, 2), 1.6, at(6, 2, true), 1.4)).toBe(true);
    expect(map.hidden(at(20, 3), 1.6, at(20, 3, true), 1.4)).toBe(false);
  });

  test('a torch below does not light the boards above it, and one above does not leak down', () => {
    const h = emptyVault();
    h.light.torches.forEach((t) => { t.lit = !t.y; });
    expect(h.lightAt(at(15, 1).x, at(15, 1).z)).toBeGreaterThan(0.1);
    expect(h.lightAt(at(15, 1).x, at(15, 1).z, 1)).toBe(0);
    h.light.torches.forEach((t) => { t.lit = !!t.y; });
    expect(h.lightAt(at(19, 1).x, at(19, 1).z, 1)).toBeGreaterThan(0.3);
    expect(h.lightAt(at(18, 1).x, at(18, 1).z)).toBe(0);
  });

  test('the hook takes you up, makes a noise, and lets you down in silence', () => {
    const h = emptyVault(), p = h.player;
    place(p, at(8, 1));
    expect(play(h, [{ hook: [6, 1] }])).toBe(true);
    expect(p.y).toBe(3);
    expect(h.noise.radius).toBe(CONFIG.noise.hook);
    h.noise.radius = 0;
    expect(play(h, [{ lower: [7, 1] }])).toBe(true);
    expect(p.y).toBe(0);
    expect(h.noise.radius).toBe(0);
  });

  test('the hook holds anywhere, and you hang there until you let go', () => {
    const h = new Heist(), p = h.player;
    h.guards.length = 0;
    place(p, at(9, 1));
    // The north wall of the hall, high up, away from any ledge.
    h.step({ ...idle(yawTo(0, -1)), pitch: 1.1, hook: true });
    expect(p.climb?.kind).toBe('cling');
    for (let i = 0; i < 120; i++) h.step(idle());
    expect(p.hang).not.toBeNull();
    const high = p.y;
    expect(high).toBeGreaterThan(0.8);
    for (let i = 0; i < 600; i++) h.step(idle());
    expect(p.y).toBe(high);
    h.noise.radius = 0;
    for (let i = 0; i < 600 && p.hang; i++) h.step({ ...idle(), ahead: -1 });
    expect(p.y).toBe(0);
    // Hanging still is silent. The rope creaks when you move on it.
    expect(h.noise.radius).toBe(CONFIG.noise.creak);
  });

  test('creeping stops at an edge, walking goes over it, and it is loud', () => {
    const go = (crouch: boolean) => {
      const h = emptyVault();
      place(h.player, at(6, 1, true), 3);
      for (let i = 0; i < 120; i++) h.step({ ...idle(yawTo(1, 0)), ahead: 1, crouch });
      return h;
    };
    expect(go(true).player.y).toBe(3);
    const fell = go(false);
    expect(fell.player.y).toBe(0);
    expect(CONFIG.noise.fall).toBeGreaterThan(CONFIG.noise.walk);
  });

  test('drop on a guard and they go down', () => {
    const h = new Heist(), g = h.guards[0];
    h.guards.splice(1);
    g.step = () => {};
    place(h.player, at(11, 3, true), 3);
    place(g, at(11, 2));
    for (let i = 0; i < 90; i++) h.step({ ...idle(yawTo(0, -1)), ahead: h.player.y === 3 ? 1 : 0 });
    expect(g.state).toBe('down');
    expect(h.takedowns).toBe(1);
  });

  test('or come down the rope on them, out of the vent over the guardroom', () => {
    const h = new Heist(), g = h.guards[1];
    h.guards.splice(0, 3, g);
    g.step = () => {};
    place(h.player, at(17, 5, true), 3);
    place(g, at(18, 5));
    expect(play(h, [{ go: [17, 5], ox: 0.6 }, { lower: [18, 5] }])).toBe(true);
    expect(h.player.y).toBe(0);
    expect(g.state).toBe('down');
  });

  test('the guard upstairs stays upstairs, whatever they hear', () => {
    const h = new Heist(), c = h.guards.find((g) => g.floor)!;
    for (let i = 0; i < 60 * 90; i++) {
      if (i % 300 === 0) h.makeNoise({ x: 5 + (i % 40), z: 8 }, 20, 'blow');
      h.step(idle());
      const tile = h.map.at(Math.floor(c.x / 2), Math.floor(c.z / 2), 1);
      expect(tile).toBe('.');
    }
  });
});

describe('secret rooms', () => {
  test('both can be found, and hold what they should', () => {
    const h = emptyVault();
    expect(play(h, [
      { go: [3, 3] }, { go: [3, 7] }, { go: [7, 7] }, { go: [7, 9] }, { go: [1, 9], ox: 0.4 }, { go: [1, 9], ox: 0.4, oz: -0.6 }, { use: 'secret', at: [1, 8] },
      { go: [1, 8], ox: 0.2, oz: -0.7 }, { use: 'find', at: [1, 7] }, { go: [1, 7], oz: -0.6 }, { use: 'find', at: [1, 6] },
      { go: [1, 9], ox: 0.4 }, { go: [4, 9] }, { hook: [4, 8] }, { go: [4, 5] }, { go: [6, 5] }, { go: [6, 3], ox: -0.6 }, { use: 'secret', at: [5, 3] },
      { go: [4, 3], ox: -0.6 }, { use: 'find', at: [3, 3] }, { go: [3, 3], ox: -0.6 }, { use: 'find', at: [2, 3] },
    ])).toBe(true);
    expect(h.player.quiver.sleep).toBe(2);
    expect(h.player.boots).toBe(true);
    expect(h.level.finds.every((f) => f.taken)).toBe(true);
  });

  test('sleep wears off, but a real takedown does not', () => {
    const h = new Heist(), [a, b] = h.guards;
    a.takeDown(CONFIG.bow.sleepTime);
    b.takeDown();
    for (let i = 0; i < 60 * (CONFIG.bow.sleepTime - 1); i++) h.step(idle());
    expect(a.state).toBe('down');
    for (let i = 0; i < 120; i++) h.step(idle());
    expect(a.state).toBe('search');
    expect(b.state).toBe('down');
  });
});

test('skipping torches that cannot see a door changes nothing', () => {
  const h = emptyVault();
  for (const d of h.map.doors) for (const t of [1, 0]) {
    d.t = t;
    h.light.changed(d);
    const quick = h.light.total.slice();
    h.light.sources.forEach((_, i) => h.light.rebake(i));
    expect(h.light.total.every((v, k) => v === quick[k])).toBe(true);
  }
});
