import { CONFIG } from './config';

export const TILE = 2;
export const PILLAR_HALF = 0.84;
export const DOOR_HALF = 0.07;
/** Rooms are this tall. The floor above is one STOREY up, with the slab between. */
export const ROOM = 2.6;
export const STOREY = 3;
export type Floor = number;
/** Which floor something at this height is on. */
export const floorAt = (y: number): Floor => Math.max(0, Math.floor((y + 0.05) / STOREY));

/** `y` is a height in metres; left out, it is the ground floor. */
export interface Vec { x: number; z: number; y?: number }
export interface Tile { x: number; y: number; /** Left out, the ground. */ floor?: Floor }

/** One tile of a flight of stairs: which way it climbs, and its place among the `n` of its flight. */
export interface Ramp { dx: number; dy: number; i: number; n: number }
const CLIMBS: Record<string, [number, number]> = { r: [1, 0], l: [-1, 0], u: [0, -1] };

export interface Door extends Tile {
  floor: Floor;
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
export type Zone = 'hall' | 'vault' | 'crypt' | 'yard' | 'house' | 'chapel' | 'roof' | 'scaffold';

export interface MapOptions {
  /** Open to the night above its top storey. */
  sky?: boolean;
  /** The storey that is level with the ground outside, if there are cellars under it. */
  earth?: Floor;
  /** Once a false wall is open, anyone walks through it. */
  haunted?: boolean;
  /** Midday in a dream: fully lit, everywhere. */
  noon?: boolean;
  zone: (x: number, y: number, floor: Floor) => Zone;
  /** Ground-floor tiles with a quiet strip of moss. */
  mossy?: (x: number, y: number) => boolean;
  /** No crown, key or cracked wall: they lie far off the map, out of reach. */
  bare?: boolean;
}

export const centre = (t: Tile): Vec => ({ x: t.x * TILE + TILE / 2, z: t.y * TILE + TILE / 2, ...(t.floor ? { y: t.floor * STOREY } : {}) });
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
  /** The trunks of trees, whose crowns keep the moon off. */
  readonly trees: Vec[] = [];
  readonly floors: number;
  readonly sky: boolean;
  readonly noon: boolean;
  readonly earth: Floor;
  readonly haunted: boolean;
  /** Can you walk from storey to storey? */
  readonly stairs: boolean;
  private readonly ramps = new Map<number, Ramp>();
  private readonly rows: string[];
  private readonly opens?: Uint8Array;
  private readonly layers: string[][];

  /** One drawing per storey, from the ground up. `_` has nothing under it, unless there is a wall below to stand on. */
  constructor(drawings: string[], private readonly options: MapOptions) {
    this.layers = drawings.map((d) => d.trim().split(/\r?\n/));
    this.rows = this.layers[0];
    this.floors = this.layers.length;
    this.sky = !!options.sky;
    this.noon = !!options.noon;
    this.earth = options.earth ?? 0;
    this.haunted = !!options.haunted;
    this.height = this.rows.length;
    this.width = this.rows[0].length;
    if (this.layers.some((l) => l.length !== this.height)) throw new Error('Every storey must be the same size');
    if (this.layers.flat().some((r) => r.length !== this.width)) throw new Error('Every row of the map must be the same length');
    const find = (c: string): Tile => {
      for (let floor = 0; floor < this.floors; floor++) {
        const y = this.layers[floor].findIndex((r) => r.includes(c));
        if (y >= 0) return { x: this.layers[floor][y].indexOf(c), y, ...(floor ? { floor } : {}) };
      }
      if (options.bare && c !== 'S') return { x: -9, y: -9 };
      throw new Error(`The map has no ${c}`);
    };
    this.start = find('S');
    this.crown = find('C');
    this.key = find('K');
    this.crack = find('c');
    for (let y = 0; y < this.height; y++) for (let x = 0; x < this.width; x++) {
      for (let floor = 0; floor < this.floors; floor++) {
        const c = this.at(x, y, floor), climbs = CLIMBS[c];
        if (c === 's') this.secrets.push({ x, y, floor, open: false });
        if (c === 'T' && !floor) this.trees.push(centre({ x, y }));
        if (c === '+' || c === 'D') this.doors.push({
          x, y, floor, ns: this.at(x - 1, y, floor) === '#' && this.at(x + 1, y, floor) === '#',
          vault: c === 'D', locked: c === 'D', open: false, t: 0, autoClose: 0,
        });
        if (climbs) {
          const [dx, dy] = climbs;
          let i = 0, n = 1;
          while (this.at(x - dx * (i + 1), y - dy * (i + 1), floor) === c) i++;
          while (this.at(x + dx * n, y + dy * n, floor) === c) n++;
          this.ramps.set(this.id(x, y, floor), { dx, dy, i, n: i + n });
        }
      }
    }
    this.stairs = this.ramps.size > 0;
    const opens = new Uint8Array(this.width * this.height * this.floors);
    for (let floor = 0; floor < this.floors; floor++) for (let y = 0; y < this.height; y++) for (let x = 0; x < this.width; x++) opens[this.id(x, y, floor)] = +this.isOpen(x, y, floor);
    this.opens = opens;
  }

  /** One number for every tile of every storey. */
  id(x: number, y: number, floor: Floor = 0): number { return (floor * this.height + y) * this.width + x; }
  ramp(x: number, y: number, floor: Floor): Ramp | undefined { return this.stairs ? this.ramps.get(this.id(x, y, floor)) : undefined; }
  /** How far up its storey a spot on the stairs is. */
  private rise(r: Ramp, t: Tile, x: number, z: number): number {
    const u = x / TILE - t.x, v = z / TILE - t.y, k = r.dx > 0 ? u : r.dx < 0 ? 1 - u : r.dy > 0 ? v : 1 - v;
    return ((r.i + k) / r.n) * STOREY;
  }
  /** Which storey's drawing these feet are on. The stairs belong to the storey they rise from. */
  drawnOn(x: number, z: number, y: number): Floor {
    const f = floorAt(y), t = tileOf(x, z);
    return f && this.ramp(t.x, t.y, f - 1) ? f - 1 : f;
  }
  onStairs(p: Vec): boolean {
    const t = tileOf(p.x, p.z), y = p.y ?? 0;
    return this.stairs && !!this.ramp(t.x, t.y, this.drawnOn(p.x, p.z, y));
  }
  /** Which storey's walls are around someone here. Half way up the stairs it is the next one. */
  storey(x: number, z: number, y: number): Floor {
    if (!this.stairs) return floorAt(y);
    const t = tileOf(x, z), f = this.drawnOn(x, z, y);
    return this.ramp(t.x, t.y, f) ? f + +(y - f * STOREY > STOREY / 2) : floorAt(y);
  }

  at(x: number, y: number, floor: Floor = 0): string {
    if (floor < this.floors) return this.layers[floor][y]?.[x] ?? '#';
    // The edge of the map is solid all the way up.
    return this.sky && x >= 0 && y >= 0 && x < this.width && y < this.height ? '_' : '#';
  }
  /** Is there nothing over this tile on this storey? The top of a wall is something. */
  isOpen(x: number, y: number, floor: Floor = 0): boolean {
    // Light and sight ask this all the time, and the drawing never changes.
    if (this.opens && x >= 0 && y >= 0 && x < this.width && y < this.height && floor < this.floors) return this.opens[this.id(x, y, floor)] === 1;
    const c = this.at(x, y, floor + 1);
    if (c !== '_' && !(c === 'P' && this.shaft(x, y, floor + 1))) return false;
    // A false wall holds up its roof like any other.
    const under = this.at(x, y, floor);
    return under !== '#' && under !== 's';
  }
  /** A column with air beside it comes up from the storey below. Any other stands on the boards. */
  private shaft(x: number, y: number, floor: Floor): boolean {
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => this.at(x + dx, y + dy, floor) === '_');
  }
  /** Could you stand on this storey here, with something under you? */
  standable(x: number, y: number, floor: Floor): boolean {
    const c = this.at(x, y, floor);
    return c !== '#' && c !== 'P' && c !== 's' && (floor === 0 || !this.isOpen(x, y, floor - 1));
  }
  /** Is it out of doors: nothing above it, all the way up? */
  outside(x: number, y: number, floor: Floor): boolean {
    if (!this.sky) return false;
    for (let f = floor; f < this.floors; f++) if (!this.isOpen(x, y, f)) return false;
    return true;
  }
  doorAt(x: number, y: number, floor: Floor = 0): Door | undefined { return this.doors.find((d) => d.x === x && d.y === y && d.floor === floor); }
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
    if (c === 'T') return [cx - 0.35, cz - 0.35, cx + 0.35, cz + 0.35];
    if (c === 'P') return [cx - PILLAR_HALF, cz - PILLAR_HALF, cx + PILLAR_HALF, cz + PILLAR_HALF];
    if (c === '+' || c === 'D') {
      const d = this.doorAt(x, y, floor)!;
      if (d.t >= 0.5) return null;
      return d.ns ? [x0, cz - DOOR_HALF, x0 + TILE, cz + DOOR_HALF] : [cx - DOOR_HALF, z0, cx + DOOR_HALF, z0 + TILE];
    }
    return null;
  }

  /** Is this point inside something solid? */
  solidAt(x: number, z: number, floor: Floor = 0): boolean {
    const t = tileOf(x, z), c = this.at(t.x, t.y, floor);
    if (c === '.' || c === '_') return false;
    const b = this.box(t.x, t.y, floor);
    return !!b && x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3];
  }

  /** Is this point in the air inside a wall, slab, ceiling, lintel or floor? Arrows and the hook ask this. */
  buried(x: number, y: number, z: number): boolean {
    const floor = floorAt(y), t = tileOf(x, z), up = y - floor * STOREY;
    if (y <= 0 || this.solidAt(x, z, floor)) return true;
    if (up <= 0 && floor && !this.isOpen(t.x, t.y, floor - 1)) return true;
    const ramp = this.ramp(t.x, t.y, floor);
    if (ramp && up < this.rise(ramp, t, x, z)) return true;
    if (this.isTunnel(t.x, t.y, floor)) return up >= 1.2;
    const door = this.doorAt(t.x, t.y, floor);
    if (door && Math.abs(door.ns ? z - (t.y + 0.5) * TILE : x - (t.x + 0.5) * TILE) < 0.25) return up >= 2.1;
    return up >= ROOM && !this.isOpen(t.x, t.y, floor);
  }

  /** The height of the floor you would land on, falling from `y`. */
  ground(x: number, z: number, y: number): number {
    const t = tileOf(x, z);
    let floor = floorAt(y);
    // The last step up is on to the next storey.
    if (this.stairs && floorAt(y + 0.2) > floor && this.standable(t.x, t.y, floor + 1)) floor++;
    while (floor > 0 && this.isOpen(t.x, t.y, floor - 1)) floor--;
    const ramp = this.ramp(t.x, t.y, floor);
    return floor * STOREY + (ramp ? this.rise(ramp, t, x, z) : 0);
  }

  /**
   * Is the straight line between two points blocked, on one floor or through an
   * opening between them? `ah` and `bh` are heights above each point's own `y`.
   */
  hidden(a: Vec, ah: number, b: Vec, bh: number, pillars = true): boolean {
    const ay = (a.y ?? 0) + ah, by = (b.y ?? 0) + bh, fa = floorAt(ay), fb = floorAt(by);
    if (fa === fb) return this.blocked(a.x, a.z, b.x, b.z, pillars, fa);
    // Floor by floor, through each gap between the boards and the ceiling under
    // them. No objects made: light bakes call this in bulk.
    const dx = b.x - a.x, dz = b.z - a.z, up = by > ay ? 1 : -1;
    let x = a.x, z = a.z;
    for (let f = fa; f !== fb; f += up) {
      const low = up > 0 ? f : f - 1;
      const t = Math.max(0, Math.min(1, ((low + 1) * STOREY - ay) / (by - ay))), u = Math.max(0, Math.min(1, (low * STOREY + ROOM - ay) / (by - ay)));
      const tx = a.x + dx * t, tz = a.z + dz * t;
      if (!this.isOpen(Math.floor(tx / TILE), Math.floor(tz / TILE), low)) return true;
      if (!this.isOpen(Math.floor((a.x + dx * u) / TILE), Math.floor((a.z + dz * u) / TILE), low)) return true;
      if (this.blocked(x, z, tx, tz, pillars, f)) return true;
      x = tx; z = tz;
    }
    return this.blocked(x, z, b.x, b.z, pillars, fb);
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
    const layer = this.layers[floor];
    for (let guard = 0; guard < 400; guard++) {
      const c = layer ? layer[ty]?.[tx] ?? '#' : this.at(tx, ty, floor);
      if (c === '#') return true;
      // Most tiles are bare floor. This runs tens of thousands of times when a door swings.
      if (c !== '.' && c !== 'v' && c !== '_' && c !== ',' && c !== ':' && c !== '"' && c !== 'w') {
        if (this.isWall(tx, ty, floor)) return true;
        // The top of a flight is higher than your eyes.
        const ramp = this.ramp(tx, ty, floor);
        if (ramp && ramp.i === ramp.n - 1 && !(tx === ex && ty === ey) && !(tx === Math.floor(ax / TILE) && ty === Math.floor(az / TILE))) return true;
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
          : this.box(x, y, floor) ?? this.steep(x, y, floor, p.y);
        if (b && pushOut(p, r, b)) hit = true;
      }
      for (const q of this.props) if (floorAt(q.y ?? 0) === floor && Math.abs(q.x - p.x) < q.half + 2 && pushOut(p, r, [q.x - q.half, q.z - q.half, q.x + q.half, q.z + q.half])) hit = true;
      if (!hit) return;
    }
  }

  /** You step on to stairs at their foot. From the side, whatever is above your knee is a wall. */
  private steep(x: number, y: number, floor: Floor, at?: number): [number, number, number, number] | null {
    const r = this.ramp(x, y, floor);
    if (!r || at === undefined) return null;
    const k = Math.max(0, ((at - floor * STOREY + 0.45) / STOREY) * r.n - r.i) * TILE, x0 = x * TILE, z0 = y * TILE;
    if (k >= TILE) return null;
    return [r.dx > 0 ? x0 + k : x0, r.dy > 0 ? z0 + k : z0, r.dx < 0 ? x0 + TILE - k : x0 + TILE, r.dy < 0 ? z0 + TILE - k : z0 + TILE];
  }

  zone(x: number, y: number, floor: Floor = 0): Zone { return this.options.zone(x, y, floor); }
  /** Black water, to the shins. */
  isWater(x: number, z: number, y = 0): boolean { const t = tileOf(x, z); return y < 0.3 && this.at(t.x, t.y) === 'w'; }
  /** Leaves to crouch in. */
  isBush(x: number, y: number): boolean { return this.at(x, y) === '"'; }

  /** Is this spot under a moss arrow's patch? Moss does not grow through walls. */
  mossPatch(x: number, z: number, floor: Floor = 0): boolean {
    return this.moss.some((m) => floorAt(m.y ?? 0) === floor && Math.hypot(m.x - x, m.z - z) < CONFIG.bow.mossRadius && !this.blocked(m.x, m.z, x, z, false, floor)
      && this.ground(x, z, floor * STOREY) === floor * STOREY);
  }

  isMoss(x: number, y: number): boolean { return !!this.options.mossy?.(x, y); }

  /** How loud a footfall is here. The floor above is boards, and they creak. */
  stepFactor(x: number, z: number, floor: Floor = 0): number {
    const t = tileOf(x, z);
    if ((!floor && this.isMoss(t.x, t.y)) || this.mossPatch(x, z, floor)) return CONFIG.noise.mossFactor;
    if (this.outside(t.x, t.y, floor)) return floor ? 1 : { ',': CONFIG.noise.grassFactor, '"': CONFIG.noise.leafFactor, ':': CONFIG.noise.gravelFactor }[this.at(t.x, t.y)] ?? 1;
    return floor > this.earth ? CONFIG.noise.boardFactor : 1;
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
