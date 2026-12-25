import text from '../../docs/test-dead.txt?raw';
import { type WallTorch, hang } from './light';
import { VaultMap, centre } from './map';
import type { Level } from './vault-01';

export const TEST_DEAD = { id: 'test-dead', name: 'Test room: the dead', make: testDead };

/** Something to burn, in an iron basket. Cold until you light it. */
export function brazier(map: VaultMap, x: number, y: number, floor = 0): WallTorch {
  const c = centre({ x, y, floor });
  map.props.push({ ...c, kind: 'brazier', half: 0.32 });
  return { x: c.x, y: c.y ?? 0, z: c.z, nx: 0, nz: 0, lit: false, noticed: true, brazier: true, radius: 8, power: 1.5, flame: { size: 0.75, up: 0.86 } };
}

/**
 * Not a heist: one plain room, to find out whether choosing between light and dark is
 * tense. North, a guard walks a lit passage. South lies a long dark hall with two of the
 * dead in it, and the crown at the far end. Three gaps join them.
 */
export function testDead(): Level {
  const map = new VaultMap([text], { zone: () => 'crypt', bare: true });
  map.props.push({ ...centre(map.crown), kind: 'pedestal', half: 0.28 });
  const torches = [hang(2, 0, 0, 1), hang(11, 0, 0, 1), hang(17, 0, 0, 1), brazier(map, 6, 8), brazier(map, 15, 8)];
  const at = (...l: [number, number][]) => l.map(([x, y]) => ({ x, y }));
  return {
    id: 'test-dead', test: true, map, torches, exits: [map.start], finds: [], prize: { x: -9, y: -9 },
    patrols: [{ name: 'A', loop: false, lantern: true, points: at([5, 2], [12, 1], [18, 2], [12, 2]), raised: at([18, 2], [5, 2], [2, 2]) }],
    dead: [
      { name: 'first', points: at([10, 6], [6, 6], [9, 8], [6, 4], [12, 8], [3, 8]) },
      { name: 'second', points: at([16, 6], [12, 6], [15, 4], [18, 8], [10, 4], [19, 5]) },
    ],
  };
}
