import { CONFIG } from './config';

export const TILE = 2;
export const PILLAR_HALF = 0.84;
export const DOOR_HALF = 0.07;

export interface Vec { x: number; z: number }
export interface Tile { x: number; y: number }

export interface Door extends Tile {
  /** True when you walk through it north to south, so the leaf spans x. */
  ns: boolean;
  vault: boolean;
  locked: boolean;
  /** What it is swinging towards. */
  open: boolean;
  /** 0 shut … 1 open. It blocks until half way. */
  t: number;
  /** Set while a guard's door is waiting to be shut behind them. */
  autoClose: number;
}

/** A square thing you bump into but can see over. */
export interface Prop extends Vec { kind: string; half: number }

/** Where the art and the quiet floor go. The map file only holds shape. */
export type Zone = 'hall' | 'vault' | 'crypt';

export const centre = (t: Tile): Vec => ({ x: t.x * TILE + TILE / 2, z: t.y * TILE + TILE / 2 });
export const tileOf = (x: number, z: number): Tile => ({ x: Math.floor(x / TILE), y: Math.floor(z / TILE) });

export class VaultMap {
  readonly width: number;
  readonly height: number;
  readonly doors: Door[] = [];
  readonly props: Prop[] = [];
  /** Where moss arrows have landed. */
  readonly moss: Vec[] = [];
  readonly start: Tile;
  readonly crown: Tile;
  readonly key: Tile;
  readonly crack: Tile;
  crackHits = 0;
  crackBroken = false;
  /** Guards carry a vault key, but only use it once something is wrong in there. */
  guardsUnlock = false;
  private readonly rows: string[];

  constructor(text: string) {
    this.rows = text.trim().split(/\r?\n/);
    this.height = this.rows.length;
    this.width = this.rows[0].length;
    if (this.rows.some((r) => r.length !== this.width)) throw new Error('Every row of the map must be the same length');
    const find = (c: string): Tile => {
      const y = this.rows.findIndex((r) => r.includes(c));
      if (y < 0) throw new Error(`The map has no ${c}`);
      return { x: this.rows[y].indexOf(c), y };
    };
    this.start = find('S');
    this.crown = find('C');
    this.key = find('K');
    this.crack = find('c');
    for (let y = 0; y < this.height; y++) for (let x = 0; x < this.width; x++) {
      const c = this.at(x, y);
      if (c !== '+' && c !== 'D') continue;
      this.doors.push({
        x, y, ns: this.at(x - 1, y) === '#' && this.at(x + 1, y) === '#',
        vault: c === 'D', locked: c === 'D', open: false, t: 0, autoClose: 0,
      });
    }
  }

  at(x: number, y: number): string { return this.rows[y]?.[x] ?? '#'; }
  doorAt(x: number, y: number): Door | undefined { return this.doors.find((d) => d.x === x && d.y === y); }
  isTunnel(x: number, y: number): boolean { return this.at(x, y) === 'v'; }

  /** Fills the whole tile, floor to ceiling. */
  isWall(x: number, y: number): boolean {
    const c = this.at(x, y);
    return c === '#' || (c === 'c' && !this.crackBroken);
  }

  /** The solid box in a tile, as [minX, minZ, maxX, maxZ], if there is one now. */
  box(x: number, y: number): [number, number, number, number] | null {
    const x0 = x * TILE, z0 = y * TILE;
    if (this.isWall(x, y)) return [x0, z0, x0 + TILE, z0 + TILE];
    const cx = x0 + TILE / 2, cz = z0 + TILE / 2;
    const c = this.at(x, y);
    if (c === 'P') return [cx - PILLAR_HALF, cz - PILLAR_HALF, cx + PILLAR_HALF, cz + PILLAR_HALF];
    if (c === '+' || c === 'D') {
      const d = this.doorAt(x, y)!;
      if (d.t >= 0.5) return null;
      return d.ns ? [x0, cz - DOOR_HALF, x0 + TILE, cz + DOOR_HALF] : [cx - DOOR_HALF, z0, cx + DOOR_HALF, z0 + TILE];
    }
    return null;
  }

  /** Is this point inside something solid? */
  solidAt(x: number, z: number): boolean {
    const t = tileOf(x, z);
    const b = this.box(t.x, t.y);
    return !!b && x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3];
  }

  /**
   * Does anything solid stand between two points? Light, sight and sound all ask
   * this. Sound bends round a pillar, so it passes `pillars` as false.
   */
  blocked(ax: number, az: number, bx: number, bz: number, pillars = true): boolean {
    const dx = bx - ax, dz = bz - az;
    let tx = Math.floor(ax / TILE), ty = Math.floor(az / TILE);
    const ex = Math.floor(bx / TILE), ey = Math.floor(bz / TILE);
    const sx = Math.sign(dx), sz = Math.sign(dz);
    const stepX = sx ? TILE / Math.abs(dx) : Infinity, stepZ = sz ? TILE / Math.abs(dz) : Infinity;
    let nextX = sx ? ((sx > 0 ? (tx + 1) * TILE : tx * TILE) - ax) / dx : Infinity;
    let nextZ = sz ? ((sz > 0 ? (ty + 1) * TILE : ty * TILE) - az) / dz : Infinity;
    for (let guard = 0; guard < 200; guard++) {
      if (this.isWall(tx, ty)) return true;
      const b = pillars || this.at(tx, ty) !== 'P' ? this.box(tx, ty) : null;
      if (b && segmentHitsBox(ax, az, dx, dz, b)) return true;
      if (tx === ex && ty === ey) return false;
      if (nextX > 1 && nextZ > 1) return false;
      if (nextX < nextZ) { tx += sx; nextX += stepX; } else { ty += sz; nextZ += stepZ; }
    }
    return true;
  }

  /** Pushes a circle out of everything solid, which is what makes it slide along walls. */
  resolve(p: Vec, r: number, lowOnly: boolean): void {
    for (let pass = 0; pass < 3; pass++) {
      let hit = false;
      const t0 = tileOf(p.x - r, p.z - r), t1 = tileOf(p.x + r, p.z + r);
      for (let y = t0.y; y <= t1.y; y++) for (let x = t0.x; x <= t1.x; x++) {
        const b = !lowOnly && this.isTunnel(x, y)
          ? ([x * TILE, y * TILE, (x + 1) * TILE, (y + 1) * TILE] as [number, number, number, number])
          : this.box(x, y);
        if (b && pushOut(p, r, b)) hit = true;
      }
      for (const q of this.props) if (pushOut(p, r, [q.x - q.half, q.z - q.half, q.x + q.half, q.z + q.half])) hit = true;
      if (!hit) return;
    }
  }

  zone(x: number, y: number): Zone {
    if (x >= 6 && x <= 15 && y >= 1 && y <= 5) return 'hall';
    if (x >= 16 && x <= 20 && y >= 1 && y <= 3) return 'vault';
    return 'crypt';
  }

  /** Is this spot under a moss arrow's patch? Moss does not grow through walls. */
  mossPatch(x: number, z: number): boolean {
    return this.moss.some((m) => Math.hypot(m.x - x, m.z - z) < CONFIG.bow.mossRadius && !this.blocked(m.x, m.z, x, z, false));
  }

  /** The quiet path: a strip of moss down the middle of the hall. */
  isMoss(x: number, y: number): boolean { return y === 3 && x >= 6 && x <= 15; }

  stepFactor(x: number, z: number): number {
    const t = tileOf(x, z);
    return this.isMoss(t.x, t.y) || this.mossPatch(x, z) ? CONFIG.noise.mossFactor : 1;
  }
}

function segmentHitsBox(ax: number, az: number, dx: number, dz: number, b: [number, number, number, number]): boolean {
  let t0 = 0, t1 = 1;
  for (const [p, d, lo, hi] of [[ax, dx, b[0], b[2]], [az, dz, b[1], b[3]]] as const) {
    if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return false; continue; }
    const u = (lo - p) / d, v = (hi - p) / d;
    t0 = Math.max(t0, Math.min(u, v));
    t1 = Math.min(t1, Math.max(u, v));
    if (t0 > t1) return false;
  }
  return true;
}

function pushOut(p: Vec, r: number, b: [number, number, number, number]): boolean {
  const qx = Math.max(b[0], Math.min(b[2], p.x)), qz = Math.max(b[1], Math.min(b[3], p.z));
  const dx = p.x - qx, dz = p.z - qz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= r * r - 1e-9) return false;
  if (d2 > 1e-12) {
    const d = Math.sqrt(d2);
    p.x = qx + (dx / d) * r;
    p.z = qz + (dz / d) * r;
    return true;
  }
  // The centre is inside: leave by the nearest side.
  const out = [p.x - b[0], b[2] - p.x, p.z - b[1], b[3] - p.z];
  const i = out.indexOf(Math.min(...out));
  if (i === 0) p.x = b[0] - r; else if (i === 1) p.x = b[2] + r; else if (i === 2) p.z = b[1] - r; else p.z = b[3] + r;
  return true;
}
