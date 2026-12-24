import type { Order, Timing } from './bot';

const crown: Order[] = [{ go: [15, 11], oz: -0.6 }, { use: 'crown', at: [15, 10] }];
/** Off the east balcony on the rope, eighteen metres to the grass, and out by the postern. */
const out: Order[] = [{ go: [19, 13] }, { go: [22, 14] }, { go: [23, 14] }, { lower: [24, 14] }, { go: [26, 13] }, { go: [26, 7] }, { go: [28, 5] }, { use: 'exit', at: [29, 5] }];
const steps: Order[] = [{ go: [6, 25] }, { go: [12, 25] }, { go: [12, 20] }];

/** Four ways up the tower, each on its own. */
export const TOWER_WAYS: Record<string, Order[]> = {
  stairs: [...steps, { go: [12, 18] }, { go: [19, 18] }, { go: [19, 20] }, { go: [13, 20] }, { go: [13, 18] }, { go: [10, 17] }, { go: [10, 10] }, { go: [10, 8] }, { go: [17, 8] }, { go: [17, 11] }, { go: [17, 15] }, { go: [18, 16] }, { go: [19, 18] }, { go: [19, 20] },
    { go: [13, 20] }, { go: [13, 18] }, { go: [13, 11] }, { go: [11, 11], oz: 0.7 }, { use: 'key', at: [11, 12] }, { go: [10, 10] }, { go: [10, 8] }, { go: [17, 8] }, { go: [17, 11] }, { go: [17, 17] }, { go: [19, 18] }, { use: 'door', at: [19, 19] }, { go: [19, 20] }, { go: [13, 20] }, { go: [13, 18] }, { go: [13, 13] }, ...crown, ...out],
  scaffold: [{ go: [3, 22] }, { go: [4, 17] }, { hook: [6, 17], floor: 1 }, { hook: [6, 15], floor: 2 }, { hook: [6, 12], floor: 3 }, { hook: [6, 13], floor: 4 }, { hook: [6, 16], floor: 5 }, { hook: [7, 15], floor: 6 }, { go: [8, 14] }, { go: [13, 13] }, ...crown, ...out],
  ropes: [...steps, { go: [12, 18] }, { go: [15, 18] }, { hook: [15, 12], floor: 3 }, { go: [18, 11] }, { hook: [18, 14], floor: 5 }, { go: [17, 17] }, { go: [15, 17] }, { hook: [15, 12], floor: 6 }, ...crown, ...out],
  chimney: [{ go: [6, 25] }, { go: [20, 26] }, { go: [24, 24] }, { go: [23, 13] }, { use: 'door', at: [22, 13] }, { go: [20, 13] }, { go: [14, 13] }, { go: [14, 17] }, { go: [15, 17] }, { use: 'door', at: [16, 17] }, { go: [17, 17] }, { go: [19, 17] }, { use: 'crack', at: [20, 17] }, { use: 'crack', at: [20, 17] }, { use: 'crack', at: [20, 17] },
    { go: [21, 17], ox: -0.6 }, { cling: [22, 17], pitch: 1.4 }, { hook: [20, 17], floor: 5 }, { go: [17, 17] }, { go: [15, 17] }, { hook: [15, 12], floor: 6 }, ...crown, ...out],
};

/** Found by a search: `L=tower npm run find-ways`. */
export const TOWER_TIMING: Record<string, Timing> = {
  stairs: { waits: {"1":4,"4":4,"34":4,"39":4,"40":4}, gaits: {"0":"walk","2":"walk","6":"walk","9":"walk","10":"run","11":"walk","12":"run","14":"walk","15":"walk","16":"run","17":"walk","18":"walk","19":"walk","22":"walk","23":"walk","24":"walk","25":"run","26":"run","27":"run","29":"run","30":"run","31":"run","32":"walk","33":"walk","35":"run","36":"run","37":"run","39":"walk"} },
  scaffold: { waits: {"2":4,"4":4,"5":4,"6":4,"7":4,"8":4,"10":4}, gaits: {"8":"run","12":"run","13":"run","14":"run"} },
  chimney: { waits: {"20":15}, gaits: {"0":"walk","3":"walk","6":"walk","8":"walk","15":"run","18":"run","19":"walk","21":"walk","23":"walk","24":"run","25":"run","27":"run","28":"run","29":"run"} },
  ropes: { waits: {"4":9}, gaits: {"0":"walk","2":"walk","8":"walk","9":"walk","11":"walk","13":"run","14":"run","15":"run","17":"run","18":"run","19":"run"} },
};
