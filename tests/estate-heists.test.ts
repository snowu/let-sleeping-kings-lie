import { expect, test } from 'vitest';
import { estate } from '../src/sim/estate';
import { Heist } from '../src/sim/heist';
import { play, timed } from './bot';
import { TIMING, WAYS } from './ways';

/** Whole heists on the estate with all eighteen guards about. If one fails after tuning, run `npm run find-ways`. */
for (const [name, way] of Object.entries(WAYS)) test(`the estate can be robbed unseen by the ${name}`, () => {
  const h = new Heist(estate());
  expect(play(h, timed(way, TIMING[name]))).toBe(true);
  expect(h.phase).toBe('won');
  expect(h.raised).toBe(true);
  expect(h.timesSeen).toBe(0);
  expect(h.takedowns).toBe(0);
}, 30000);
