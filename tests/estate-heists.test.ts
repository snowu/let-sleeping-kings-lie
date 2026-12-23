import { expect, test } from 'vitest';
import { estate } from '../src/sim/estate';
import { Heist } from '../src/sim/heist';
import { Order, play } from './bot';
import { WAITS, WAYS } from './ways';

/** Whole heists on the estate with all seventeen guards about. If one fails after tuning, find new waits. */
for (const [name, way] of Object.entries(WAYS)) test(`the estate can be robbed unseen by the ${name}`, () => {
  const h = new Heist(estate());
  const orders = way.flatMap((o, i): Order[] => (WAITS[name][i] ? [{ wait: WAITS[name][i] }, o] : [o]));
  expect(play(h, orders)).toBe(true);
  expect(h.phase).toBe('won');
  expect(h.raised).toBe(true);
  expect(h.timesSeen).toBe(0);
  expect(h.takedowns).toBe(0);
}, 30000);
