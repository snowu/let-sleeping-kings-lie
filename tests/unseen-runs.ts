import type { Order, Timing } from './bot';

/**
 * Whole heists with all three guards on their rounds: never seen, nobody touched.
 * When to wait, and how fast to go, were found by a search: see TIMING.
 */
export const RUNS: Record<string, Order[]> = {
  // Break the wall, and hide in the vent off the hall while they search. Then in through the hole, and out by the vent.
  crack: [
    { go: [4, 2], gait: 'walk' }, { use: 'door', at: [5, 2] },
    { go: [6, 2] }, { go: [6, 3] }, { go: [15, 3] },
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
    { go: [6, 3] }, { go: [15, 3] }, { go: [19, 3] },
    { lower: [20, 3] }, { go: [20, 2], ox: -0.6 }, { use: 'crown', at: [19, 2] }, { go: [20, 3] },
    { hook: [19, 3] }, { go: [17, 3] }, { go: [15, 3] },
    { go: [15, 5] }, { lower: [14, 5] },
    { go: [9, 5] }, { go: [6, 5] }, { go: [3, 5] }, { go: [3, 3] },
    { go: [1, 1] }, { use: 'exit', at: [1, 0] },
  ],
  // In by the guardroom and the key. They come running up the corridor, so out through the loft and over the balcony.
  door: [
    { go: [3, 3] }, { go: [3, 7] }, { go: [7, 7] }, { go: [7, 9] },
    { use: 'door', at: [8, 9] }, { go: [9, 9] }, { go: [9, 7] },
    { go: [15, 7] }, { use: 'door', at: [16, 7] }, { go: [17, 7] }, { go: [20, 7] },
    { use: 'key', at: [21, 7] }, { go: [19, 5] }, { use: 'door', at: [19, 4] }, { go: [19, 3], oz: -0.6 },
    { use: 'crown', at: [19, 2] },
    { go: [20, 3] }, { hook: [19, 3] }, { go: [17, 3] }, { go: [15, 3] }, { go: [15, 5] }, { lower: [14, 5] },
    { go: [9, 5] }, { go: [6, 5] }, { go: [3, 5] }, { go: [3, 3] }, { go: [1, 1] }, { use: 'exit', at: [1, 0] },
  ],
  // Back into the tunnel, and wait in the dark until they stop watching its mouth.
  tunnel: [
    { go: [3, 3] }, { go: [3, 7] }, { go: [7, 7] },
    { go: [7, 9] }, { use: 'door', at: [8, 9] }, { go: [9, 9] }, { go: [9, 7] },
    { go: [15, 7] }, { go: [15, 10] }, { go: [22, 10] }, { go: [22, 2] },
    { go: [20, 2], ox: -0.6 }, { use: 'crown', at: [19, 2] }, { go: [22, 2] }, { go: [22, 10] },
    { go: [18, 10] }, { go: [15, 10] }, { go: [15, 7] },
    { go: [9, 7] }, { go: [9, 9] }, { go: [7, 9] }, { go: [7, 7] },
    { go: [3, 7] }, { go: [3, 3] }, { go: [1, 1] }, { use: 'exit', at: [1, 0] },
  ],
};

/** When to wait before an order, in seconds, and which to hurry. The rest are crept at once. Found by `npm run find-ways`. */
export const TIMING: Record<string, Timing> = {
  crack: { waits: {"4":3,"5":3,"6":10,"13":3,"16":3,"19":3}, gaits: {"2":"walk","3":"run","5":"walk","9":"run","10":"run","12":"run","13":"run","14":"run","17":"run","18":"walk","20":"walk","23":"run"} },
  roof: { waits: {"8":3,"9":46,"13":6,"16":3}, gaits: {"0":"walk","3":"walk","4":"walk","7":"walk","12":"walk","14":"walk","17":"walk","18":"walk","21":"walk","23":"walk","24":"walk"} },
  door: { waits: {"0":3,"5":6,"20":3}, gaits: {"0":"walk","1":"run","2":"run","7":"walk","9":"run","10":"run","12":"run","14":"walk","16":"run","20":"walk","22":"walk","23":"walk","25":"run","26":"run"} },
  tunnel: { waits: {"0":3,"5":6,"8":3,"14":3,"17":3}, gaits: {"0":"walk","1":"run","2":"run","7":"walk","11":"run","13":"run","18":"run","19":"run","20":"run","21":"run","22":"run","23":"run","24":"run"} },
};
