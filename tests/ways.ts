import type { Order } from './bot';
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

/** Seconds to wait before each step, found by a search. Steps left out need none. */
export const WAITS: Record<string, Record<number, number>> = {
  sky: { 3: 9, 11: 26, 24: 3 },
  bridge: { 3: 9, 24: 3 },
  door: { 3: 9, 18: 9, 29: 3 },
};
