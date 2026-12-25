import text from '../../docs/gallery.txt?raw';
import { TILE, Vec, VaultMap, centre } from './map';
import type { WallTorch } from './light';
import type { Best, Records } from './records';
import type { Level } from './vault-01';

/** A picture on the wall. With an `id` you can climb into it: that is the heist it opens. */
export interface Frame {
  id?: string;
  /** What it is, or what the thief makes of it. */
  name: string;
  /** Where the middle of its foot meets the wall, and the way it faces. */
  x: number; z: number; nx: number; nz: number;
  /** The colour of the light it gives. */
  hue?: [number, number, number];
  /** Your best at it, if you ever got out with the crown. */
  best?: Best;
  /** It hangs behind a curtain, by a torch that drowns whatever light comes round the edges. */
  curtain?: { open: boolean; torch: number };
}
export const PICTURE = { wide: 2.25, high: 3, middle: 2.3 };

const HANGS: Record<string, Pick<Frame, 'id' | 'name' | 'hue'>> = {
  1: { id: 'vault-01', name: 'The Old Vault', hue: [1.0, 0.63, 0.33] },
  2: { id: 'estate', name: "The King's Estate", hue: [0.58, 0.75, 0.8] },
  3: { id: 'tower', name: 'The Bell Tower', hue: [0.9, 0.6, 0.7] },
  4: { id: 'crypt', name: 'The Kings Below', hue: [1.0, 0.84, 0.58] },
  5: { name: 'A canvas under a cloth. The paint is not dry.' },
  N: { id: 'noon', name: 'Noon', hue: [1.0, 0.86, 0.5] },
};

/** The king's gallery: the way into every heist. Nobody guards it. */
export function gallery(records: Records = {}, opened = false): Level {
  const frames: Frame[] = [];
  text.trim().split(/\r?\n/).forEach((row, y) => [...row].forEach((c, x) => {
    const hung = HANGS[c], nx = x * 2 < row.length ? 1 : -1;
    if (hung) frames.push({ ...hung, best: records[hung.id ?? ''], x: (x + (nx > 0 ? 1 : 0)) * TILE, z: (y + 0.5) * TILE, nx, nz: 0 });
  }));
  // Two storeys high, with a roof on. To the rules a picture is wall, and the rail and the bed are floor.
  const ground = text.trim().replace(/[1-5N]/g, '#').replace(/[rB]/g, '.');
  const map = new VaultMap([ground, ground.replace(/[^#\r\n]/g, '_')], { zone: () => 'hall', bare: true });
  const rail = text.trim().split(/\r?\n/).findIndex((r) => r.includes('r')), z = (rail + 0.5) * TILE;
  for (let x = 2 * TILE + 0.25; x < (map.width - 2) * TILE; x += 0.5) map.props.push({ x, z, kind: 'rail', half: 0.25 });
  for (const f of frames) map.props.push({ ...plinth(f), kind: 'plinth', half: 0.24 });
  for (let y = (map.height - 1) * TILE - 2; y > 7; y -= 6) for (const x of [2 * TILE + 0.08, (map.width - 2) * TILE - 0.08]) map.props.push({ x, z: y, kind: 'column', half: 0.3 });
  const glow = (f: Frame): WallTorch => ({ x: f.x + f.nx * 0.15, z: f.z, y: 0, nx: f.nx, nz: 0, lit: true, noticed: true, hearth: true, radius: 8, power: 1.7, flame: null });
  const candle = (x: number): WallTorch => ({ x, z: z - 1.2, y: 0, nx: 0, nz: 0, lit: true, noticed: true, hearth: true, radius: 6, power: 1.5, flame: { size: 0.2, up: 1.52 } });
  const middle = (map.width * TILE) / 2, off = { x: -9, y: -9 };
  const torches = [...frames.filter((f) => f.id).map(glow), candle(middle - 2), candle(middle + 2)];
  frames.filter((f) => f.id).forEach((f, i) => {
    if (f.id !== 'noon') return;
    f.curtain = { open: opened, torch: torches.length };
    Object.assign(torches[i], { lit: opened });
    // A real torch, that you can snuff.
    torches.push({ x: f.x + f.nx * 0.15, z: f.z - 1.95, y: 0, nx: f.nx, nz: 0, lit: !opened, noticed: true, radius: 7, power: 1.3 });
  });
  return {
    id: 'gallery', map, frames, facing: 0,
    exits: [map.start], torches,
    patrols: [], finds: [], prize: off,
  };
}

/** Each picture has a stand beside it, for what you bring back. Not in front, where you want to walk. */
export const PLINTH = 1.04;
export const plinth = (f: Frame): Vec => ({ x: f.x + f.nx * 0.42, z: f.z + 1.75 });

/** Where you stand when you have climbed out of a picture. */
export const before = (f: Frame): Vec => ({ x: f.x + f.nx * 3, z: f.z });
export const bedside = (map: VaultMap): Vec => ({ x: (map.width * TILE) / 2, z: centre({ x: 0, y: 2 }).z });
