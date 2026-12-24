import { expect, test } from 'vitest';
import { CONFIG } from '../src/sim/config';
import { Heist, idle } from '../src/sim/heist';
import { NOON } from '../src/sim/noon';
import { centre } from '../src/sim/map';
import { wrap, yawTo } from '../src/sim/math';
import { findPath } from '../src/sim/path';
import { run as record } from '../src/sim/records';

type Ways = [number, number][];
const IN: Ways = [[5, 24], [4, 21], [4, 19], [4, 17], [4, 14], [4, 12], [8, 12], [8, 10], [8, 7], [8, 6.6]];
/** Goes from tile to tile. `careful`: stops dead whenever someone who could see it is looking. */
function play(ways: Ways, careful: boolean, limit = 300, fast = false): Heist {
  const h = new Heist(NOON.make()), p = h.player;
  let k = 0, slow = 0, stopped = false, left = 0;
  while (h.phase === 'playing' && h.time < limit) {
    const to = k < ways.length ? centre({ x: ways[k][0], y: ways[k][1] }) : null;
    if (to && Math.hypot(to.x - p.x, to.z - p.z) < 0.35) { k++; continue; }
    const yaw = to ? yawTo(to.x - p.x, to.z - p.z) : p.yaw;
    // A person takes a moment to see that someone is looking, and another to trust that they are not.
    const looked = h.dreamers.some((d) => d.watching);
    slow = looked === stopped ? 0 : slow + CONFIG.step;
    if (slow > 0.25) { stopped = looked; slow = 0; }
    // Nor would they step out in front of someone who is walking that way.
    const ahead = !!to && h.dreamers.some((d) => d.walks && Math.hypot(d.x - to.x, d.z - to.z) < 7 && Math.abs(wrap(yawTo(to.x - d.x, to.z - d.z) - d.yaw)) < 1);
    if (!ahead) left = k;
    const act = h.action();
    h.step({ ...idle(yaw), ahead: careful && (stopped || left < k) ? 0 : 1, run: fast, use: act?.kind === 'crown' || act?.kind === 'exit' });
  }
  return h;
}

test('standing still at the start is safe for as long as you like', () => {
  const h = play([[8, 25]], true, 60);
  expect(h.phase).toBe('playing');
  expect(h.timesSeen).toBe(0);
});

test('running straight for the crown wakes the dream', () => {
  for (const ways of [IN, [[8, 22], [11, 20], [11, 18], [8, 11], [8, 7]] as Ways]) expect(play([...ways, ...[...ways].reverse(), [8, 25]], false, 300, true).phase).toBe('caught');
});

test('moving only while nobody looks brings the crown out', () => {
  const h = play([...IN, ...[...IN].reverse(), [8, 25]], true);
  expect(h.phase).toBe('won');
  expect(h.time).toBeLessThan(300);
  expect(record(h)).toMatchObject({ lootOf: 3, roomsOf: 0 });
  expect(h.timesSeen).toBeLessThan(3);
});

test('every apple can be reached, and there is no dark, no bow and no hook', () => {
  const h = new Heist(NOON.make());
  for (const f of h.level.finds) expect(findPath(h.map, h.player, f).length).toBeGreaterThan(0);
  for (let x = 3; x < 31; x += 1) expect(h.lightAt(x, 30)).toBe(1);
  h.step({ ...idle(0), draw: true, hook: true, torch: true, pitch: 0.6 });
  expect([h.player.drawn, h.player.torch, h.player.climb]).toEqual([0, false, null]);
});
