import { expect, test } from 'vitest';
import { Heist } from '../src/sim/heist';
import { play, timed } from './bot';
import { RUNS, TIMING } from './unseen-runs';

for (const [name, orders] of Object.entries(RUNS)) test(`the crown can be stolen unseen by the ${name}`, () => {
  const h = new Heist();
  expect(play(h, timed(orders, TIMING[name]))).toBe(true);
  expect(h.phase).toBe('won');
  expect(h.timesSeen).toBe(0);
  expect(h.takedowns).toBe(0);
  // And not because nobody missed it.
  expect(h.raised).toBe(true);
});
