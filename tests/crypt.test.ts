import { expect, test } from 'vitest';
import { crypt } from '../src/sim/crypt';
import { CONFIG } from '../src/sim/config';
import { Heist, idle } from '../src/sim/heist';
import { floorAt, tileOf } from '../src/sim/map';
import { play, timed } from './bot';
import { CRYPT_TIMING, CRYPT_WAYS } from './crypt-ways';

/** Which tiles each way treads, with nobody about but the king. */
const trod: Record<string, Set<string>> = {};
for (const [name, way] of Object.entries(CRYPT_WAYS)) test(`the ${name}: all the way down, and home before he catches you`, () => {
  const h = new Heist(crypt()), on = (trod[name] = new Set<string>()); h.guards.length = 0; h.dead.length = 0;
  for (const [i, o] of way.entries()) if (!play(h, [o], ({ player: p }) => { const t = tileOf(p.x, p.z); on.add(`${t.x},${t.y},${floorAt(p.y)}`); return true; })) throw new Error(`${i} ${JSON.stringify(o)} at ${(h.player.x / 2).toFixed(1)},${(h.player.y).toFixed(1)},${(h.player.z / 2).toFixed(1)} ${h.phase} ${JSON.stringify(h.action()?.kind)}`);
  expect(h.phase).toBe('won');
  expect(h.king!.awake).toBe(true);
  expect(h.player.key).toBe(name === 'stair');
});
test('the four ways are four ways: hardly a step of any is on another', () => {
  for (const a of Object.keys(trod)) for (const b of Object.keys(trod)) if (a !== b) {
    const both = [...trod[a]].filter((t) => trod[b].has(t)).length / trod[a].size;
    expect(both).toBeLessThan(0.15);
  }
});

/** With everybody about. If one fails after tuning, run `npm run find-ways`. */
for (const [name, way] of Object.entries(CRYPT_WAYS)) test(`the crown can be had unseen by the ${name}`, () => {
  const h = new Heist(crypt());
  expect(play(h, timed(way, CRYPT_TIMING[name]))).toBe(true);
  expect(h.phase).toBe('won');
  expect(h.timesSeen).toBe(0);
  expect(h.takedowns).toBe(0);
}, 30000);

/** You at a tile, and nobody else but the king. */
function alone(x: number, y: number, floor = 0): Heist {
  const h = new Heist(crypt()), p = h.player; h.guards.length = 0; h.dead.length = 0;
  Object.assign(p, { x: x * 2 + 1, px: x * 2 + 1, z: y * 2 + 1, pz: y * 2 + 1, y: floor * 3, py: floor * 3 });
  return h;
}
test('the First King sleeps through anything but the loss of his crown', () => {
  const h = alone(29, 14);
  for (let i = 0; i < 600; i++) h.step({ ...idle(i / 100), ahead: 1, run: true });
  expect(h.king!.awake).toBe(false);
  expect(h.phase).toBe('playing');
});
test('once he is up he comes to you, through doors, and puts out the lights on the way', () => {
  const h = alone(20, 12); h.light.torches.forEach((t) => { if (t.y === 0) t.lit = true; }); h.light.sync(); h.king!.wake(h);
  const lit = h.light.torches.filter((t) => t.lit).length;
  for (let i = 0; i < 60 * 40 && h.phase === 'playing'; i++) h.step(idle(0));
  expect(h.phase).toBe('caught');
  expect(h.light.torches.filter((t) => t.lit).length).toBeLessThan(lit);
});
test('you creep faster than he walks', () => { expect(CONFIG.player.crouchSpeed).toBeGreaterThan(CONFIG.king.speed); });
test('creep into black water and your torch goes out; walk and it does not', () => {
  for (const crouch of [true, false]) {
    const h = alone(31, 20); h.player.torch = true; h.player.flare = 1;
    expect(h.map.isWater(h.player.x, h.player.z, 0)).toBe(true);
    for (let i = 0; i < 60; i++) h.step({ ...idle(-Math.PI / 2), ahead: 1, crouch });
    expect(h.player.torch).toBe(!crouch);
  }
});
