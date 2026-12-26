import type { Order, Timing } from './bot';

const crown: Order = { use: 'crown', at: [28, 12] };

/**
 * Four ways to the First King. Each leaves the others near the gate, comes into the tomb
 * from a different side, and has its own way home.
 */
export const CRYPT_WAYS: Record<string, Order[]> = {
  // Through the chapel for the key, down both stairs, in by the west door. Home the same way, past everyone who heard it.
  stair: [{ go: [4, 17] }, { go: [7, 13] }, { use: 'door', at: [8, 13] }, { go: [10, 13] }, { go: [15, 16] }, { go: [21, 17] }, { use: 'door', at: [22, 17] }, { go: [23, 17] }, { go: [23, 6] }, { go: [24, 6] }, { use: 'door', at: [25, 6] }, { go: [28, 6] }, { go: [34, 4] }, { use: 'key', at: [35, 4] },
    { go: [28, 6] }, { go: [24, 6] }, { go: [23, 7] }, { go: [23, 17] }, { go: [20, 17] }, { go: [17, 11] }, { go: [12, 11] }, { go: [12, 18] }, { go: [16, 18] }, { go: [18, 16] }, { go: [19, 12] }, { go: [21, 12] }, { use: 'door', at: [22, 12] }, { go: [24, 13] }, { go: [27, 12], ox: 0.5 }, crown,
    { go: [24, 13] }, { go: [23, 12] }, { go: [19, 12] }, { go: [18, 16] }, { go: [16, 18] }, { go: [12, 18] }, { go: [12, 11] }, { go: [17, 11] }, { go: [16, 13] }, { go: [9, 13] }, { go: [7, 13] }, { go: [4, 20] }, { go: [1, 24] }, { use: 'exit', at: [0, 24] }],
  // Into the pit beside the chapel, along the bones, down through the tomb's roof. Home by hook, up through the same hole.
  bones: [{ go: [7, 25] }, { go: [8, 25] }, { lower: [9, 25] }, { go: [11, 24] }, { go: [14, 24] }, { go: [16, 23] }, { go: [18, 24] }, { go: [23, 24] }, { go: [25, 20] }, { go: [25, 17] }, { lower: [25, 16] }, { go: [27, 13] }, { go: [27, 12], ox: 0.5 }, crown,
    { go: [27, 13] }, { go: [27, 15] }, { go: [25, 16], oz: -0.3 }, { hook: [25, 17], floor: 1 }, { go: [25, 20] }, { go: [23, 24] }, { go: [18, 24] }, { go: [16, 23] }, { go: [14, 24] }, { go: [11, 24] }, { go: [9, 25], ox: 0.4 }, { hook: [8, 25], floor: 2 }, { go: [5, 25] }, { go: [1, 24] }, { use: 'exit', at: [0, 24] }],
  // Round the north of the churchyard, down the hole, along the crawl, and through the wall. Home over the north wall.
  robbers: [{ go: [2, 20] }, { go: [2, 3] }, { go: [13, 2] }, { go: [14, 2] }, { lower: [15, 2] }, { go: [24, 2] }, { go: [25, 4] }, { lower: [26, 4] }, { go: [26, 6] }, { use: 'crack', at: [26, 7] }, { use: 'crack', at: [26, 7] }, { use: 'crack', at: [26, 7] }, { go: [26, 9] }, { go: [27, 12], ox: 0.5 }, crown,
    { go: [26, 9] }, { go: [26, 6] }, { go: [26, 4], ox: 0.4 }, { hook: [25, 4], floor: 1 }, { go: [24, 2] }, { go: [15, 2], ox: -0.4 }, { hook: [16, 2], floor: 2 }, { go: [18, 1] }, { use: 'exit', at: [18, 0] }],
  // Along the south wall to the cloister, down the well, up the drain. Home by the river, past the drowned.
  well: [{ go: [2, 26] }, { go: [22, 26] }, { go: [23, 24] }, { go: [23, 17] }, { go: [27, 17] }, { go: [30, 19] }, { lower: [31, 19] }, { go: [29, 19] }, { go: [29, 18], oz: -0.5 }, { use: 'secret', at: [29, 17] }, { go: [29, 16] }, { go: [28, 13], oz: -0.4 }, crown,
    { go: [29, 16] }, { go: [29, 18] }, { go: [30, 20] }, { go: [36, 21] }, { go: [37, 20] }, { use: 'exit', at: [38, 20] }],
};
export const CRYPT_TIMING: Record<string, Timing> = {
  stair: { waits: {"0": 2, "1": 4, "2": 2, "5": 2, "10": 2, "14": 2, "17": 2, "18": 6, "20": 2, "21": 9, "26": 9, "31": 2, "35": 2, "36": 2}, gaits: {"3": "walk", "4": "walk", "7": "walk", "8": "run", "9": "run", "16": "walk", "23": "walk", "25": "run", "27": "run", "28": "run", "30": "run", "31": "run", "32": "run", "33": "run", "38": "walk", "41": "run", "42": "run"} },
  bones: { waits: {"0":2,"10":2,"11":4,"13":2,"14":6,"17":2,"20":2}, gaits: {"0":"walk","1":"run","4":"run","5":"run","9":"walk","12":"run","14":"run","15":"run","16":"run","18":"run","20":"run","21":"run","22":"run","23":"run","24":"run","26":"run","27":"run"} },
  robbers: { waits: { 0: 4, 1: 9, 2: 4 }, gaits: { 3: 'walk', 5: 'run', 6: 'run', 8: 'run', 12: 'run', 13: 'run', 15: 'run', 16: 'run', 17: 'run', 19: 'run', 22: 'run' } },
  well: { waits: { 14: 9 }, gaits: { 1: 'walk', 2: 'run', 3: 'run', 4: 'walk', 7: 'walk', 8: 'walk', 10: 'walk', 11: 'walk', 13: 'walk', 15: 'run', 16: 'walk', 17: 'run' } },
};
