import { expect, test } from 'vitest';
import { Hearing, arrives, fall, kept, seems } from '../src/sim/hearing';
import { VaultMap } from '../src/sim/map';
import { estate } from '../src/sim/estate';
import { tower } from '../src/sim/tower';
import { vault01 } from '../src/sim/vault-01';
import { crypt } from '../src/sim/crypt';
import { Heist, idle } from '../src/sim/heist';

// Two rooms with a wall between, joined by a gap at the bottom. A third is shut off by a door.
const PLAN = ['###########', '#S..#...+.#', '#...#...#.#', '#...#...#.#', '#.......#.#', '###########'].join('\n');
const make = () => new VaultMap([PLAN], { zone: () => 'keep' as never, bare: true });
const ear = (x: number, z: number, y = 1.6) => ({ x, y, z });

test('in plain sight, a sound comes from where it is', () => {
  const h = new Hearing(make());
  h.listen(ear(3, 3));
  expect(h.hear({ x: 7, z: 3 })).toMatchObject({ x: 7, z: 3, muffle: 0 });
});

test('behind a wall, it comes from the gap, from farther off and duller', () => {
  const h = new Hearing(make());
  h.listen(ear(3, 3));
  const got = h.hear({ x: 11, z: 3 });
  expect(got.z).toBeGreaterThan(6);
  expect(got.far).toBeGreaterThan(9);
  expect(got.muffle).toBeGreaterThan(0.2);
  expect(got.muffle).toBeLessThan(1);
});

test('a shut door muffles, and an open one does not', () => {
  const map = make(), h = new Hearing(map);
  h.listen(ear(13, 3));
  const shut = h.hear({ x: 19, z: 7 });
  map.doors[0].t = 1; map.doors[0].open = true;
  h.listen(ear(13, 3));
  const open = h.hear({ x: 19, z: 7 });
  const loud = (o: typeof open) => fall(o.far, 2) * kept(o.muffle);
  expect(loud(open)).toBeGreaterThan(loud(shut) * 1.5);
  expect(h.hear({ x: 19, z: 3 }).muffle).toBe(0);
});

test('twice as far is clearly quieter, all the way out', () => {
  for (const d of [2, 4, 8, 16]) expect(fall(d * 2, 2) / fall(d, 2)).toBeLessThan(0.5);
});

test('every guard on the real maps is heard from somewhere sensible, quickly', () => {
  for (const level of [estate(), tower()]) {
    const h = new Hearing(level.map), took: number[] = [];
    for (let y = 1; y < level.map.height; y += 3) for (let x = 1; x < level.map.width; x += 3) {
      if (!level.map.standable(x, y, 0)) continue;
      const at = ear(x * 2 + 1, y * 2 + 1);
      const start = performance.now();
      h.listen(at);
      for (const p of level.patrols) {
        const e = { x: p.points[0].x * 2 + 1, z: p.points[0].y * 2 + 1, y: (p.floor ?? 0) * 3 }, got = h.hear(e);
        const direct = Math.hypot(e.x - at.x, e.z - at.z, e.y + 1 - at.y);
        expect(got.far).toBeGreaterThanOrEqual(direct - 1e-6);
        expect(got.muffle).toBeGreaterThanOrEqual(0);
        expect(got.muffle).toBeLessThan(6);
        expect(Number.isFinite(got.x + got.y + got.z)).toBe(true);
      }
      took.push(performance.now() - start);
    }
    // Far inside a frame, even on a slow phone. The usual time, so that a busy machine's hiccup is not ours.
    expect(took.sort((a, b) => a - b)[took.length >> 1]).toBeLessThan(8);
  }
});

test('a guard across the grounds is out of earshot, and one in the next room is not', () => {
  const at = (far: number, muffle = 0) => arrives({ x: far, y: 1, z: 0, far, muffle }, 2.2);
  expect(at(20)).toBe(0);
  expect(at(60)).toBe(0);
  expect(at(9)).toBeGreaterThan(0.08);
  // It fades out: there is no line you could step over.
  for (let d = 2; d < 20; d += 0.5) expect(at(d) - at(d + 0.5)).toBeLessThan(0.2);
  expect(at(16)).toBeLessThan(0.02);
});

/** How loud a guard's step is, from a plan of one storey or more. */
const step = (floors: string[], from: [number, number, number?], to: [number, number, number?], change?: (m: VaultMap) => void) => {
  const map = new VaultMap(floors, { zone: () => 'hall' as never, bare: true });
  change?.(map);
  const h = new Hearing(map);
  h.listen(ear(from[0] * 2 + 1, from[1] * 2 + 1, (from[2] ?? 0) * 3 + 1.6));
  return h.hear({ x: to[0] * 2 + 1, z: to[1] * 2 + 1, y: (to[2] ?? 0) * 3 });
};
const loud = (h: ReturnType<typeof step>) => arrives(h, 2.2);

test('more stone lets through less', () => {
  const row = (n: number) => ['#########', `#S.${'#'.repeat(n)}${'.'.repeat(5 - n)}#`, '#########'].join('\n');
  const [none, one, three] = [0, 1, 3].map((n) => loud(step([row(n)], [1, 1], [7, 1])));
  expect(one).toBeLessThan(none * 0.3);
  expect(three).toBeLessThan(one * 0.9);
  expect(three).toBeGreaterThan(0);
});

test('a door is shut, ajar or open, and each is louder than the last', () => {
  const at = (t: number) => loud(step(['#######\n#S.+..#\n#######'], [1, 1], [5, 1], (m) => { m.doors[0].t = t; }));
  expect(at(0.45)).toBeGreaterThan(at(0) * 1.15);
  expect(at(1)).toBeGreaterThan(at(0.45) * 1.15);
});

test('feet on the boards above you are heard, through the floor', () => {
  const plan = '#######\n#S....#\n#.....#\n#######', up = plan.replace('S', '.');
  const boards = step([plan, up], [2, 1], [3, 1, 1]);
  expect(loud(boards)).toBeGreaterThan(0.05);
  expect(boards.y).toBeGreaterThan(3);
});

test('a hedge swallows sound, and a pillar only blunts it', () => {
  const at = (c: string) => step([`#########\n#S.${c.repeat(3)}..#\n#########`], [1, 1], [7, 1]).muffle;
  expect(at('.')).toBe(0);
  expect(at('"')).toBeGreaterThan(0.2);
  expect(at('P')).toBeGreaterThan(0.05);
  expect(at('P')).toBeLessThan(0.3);
});

test('nothing you hear leaps as you walk', () => {
  for (const level of [estate(), tower()]) {
    const h = new Hearing(level.map), m = level.map;
    let moves = 0, leaps = 0;
    level.patrols.slice(0, 12).forEach((p, k) => {
      const f = p.floor ?? 0, g = { x: p.points[0].x * 2 + 1, z: p.points[0].y * 2 + 1, y: f * 3 };
      for (let w = 0; w < 6; w++) {
        const a = k + w * 1.05, b = k * 2.1 + w * 2.3;
        let was = NaN;
        for (let i = 0; i < 50; i++) {
          const x = g.x + Math.cos(a) * 7 + Math.cos(b) * i * 0.1, z = g.z + Math.sin(a) * 7 + Math.sin(b) * i * 0.1, tx = Math.floor(x / 2), ty = Math.floor(z / 2);
          if (!m.standable(tx, ty, f) || m.box(tx, ty, f)) { was = NaN; continue; }
          h.listen(ear(x, z, f * 3 + 1.6));
          const now = 20 * Math.log10(Math.max(0.004, arrives(h.hear(g), 2.2)));
          if (!Number.isNaN(was)) { moves++; if (Math.abs(now - was) > 4) leaps++; }
          was = now;
        }
      }
    });
    expect(moves).toBeGreaterThan(300);
    expect(leaps / moves).toBeLessThan(0.003);
  }
});

test('what you hear of a guard is what he hears of you', () => {
  for (const level of [vault01(), estate(), tower(), crypt()]) {
    const h = new Hearing(level.map), spots = level.patrols.flatMap((p) => p.points.map((t) => ({ x: t.x * 2 + 1, z: t.y * 2 + 1, y: (p.floor ?? 0) * 3 })));
    let pairs = 0, off = 0;
    for (const a of spots.slice(0, 40)) for (const b of spots.slice(0, 40)) {
      if (a === b || Math.hypot(a.x - b.x, a.z - b.z) > 14) continue;
      h.listen({ ...a, y: a.y + 1 }); const there = seems(h.hear(b));
      h.listen({ ...b, y: b.y + 1 }); const back = seems(h.hear(a));
      if (Math.min(there, back) > 14) continue;
      pairs++;
      if (Math.max(there, back) / Math.min(there, back) > 1.25) off++;
    }
    expect(pairs).toBeGreaterThan(8);
    expect(off / pairs).toBeLessThan(0.05);
  }
});

test('a hook in the ceiling or the wall is not heard through the stone it bites', () => {
  const h = new Hearing(vault01().map), g = vault01().patrols[0].points[0], x = g.x * 2 + 1, z = g.y * 2 + 1;
  h.listen(ear(x, z));
  expect(h.hear({ x: x + 0.3, z, y: 2.6 }).muffle).toBeLessThan(0.05);
});

test('a shout brings those who can hear it: stone is in its way, and the great bell drowns it', () => {
  const h = new Heist(vault01()), [a, b] = h.guards, at = (g: typeof a, x: number, y: number) => Object.assign(g, { x: x * 2 + 1, z: y * 2 + 1, y: 0 });
  at(a, 8, 5); at(b, 13, 5);
  expect(h.hearShout(a)).toContain(b);
  expect(h.hearShout(a)).not.toContain(a);
  const t = new Heist(tower()), [c, d] = t.guards;
  Object.assign(d, { x: c.x + 1, y: c.y, z: c.z });
  expect(t.hearShout(c)).toContain(d);
  while (!t.tolling()) t.step({ ...idle(), crouch: true });
  expect(t.hearShout(c)).toEqual([]);
});

test('while he sees you run, he keeps calling', () => {
  const h = new Heist(vault01()), g = h.guards[0], p = h.player;
  h.guards.length = 1;
  Object.assign(g, { x: 15, z: 11, y: 0, yaw: -Math.PI / 2, awareness: 1, lastKnown: { x: 25, y: 0, z: 11 } });
  Object.assign(p, { x: 25, px: 25, z: 11, pz: 11 });
  let calls = 0;
  for (let i = 0; i < 60 * 6 && h.phase === 'playing'; i++) {
    // Out of reach, but always in sight.
    Object.assign(p, { x: Math.min(33, g.x + 4), z: 11 });
    h.step(idle());
    calls += h.events.filter((e) => e.type === 'call').length;
  }
  expect(calls).toBeGreaterThanOrEqual(1);
  expect(calls).toBeLessThan(4);
});
