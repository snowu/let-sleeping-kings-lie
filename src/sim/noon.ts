import text from '../../docs/noon.txt?raw';
import { DreamerPlan } from './dreamer';
import { VaultMap, centre } from './map';
import type { Find, Level } from './vault-01';

export const NOON = { id: 'noon', name: 'Noon', make: noon };

/** They walk round the great tree, half the way round from each other. */
const RING = [[6, 3], [10, 3], [11, 5], [11, 7], [10, 9], [6, 9], [5, 7], [5, 5]].map(([x, y]) => ({ x, y }));

/**
 * The first dream: an orchard at midday. There is no dark in it, so light means
 * nothing. What gives you away is moving while a dreamer looks at you.
 */
export function noon(): Level {
  const map = new VaultMap([text], { sky: true, noon: true, zone: () => 'yard', bare: true });
  const S = 180, N = 0, E = -90, W = 90;
  const stand = (name: string, x: number, y: number, looks: [number, number][], late = 0): DreamerPlan => ({ name, at: { x, y }, looks: looks.map(([to, hold]) => ({ yaw: (to * Math.PI) / 180, hold })), late });
  const dreamers: DreamerPlan[] = [
    // The lawn: one faces you, then the hedge. The other minds the east gap.
    stand('first', 8, 20, [[N, 4], [S, 3.2]]),
    stand('second', 14, 21, [[E, 3.4], [W, 3]], 1.5),
    // The rows: one walks the path, two look across it.
    { name: 'walker', path: [{ x: 8, y: 12 }, { x: 8, y: 18 }], loop: false },
    stand('west', 1, 14, [[W, 3.6], [E, 3]], 2),
    stand('east', 15, 16, [[N, 3.2], [W, 3], [S, 3.2]]),
    // The round: two who circle the tree, and one who watches the way in.
    ...[0, 1].map((i): DreamerPlan => ({ name: `ring ${i}`, path: RING, loop: true, along: i / 2 })),
    stand('gate', 14, 9, [[E, 3.6], [N, 2.8]], 1),
  ];
  const apple = (x: number, y: number): Find => ({ ...centre({ x, y }), kind: 'treasure', name: 'a golden apple', art: 'apple', taken: false });
  const crown = centre(map.crown);
  map.props.push({ ...crown, kind: 'stump', half: 0.3 });
  return {
    id: 'noon', map, dreamers, facing: 0, exits: [map.start], torches: [], patrols: [],
    finds: [apple(1, 20), apple(15, 12), apple(2, 1)], prize: { x: -9, y: -9 },
  };
}
