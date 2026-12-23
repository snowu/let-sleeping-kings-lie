import ground from '../../docs/estate-0.txt?raw';
import upper from '../../docs/estate-1.txt?raw';
import roofs from '../../docs/estate-2.txt?raw';
import { WallTorch, hang } from './light';
import { Floor, STOREY, Tile, VaultMap, Zone, centre } from './map';
import { Find, Level, vaultZone } from './vault-01';

/** Where the old vault stands inside the estate: the keep is that map, moved here. */
export const KEEP = { x: 24, y: 18 };
const k = (x: number, y: number): Tile => ({ x: KEEP.x + x, y: KEEP.y + y });

/** Every building, walls and all, for its look and for its name on the map. */
export const BUILDINGS: { name: string; zone: Zone; x0: number; y0: number; x1: number; y1: number }[] = [
  { name: 'The keep', zone: 'hall', x0: 24, y0: 18, x1: 47, y1: 30 },
  { name: 'Chapel', zone: 'chapel', x0: 6, y0: 4, x1: 19, y1: 15 },
  { name: "Queen's house", zone: 'house', x0: 50, y0: 3, x1: 66, y1: 13 },
  { name: 'Kitchens', zone: 'house', x0: 51, y0: 17, x1: 62, y1: 29 },
  { name: 'Barracks', zone: 'house', x0: 5, y0: 20, x1: 17, y1: 31 },
  { name: 'Gate', zone: 'crypt', x0: 31, y0: 44, x1: 40, y1: 50 },
  { name: 'Ruins', zone: 'crypt', x0: 28, y0: 37, x1: 44, y1: 40 },
  { name: 'Stores', zone: 'house', x0: 55, y0: 34, x1: 66, y1: 38 },
  { name: 'Granary', zone: 'house', x0: 55, y0: 41, x1: 66, y1: 47 },
  { name: '', zone: 'house', x0: 8, y0: 36, x1: 13, y1: 40 },
  { name: '', zone: 'house', x0: 6, y0: 43, x1: 11, y1: 47 },
  { name: '', zone: 'house', x0: 14, y0: 42, x1: 18, y1: 47 },
];

function zone(x: number, y: number, floor: Floor): Zone {
  const b = BUILDINGS.find((q) => x >= q.x0 && x <= q.x1 && y >= q.y0 && y <= q.y1);
  if (!b) return x <= 3 || y <= 3 || x >= 68 || y >= 48 ? 'crypt' : 'yard';
  return b.zone === 'hall' ? vaultZone(x - KEEP.x, y - KEEP.y, floor) : b.zone;
}

/** A kitchen fire. The water you carry will not put it out. */
const hearth = (x: number, y: number, nx: number, nz: number): WallTorch => ({ ...hang(x, y, nx, nz), hearth: true });

/** The second heist: the whole estate by moonlight, with the old vault as its keep. */
export function estate(): Level {
  const map = new VaultMap([ground, upper, roofs], { sky: true, zone, mossy: (x, y) => y === KEEP.y + 3 && x >= KEEP.x + 6 && x <= KEEP.x + 15 });
  map.props.push({ ...centre(map.crown), kind: 'pedestal', half: 0.28 });
  const stand = (kind: string, ox: number, oz: number, ...at: Tile[]) => {
    for (const t of at) { const c = centre(t); map.props.push({ x: c.x + ox * 0.6, z: c.z + oz * 0.6, kind, half: 0.28 }); }
  };
  stand('barrel', -1, -1, k(1, 9), k(2, 9), k(17, 5), { x: 56, y: 35 }, { x: 57, y: 35 }, { x: 62, y: 35 }, { x: 56, y: 42 }, { x: 57, y: 42 }, { x: 52, y: 18 }, { x: 6, y: 21 });
  stand('barrel', 1, 1, k(7, 11), { x: 60, y: 37 }, { x: 65, y: 37 }, { x: 62, y: 46 }, { x: 56, y: 28 }, { x: 12, y: 39 });
  stand('urn', 1, -1, k(20, 1), { x: 18, y: 5 }, { x: 57, y: 4 }, { x: 65, y: 4 });
  stand('urn', 1, 1, k(6, 11), { x: 18, y: 14 }, { x: 65, y: 12 });
  stand('urn', -1, -1, k(17, 1));
  // What stands on the roofs. You bump into all of it, but for the posts of the watch roofs.
  const roof = (kind: string, y: number, half: number, ...at: [number, number][]) => { for (const [x, z] of at) map.props.push({ kind, x, y, z, half }); };
  roof('spire', 6, 0.85, [39, 31]);
  roof('turret', 6, 1.05, [49, 37], [95, 37], [49, 61], [95, 61], [63, 89], [81, 89]);
  roof('tower', 6, 1.5, [89, 43]);
  roof('stair', 6, 1.05, [133, 7], [101, 27]);
  roof('cupola', 6, 1.2, [115, 13], [121, 89]);
  roof('stack', 6, 0.9, [109, 37], [115, 51]);
  roof('chimney', 6, 0.55, [127, 21]);
  roof('chimney', 3, 0.55, [23, 43], [13, 61], [129, 71], [19, 75], [15, 89], [35, 93]);
  roof('watch', 6, 0, [5, 5], [139, 5], [5, 97], [139, 97]);
  const find = (at: Tile, floor: Floor, kind: Find['kind'], name: string, art: string, more: Partial<Find> = {}): Find =>
    ({ ...centre(at), y: floor * STOREY, kind, name, art, taken: false, ...more });
  const keepTorch = (x: number, y: number, nx: number, nz: number, floor = 0) => hang(KEEP.x + x, KEEP.y + y, nx, nz, floor);
  return {
    id: 'estate',
    exits: [{ ...map.start, dx: -1, dy: 0 }, { x: 35, y: 50, dx: 0, dy: 1 }, { x: 36, y: 50, dx: 0, dy: 1 }, { x: 69, y: 31, dx: 1, dy: 0 }],
    facing: -0.35,
    map,
    torches: [
      // The keep, inside.
      keepTorch(8, 0, 0, 1), keepTorch(13, 0, 0, 1), keepTorch(12, 6, 0, 1), keepTorch(18, 9, 0, -1), keepTorch(17, 0, 0, 1), keepTorch(19, 0, 0, 1, 1), keepTorch(16, 4, -1, 0, 1),
      // Its outer walls.
      hang(24, 19, -1, 0), hang(27, 30, 0, 1), hang(40, 30, 0, 1), hang(47, 26, 1, 0), hang(36, 18, 0, -1),
      // The gate, and the way in from it.
      hang(33, 44, 0, -1), hang(38, 44, 0, -1), hang(34, 49, 1, 0), hang(40, 47, -1, 0), hang(34, 44, 0, 1, 1),
      // Chapel.
      hang(6, 10, 1, 0), hang(19, 9, 1, 0), hang(19, 12, -1, 0), hang(19, 6, -1, 0, 1),
      // Queen's house.
      hang(56, 13, 0, 1), hang(50, 7, -1, 0), hang(58, 6, -1, 0), hang(62, 13, 0, -1), hang(56, 6, -1, 0, 1), hang(66, 6, -1, 0, 1),
      // Kitchens.
      hang(51, 23, -1, 0), hearth(54, 17, 0, 1), hearth(57, 24, 1, 0), hang(56, 21, -1, 0, 1), hang(59, 29, 0, -1, 1),
      // Barracks.
      hang(17, 24, 1, 0), hang(11, 23, -1, 0), hang(17, 22, -1, 0), hang(9, 31, 0, 1),
      // Stores, granary, cottages.
      hang(55, 37, -1, 0), hang(61, 35, 1, 0), hang(59, 41, 0, -1), hang(58, 47, 0, -1), hang(13, 37, 1, 0), hang(18, 43, 1, 0), hang(8, 43, 0, -1),
      // The ruined hall in the south court.
      hang(35, 37, 0, -1), hang(36, 40, 0, 1), hang(44, 38, -1, 0), hang(28, 38, 1, 0),
      // Along the walls.
      hang(70, 30, -1, 0), hang(30, 1, 0, 1), hang(1, 26, 1, 0),
    ],
    patrols: [
      { name: 'A', loop: true, points: [k(7, 1), k(14, 1), k(14, 5), k(7, 5)], raised: [k(14, 3), k(7, 3), k(3, 2)] },
      { name: 'B', loop: false, points: [k(18, 5), k(18, 7), k(9, 7), k(9, 5)], raised: [k(18, 6), k(9, 7), k(5, 10)] },
      { name: 'C', loop: false, floor: 1, points: [k(18, 1), k(15, 3), k(11, 3)], raised: [k(19, 3), k(15, 3), k(6, 3)] },
      { name: 'court', loop: true, lantern: true, points: [{ x: 22, y: 35 }, { x: 50, y: 35 }, { x: 50, y: 42 }, { x: 22, y: 42 }] },
      { name: 'ruins', loop: true, points: [{ x: 33, y: 35 }, { x: 32, y: 38 }, { x: 41, y: 38 }, { x: 40, y: 42 }, { x: 26, y: 42 }, { x: 26, y: 36 }] },
      { name: 'back', loop: false, points: [{ x: 21, y: 16 }, { x: 35, y: 16 }, { x: 49, y: 16 }, { x: 49, y: 30 }] },
      { name: 'lane', loop: false, points: [{ x: 21, y: 31 }, { x: 21, y: 18 }, { x: 21, y: 6 }] },
      { name: 'garden', loop: true, points: [{ x: 25, y: 9 }, { x: 34, y: 12 }, { x: 46, y: 9 }, { x: 37, y: 6 }] },
      { name: 'gate', loop: false, points: [{ x: 35, y: 48 }, { x: 36, y: 44 }, { x: 28, y: 44 }], raised: [{ x: 35, y: 49 }, { x: 36, y: 44 }] },
      { name: 'chapel', loop: true, lantern: true, points: [{ x: 10, y: 9 }, { x: 17, y: 9 }, { x: 17, y: 11 }, { x: 10, y: 13 }] },
      { name: 'barracks', loop: false, points: [{ x: 14, y: 26 }, { x: 8, y: 24 }, { x: 8, y: 33 }, { x: 16, y: 33 }] },
      { name: 'kitchen', loop: false, points: [{ x: 60, y: 24 }, { x: 54, y: 26 }, { x: 54, y: 19 }] },
      { name: 'queen', loop: false, points: [{ x: 64, y: 9 }, { x: 55, y: 9 }, { x: 57, y: 15 }] },
      { name: 'maid', loop: false, floor: 1, points: [{ x: 52, y: 6 }, { x: 58, y: 7 }, { x: 64, y: 7 }] },
      { name: 'north wall', loop: false, floor: 1, points: [{ x: 6, y: 1 }, { x: 36, y: 1 }, { x: 65, y: 1 }] },
      { name: 'south wall', loop: false, floor: 1, points: [{ x: 65, y: 50 }, { x: 36, y: 50 }, { x: 20, y: 50 }] },
      { name: 'stores', loop: true, lantern: true, points: [{ x: 54, y: 40 }, { x: 54, y: 48 }, { x: 67, y: 48 }, { x: 67, y: 39 }], raised: [{ x: 68, y: 32 }, { x: 55, y: 32 }] },
      { name: 'cottages', loop: true, points: [{ x: 15, y: 35 }, { x: 15, y: 41 }, { x: 12, y: 42 }, { x: 19, y: 41 }] },
    ],
    finds: [
      find(k(1, 7), 0, 'arrows', 'two sleep arrows', 'proj_arrow_shadow', { arrow: 'sleep', count: 2 }),
      find(k(1, 6), 0, 'treasure', "the old king's idol", 'ic_idol'),
      find(k(3, 3), 1, 'boots', 'the soft boots', 'ic_boots'),
      find(k(2, 3), 1, 'treasure', 'a gold chalice', 'ic_chalice'),
      find({ x: 7, y: 5 }, 0, 'treasure', "a saint's ring", 'ic_ring'),
      find({ x: 60, y: 19 }, 0, 'treasure', 'the silver candelabra', 'ic_candelabra'),
      find({ x: 65, y: 5 }, 1, 'treasure', "the queen's amulet", 'ic_amulet'),
      find({ x: 38, y: 46 }, 1, 'treasure', 'the book of the watch', 'ic_tome'),
      find({ x: 13, y: 30 }, 0, 'treasure', "the guards' wages", 'ic_gold'),
      find({ x: 69, y: 2 }, 2, 'treasure', "a magpie's jewel", 'ic_gem'),
      find({ x: 65, y: 43 }, 0, 'arrows', 'two fire arrows', 'proj_arrow_fire', { arrow: 'fire', count: 2 }),
      find({ x: 17, y: 13 }, 1, 'arrows', 'two noise arrows', 'proj_arrow_holy', { arrow: 'noise', count: 2 }),
      find({ x: 2, y: 49 }, 2, 'arrows', 'two water arrows', 'proj_arrow_frost', { arrow: 'water', count: 2 }),
    ],
    tunnelMouth: k(15, 9),
    tunnelGuard: 'B',
    prize: k(12, 11),
  };
}
