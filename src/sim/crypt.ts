import d0 from '../../docs/crypt-0.txt?raw';
import d1 from '../../docs/crypt-1.txt?raw';
import d2 from '../../docs/crypt-2.txt?raw';
import d3 from '../../docs/crypt-3.txt?raw';
import { hang } from './light';
import { Floor, STOREY, Tile, VaultMap, Zone, centre } from './map';
import { brazier } from './test-dead';
import type { Find, Level } from './vault-01';

/** The churchyard is level with the third drawing. Everything under it is dug. */
const EARTH = 2;

function zone(x: number, y: number, floor: Floor): Zone {
  if (floor < EARTH) return floor && x <= 22 && y >= 6 ? 'hall' : 'crypt';
  if (x >= 8 && x <= 22 && y >= 5 && y <= 21) return 'hall';
  if ((x >= 25 && x <= 35 && y >= 2 && y <= 9) || (x >= 24 && x <= 37 && y >= 12 && y <= 25)) return x >= 28 && x <= 33 && y >= 16 && y <= 21 ? 'yard' : 'crypt';
  return !x || !y || x === 39 || y === 27 ? 'crypt' : 'yard';
}

const t = (x: number, y: number, floor: Floor = 0): Tile => ({ x, y, floor });

/** The fourth heist. Guards at the top, the kings' dead at the bottom, and the First King last of all. */
export function crypt(): Level {
  const map = new VaultMap([d0, d1, d2, d3], { sky: true, zone, earth: EARTH, haunted: true });
  const put = (kind: string, half: number, at: Tile, ox = 0, oz = 0) => { const c = centre(at); map.props.push({ kind, half, x: c.x + ox * 0.6, y: c.y ?? 0, z: c.z + oz * 0.6 }); };
  put('pedestal', 0.28, map.crown);
  put('throne', 0.42, t(31, 12), 0.75);
  // Graves in the churchyard, the kings' coffins below.
  for (const [x, y] of [[3, 6], [5, 6], [3, 9], [5, 9], [6, 11], [3, 16], [5, 16], [3, 19], [5, 19], [6, 22], [12, 24], [14, 24], [17, 24], [20, 24], [19, 3], [22, 3]]) put('grave', 0.28, t(x, y, 2), 0, 0.4);
  for (const [x, y] of [[8, 7], [12, 7], [17, 7], [21, 13], [21, 16], [8, 19], [18, 19]]) put('coffin', 0.5, t(x, y, 1));
  for (const [x, y] of [[24, 9], [27, 8], [32, 8], [24, 15], [28, 16]]) put('coffin', 0.5, t(x, y));
  for (const [x, y, f, ox, oz] of [[26, 8, 2, -1, 1], [34, 8, 2, 1, 1], [29, 7, 1, 1, -1], [25, 12, 1, -1, 1], [9, 6, 2, -1, -1]]) put('barrel', 0.28, t(x, y, f), ox, oz);
  for (const [x, y, f, ox, oz] of [[24, 14, 1, -1, -1], [36, 14, 1, 1, -1], [24, 23, 1, -1, 1], [36, 18, 1, 1, 0], [5, 6, 0, -1, -1], [19, 6, 0, 1, -1], [5, 14, 1, 1, 1]]) put('urn', 0.28, t(x, y, f), ox, oz);
  const find = (at: Tile, kind: Find['kind'], name: string, art: string, more: Partial<Find> = {}): Find => ({ ...centre(at), y: (at.floor ?? 0) * STOREY, kind, name, art, taken: false, ...more });
  return {
    id: 'crypt',
    storeys: ['The tomb of the First King', 'The Gallery of Kings', 'The ruined chapel', 'The roofs'],
    exits: [{ ...map.start, dx: -1, dy: 0 }, { x: 37, y: 20, dx: 1, dy: 0 }, { x: 18, y: 1, dx: 0, dy: -1, floor: 2 }],
    facing: -0.7,
    map,
    king: { at: t(31, 12), yaw: Math.PI / 2 },
    torches: [
      // The churchyard and the chapel.
      hang(0, 22, 1, 0, 2), hang(8, 15, -1, 0, 2), hang(8, 9, 1, 0, 2), hang(22, 13, -1, 0, 2), hang(15, 21, 0, -1, 2),
      // The guardroom and the cloister.
      hang(29, 2, 0, 1, 2), hang(25, 8, -1, 0, 2), hang(24, 20, 1, 0, 2), hang(32, 12, 0, 1, 2), hang(37, 19, -1, 0, 2),
      // The gallery of kings, and the masons' room.
      hang(9, 6, 0, 1, 1), hang(19, 6, 0, 1, 1), hang(6, 10, 1, 0, 1), hang(22, 14, -1, 0, 1), hang(11, 20, 0, -1, 1), hang(19, 20, 0, -1, 1), hang(30, 9, -1, 0, 1),
      // Below that, nothing burns until you light it.
      brazier(map, 12, 22, 1), brazier(map, 25, 21, 1), brazier(map, 34, 16, 1),
      brazier(map, 6, 7), brazier(map, 18, 7), brazier(map, 6, 17), brazier(map, 19, 17),
      brazier(map, 24, 12), brazier(map, 29, 14), brazier(map, 36, 19),
    ],
    patrols: [
      { name: 'yard', loop: false, lantern: true, points: [t(4, 23, 2), t(4, 13, 2), t(4, 4, 2), t(12, 3, 2), t(23, 4, 2), t(23, 11, 2), t(30, 11, 2)] },
      { name: 'chapel', loop: true, points: [t(10, 8, 2), t(10, 18, 2), t(20, 18, 2), t(20, 12, 2)] },
      { name: 'keys', loop: false, points: [t(28, 4, 2), t(33, 7, 2), t(27, 7, 2)] },
      { name: 'cloister', loop: true, points: [t(25, 14, 2), t(36, 14, 2), t(36, 22, 2), t(33, 24, 2), t(25, 24, 2)] },
      // Down the great stair and up again, all night.
      { name: 'stair', loop: false, lantern: true, points: [t(19, 16, 2), t(17, 12, 2), t(11, 11, 1), t(12, 16, 1), t(20, 17, 1)] },
      { name: 'gallery', loop: false, points: [t(8, 9, 1), t(16, 9, 1), t(20, 12, 1)] },
      { name: 'deep', loop: false, points: [t(20, 18, 1), t(16, 16, 1), t(11, 16, 1), t(8, 16, 1)] },
      // He looks into the bone house on every round, and does not like it.
      { name: 'mason', loop: false, lantern: true, points: [t(28, 8, 1), t(26, 11, 1), t(27, 15, 1), t(29, 19, 1)] },
    ],
    dead: [
      { name: 'pit', points: [t(18, 25, 1), t(21, 22, 1), t(14, 22, 1), t(15, 25, 1), t(21, 24, 1), t(17, 22, 1)] },
      { name: 'rib', points: [t(26, 19, 1), t(25, 15, 1), t(29, 22, 1), t(29, 15, 1)] },
      { name: 'skull', points: [t(34, 20, 1), t(32, 15, 1), t(35, 15, 1), t(31, 22, 1), t(35, 18, 1)] },
      { name: 'north', points: [t(7, 6), t(16, 7), t(12, 9), t(18, 9), t(8, 12)] },
      { name: 'south', points: [t(8, 17), t(6, 12), t(11, 16), t(10, 12), t(16, 16)] },
      { name: 'east', points: [t(18, 14), t(18, 11), t(14, 12), t(17, 17), t(19, 9)] },
      { name: 'warden', points: [t(24, 14), t(26, 9), t(26, 14), t(32, 15), t(31, 9)] },
      // One of the robbers. He was never paid.
      { name: 'robber', points: [t(27, 3), t(25, 5), t(24, 2), t(28, 5)] },
      { name: 'drowned', points: [t(33, 20), t(28, 20), t(35, 21), t(31, 21)] },
    ],
    finds: [
      find(t(4, 13, 1), 'treasure', "a saint's hand, in silver", 'ic_gold'),
      find(t(28, 3, 1), 'treasure', "the robbers' share", 'ic_gem'),
      find(t(2, 9), 'treasure', "the queen's ring", 'ic_ring'),
      find(t(28, 4), 'treasure', 'a cup nobody came back for', 'ic_chalice'),
      find(t(33, 3, 2), 'arrows', 'two fire arrows', 'proj_arrow_fire', { arrow: 'fire', count: 2 }),
      find(t(36, 21, 1), 'arrows', 'two water arrows', 'proj_arrow_frost', { arrow: 'water', count: 2 }),
      find(t(21, 20, 3), 'treasure', "the slater's hoard", 'ic_gold'),
    ],
    // The grave goods, in the corner of the bone house.
    prize: t(36, 16, 1),
  };
}
