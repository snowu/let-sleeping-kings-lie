import { STOREY, TILE, Vec, VaultMap, floorAt, tileOf } from '../sim/map';

/** How a sound reaches you: from which way, how many metres it came, and how much was lost to corners and walls (0 … 1). */
export interface Heard { x: number; y: number; z: number; far: number; muffle: number }

/** As far as anything is followed round corners, in metres. */
const REACH = 46;
/** A shut door costs as much as this many metres. */
const DOOR = 5;
const STEPS = [[1, 0, 2], [-1, 0, 2], [0, 1, 2], [0, -1, 2], [1, 1, 2.83], [1, -1, 2.83], [-1, 1, 2.83], [-1, -1, 2.83]];

/** How loud something is after so many metres, if it is at its full strength `reach` metres away. */
export const fall = (far: number, reach: number): number => (reach / Math.max(reach, far)) ** 1.2;
/** Everything is out of earshot somewhere: this many times as far off as it keeps its full strength. A step is gone at 18 m, a shout at 40. */
const EARSHOT = 8;
/** 1 up close, 0 out of earshot, and no edge you could hear between them. */
export const within = (far: number, reach: number): number => Math.max(0, 1 - (far / (reach * EARSHOT)) ** 2) ** 1.5;
/** What a wall lets through. */
const WALL = 0.16;
/** What is left of a sound that had to come round. */
export const kept = (muffle: number): number => (muffle >= 1 ? WALL : 1 - 0.55 * muffle);

/** How much of a sound gets to you, all told: 0 … 1. */
export const arrives = (h: Heard, reach: number): number => fall(h.far, reach) * within(h.far, reach) * kept(h.muffle);

/**
 * Sound goes round corners. From where you stand it is followed outwards through
 * every opening, so that a guard behind a wall is heard from the doorway, not
 * through the stone. No Web Audio here, so tests can listen too.
 */
export class Hearing {
  private readonly far: Float32Array;
  private readonly from: Int32Array;
  private readonly doors: Uint8Array;
  private key = '';
  private ear: Required<Vec> = { x: 0, y: 0, z: 0 };

  constructor(private readonly map: VaultMap) {
    const n = map.width * map.height * map.floors;
    this.far = new Float32Array(n); this.from = new Int32Array(n); this.doors = new Uint8Array(n);
  }

  /** `at` is your ear. Costs nothing until you change tile or something opens. */
  listen(at: Required<Vec>): void {
    this.ear = at;
    const { map } = this, t = tileOf(at.x, at.z), f = Math.max(0, Math.min(map.floors - 1, floorAt(at.y))), start = map.id(t.x, t.y, f);
    const key = `${start}|${map.doors.map((d) => +(d.t >= 0.5)).join('')}|${map.secrets.map((s) => +s.open).join('')}|${map.crackBroken}`;
    if (key === this.key) return;
    this.key = key;
    this.far.fill(Infinity);
    if (t.x < 0 || t.y < 0 || t.x >= map.width || t.y >= map.height) return;
    this.far[start] = 0; this.from[start] = -1; this.doors[start] = 0;
    // Buckets of half a metre: near enough, and much quicker than a sorted queue.
    const buckets: number[][] = [[start]], area = map.width * map.height;
    for (let b = 0; b < buckets.length; b++) for (const id of buckets[b] ?? []) {
      const d = this.far[id];
      if (Math.floor(d * 2) !== b) continue;
      const floor = Math.floor(id / area), y = Math.floor((id % area) / map.width), x = id % map.width;
      const go = (nx: number, ny: number, nf: number, cost: number) => {
        if (nx < 0 || ny < 0 || nx >= map.width || ny >= map.height || nf < 0 || nf >= map.floors || !this.airy(nx, ny, nf)) return;
        const c = map.at(nx, ny, nf), shut = (c === '+' || c === 'D') && map.doorAt(nx, ny, nf)!.t < 0.5, to = map.id(nx, ny, nf), far = d + cost + (shut ? DOOR : 0);
        if (far >= this.far[to] || far > REACH) return;
        this.far[to] = far; this.from[to] = id; this.doors[to] = this.doors[id] + +shut;
        (buckets[Math.floor(far * 2)] ??= []).push(to);
      };
      for (const [dx, dy, cost] of STEPS) if (!dx || !dy || (this.airy(x + dx, y, floor) && this.airy(x, y + dy, floor))) go(x + dx, y + dy, floor, cost);
      if (map.isOpen(x, y, floor)) go(x, y, floor + 1, STOREY);
      if (floor && map.isOpen(x, y, floor - 1)) go(x, y, floor - 1, STOREY);
    }
  }

  private airy(x: number, y: number, floor: number): boolean {
    return !this.map.isWall(x, y, floor);
  }

  hear(e: Vec): Heard {
    const { map, ear } = this, ey = (e.y ?? 0) + 1, direct = Math.hypot(e.x - ear.x, ey - ear.y, e.z - ear.z);
    const straight = { x: e.x, y: ey, z: e.z, far: direct };
    if (!map.hidden({ x: ear.x, z: ear.z, y: 0 }, ear.y, e, 1, false)) return { ...straight, muffle: 0 };
    const through = { ...straight, muffle: 1 };
    const t = tileOf(e.x, e.z), f = Math.max(0, Math.min(map.floors - 1, floorAt(e.y ?? 0)));
    if (t.x < 0 || t.y < 0 || t.x >= map.width || t.y >= map.height) return through;
    const id = map.id(t.x, t.y, f), whole = this.far[id];
    if (!Number.isFinite(whole)) return through;
    // Back along its way, to the first place on it that you could see.
    const area = map.width * map.height;
    for (let at = id; at >= 0; at = this.from[at]) {
      const p = { x: (at % map.width) * TILE + 1, y: Math.floor(at / area) * STOREY, z: Math.floor((at % area) / map.width) * TILE + 1 };
      const near = Math.hypot(p.x - ear.x, p.y + 1 - ear.y, p.z - ear.z);
      // A corner at your very shoulder says nothing about direction.
      if (this.from[at] >= 0 && map.hidden({ x: ear.x, z: ear.z, y: 0 }, ear.y, p, 1, false)) continue;
      const far = Math.max(direct, whole - this.far[at] + near), muffle = Math.min(0.92, 0.25 + 0.3 * this.doors[id] + Math.max(0, far - direct) * 0.02);
      if (near < 0.7) return { ...straight, far, muffle };
      return fall(far, 2) * kept(muffle) > fall(direct, 2) * WALL ? { x: p.x, y: p.y + 1, z: p.z, far, muffle } : through;
    }
    return through;
  }
}
