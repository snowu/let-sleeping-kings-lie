import { expect, test } from 'vitest';
import { Heist } from '../src/sim/heist';
import { Order, play } from './bot';

/**
 * Whole heists with all three guards on their rounds: never seen, nobody touched.
 * The waits were found by a search. If you tune the numbers or the patrols and
 * one of these fails, first ask whether the way is still possible, then find new waits.
 */
const RUNS: Record<string, Order[]> = {
  // Break the wall, and hide in the vent off the hall while they search. Then in through the hole, and out by the vent.
  crack: [
    { wait: 14 }, { go: [4, 2], gait: 'walk' }, { use: 'door', at: [5, 2] }, { wait: 4 },
    { go: [6, 2] }, { go: [6, 3] }, { go: [15, 3] }, { wait: 4 },
    { go: [15, 2] }, { use: 'crack', at: [16, 2] }, { use: 'crack', at: [16, 2] }, { use: 'crack', at: [16, 2] },
    { go: [15, 5] }, { go: [6, 5] }, { go: [4, 5] }, { go: [6, 5] },
    { go: [15, 5] }, { go: [15, 2] }, { go: [18, 2], ox: 0.6 }, { use: 'crown', at: [19, 2] },
    { go: [17, 2] }, { go: [15, 2] }, { go: [15, 5] }, { go: [6, 5] },
    { go: [3, 5] }, { go: [3, 3] }, { go: [1, 1] }, { use: 'exit', at: [1, 0] },
  ],
  // Up the storeroom shaft, over the bridge and down the hatch. The guard upstairs then holds the bridge, so down off the balcony and out by the vent.
  roof: [
    { go: [3, 3] }, { go: [3, 7] }, { go: [7, 7] }, { go: [7, 9] },
    { go: [4, 9] }, { hook: [4, 8] }, { go: [4, 5] }, { go: [6, 5] },
    { go: [6, 3] }, { wait: 14 }, { go: [15, 3] }, { go: [19, 3] },
    { lower: [20, 3] }, { go: [20, 2], ox: -0.6 }, { use: 'crown', at: [19, 2] }, { go: [20, 3] },
    { hook: [19, 3] }, { go: [17, 3] }, { go: [15, 3] }, { wait: 2 },
    { go: [15, 5] }, { wait: 2 }, { lower: [14, 5] }, { wait: 4 },
    { go: [9, 5] }, { go: [6, 5] }, { go: [3, 5] }, { go: [3, 3] },
    { go: [1, 1] }, { use: 'exit', at: [1, 0] },
  ],
  // Lift the crown while guard B is far off, walk to the dark stub off the corridor, and let them pass.
  door: [
    { go: [3, 3] }, { go: [3, 7] }, { go: [7, 7] }, { go: [7, 9] },
    { use: 'door', at: [8, 9] }, { go: [9, 9] }, { wait: 12 }, { go: [9, 7] },
    { go: [15, 7] }, { use: 'door', at: [16, 7] }, { go: [17, 7] }, { go: [20, 7] },
    { use: 'key', at: [21, 7] }, { go: [19, 5] }, { use: 'door', at: [19, 4] }, { go: [19, 3], oz: -0.6 },
    { wait: 13 }, { use: 'crown', at: [19, 2] }, { go: [19, 5], gait: 'walk' }, { go: [19, 7], gait: 'walk' },
    { go: [17, 7], gait: 'walk' }, { go: [15, 7], gait: 'walk' }, { go: [15, 9] }, { wait: 3 },
    { go: [15, 7] }, { go: [9, 7] }, { go: [9, 9] }, { go: [7, 9] },
    { go: [7, 7] }, { go: [3, 7] }, { go: [3, 3] }, { go: [1, 1] },
    { use: 'exit', at: [1, 0] },
  ],
  // Back into the tunnel, and wait in the dark until they stop watching its mouth.
  tunnel: [
    { wait: 12 }, { go: [3, 3] }, { go: [3, 7] }, { go: [7, 7] },
    { go: [7, 9] }, { use: 'door', at: [8, 9] }, { go: [9, 9] }, { go: [9, 7] },
    { go: [15, 7] }, { go: [15, 10] }, { go: [22, 10] }, { go: [22, 2] },
    { go: [20, 2], ox: -0.6 }, { use: 'crown', at: [19, 2] }, { go: [22, 2] }, { go: [22, 10] },
    { go: [18, 10] }, { wait: 20 }, { go: [15, 10] }, { go: [15, 7] },
    { go: [9, 7] }, { go: [9, 9] }, { go: [7, 9] }, { go: [7, 7] },
    { go: [3, 7] }, { go: [3, 3] }, { go: [1, 1] }, { use: 'exit', at: [1, 0] },
  ],
};

for (const [name, orders] of Object.entries(RUNS)) test(`the crown can be stolen unseen by the ${name}`, () => {
  const h = new Heist();
  expect(play(h, orders)).toBe(true);
  expect(h.phase).toBe('won');
  expect(h.timesSeen).toBe(0);
  expect(h.takedowns).toBe(0);
  // And not because nobody missed it.
  expect(h.raised).toBe(true);
});
