import { expect, test } from 'vitest';
import { Heist } from '../src/sim/heist';
import { tower } from '../src/sim/tower';
import { play, timed } from './bot';
import { TOWER_TIMING, TOWER_WAYS } from './tower-ways';

/** Whole heists up the bell tower with all eleven guards about. If one fails after tuning, run `npm run find-ways`. */
for (const [name, way] of Object.entries(TOWER_WAYS)) test(`the bell tower can be robbed unseen by the ${name}`, () => {
  const h = new Heist(tower());
  expect(play(h, timed(way, TOWER_TIMING[name]))).toBe(true);
  expect(h.phase).toBe('won');
  expect(h.raised).toBe(true);
  expect(h.timesSeen).toBe(0);
  expect(h.takedowns).toBe(0);
}, 30000);
