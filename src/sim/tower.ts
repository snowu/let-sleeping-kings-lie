import d0 from '../../docs/tower-0.txt?raw';
import d1 from '../../docs/tower-1.txt?raw';
import d2 from '../../docs/tower-2.txt?raw';
import d3 from '../../docs/tower-3.txt?raw';
import d4 from '../../docs/tower-4.txt?raw';
import d5 from '../../docs/tower-5.txt?raw';
import d6 from '../../docs/tower-6.txt?raw';
import d7 from '../../docs/tower-7.txt?raw';
import d8 from '../../docs/tower-8.txt?raw';
import { hang } from './light';
import { Floor, STOREY, Tile, VaultMap, Zone, centre } from './map';
import type { Find, Level } from './vault-01';

/** What the thief's map calls each storey. */
const STOREYS = ['The churchyard and the undercroft', 'The nave', 'The gallery', "The ringers' loft", 'The clock', 'Under the bells', 'The belfry', 'Over the bell', 'The leads'];

function zone(x: number, y: number, floor: Floor): Zone {
  if (x >= 8 && x <= 22 && y >= 7 && y <= 21) return floor ? 'hall' : 'crypt';
  if (floor) return 'scaffold';
  return (x <= 5 && y <= 3) || !x || !y || x === 29 || y === 27 ? 'crypt' : 'yard';
}

const t = (x: number, y: number, floor: Floor = 0): Tile => ({ x, y, floor });

/** The third heist: one tower, from the undercroft to the great bell. The only one with stairs, for you and for them. */
export function tower(): Level {
  const map = new VaultMap([d0, d1, d2, d3, d4, d5, d6, d7, d8], { sky: true, zone });
  const put = (kind: string, half: number, at: Tile, ox = 0, oz = 0) => { const c = centre(at); map.props.push({ kind, half, x: c.x + ox * 0.6, y: c.y ?? 0, z: c.z + oz * 0.6 }); };
  put('pedestal', 0.28, map.crown);
  // The bell hangs over the well, clear of anyone climbing out of it.
  put('bell', 0, t(15, 14, 6));
  put('steeple', 8.4, t(15, 14, 9));
  for (const [x, y, f, ox, oz] of [[9, 10, 0, -1, -1], [21, 18, 0, 1, 1], [21, 10, 0, 1, -1], [9, 14, 3, -1, 1], [9, 10, 3, -1, -1], [21, 18, 3, 1, 1], [21, 10, 4, 1, -1], [9, 18, 4, -1, 1], [9, 10, 5, -1, -1]]) put('barrel', 0.28, t(x, y, f), ox, oz);
  for (const [x, y, f, ox, oz] of [[9, 10, 1, -1, -1], [9, 18, 1, -1, 1], [21, 14, 1, 1, 0], [9, 9, 6, -1, -1], [21, 9, 6, 1, -1]]) put('urn', 0.28, t(x, y, f), ox, oz);
  const find = (at: Tile, kind: Find['kind'], name: string, art: string, more: Partial<Find> = {}): Find => ({ ...centre(at), y: (at.floor ?? 0) * STOREY, kind, name, art, taken: false, ...more });
  return {
    id: 'tower',
    storeys: STOREYS,
    exits: [{ ...map.start, dx: -1, dy: 0 }, { x: 28, y: 5, dx: 1, dy: 0 }],
    facing: -0.6,
    map,
    // From the north-west, so that whoever climbs the scaffolding does it in the light.
    moonFrom: { x: -0.7, z: -0.4 },
    bell: { at: { x: 31, y: 7 * STOREY, z: 29 }, first: 75, every: 180, lasts: 12, warns: 8 },
    torches: [
      // The churchyard.
      hang(10, 21, 0, 1), hang(15, 21, 0, 1), hang(22, 11, 1, 0), hang(29, 9, -1, 0), hang(0, 13, 1, 0),
      // The undercroft, and the furnace.
      hang(17, 9, 0, 1), hang(12, 19, 0, -1), { ...hang(18, 14, 0, 1), hearth: true }, hang(8, 8, 1, 0),
      // The nave.
      hang(8, 12, 1, 0, 1), hang(22, 12, -1, 0, 1), hang(15, 19, 0, -1, 1), hang(8, 20, 1, 0, 1), hang(22, 8, -1, 0, 1),
      // The gallery.
      hang(16, 9, 0, 1, 2), hang(8, 17, 1, 0, 2), hang(8, 20, 1, 0, 2),
      // The ringers' loft.
      hang(22, 12, -1, 0, 3), hang(8, 18, 1, 0, 3), hang(22, 8, -1, 0, 3),
      // The clock.
      hang(17, 9, 0, 1, 4), hang(16, 14, 1, 0, 4), hang(8, 11, 1, 0, 4),
      // Under the bells.
      hang(15, 9, 0, 1, 5), hang(8, 13, 1, 0, 5), hang(22, 20, -1, 0, 5),
      // The belfry.
      hang(8, 11, 1, 0, 6), hang(22, 18, -1, 0, 6),
    ],
    patrols: [
      { name: 'yard', loop: false, lantern: true, points: [t(3, 9), t(3, 19), t(3, 6), t(25, 5), t(25, 23), t(25, 5), t(3, 6), t(3, 19)], raised: [t(27, 6), t(24, 6), t(25, 18)] },
      { name: 'steps', loop: false, points: [t(9, 25), t(20, 25), t(20, 23)], raised: [t(4, 25), t(12, 25), t(20, 25)] },
      { name: 'undercroft', loop: false, points: [t(10, 11), t(20, 11), t(14, 18)] },
      { name: 'nave', loop: false, floor: 1, points: [t(10, 10, 1), t(10, 18, 1)] },
      { name: 'sexton', loop: true, points: [t(20, 10, 1), t(16, 18, 1), t(13, 10, 1)] },
      { name: 'gallery', loop: false, points: [t(10, 10, 2), t(20, 10, 2), t(19, 15, 2), t(19, 18, 2), t(10, 18, 2)] },
      { name: 'ringer', loop: false, points: [t(6, 11, 3), t(10, 11, 3), t(14, 12, 3), t(18, 12, 3), t(17, 16, 3)] },
      { name: 'clock-keeper', loop: false, points: [t(10, 11, 4), t(20, 11, 4), t(19, 16, 4), t(10, 18, 4)] },
      { name: 'bell-warden', loop: false, points: [t(11, 15, 5), t(6, 17, 5), t(10, 17, 5), t(10, 11, 5), t(17, 11, 5)] },
      // Between the west balcony, where the scaffolding ends, and the crown.
      { name: 'watcher', loop: false, points: [t(9, 14, 6), t(13, 12, 6), t(19, 11, 6)] },
      // Up through every room and down again, all night.
      { name: 'stair', loop: false, lantern: true, points: [t(20, 13), t(11, 11), t(16, 12, 1), t(11, 14, 2), t(18, 12, 3), t(13, 16, 4), t(17, 14, 5)] },
    ],
    finds: [
      find(t(2, 2), 'arrows', 'two sleep arrows', 'proj_arrow_shadow', { arrow: 'sleep', count: 2 }),
      find(t(10, 20), 'treasure', "the sexton's hoard", 'ic_gold'),
      find(t(9, 17, 3), 'treasure', "the ringers' cup", 'ic_chalice'),
      find(t(15, 14, 4), 'boots', 'the soft boots', 'ic_boots'),
      find(t(9, 11, 5), 'treasure', "a bishop's ring", 'ic_ring'),
      find(t(20, 20, 6), 'arrows', 'two water arrows', 'proj_arrow_frost', { arrow: 'water', count: 2 }),
      find(t(21, 20, 8), 'treasure', "the steeplejack's jewel", 'ic_gem'),
    ],
    // The alms chest.
    prize: t(20, 10, 1),
  };
}
