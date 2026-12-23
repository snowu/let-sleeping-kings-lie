import { CONFIG } from './config';
import { Floor, floorAt, ROOM, STOREY, TILE, Tile, VaultMap } from './map';
import { clamp } from './math';

export interface WallTorch {
  x: number; z: number;
  /** The height of the floor it is over. */
  y: number;
  /** Unit vector out of the wall it hangs on. */
  nx: number; nz: number;
  lit: boolean;
  /** A guard has seen that it is out. */
  noticed: boolean;
}

/**
 * The one source of truth for light.
 *
 * Each wall torch has a layer: how much of it every 0.25 m floor cell can see,
 * from 0 to 255. The shader samples these same bytes as a texture, and uses the
 * same falloff, so a spot that looks dark is dark to the guards.
 */
export class LightField {
  readonly cols: number;
  readonly rows: number;
  /** One per light: the ground floor's cells, then the upper floor's. */
  readonly layers: Uint8Array[];
  /** Goes up whenever a layer changes, so the renderer knows to upload. */
  version = 0;

  /** A fire on the floor, from a fire arrow. It is lit and dark like any torch, but nobody relights it. */
  readonly fire: WallTorch = { x: 0, z: 0, y: 0, nx: 0, nz: 1, lit: false, noticed: false };
  /** Every light that has a layer: the wall torches, then the fire. */
  readonly sources: WallTorch[];

  constructor(readonly map: VaultMap, readonly torches: WallTorch[]) {
    this.sources = [...torches, this.fire];
    this.cols = Math.round((map.width * TILE) / CONFIG.light.cell);
    this.rows = Math.round((map.height * TILE) / CONFIG.light.cell);
    this.layers = this.sources.map(() => new Uint8Array(this.cols * this.rows * 2));
    torches.forEach((_, i) => this.rebake(i));
  }

  /** Starts a fire on the floor. There is only ever one. */
  burn(x: number, z: number, floor: Floor = 0): void {
    Object.assign(this.fire, { x, z, y: floor * STOREY, lit: true, noticed: false });
    this.rebake(this.sources.length - 1);
  }

  /** Rebakes the torches a changed tile could affect: a door swung, a wall fell. */
  changed(t: Tile): void {
    const cx = (t.x + 0.5) * TILE, cz = (t.y + 0.5) * TILE;
    this.sources.forEach((torch, i) => {
      if (Math.hypot(torch.x - cx, torch.z - cz) > CONFIG.light.torchRadius + TILE) return;
      // A torch that cannot see any side of the tile does not care what is in it.
      const own = floorAt(torch.y), r = TILE / 2 + 0.05;
      for (const [ox, oz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) for (const k of [-0.9, 0, 0.9]) {
        const x = cx + ox + (ox ? 0 : k), z = cz + oz + (oz ? 0 : k);
        for (const y of [0, STOREY]) {
          if (!this.map.hidden({ x: torch.x, y: own * STOREY, z: torch.z }, CONFIG.light.torchHeight, { x, y, z }, 0.5, true)) { this.rebake(i); return; }
        }
      }
    });
  }

  rebake(index: number): void {
    for (const floor of [0, 1] as const) this.bakeFloor(index, floor);
    this.version++;
  }

  private bakeFloor(index: number, floor: Floor): void {
    const { cols, rows, map } = this;
    const { cell, torchRadius } = CONFIG.light;
    const torch = this.sources[index], layer = this.layers[index].subarray(floor * cols * rows, (floor + 1) * cols * rows);
    layer.fill(0);
    const c0 = clamp(Math.floor((torch.x - torchRadius) / cell), 0, cols - 1), c1 = clamp(Math.ceil((torch.x + torchRadius) / cell), 0, cols - 1);
    const r0 = clamp(Math.floor((torch.z - torchRadius) / cell), 0, rows - 1), r1 = clamp(Math.ceil((torch.z + torchRadius) / cell), 0, rows - 1);
    const own = torch.y === floor * STOREY;
    if (!own && !this.nearOpening(torch)) return;
    const solid: number[] = [];
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const x = (c + 0.5) * cell, z = (r + 0.5) * cell;
      if (map.solidAt(x, z, floor)) { solid.push(r * cols + c); continue; }
      if (Math.hypot(x - torch.x, z - torch.z) > torchRadius) continue;
      // Three points across the flame give shadows a soft edge.
      let seen = 0;
      if (own) {
        for (const o of [-0.16, 0, 0.16]) if (!map.blocked(torch.x - torch.nz * o, torch.z + torch.nx * o, x, z, true, floor)) seen++;
      } else if (!floor || map.isOpen(Math.floor(x / TILE), Math.floor(z / TILE))) {
        // From the other storey, only through an opening. Boards hide the lamps below them.
        for (const o of [-0.16, 0, 0.16]) if (!map.hidden({ x: torch.x - torch.nz * o, y: torch.y, z: torch.z + torch.nx * o }, CONFIG.light.torchHeight, { x, y: floor * STOREY, z }, 0.01)) seen++;
      }
      layer[r * cols + c] = Math.round((seen * 255) / 3);
    }
    // Carry the edge a little way into solid cells, so that blending at the
    // foot of a wall does not draw a false dark line. Walls are eight cells thick.
    for (let pass = 0; pass < 2; pass++) {
      const from = layer.slice();
      for (const i of solid) {
        if (from[i]) continue;
        let best = 0;
        for (const d of [1, -1, cols, -cols, cols + 1, cols - 1, 1 - cols, -1 - cols]) best = Math.max(best, from[i + d] ?? 0);
        layer[i] = best;
      }
    }
  }

  private nearOpening(t: WallTorch): boolean {
    const n = Math.ceil(CONFIG.light.torchRadius / TILE), x = Math.floor(t.x / TILE), y = Math.floor(t.z / TILE);
    for (let dy = -n; dy <= n; dy++) for (let dx = -n; dx <= n; dx++) {
      // The opening must be in the torch's own room, or it cannot shine through it.
      if (this.map.isOpen(x + dx, y + dy) && !this.map.blocked(t.x, t.z, (x + dx + 0.5) * TILE, (y + dy + 0.5) * TILE, false, floorAt(t.y))) return true;
    }
    return false;
  }

  /** How much of a torch reaches a spot, blended exactly as the GPU blends the texture. */
  private reach(index: number, x: number, z: number, floor: Floor): number {
    const { cols, rows } = this, layer = this.layers[index], start = floor * cols * rows;
    const u = x / CONFIG.light.cell - 0.5, v = z / CONFIG.light.cell - 0.5;
    const c = Math.floor(u), r = Math.floor(v), fu = u - c, fv = v - r;
    const g = (cc: number, rr: number) => layer[start + clamp(rr, 0, rows - 1) * cols + clamp(cc, 0, cols - 1)];
    return ((g(c, r) * (1 - fu) + g(c + 1, r) * fu) * (1 - fv) + (g(c, r + 1) * (1 - fu) + g(c + 1, r + 1) * fu) * fv) / 255;
  }

  /** Light from the wall torches on the floor here, 0 dark … 1 fully lit. */
  at(x: number, z: number, floor: Floor = 0): number {
    let sum = 0;
    this.sources.forEach((t, i) => {
      if (!t.lit) return;
      const f = falloff(Math.hypot(t.x - x, t.z - z, t.y + CONFIG.light.torchHeight - floor * STOREY), CONFIG.light.torchRadius);
      if (f > 0) sum += f * CONFIG.light.torchPower * this.reach(i, x, z, floor);
    });
    return Math.min(1, sum);
  }
}

/** The shader has the same line. Change both. */
export function falloff(d: number, radius: number): number {
  const a = clamp(1 - d / radius, 0, 1);
  return a * a;
}

/** A torch hangs on wall tile (x, y) and lights the side (nx, nz). */
export function hang(x: number, y: number, nx: number, nz: number, floor: Floor = 0): WallTorch {
  const out = TILE / 2 + 0.15;
  return { x: (x + 0.5) * TILE + nx * out, z: (y + 0.5) * TILE + nz * out, y: floor * STOREY, nx, nz, lit: true, noticed: false };
}

/** Height counts against the light in your hand once a spot is off your own storey. The shader has the same line. */
export function handDrop(feet: number, y: number): number {
  return Math.max(0, feet - y, y - feet - ROOM + 0.2);
}
