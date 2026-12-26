import type { Order, Timing } from './bot';
const K = (x: number, y: number): [number, number] => [24 + x, 18 + y];
const crown: Order[] = [{ go: K(15, 3) }, { go: K(19, 3) }, { lower: K(20, 3) }, { go: K(20, 2), ox: -0.6 }, { use: 'crown', at: K(19, 2) }, { go: K(20, 3) }, { hook: K(19, 3) }];
const east: Order[] = [{ go: K(19, 2) }, { go: K(22, 2) }, { go: [49, 20] }, { lower: [49, 21] }, { go: [50, 30] }, { go: [55, 30] }, { go: [64, 30] }, { go: [69, 31] }, { use: 'exit', at: [70, 31] }];
const west: Order[] = [{ go: [4, 42] }, { go: [6, 41] }, { go: [6, 33] }, { go: [18, 32] }, { go: [19, 29] }, { go: [23, 28] }];
/** Three ways into the keep, and out by the east postern. */
export const WAYS: Record<string, Order[]> = {
  // Over the keep's roof and in by the broken skylight, then up to the balcony.
  sky: [...west, { hook: [24, 28], floor: 2 }, { go: [27, 25] }, { go: [33, 22] }, { lower: [34, 22] }, { go: K(12, 5) }, { hook: K(15, 5) }, { go: K(15, 5) }, ...crown, ...east],
  // By the kitchens' roof and the covered bridge, straight into the loft.
  bridge: [{ go: [4, 42] }, { go: [6, 41] }, { go: [6, 33] }, { go: [18, 32] }, { go: [25, 31] }, { go: [33, 31] }, { go: [38, 31] }, { go: [45, 31] }, { go: [50, 30] }, { go: [50, 24] }, { hook: [50, 20] }, { go: [49, 20] }, { go: K(22, 2) }, { go: K(19, 2) }, { go: K(19, 3) }, ...crown.slice(2), ...east],
  // On foot by the west door, through the old rooms, up the shaft, and out the same way.
  door: [...west, { go: [23, 20] }, { use: 'door', at: K(0, 2) }, { go: K(1, 2) }, { go: K(3, 3) }, { go: K(3, 7) }, { go: K(7, 7) }, { go: K(7, 9) }, { go: K(4, 9) }, { hook: K(4, 8) }, { go: K(4, 5) }, { go: K(6, 5) }, { go: K(6, 3) }, ...crown, ...east],
};

/** Found by a search: `npm run find-ways`. */
export const TIMING: Record<string, Timing> = {
  sky: { waits: {"9": 4, "11": 4, "22": 19}, gaits: {"0": "run", "1": "run", "2": "walk", "3": "run", "7": "run", "8": "walk", "12": "run", "14": "walk", "16": "run", "18": "walk", "20": "run", "21": "run", "24": "walk", "25": "walk"} },
  bridge: { waits: {"9":15,"22":9}, gaits: {"0":"walk","1":"walk","2":"walk","3":"walk","4":"walk","5":"walk","6":"walk","7":"walk","11":"walk","13":"walk","14":"walk","16":"walk","18":"walk","20":"walk","21":"walk","22":"walk","24":"walk","25":"walk","26":"walk","27":"walk"} },
  door: { waits: {"4":4,"22":15,"24":4}, gaits: {"0":"run","1":"run","2":"run","3":"run","4":"run","6":"run","8":"run","9":"run","10":"run","12":"run","16":"run","21":"run","25":"run","26":"run","30":"run","31":"run","32":"run"} },
};
