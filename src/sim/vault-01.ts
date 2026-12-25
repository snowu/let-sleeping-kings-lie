import type { DreamerPlan } from './dreamer';
import text from '../../docs/vault-01.txt?raw';
import upper from '../../docs/vault-01-upper.txt?raw';
import type { ArrowKind } from './arrows';
import type { Frame } from './gallery';
import { WallTorch, hang } from './light';
import { Floor, STOREY, Tile, Vec, VaultMap, centre } from './map';

/** Something worth finding. `treasure` counts on the result screen; the others are of use. */
export interface Find extends Vec { kind: 'arrows' | 'boots' | 'treasure';
  /** For arrows: which, and how many. */
  arrow?: ArrowKind; count?: number; name: string; art: string; taken: boolean }

/** A tile you can leave from. `dx, dy` points at the wall its door is drawn on. */
export interface Exit extends Tile { dx?: number; dy?: number }

export interface Level {
  id: string;
  /** Where you may leave with the crown. The first is where you start. */
  exits: Exit[];
  /** Which way you look as you come in. East, if left out. */
  facing?: number;
  map: VaultMap;
  torches: WallTorch[];
  /**
   * One patrol per guard, walked in order. `loop` goes round; otherwise it goes
   * back the way it came. `raised` is walked there and back once the crown is missed.
   */
  patrols: { name: string; loop: boolean; points: Tile[]; /** Left out, they walk the same round, only faster. */
  raised?: Tile[];
  /** They carry a light. */
  lantern?: boolean; floor?: Floor }[];
  finds: Find[];
  /** The far end of the tunnel, where guards wait if that must be how you got in. */
  tunnelMouth?: Tile;
  /** Who goes to wait there. */
  tunnelGuard?: string;
  /** Where the moon stands, if not where it usually does: metres across for each metre up. */
  moonFrom?: { x: number; z: number };
  /** A great bell. While it rings nobody hears you: when first, how often, for how long, and how long before it the clock winds up. */
  bell?: { at: Vec; first: number; every: number; lasts: number; warns: number };
  /** Pictures you can climb into. Only the king's gallery has them, and there you carry no bow and no hook. */
  frames?: Frame[];
  /** Not a place but a dream: nobody guards it, these look about in it, and it is always noon. You bring nothing with you. */
  dreamers?: DreamerPlan[];
  /** The kings' dead, and the places each of them wanders between. */
  dead?: { name: string; points: Tile[] }[];
  /** The First King: where he sits, and which way he looks. The crown wakes him. */
  king?: { at: Tile; yaw: number };
  /** What the thief's map calls each storey. */
  storeys?: string[];
  /** A room for trying something out: no record is kept of it. */
  test?: boolean;
  /** The small extra prize. */
  prize: Tile;
}

export function vaultZone(x: number, y: number, floor: Floor): 'hall' | 'vault' | 'crypt' {
  if (x >= 6 && x <= 15 && (floor > 0 || (y >= 1 && y <= 5))) return 'hall';
  if (!floor && x >= 16 && x <= 20 && y >= 1 && y <= 3) return 'vault';
  return 'crypt';
}

/** The first vault. The map file holds its shape; what stands in it is here. */
export function vault01(): Level {
  const map = new VaultMap([text, upper], { zone: vaultZone, mossy: (x, y) => y === 3 && x >= 6 && x <= 15 });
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
  const find = (x: number, y: number, floor: Floor, kind: Find['kind'], name: string, art: string): Find =>
    ({ ...centre({ x, y }), y: floor * STOREY, kind, name, art, taken: false });
  return {
    id: 'vault-01', exits: [map.start],
    map,
    torches: [hang(8, 0, 0, 1), hang(13, 0, 0, 1), hang(12, 6, 0, 1), hang(18, 9, 0, -1), hang(17, 0, 0, 1), hang(19, 0, 0, 1, 1), hang(16, 4, -1, 0, 1)],
    patrols: [
      { name: 'A', loop: true, points: [{ x: 7, y: 1 }, { x: 14, y: 1 }, { x: 14, y: 5 }, { x: 7, y: 5 }],
        raised: [{ x: 14, y: 3 }, { x: 7, y: 3 }, { x: 3, y: 2 }] },
      { name: 'B', loop: false, points: [{ x: 18, y: 5 }, { x: 18, y: 7 }, { x: 9, y: 7 }, { x: 9, y: 5 }],
        raised: [{ x: 18, y: 6 }, { x: 9, y: 7 }, { x: 5, y: 10 }] },
      // The loft over the vault, the east balcony, and half way over the bridge.
      { name: 'C', loop: false, floor: 1, points: [{ x: 18, y: 1 }, { x: 15, y: 3 }, { x: 11, y: 3 }],
        raised: [{ x: 19, y: 3 }, { x: 15, y: 3 }, { x: 6, y: 3 }] },
    ],
    finds: [
      { ...find(1, 7, 0, 'arrows', 'two sleep arrows', 'proj_arrow_shadow'), arrow: 'sleep', count: 2 },
      find(1, 6, 0, 'treasure', 'the old king\'s idol', 'ic_idol'),
      find(3, 3, 1, 'boots', 'the soft boots', 'ic_boots'),
      find(2, 3, 1, 'treasure', 'a gold chalice', 'ic_chalice'),
    ],
    tunnelMouth: { x: 15, y: 9 },
    tunnelGuard: 'B',
    prize: { x: 12, y: 11 },
  };
}
