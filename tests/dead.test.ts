import { expect, test } from 'vitest';
import { CONFIG } from '../src/sim/config';
import { Heist, idle } from '../src/sim/heist';
import { testDead } from '../src/sim/test-dead';
import { type Way, cross } from './dead-ways';

const put = (o: { x: number; z: number; px: number; pz: number }, x: number, z: number) => Object.assign(o, { x, z, px: x, pz: z });
/** The hall, the guard asleep, one of the dead at (x, z) and the other far off. */
function hall(x: number, z: number, you = 20): Heist {
  const h = new Heist(testDead());
  h.guards[0].takeDown();
  put(h.dead[0], x, z); put(h.dead[1], 41, 9.5); put(h.player, you, 13);
  return h;
}
const run = (h: Heist, seconds: number, each: () => void = () => {}, input = {}) => { for (let t = 0; t < seconds && h.phase === 'playing'; t += CONFIG.step) { h.step({ ...idle(0), crouch: true, ...input }); each(); } };
const won = (w: Way) => Array.from({ length: 12 }, (_, i) => cross({ ...w, wait: (i % 8) * 4 }, i + 1)).filter((h) => h.phase === 'won').length;

test('they come to a noise, and lose you if you keep still', () => {
  const h = hall(28, 13);
  h.makeNoise(h.player, 7, 'step');
  let near = 99;
  expect(h.dead[0].state).toBe('hunt');
  run(h, 6, () => { near = Math.min(near, h.dead[0].x - h.player.x); });
  expect(h.phase).toBe('playing');
  expect(near).toBeLessThan(3);
});

test('a sound at arm’s length is the end of you', () => {
  const h = hall(21.8, 13);
  h.makeNoise(h.player, 2, 'step');
  run(h, 3);
  expect(h.phase).toBe('caught');
  expect(h.events.some((e) => e.type === 'taken')).toBe(true);
});

test('they back out of your light, and wait at the edge of it', () => {
  const h = hall(22.5, 13);
  h.step({ ...idle(0), torch: true });
  run(h, 20, () => { if (h.time % 2 < CONFIG.step) h.makeNoise(h.player, 7, 'step'); });
  expect(h.phase).toBe('playing');
  for (const d of h.dead) expect(h.lightAt(d.x, d.z)).toBeLessThan(CONFIG.dead.bears + 0.06);
});

test('running all but blows your torch out', () => {
  const h = hall(38, 9, 6);
  h.step({ ...idle(-Math.PI / 2), torch: true });
  run(h, 1.5, () => {}, { yaw: -Math.PI / 2, ahead: 1, run: true, crouch: false });
  expect(h.player.flare).toBeLessThan(0.4);
});

test('the crown puts your torch out, and it will not catch again', () => {
  const h = hall(10, 9, 40);
  put(h.player, 39.6, 13);
  h.step({ ...idle(-Math.PI / 2), torch: true });
  h.step({ ...idle(-Math.PI / 2), use: true });
  expect([h.player.crown, h.player.torch]).toEqual([true, false]);
  h.step({ ...idle(-Math.PI / 2), torch: true });
  expect(h.player.torch).toBe(false);
});

test('a brazier wants a flame, and then it is safe to stand by', () => {
  const h = hall(38, 9), b = h.light.torches[3];
  put(h.player, b.x, b.z - 1.2);
  h.step({ ...idle(Math.PI), use: true });
  expect(b.lit).toBe(false);
  h.step({ ...idle(Math.PI), torch: true });
  h.step({ ...idle(Math.PI), use: true });
  expect(b.lit).toBe(true);
  h.step({ ...idle(Math.PI), torch: true });
  expect(h.lightAt(h.player.x, h.player.z)).toBeGreaterThan(CONFIG.dead.bears);
});

test('a guard who loses his light beside the dead runs, and comes back with it lit', () => {
  const h = new Heist(testDead()), g = h.guards[0];
  put(h.player, 3, 17); put(g, 22, 13); put(h.dead[0], 25, 13);
  h.light.lanterns[0].lit = false;
  let ran = false;
  run(h, 9, () => { ran ||= h.events.some((e) => e.type === 'fright'); });
  expect(ran).toBe(true);
  expect(h.light.lanterns[0].lit).toBe(true);
  expect(g.z).toBeLessThan(7);
});

test('walking blind loses, patience mostly wins', () => {
  expect(won({ pace: 'walk' })).toBeLessThan(3);
  expect(won({ pace: 'creep', patient: true })).toBeGreaterThan(6);
}, 30000);
test('no light is a sure way through', () => {
  for (const pace of ['walk', 'run'] as const) expect(won({ pace, torch: true })).toBeLessThan(8);
}, 30000);
