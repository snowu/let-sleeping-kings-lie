import type { Order } from './bot';

/** Each way to the crown and out again, using nothing from the other two. */
export const ROUTES: Record<'crack' | 'door' | 'tunnel' | 'roof', Order[]> = {
  crack: [
    { go: [4, 2], gait: 'walk' }, { use: 'door', at: [5, 2] }, { go: [6, 2] },
    { go: [6, 3] }, { go: [15, 3] }, { go: [15, 2] },
    { use: 'crack', at: [16, 2] }, { use: 'crack', at: [16, 2] }, { use: 'crack', at: [16, 2] },
    { go: [18, 2], ox: 0.6 }, { use: 'crown', at: [19, 2] },
    { go: [15, 2] }, { go: [15, 3] }, { go: [6, 3] }, { go: [6, 2] }, { go: [1, 2] }, { go: [1, 1] }, { use: 'exit', at: [1, 0] },
  ],
  door: [
    { go: [3, 3] }, { go: [3, 7] }, { go: [7, 7] }, { go: [7, 9] }, { use: 'door', at: [8, 9] }, { go: [9, 9] }, { go: [9, 7] },
    { go: [15, 7] }, { use: 'door', at: [16, 7] }, { go: [17, 7] }, { go: [20, 7] }, { use: 'key', at: [21, 7] },
    { go: [19, 5] }, { use: 'door', at: [19, 4] }, { go: [19, 3], oz: -0.6 }, { use: 'crown', at: [19, 2] },
    { go: [19, 5] }, { go: [19, 7] }, { go: [17, 7] }, { go: [15, 7] }, { go: [9, 7] }, { go: [9, 9] }, { go: [7, 9] }, { go: [7, 7] },
    { go: [3, 7] }, { go: [3, 3] }, { go: [1, 1] }, { use: 'exit', at: [1, 0] },
  ],
  // Up the shaft from the storeroom, through the vent, over the bridge, and down the hatch.
  roof: [
    { go: [3, 3] }, { go: [3, 7] }, { go: [7, 7] }, { go: [7, 9] }, { go: [4, 9] }, { hook: [4, 8] },
    { go: [4, 5] }, { go: [6, 5] }, { go: [6, 3] }, { go: [15, 3] }, { go: [19, 3] }, { lower: [20, 3] }, { go: [20, 2], ox: -0.6 }, { use: 'crown', at: [19, 2] },
    { go: [20, 3] }, { hook: [19, 3] }, { go: [15, 3] }, { go: [6, 3] }, { go: [6, 2] }, { lower: [7, 2] },
    { go: [6, 2] }, { use: 'door', at: [5, 2] }, { go: [1, 2] }, { go: [1, 1] }, { use: 'exit', at: [1, 0] },
  ],
  tunnel: [
    { go: [3, 3] }, { go: [3, 7] }, { go: [7, 7] }, { go: [7, 9] }, { use: 'door', at: [8, 9] }, { go: [9, 9] }, { go: [9, 7] },
    { go: [15, 7] }, { go: [15, 10] }, { go: [22, 10] }, { go: [22, 2] }, { go: [20, 2], ox: -0.6 }, { use: 'crown', at: [19, 2] },
    { go: [22, 2] }, { go: [22, 10] }, { go: [15, 10] }, { go: [15, 7] }, { go: [9, 7] }, { go: [9, 9] }, { go: [7, 9] }, { go: [7, 7] },
    { go: [3, 7] }, { go: [3, 3] }, { go: [1, 1] }, { use: 'exit', at: [1, 0] },
  ],
};
