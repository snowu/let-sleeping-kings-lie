import { CONFIG } from './config';

export const TILE = 2;
export const PILLAR_HALF = 0.84;
export const DOOR_HALF = 0.07;
/** Rooms are this tall. The floor above is one STOREY up, with the slab between. */
export const ROOM = 2.6;
export const STOREY = 3;
export type Floor = 0 | 1;
/** Which floor something at this height is on. */
export const floorAt = (y: number): Floor => (y >= STOREY - 0.05 ? 1 : 0);

/** `y` is a height in metres; left out, it is the ground floor. */
export interface Vec { x: number; z: number; y?: number }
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

/** A false wall. It is solid until someone pushes it, and guards do not know of it. */
export interface Secret extends Tile { floor: Floor; open: boolean }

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
  readonly secrets: Secret[] = [];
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
  private readonly upper: string[];

  /** `upper` is the floor above: `_` is open to below, and nothing given means solid rock. */
  constructor(text: string, upper = '') {
    this.rows = text.trim().split(/\r?\n/);
    this.upper = upper.trim() ? upper.trim().split(/\r?\n/) : [];
    this.height = this.rows.length;
    this.width = this.rows[0].length;
    if (this.upper.length && this.upper.length !== this.height) throw new Error('Both floors must be the same size');
    if ([...this.rows, ...this.upper].some((r) => r.length !== this.width)) throw new Error('Every row of the map must be the same length');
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
      for (const floor of [0, 1] as const) if (this.at(x, y, floor) === 's') this.secrets.push({ x, y, floor, open: false });
      const c = this.at(x, y);
      if (c !== '+' && c !== 'D') continue;
      this.doors.push({
        x, y, ns: this.at(x - 1, y) === '#' && this.at(x + 1, y) === '#',
        vault: c === 'D', locked: c === 'D', open: false, t: 0, autoClose: 0,
      });
    }
  }

  at(x: number, y: number, floor: Floor = 0): string { return (floor ? this.upper : this.rows)[y]?.[x] ?? '#'; }
  /** Is there no slab over this ground-floor tile? */
  isOpen(x: number, y: number): boolean { const c = this.at(x, y, 1); return c === '_' || c === 'P'; }
  doorAt(x: number, y: number): Door | undefined { return this.doors.find((d) => d.x === x && d.y === y); }
  /** Too low to stand in: the old tunnel, and the vents. */
  isTunnel(x: number, y: number, floor: Floor = 0): boolean { return this.at(x, y, floor) === 'v'; }

  /** Fills the whole tile, floor to ceiling. */
  isWall(x: number, y: number, floor: Floor = 0): boolean {
    const c = this.at(x, y, floor);
    if (c === 's') return !this.secrets.find((s) => s.x === x && s.y === y && s.floor === floor)?.open;
    return c === '#' || (c === 'c' && !this.crackBroken);
  }

  /** The solid box in a tile, as [minX, minZ, maxX, maxZ], if there is one now. */
  box(x: number, y: number, floor: Floor = 0): [number, number, number, number] | null {
    const x0 = x * TILE, z0 = y * TILE;
    if (this.isWall(x, y, floor)) return [x0, z0, x0 + TILE, z0 + TILE];
    const cx = x0 + TILE / 2, cz = z0 + TILE / 2;
    const c = this.at(x, y, floor);
    if (c === 'P') return [cx - PILLAR_HALF, cz - PILLAR_HALF, cx + PILLAR_HALF, cz + PILLAR_HALF];
    if (c === '+' || c === 'D') {
      const d = this.doorAt(x, y)!;
      if (d.t >= 0.5) return null;
      return d.ns ? [x0, cz - DOOR_HALF, x0 + TILE, cz + DOOR_HALF] : [cx - DOOR_HALF, z0, cx + DOOR_HALF, z0 + TILE];
    }
    return null;
  }

  /** Is this point inside something solid? */
  solidAt(x: number, z: number, floor: Floor = 0): boolean {
    const t = tileOf(x, z);
    const b = this.box(t.x, t.y, floor);
    return !!b && x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3];
  }

  /** Is this point in the air inside a wall, slab, ceiling, lintel or floor? Arrows and the hook ask this. */
  buried(x: number, y: number, z: number): boolean {
    const floor = floorAt(y), t = tileOf(x, z), open = this.isOpen(t.x, t.y);
    if (y <= 0 || y >= STOREY + ROOM || this.solidAt(x, z, floor)) return true;
    if (floor) return (!open && y < STOREY) || (this.isTunnel(t.x, t.y, 1) && y >= STOREY + 1.2);
    if (this.isTunnel(t.x, t.y)) return y >= 1.2;
    const door = this.doorAt(t.x, t.y);
    if (door && Math.abs(door.ns ? z - (t.y + 0.5) * TILE : x - (t.x + 0.5) * TILE) < 0.25) return y >= 2.1;
    return !open && y >= ROOM;
  }

  /** The height of the floor you would land on, falling from `y`. */
  ground(x: number, z: number, y: number): number {
    const t = tileOf(x, z);
    return floorAt(y) && !this.isOpen(t.x, t.y) ? STOREY : 0;
  }

  /**
   * Is the straight line between two points blocked, on one floor or through an
   * opening between them? `ah` and `bh` are heights above each point's own `y`.
   */
  hidden(a: Vec, ah: number, b: Vec, bh: number, pillars = true): boolean {
    const ay = (a.y ?? 0) + ah, by = (b.y ?? 0) + bh, fa = floorAt(ay), fb = floorAt(by);
    if (fa === fb) return this.blocked(a.x, a.z, b.x, b.z, pillars, fa);
    // Where the line passes the boards, and the ceiling under them. No objects made: light bakes call this in bulk.
    const dx = b.x - a.x, dz = b.z - a.z, clip = (y: number) => Math.max(0, Math.min(1, (y - ay) / (by - ay)));
    const t = clip(STOREY), u = clip(ROOM), tx = a.x + dx * t, tz = a.z + dz * t;
    if (!this.isOpen(Math.floor(tx / TILE), Math.floor(tz / TILE))) return true;
    if (!this.isOpen(Math.floor((a.x + dx * u) / TILE), Math.floor((a.z + dz * u) / TILE))) return true;
    return this.blocked(a.x, a.z, tx, tz, pillars, fa) || this.blocked(tx, tz, b.x, b.z, pillars, fb);
  }

  /**
   * Does anything solid stand between two points? Light, sight and sound all ask
   * this. Sound bends round a pillar, so it passes `pillars` as false.
   */
  blocked(ax: number, az: number, bx: number, bz: number, pillars = true, floor: Floor = 0): boolean {
    const dx = bx - ax, dz = bz - az;
    let tx = Math.floor(ax / TILE), ty = Math.floor(az / TILE);
    const ex = Math.floor(bx / TILE), ey = Math.floor(bz / TILE);
    const sx = Math.sign(dx), sz = Math.sign(dz);
    const stepX = sx ? TILE / Math.abs(dx) : Infinity, stepZ = sz ? TILE / Math.abs(dz) : Infinity;
    let nextX = sx ? ((sx > 0 ? (tx + 1) * TILE : tx * TILE) - ax) / dx : Infinity;
    let nextZ = sz ? ((sz > 0 ? (ty + 1) * TILE : ty * TILE) - az) / dz : Infinity;
    for (let guard = 0; guard < 200; guard++) {
      const c = (floor ? this.upper : this.rows)[ty]?.[tx] ?? '#';
      if (c === '#') return true;
      // Most tiles are bare floor. This runs tens of thousands of times when a door swings.
      if (c !== '.' && c !== 'v' && c !== '_') {
        if (this.isWall(tx, ty, floor)) return true;
        const b = pillars || c !== 'P' ? this.box(tx, ty, floor) : null;
        if (b && segmentHitsBox(ax, az, dx, dz, b)) return true;
      }
      if (tx === ex && ty === ey) return false;
      if (nextX > 1 && nextZ > 1) return false;
      if (nextX < nextZ) { tx += sx; nextX += stepX; } else { ty += sz; nextZ += stepZ; }
    }
    return true;
  }

  /** Pushes a circle out of everything solid, which is what makes it slide along walls. */
  resolve(p: Vec, r: number, lowOnly: boolean, floor: Floor = 0): void {
    for (let pass = 0; pass < 3; pass++) {
      let hit = false;
      const t0 = tileOf(p.x - r, p.z - r), t1 = tileOf(p.x + r, p.z + r);
      for (let y = t0.y; y <= t1.y; y++) for (let x = t0.x; x <= t1.x; x++) {
        const b = !lowOnly && this.isTunnel(x, y, floor)
          ? ([x * TILE, y * TILE, (x + 1) * TILE, (y + 1) * TILE] as [number, number, number, number])
          : this.box(x, y, floor);
        if (b && pushOut(p, r, b)) hit = true;
      }
      for (const q of this.props) if (floorAt(q.y ?? 0) === floor && pushOut(p, r, [q.x - q.half, q.z - q.half, q.x + q.half, q.z + q.half])) hit = true;
      if (!hit) return;
    }
  }

  zone(x: number, y: number): Zone {
    if (x >= 6 && x <= 15 && y >= 1 && y <= 5) return 'hall';
    if (x >= 16 && x <= 20 && y >= 1 && y <= 3) return 'vault';
    return 'crypt';
  }

  /** Is this spot under a moss arrow's patch? Moss does not grow through walls. */
  mossPatch(x: number, z: number, floor: Floor = 0): boolean {
    return this.moss.some((m) => floorAt(m.y ?? 0) === floor && Math.hypot(m.x - x, m.z - z) < CONFIG.bow.mossRadius && !this.blocked(m.x, m.z, x, z, false, floor)
      && (!floor || !this.isOpen(Math.floor(x / TILE), Math.floor(z / TILE))));
  }

  /** The quiet path: a strip of moss down the middle of the hall. */
  isMoss(x: number, y: number): boolean { return y === 3 && x >= 6 && x <= 15; }

  /** How loud a footfall is here. The floor above is boards, and they creak. */
  stepFactor(x: number, z: number, floor: Floor = 0): number {
    const t = tileOf(x, z);
    if ((!floor && this.isMoss(t.x, t.y)) || this.mossPatch(x, z, floor)) return CONFIG.noise.mossFactor;
    return floor ? CONFIG.noise.boardFactor : 1;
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
