import { ROOM, STOREY, TILE, Vec, VaultMap, floorAt } from './map';

/**
 * How a sound reaches you: which way it comes from, how many metres it came, and how muffled it is by what lay between.
 * 0 is a clear line. Each tenth takes off about 2 dB, and the high notes first.
 */
export interface Heard { x: number; y: number; z: number; far: number; muffle: number }

/** As far as anything is followed round corners, in metres. */
const REACH = 44;
/** What stands in the way, in muffle. A little of a wall is only a little in the way, so nothing changes at a stroke. */
const M = {
  /** Two metres of stone: 0.78. More of it: always more. */
  stone: (m: number) => 0.7 * (1 - Math.exp(-m / 0.7)) + 0.06 * m,
  /** Sound bends round a pillar, and loses its edge. */
  pillar: (m: number) => 0.14 * (1 - Math.exp(-m / 0.5)),
  /** A shut door; one ajar is less. */
  door: 0.35,
  /** The floor between two storeys. You hear feet on the boards above you. */
  boards: 0.32, vaulting: 0.75,
  /** For each metre. Hedges swallow, grass softens. */
  leaves: 0.05, grass: 0.007,
  /** Coming round: by how many metres longer that is than the straight line. That is what counts in air, too. */
  round: (m: number) => 0.3 * (1 - Math.exp(-m / 1.5)) + 0.02 * Math.min(m, 15),
};
/** To look for a wall this often along a line, in metres. */
const STRIDE = 0.25;
/** What a tile is to a sound. */
const STONE = 0, AIR = 1, DOOR = 2, PILLAR = 3, LEAVES = 4, GRASS = 5;
/** How far off a shut door makes a way round seem. Only for choosing between ways. */
const DETOUR = 5;

/** How loud something is after so many metres, if it is at its full strength `reach` metres away. */
export const fall = (far: number, reach: number): number => (reach / Math.max(reach, far)) ** 1.2;
/** Everything is out of earshot somewhere: this many times as far off as it keeps its full strength. A step is gone at 18 m, a shout at 40. */
const EARSHOT = 8;
/** 1 up close, 0 out of earshot, and no edge you could hear between them. */
export const within = (far: number, reach: number): number => Math.max(0, 1 - (far / (reach * EARSHOT)) ** 2) ** 1.5;
/** What is left of a muffled sound. */
export const kept = (muffle: number): number => 10 ** (-1.1 * muffle);

/** How much of a sound gets to you, all told: 0 … 1. */
export const arrives = (h: Heard, reach: number): number => fall(h.far, reach) * within(h.far, reach) * kept(h.muffle);

/**
 * How far off a sound seems, in metres. A noise that carries 7 m is heard wherever it seems nearer than that.
 * What stands between makes it seem farther by just as much as it makes it quieter to you.
 */
export const seems = (h: Heard): number => h.far * kept(h.muffle) ** (-1 / 1.2);

type P3 = Required<Vec>;
const away = (a: P3, b: P3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const between = (a: P3, b: P3, t: number): P3 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });

/**
 * Sound has two ways to you. One is straight, through whatever is there: stone, boards, a door, a hedge.
 * The other goes round, through every opening, and is heard from the last corner before you.
 * The stronger one sets how loud it is, and both have a say in where it seems to come from.
 * Your ears, the guards' and the dead's all work this way.
 */
export class Hearing {
  private readonly far: Float32Array;
  private readonly from: Int32Array;
  private readonly kind: Uint8Array;
  private readonly area: number;
  private readonly queue: number[][] = Array.from({ length: REACH * 2 + 1 }, () => []);
  private key = '';
  private shape = '';
  private ear: P3 = { x: 0, y: 0, z: 0 };

  constructor(private readonly map: VaultMap) {
    this.area = map.width * map.height;
    const n = this.area * map.floors;
    this.far = new Float32Array(n); this.from = new Int32Array(n); this.kind = new Uint8Array(n);
  }

  /** `at` is your ear. Costs little until you change tile or something opens. */
  listen(at: P3): void {
    const { map, far, from, kind, area, queue } = this, w = map.width;
    const shape = `${map.secrets.map((s) => +s.open).join('')}|${map.crackBroken}`;
    if (shape !== this.shape) { this.shape = shape; this.survey(); }
    at = this.ear = this.clearOf(at);
    const x0 = Math.floor(at.x / TILE), y0 = Math.floor(at.z / TILE), f0 = this.storey(at.y);
    const key = `${f0} ${x0} ${y0}|${map.doors.map((d) => +(d.t >= 0.5)).join('')}|${shape}`;
    if (key === this.key) return;
    this.key = key;
    far.fill(Infinity);
    if (x0 < 0 || y0 < 0 || x0 >= w || y0 >= map.height) return;
    const start = map.id(x0, y0, f0), shut = new Set(map.doors.filter((d) => d.t < 0.5).map((d) => map.id(d.x, d.y, d.floor)));
    far[start] = 0; from[start] = -1;
    // Buckets of half a metre: near enough, and much quicker than a sorted queue.
    queue[0].push(start);
    const go = (id: number, to: number, cost: number) => {
      if (kind[to] === STONE) return;
      const d = far[id] + cost + (kind[to] === DOOR && shut.has(to) ? DETOUR : 0);
      if (d >= far[to] || d >= REACH) return;
      far[to] = d; from[to] = id;
      queue[Math.floor(d * 2)].push(to);
    };
    for (let b = 0; b < queue.length; b++) {
      const q = queue[b];
      for (let i = 0; i < q.length; i++) {
        const id = q[i];
        if (Math.floor(far[id] * 2) !== b) continue;
        const x = id % w, y = Math.floor((id % area) / w), f = Math.floor(id / area);
        const l = x > 0, r = x < w - 1, u = y > 0, d = y < map.height - 1;
        if (l) go(id, id - 1, 2);
        if (r) go(id, id + 1, 2);
        if (u) go(id, id - w, 2);
        if (d) go(id, id + w, 2);
        // Never through the crack between two corners.
        const L = l && kind[id - 1] !== STONE, R = r && kind[id + 1] !== STONE, U = u && kind[id - w] !== STONE, D = d && kind[id + w] !== STONE;
        if (L && U) go(id, id - 1 - w, 2.83);
        if (R && U) go(id, id + 1 - w, 2.83);
        if (L && D) go(id, id - 1 + w, 2.83);
        if (R && D) go(id, id + 1 + w, 2.83);
        if (f + 1 < map.floors && map.isOpen(x, y, f)) go(id, id + area, STOREY);
        if (f && map.isOpen(x, y, f - 1)) go(id, id - area, STOREY);
      }
      q.length = 0;
    }
  }

  /** Reads the drawing once, and again when a wall opens. */
  private survey(): void {
    const { map } = this;
    for (let f = 0; f < map.floors; f++) for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
      const c = map.at(x, y, f);
      this.kind[map.id(x, y, f)] = map.isWall(x, y, f) ? STONE : c === '+' || c === 'D' ? DOOR : c === 'P' ? PILLAR : c === '"' ? LEAVES : c === ',' ? GRASS : AIR;
    }
  }
  /** A hook bites into stone, but its noise comes from the face of it. */
  private clearOf(p: P3): P3 {
    const { map } = this, f = this.storey(p.y);
    const stone = (x: number, z: number) => { const tx = Math.floor(x / TILE), ty = Math.floor(z / TILE); return tx < 0 || ty < 0 || tx >= map.width || ty >= map.height || this.kind[map.id(tx, ty, f)] === STONE; };
    if (!stone(p.x, p.z)) return p;
    for (const d of [0.1, 0.3, 0.6]) for (const [x, z] of [[d, 0], [-d, 0], [0, d], [0, -d]]) if (!stone(p.x + x, p.z + z)) return { x: p.x + x, y: p.y, z: p.z + z };
    return p;
  }
  private storey(y: number): number { return Math.max(0, Math.min(this.map.floors - 1, floorAt(y))); }

  /** What the straight line between two points goes through, in muffle. */
  private through(a: P3, b: P3): number {
    const { map, kind } = this, long = away(a, b), n = Math.max(1, Math.ceil(long / STRIDE)), step = long / n, w = map.width;
    let stone = 0, pillar = 0, soft = 0, floors = 0, doors = 0, was = this.storey(a.y), lastDoor = -1;
    for (let i = 0; i <= n; i++) {
      const t = i / n, px = a.x + (b.x - a.x) * t, py = a.y + (b.y - a.y) * t, pz = a.z + (b.z - a.z) * t;
      const x = Math.floor(px / TILE), y = Math.floor(pz / TILE), f = this.storey(py);
      if (x < 0 || y < 0 || x >= w || y >= map.height) { stone += step; continue; }
      if (f !== was) { const top = Math.max(f, was); if (!map.isOpen(x, y, top - 1)) floors += top > map.earth ? M.boards : M.vaulting; was = f; }
      const id = (f * map.height + y) * w + x, k = kind[id], part = i && i < n ? step : step / 2;
      if (k === AIR) continue;
      if (k === STONE) stone += part;
      else if (k === PILLAR) { if (Math.abs(px / TILE - x - 0.5) < 0.42 && Math.abs(pz / TILE - y - 0.5) < 0.42) pillar += part; }
      else if (k === LEAVES) { if (py - f * STOREY < 1.9) soft += part * M.leaves; }
      else if (k === GRASS) soft += part * M.grass;
      // The leaf stands across the middle of its tile.
      else if (id !== lastDoor) { const d = map.doorAt(x, y, f)!, mid = d.ns ? (y + 0.5) * TILE : (x + 0.5) * TILE, p = d.ns ? a.z : a.x, q = d.ns ? b.z : b.x; if (p < mid !== q < mid) doors += M.door * (1 - d.t); lastDoor = id; }
    }
    return (stone ? M.stone(stone) : 0) + (pillar ? M.pillar(pillar) : 0) + Math.min(0.5, soft) + floors + doors;
  }

  /** Is there air all the way? Doors, pillars and leaves do not count. */
  private clear(a: P3, b: P3): boolean {
    const { map, kind } = this, n = Math.max(1, Math.ceil(away(a, b) / STRIDE)), w = map.width;
    let was = this.storey(a.y);
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = Math.floor((a.x + (b.x - a.x) * t) / TILE), y = Math.floor((a.z + (b.z - a.z) * t) / TILE), f = this.storey(a.y + (b.y - a.y) * t);
      if (x < 0 || y < 0 || x >= w || y >= map.height) return false;
      if (f !== was) { if (!map.isOpen(x, y, Math.max(f, was) - 1)) return false; was = f; }
      if (kind[(f * map.height + y) * w + x] === STONE) return false;
    }
    return true;
  }

  /** The way round, drawn tight like a string: every corner it touches, from you to the sound. */
  private round(e: P3): P3[] | null {
    const { map, from, area, ear } = this, x = Math.floor(e.x / TILE), y = Math.floor(e.z / TILE);
    if (x < 0 || y < 0 || x >= map.width || y >= map.height) return null;
    const id = map.id(x, y, this.storey(e.y));
    if (!Number.isFinite(this.far[id])) return null;
    const way: P3[] = [e];
    for (let at = from[id]; at >= 0; at = from[at]) way.push({ x: (at % map.width) * TILE + 1, y: Math.floor(at / area) * STOREY + Math.min(1.4, ROOM / 2), z: Math.floor((at % area) / map.width) * TILE + 1 });
    const string: P3[] = [ear];
    let here = ear, left = way.length - 1;
    while (left > 0) {
      // As far along as you can see from here.
      let i = 0;
      while (i < left && !this.clear(here, way[i])) i++;
      if (!i) break;
      let lo = 0, hi = 1;
      for (let k = 0; k < 4; k++) { const mid = (lo + hi) / 2; if (this.clear(here, between(way[i], way[i - 1], mid))) lo = mid; else hi = mid; }
      here = between(way[i], way[i - 1], lo);
      string.push(here);
      left = i - 1;
    }
    string.push(e);
    // Those corners lie on the middles of tiles. Pull each one in until it touches the stone.
    for (let pass = 0; pass < 3; pass++) for (let i = string.length - 2; i > 0; i--) {
      const a = string[i - 1], b = string[i + 1], p = string[i], ab = away(a, b) || 1;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y) + (p.z - a.z) * (b.z - a.z)) / ab ** 2)), flat = between(a, b, t);
      const fits = (q: P3) => this.clear(a, q) && this.clear(q, b);
      if (fits(flat)) { string[i] = flat; continue; }
      let lo = 0, hi = 1;
      for (let k = 0; k < 4; k++) { const mid = (lo + hi) / 2; if (fits(between(p, flat, mid))) lo = mid; else hi = mid; }
      string[i] = between(p, flat, lo);
    }
    return string;
  }

  hear(at: Vec): Heard {
    const { ear } = this, y = at.y ?? 0;
    // From about the middle of whatever makes it, but never through the ceiling it hangs from.
    const e = this.clearOf({ x: at.x, y: Math.min(y + 1, Math.max(y, this.storey(y) * STOREY + ROOM)), z: at.z }), direct = away(ear, e), wall = this.through(ear, e);
    if (direct > REACH || this.clear(ear, e)) return { ...e, far: direct, muffle: wall };
    const way = this.round(e);
    if (!way) return { ...e, far: direct, muffle: wall };
    let far = 0, muffle = 0;
    for (let i = 1; i < way.length; i++) { far += away(way[i - 1], way[i]); muffle += this.through(way[i - 1], way[i]); }
    muffle += M.round(Math.max(0, far - direct));
    // From the last corner before you. With your shoulder against it, from a little way past it.
    let toward = way[1], first = away(ear, toward);
    if (first < 1.5) { const next = way[2] ?? toward, on = away(toward, next); toward = on ? between(toward, next, Math.min(1, (1.5 - first) / on)) : toward; first = Math.max(0.3, away(ear, toward)); }
    const a = fall(far, 3) * kept(muffle), b = fall(direct, 3) * kept(wall), share = a ** 4 / (a ** 4 + b ** 4);
    const d = Math.max(0.3, direct), dir = { x: 0, y: 0, z: 0 };
    for (const k of ['x', 'y', 'z'] as const) dir[k] = ((toward[k] - ear[k]) / first) * share + ((e[k] - ear[k]) / d) * (1 - share);
    const len = Math.hypot(dir.x, dir.y, dir.z) || 1, near = first * share + d * (1 - share), whole = far * share + direct * (1 - share);
    // As loud as the stronger of the two.
    const m = Math.max(0, -Math.log10(Math.min(1, Math.max(a, b) / fall(whole, 3))) / 1.1);
    return { x: ear.x + (dir.x / len) * near, y: ear.y + (dir.y / len) * near, z: ear.z + (dir.z / len) * near, far: whole, muffle: m };
  }
}
