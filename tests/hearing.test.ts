import { expect, test } from 'vitest';
import { Hearing, arrives, fall, kept } from '../src/audio/hearing';
import { VaultMap } from '../src/sim/map';
import { estate } from '../src/sim/estate';
import { tower } from '../src/sim/tower';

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
        expect(got.muffle).toBeLessThanOrEqual(1);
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
