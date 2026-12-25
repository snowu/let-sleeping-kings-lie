import { CONFIG } from './config';
import { Floor, ROOM, STOREY, TILE, Tile, Vec, VaultMap, floorAt } from './map';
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
  /** A fireplace: nothing you carry will put it out. */
  hearth?: boolean;
  /** Stands cold until you light it. Guards come to look at one that burns, and never miss one that does not. */
  brazier?: boolean;
  /** Metres it reaches, if not as far as a torch. */
  radius?: number;
  /** How bright it burns at its heart, if not like a torch. */
  power?: number;
  /** The flame to draw, if not a torch's or a hearth's: how big and how high up. null: it burns without one. */
  flame?: { size: number; up: number } | null;
  /** 0 to 1: how far it has taken hold, or burnt down. */
  glow?: number;
}

/** What one light adds, over the square of cells it can reach, on each floor. Never changed once made. */
interface Patch { c0: number; r0: number; w: number; h: number; floors: (Uint8Array | null)[] }

/** The first bake of each level, so that starting again is instant. */
const BAKED = new Map<string, { moon: Uint8Array; patches: Patch[] }>();

/**
 * The one source of truth for light.
 *
 * `total` holds how lit every 0.25 m of floor is, 0 to 255, storey after storey:
 * moonlight plus every burning torch, with walls in the way. The shader samples
 * these same bytes, so a spot that looks dark is dark to the guards.
 */
export class LightField {
  readonly cols: number;
  readonly rows: number;
  readonly total: Uint8Array;
  /** Goes up whenever `total` changes, so the renderer knows to upload. */
  version = 0;
  /** A fire on the floor, from a fire arrow. It is lit and dark like any torch, but nobody relights it. */
  readonly fire: WallTorch = { x: 0, z: 0, y: 0, nx: 0, nz: 1, lit: false, noticed: false, radius: CONFIG.bow.fireRadius, power: CONFIG.bow.firePower, glow: 0.4 };
  /** What some guards carry. They move, and their light with them. */
  readonly lanterns: WallTorch[];
  /** The rows that have changed since the renderer last looked. */
  dirty = { r0: 0, r1: 0 };
  /** The wall torches, the lanterns, then the fire. */
  readonly sources: WallTorch[];
  /** The part of it that is moonlight, which only the colour on screen needs. */
  readonly moon: Uint8Array;
  private readonly patches: Patch[];
  private readonly was: boolean[];

  constructor(readonly map: VaultMap, readonly torches: WallTorch[], id = '', carried: Vec[] = [], readonly moonFrom: { x: number; z: number } = CONFIG.light.moonFrom) {
    this.lanterns = carried.map((c) => ({ x: c.x, z: c.z, y: c.y ?? 0, nx: 0, nz: 0, lit: true, noticed: true, radius: CONFIG.light.lanternRadius }));
    this.sources = [...torches, ...this.lanterns, this.fire];
    this.cols = Math.round((map.width * TILE) / CONFIG.light.cell);
    this.rows = Math.round((map.height * TILE) / CONFIG.light.cell);
    const known = id ? BAKED.get(id) : undefined;
    this.moon = known?.moon ?? this.bakeMoon();
    this.patches = known ? [...known.patches] : this.sources.map((t) => this.bake(t));
    if (id && !known) BAKED.set(id, { moon: this.moon, patches: [...this.patches] });
    this.was = this.sources.map((t) => t.lit);
    this.total = new Uint8Array(this.cols * this.rows * map.floors);
    this.sum(0, 0, this.cols, this.rows);
  }

  /** Starts a fire on the floor. There is only ever one. */
  burn(x: number, z: number, floor: Floor = 0): void {
    this.fire.lit = false;
    this.sync();
    Object.assign(this.fire, { x, z, y: floor * STOREY, lit: true, noticed: false, glow: 0.4 });
    this.patches[this.sources.length - 1] = this.bake(this.fire);
    this.sync();
  }

  /** The fire takes hold, or burns down. In steps, so that the light is not added up again at every tick. */
  stoke(to: number): void {
    const glow = Math.round(clamp(to, 0, 1) * 20) / 20;
    if (glow === this.fire.glow) return;
    this.fire.glow = glow;
    const p = this.patches[this.sources.length - 1];
    if (this.fire.lit) this.sum(p.c0, p.r0, p.w, p.h);
  }

  /** Moves a lantern with whoever carries it, a cell of the grid at a time. */
  carry(i: number, x: number, z: number, y = 0): void {
    const t = this.lanterns[i];
    if (!t.lit || Math.hypot(t.x - x, t.z - z, t.y - y) < CONFIG.light.cell) return;
    t.x = x; t.y = y; t.z = z;
    this.rebake(this.torches.length + i);
  }

  /** Rebakes the torches a changed tile could affect: a door swung, a wall fell. */
  changed(t: Tile): void {
    const cx = (t.x + 0.5) * TILE, cz = (t.y + 0.5) * TILE;
    this.sources.forEach((torch, i) => {
      if (Math.hypot(torch.x - cx, torch.z - cz) > CONFIG.light.torchRadius + TILE) return;
      // A torch that cannot see any side of the tile does not care what is in it.
      const from = { x: torch.x, y: torch.y, z: torch.z }, r = TILE / 2 + 0.05;
      for (const [ox, oz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) for (const k of [-0.9, 0, 0.9]) {
        const x = cx + ox + (ox ? 0 : k), z = cz + oz + (oz ? 0 : k);
        for (let floor = 0; floor < this.map.floors; floor++) {
          if (Math.abs(floor * STOREY - torch.y) > STOREY + 1) continue;
          if (!this.map.hidden(from, CONFIG.light.torchHeight, { x, y: floor * STOREY, z }, 0.5)) { this.rebake(i); return; }
        }
      }
    });
  }

  rebake(i: number): void {
    const old = this.patches[i], now = (this.patches[i] = this.bake(this.sources[i]));
    if (!this.sources[i].lit) return;
    // One sum over both squares, and only on the storeys it reaches.
    const c0 = Math.min(old.c0, now.c0), r0 = Math.min(old.r0, now.r0), c1 = Math.max(old.c0 + old.w, now.c0 + now.w), r1 = Math.max(old.r0 + old.h, now.r0 + now.h);
    this.sum(c0, r0, c1 - c0, r1 - r0, (f) => !!(old.floors[f] || now.floors[f]));
  }

  private bake(torch: WallTorch): Patch {
    const { cols, rows, map } = this, { cell, torchHeight } = CONFIG.light, torchPower = torch.power ?? CONFIG.light.torchPower, torchRadius = torch.radius ?? CONFIG.light.torchRadius;
    // A lantern is a point, and it is baked again at every step its bearer takes.
    const flame = torch.nx || torch.nz ? [-0.16, 0, 0.16] : [0];
    const c0 = clamp(Math.floor((torch.x - torchRadius) / cell), 0, cols - 1), c1 = clamp(Math.ceil((torch.x + torchRadius) / cell), 0, cols - 1);
    const r0 = clamp(Math.floor((torch.z - torchRadius) / cell), 0, rows - 1), r1 = clamp(Math.ceil((torch.z + torchRadius) / cell), 0, rows - 1);
    const w = c1 - c0 + 1, h = r1 - r0 + 1, floors: (Uint8Array | null)[] = [], home = floorAt(torch.y);
    const from = { x: 0, y: torch.y, z: 0 }, to = { x: 0, y: 0, z: 0 };
    for (let floor = 0; floor < map.floors; floor++) {
      const own = floor === home, up = torch.y + torchHeight - floor * STOREY;
      if (Math.abs(up) >= torchRadius) { floors.push(null); continue; }
      // No way through the boards anywhere near: nothing to work out.
      if (!own && !this.gap(torch, torchRadius, Math.min(floor, home), Math.max(floor, home))) { floors.push(null); continue; }
      const out = new Uint8Array(w * h), solid: number[] = [];
      let any = false, lastX = -1, lastY = -1, tile = '';
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        const x = (c + 0.5) * cell, z = (r + 0.5) * cell, i = (r - r0) * w + c - c0;
        // A lantern asks this of thousands of cells at every step, so nothing here makes an object.
        const dx = x - torch.x, dz = z - torch.z, f = falloff(Math.sqrt(dx * dx + dz * dz + up * up), torchRadius) * torchPower;
        const tx = Math.floor(x / TILE), ty = Math.floor(z / TILE);
        if (tx !== lastX || ty !== lastY) { lastX = tx; lastY = ty; tile = map.at(tx, ty, floor); }
        if (tile === '#' || (tile !== '.' && tile !== '_' && tile !== 'w' && map.solidAt(x, z, floor))) { solid.push(i); continue; }
        if (f <= 0) continue;
        // Boards hide the lamps below them.
        if (floor > home && !map.isOpen(tx, ty, floor - 1)) continue;
        // Three points across the flame give shadows a soft edge.
        let seen = 0;
        for (const o of flame) {
          if (own) { if (!map.blocked(torch.x - torch.nz * o, torch.z + torch.nx * o, x, z, true, floor)) seen++; continue; }
          from.x = torch.x - torch.nz * o; from.z = torch.z + torch.nx * o;
          to.x = x; to.y = floor * STOREY; to.z = z;
          if (!map.hidden(from, torchHeight, to, 0.01)) seen++;
        }
        if (seen) any = true;
        out[i] = Math.min(255, Math.round((f * seen * 255) / flame.length));
      }
      if (any) spread(out, w, solid);
      floors.push(any ? out : null);
    }
    return { c0, r0, w, h, floors };
  }

  /** Is there an opening within reach, through every storey between these two? */
  private gap(at: WallTorch, r: number, low: Floor, high: Floor): boolean {
    for (let f = low; f < high; f++) {
      let found = false;
      for (let y = Math.floor((at.z - r) / TILE); y <= (at.z + r) / TILE && !found; y++) for (let x = Math.floor((at.x - r) / TILE); x <= (at.x + r) / TILE && !found; x++) found = this.map.isOpen(x, y, f);
      if (!found) return false;
    }
    return true;
  }

  /** Moonlight falls on whatever has a clear line to it, so buildings throw shadows, and so do trees. */
  private bakeMoon(): Uint8Array {
    const { cols, rows, map, moonFrom } = this, { cell, moon } = CONFIG.light, n = cols * rows;
    const out = new Uint8Array(n * map.floors);
    if (map.noon) return out.fill(255);
    if (!map.sky) return out;
    const high = map.floors * STOREY + 0.5, lit = Math.round(moon * 255);
    const a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: high, z: 0 };
    for (let floor = 0; floor < map.floors; floor++) {
      const layer = out.subarray(floor * n, (floor + 1) * n), solid: number[] = [], up = high - floor * STOREY;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const x = (c + 0.5) * cell, z = (r + 0.5) * cell, tx = Math.floor(x / TILE), ty = Math.floor(z / TILE);
        if (map.solidAt(x, z, floor)) { solid.push(r * cols + c); continue; }
        if (!map.isOpen(tx, ty, floor) && !nearOpen(map, tx, ty, floor)) continue;
        if (!floor && map.trees.some((t) => Math.hypot(t.x - x, t.z - z) < 2.3)) continue;
        a.x = x; a.y = floor * STOREY; a.z = z;
        b.x = x + moonFrom.x * up; b.z = z + moonFrom.z * up;
        if (!map.hidden(a, 0.01, b, 0)) layer[r * cols + c] = lit;
      }
      spread(layer, cols, solid);
    }
    return out;
  }

  /** Adds up everything burning, over a rectangle of cells on every floor. */
  private sum(c0: number, r0: number, w: number, h: number, touched?: (floor: Floor) => boolean): void {
    const { cols, rows, map, total } = this, n = cols * rows, c1 = c0 + w, r1 = r0 + h;
    for (let floor = 0; floor < map.floors; floor++) {
      if (touched && !touched(floor)) continue;
      const start = floor * n;
      for (let r = r0; r < r1; r++) total.set(this.moon.subarray(start + r * cols + c0, start + r * cols + c1), start + r * cols + c0);
      this.sources.forEach((t, i) => {
        const p = this.patches[i], data = p.floors[floor];
        if (!t.lit || !data) return;
        const glow = t.glow ?? 1;
        const a = Math.max(c0, p.c0), b = Math.min(c1, p.c0 + p.w), d = Math.min(r1, p.r0 + p.h);
        for (let r = Math.max(r0, p.r0); r < d; r++) {
          let k = (r - p.r0) * p.w + a - p.c0, at = start + r * cols + a;
          for (let c = a; c < b; c++, k++, at++) if (data[k]) total[at] = Math.min(255, total[at] + Math.round(data[k] * glow));
        }
      });
    }
    this.dirty.r0 = Math.min(this.dirty.r0, r0);
    this.dirty.r1 = Math.max(this.dirty.r1, r1);
    this.version++;
  }

  /** Notices torches that went out or were lit since last time. */
  sync(): void {
    for (let i = 0; i < this.sources.length; i++) {
      if (this.sources[i].lit === this.was[i]) continue;
      this.was[i] = this.sources[i].lit;
      const p = this.patches[i];
      this.sum(p.c0, p.r0, p.w, p.h);
    }
  }

  /** Light from the moon and the torches on the floor here, 0 dark … 1 fully lit, blended exactly as the GPU does. */
  at(x: number, z: number, floor: Floor = 0): number {
    this.sync();
    if (floor >= this.map.floors) return this.map.sky ? CONFIG.light.moon : 0;
    const { cols, rows, total } = this, start = floor * cols * rows;
    const u = x / CONFIG.light.cell - 0.5, v = z / CONFIG.light.cell - 0.5;
    const c = Math.floor(u), r = Math.floor(v), fu = u - c, fv = v - r;
    const g = (cc: number, rr: number) => total[start + clamp(rr, 0, rows - 1) * cols + clamp(cc, 0, cols - 1)];
    return ((g(c, r) * (1 - fu) + g(c + 1, r) * fu) * (1 - fv) + (g(c, r + 1) * (1 - fu) + g(c + 1, r + 1) * fu) * fv) / 255;
  }
}

function nearOpen(map: VaultMap, x: number, y: number, floor: Floor): boolean {
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (map.isOpen(x + dx, y + dy, floor)) return true;
  return false;
}

/**
 * Carries the edge of the light a little way into solid cells, so that blending
 * at the foot of a wall does not draw a false dark line.
 */
function spread(layer: Uint8Array, cols: number, solid: number[]): void {
  for (let pass = 0; pass < 2; pass++) {
    const found: number[] = [];
    for (const i of solid) {
      if (layer[i]) continue;
      let best = 0;
      for (const d of [1, -1, cols, -cols, cols + 1, cols - 1, 1 - cols, -1 - cols]) best = Math.max(best, layer[i + d] ?? 0);
      if (best) found.push(i, best);
    }
    for (let k = 0; k < found.length; k += 2) layer[found[k]] = found[k + 1];
  }
}

/** The shader has the same line, for the light in your hand. Change both. */
export function falloff(d: number, radius: number): number {
  const a = clamp(1 - d / radius, 0, 1);
  return a * a;
}

/** Height counts against the light in your hand once a spot is off your own storey. The shader has the same line. */
export function handDrop(feet: number, y: number): number {
  return Math.max(0, feet - y, y - feet - ROOM + 0.2);
}

/** A torch hangs on wall tile (x, y) and lights the side (nx, nz). */
export function hang(x: number, y: number, nx: number, nz: number, floor: Floor = 0): WallTorch {
  const out = TILE / 2 + 0.15;
  return { x: (x + 0.5) * TILE + nx * out, z: (y + 0.5) * TILE + nz * out, y: floor * STOREY, nx, nz, lit: true, noticed: false };
}
