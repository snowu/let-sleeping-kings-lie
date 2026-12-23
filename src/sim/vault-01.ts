import text from '../../docs/vault-01.txt?raw';
import { WallTorch, hang } from './light';
import { Tile, VaultMap, centre } from './map';

export interface Level {
  map: VaultMap;
  torches: WallTorch[];
  /**
   * One patrol per guard, walked in order. `loop` goes round; otherwise it goes
   * back the way it came. `raised` is walked there and back once the crown is missed.
   */
  patrols: { name: string; loop: boolean; points: Tile[]; raised: Tile[] }[];
  /** The far end of the tunnel, where guards wait if that must be how you got in. */
  tunnelMouth: Tile;
  /** The small extra prize. */
  prize: Tile;
}

/** The first vault. The map file holds its shape; what stands in it is here. */
export function vault01(): Level {
  const map = new VaultMap(text);
  const crown = centre(map.crown);
  map.props.push({ ...crown, kind: 'pedestal', half: 0.28 });
  const corner = (x: number, y: number, ox: number, oz: number, kind: string) => {
    const c = centre({ x, y });
    map.props.push({ x: c.x + ox * 0.6, z: c.z + oz * 0.6, kind, half: 0.28 });
  };
  corner(1, 9, -1, -1, 'barrel');
  corner(2, 9, -1, -1, 'barrel');
  corner(1, 11, -1, 1, 'barrel');
  corner(4, 11, 0, 1, 'urn');
  corner(7, 11, 1, 1, 'barrel');
  corner(6, 11, 1, 1, 'urn');
  corner(17, 5, -1, -1, 'barrel');
  corner(20, 1, 1, -1, 'urn');
  corner(17, 1, -1, -1, 'urn');
  corner(4, 1, 1, -1, 'barrel');
  return {
    map,
    torches: [hang(8, 0, 0, 1), hang(13, 0, 0, 1), hang(12, 6, 0, 1), hang(18, 9, 0, -1), hang(17, 0, 0, 1)],
    patrols: [
      { name: 'A', loop: true, points: [{ x: 7, y: 1 }, { x: 14, y: 1 }, { x: 14, y: 5 }, { x: 7, y: 5 }],
        raised: [{ x: 14, y: 3 }, { x: 7, y: 3 }, { x: 3, y: 2 }] },
      { name: 'B', loop: false, points: [{ x: 18, y: 5 }, { x: 18, y: 7 }, { x: 9, y: 7 }, { x: 9, y: 5 }],
        raised: [{ x: 18, y: 6 }, { x: 9, y: 7 }, { x: 5, y: 10 }] },
    ],
    tunnelMouth: { x: 15, y: 9 },
    prize: { x: 12, y: 11 },
  };
}
