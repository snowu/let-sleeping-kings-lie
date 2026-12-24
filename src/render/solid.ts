import * as THREE from 'three';


export type P3 = [number, number, number];
/** Flat colours for things that are modelled, not papered: stone trim, robes, gold. */
const COLOURS = {
  stone: [150, 142, 138], pale: [184, 170, 150], gold: [206, 156, 66], red: [150, 44, 40], wine: [92, 28, 40], navy: [40, 52, 88],
  ink: [30, 27, 38], steel: [150, 162, 176], wood: [84, 54, 42], bark: [58, 48, 50], lead: [84, 90, 108], slate: [62, 66, 88],
  iron: [96, 104, 118],
  /** Alpha 240: darker than any shadow, whatever the light. */
  void: [0, 0, 0, 240],
  leaf: [58, 92, 54], leaf2: [84, 112, 56], leaf3: [40, 70, 56], glow: [255, 214, 140, 250],
  /** Alpha 224: keeps some of its own colour, for what you hold in your hands. */
  leather: [92, 62, 44, 224], hide: [50, 42, 40, 224], cloth: [44, 46, 58, 224], yew: [156, 104, 60, 224], horn: [52, 40, 36, 224], bone: [206, 192, 162, 224], brass: [204, 160, 76, 224],
  aqua: [78, 164, 204, 224], mossy: [104, 150, 62, 224], ember: [150, 58, 30, 224], violet: [150, 92, 190, 224], feather: [166, 48, 42, 224],
  /** What the kings' dead are wound in. */
  linen: [92, 88, 78], linen2: [66, 61, 53], rot: [30, 26, 23],
  /** The robes of those the king dreams. */
  crimson: [142, 26, 24], ochre: [168, 112, 38],
  /** Alpha 250: it glows, as eyes do. */
  eye: [255, 60, 30, 250],
} satisfies Record<string, number[]>;
export type Colour = keyof typeof COLOURS;
const NAMES = Object.keys(COLOURS) as Colour[];
/** What each colour is made of: cloth, metal, wood, stone, leather, mail. */
const MADE: Partial<Record<Colour, number>> = {
  stone: 3, pale: 3, slate: 3, bone: 4, gold: 1, steel: 1, iron: 1, brass: 1, lead: 1, wood: 2, bark: 2.5, yew: 2, horn: 2, leather: 4, hide: 4, ink: 5,
};
export const KINDS = NAMES.map((n) => MADE[n] ?? 0);
/** Fewer sides, as a console could afford. */
const spare = (n: number): number => (n >= 12 ? Math.max(7, Math.round(n * 0.45)) : n >= 8 ? 6 : Math.min(n, 5));
const sparse = (n: number): number => (n >= 5 ? Math.max(4, Math.round(n * 0.45)) : n);

export function paletteTexture(): THREE.DataTexture {
  const data = new Uint8Array(NAMES.flatMap((n) => { const c: number[] = COLOURS[n]; return [c[0], c[1], c[2], c[3] ?? 255]; }));
  const t = new THREE.DataTexture(data, NAMES.length, 1);
  t.needsUpdate = true;
  return t;
}

/** Gathers flat faces into one mesh. Every face is turned to look away from a point inside the thing. */
export class Solid {
  private pos: number[] = [];
  private nrm: number[] = [];
  private uv: number[] = [];
  private lit: number[] = [];
  /**
   * How the next faces take their light. 1: out of doors, blending up through every
   * storey. 2: in a room two storeys high, with a roof on. 0: from its own storey alone.
   */
  tall = 1;

  /** A flat, convex face. `uvs` for a picture; a colour otherwise. */
  face(p: P3[], from: P3, paint: Colour | [number, number][]): void {
    const a = p[0], [ux, uy, uz] = sub(p[1], a), [vx, vy, vz] = sub(p[p.length - 1], a);
    let n: P3 = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const len = Math.hypot(...n);
    if (len < 1e-9) return;
    n = [n[0] / len, n[1] / len, n[2] / len];
    const away = sub(a, from), flip = n[0] * away[0] + n[1] * away[1] + n[2] * away[2] < 0;
    if (flip) n = [-n[0], -n[1], -n[2]];
    const at = typeof paint === 'string' ? [(NAMES.indexOf(paint) + 0.5) / NAMES.length, 0.5] : null;
    for (let i = 1; i < p.length - 1; i++) for (const k of flip ? [0, i + 1, i] : [0, i, i + 1]) {
      this.pos.push(...p[k]);
      this.nrm.push(...n);
      this.lit.push(this.tall);
      this.uv.push(...(at ?? (paint as [number, number][])[k]));
    }
  }

  /** A flat face lit as if it faced `n`: one leaf of a rounded crown. */
  shaped(p: P3[], n: P3, paint: Colour): void {
    const u = (NAMES.indexOf(paint) + 0.5) / NAMES.length;
    for (let i = 1; i < p.length - 1; i++) for (const k of [0, i, i + 1]) { this.pos.push(...p[k]); this.nrm.push(...n); this.uv.push(u, 0.5); this.lit.push(this.tall); }
  }

  /** A cut-out picture: 0 a clump of leaves, 1 a twig, 2 a tuft of grass. `across` and `up` are half its size, and it is lit as if it faced `n`. */
  card(cell: number, c: P3, across: P3, up: P3, n: P3): void {
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      this.pos.push(c[0] + across[0] * a + up[0] * b, c[1] + across[1] * a + up[1] * b, c[2] + across[2] * a + up[2] * b);
      this.nrm.push(...n); this.lit.push(this.tall);
      this.uv.push(2 + cell + (a + 1) / 2 * 0.98 + 0.01, (b + 1) / 2 * 0.98 + 0.01);
    }
  }

  /** Eight corners: the low four in order, then the high four above them. */
  hexa(c: P3[], paint: Colour): void {
    const mid = c.reduce<P3>((m, p) => [m[0] + p[0] / 8, m[1] + p[1] / 8, m[2] + p[2] / 8], [0, 0, 0]);
    for (const f of [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) this.face(f.map((i) => c[i]), mid, paint);
  }

  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, paint: Colour): void {
    this.hexa([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], paint);
  }

  /** Rings of [radius, height, colour of the band below it], stacked up an axis. Radius is to the flat of a side. */
  turned(x: number, z: number, sides: number, rings: [number, number, Colour?][], turn = 0.5, depth = 1): void {
    const round = sides >= 12;
    if (round) sides = spare(sides);
    const k = 1 / Math.cos(Math.PI / sides);
    const at = (r: number, y: number, i: number): P3 => { const a = ((i + turn) / sides) * Math.PI * 2; return [x + Math.cos(a) * r * k, y, z + Math.sin(a) * r * k * depth]; };
    for (let j = 1; j < rings.length; j++) {
      const [r0, y0] = rings[j - 1], [r1, y1, paint = 'stone'] = rings[j];
      const mid: P3 = [x, y1 === y0 ? y0 + (r1 < r0 ? -1 : 1) : (y0 + y1) / 2, z];
      const first = this.pos.length;
      for (let i = 0; i < sides; i++) this.face(r1 < 1e-4 ? [at(r0, y0, i), at(r0, y0, i + 1), at(r1, y1, i)] : r0 < 1e-4 ? [at(r1, y1, i), at(r1, y1, i + 1), at(r0, y0, i)] : [at(r0, y0, i), at(r0, y0, i + 1), at(r1, y1, i + 1), at(r1, y1, i)], mid, paint);
      // Many sides are meant to read as round.
      if (round && Math.abs(y1 - y0) > 0.03) for (let i = first; i < this.pos.length; i += 3) {
        const nx = this.pos[i] - x, nz = (this.pos[i + 2] - z) / depth, l = Math.hypot(nx, nz) || 1, ny = (r0 - r1) / (y1 - y0), m = Math.hypot(1, ny);
        this.nrm[i] = nx / l / m; this.nrm[i + 1] = ny / m; this.nrm[i + 2] = nz / l / m;
      }
    }
  }

  /** A square rib along a line of points. `across` is its level direction, `w` and `h` half its width and depth. */
  rib(line: P3[], across: P3, w: number, h: number, paint: Colour): void {
    // Each joint is cut once, so the pieces meet.
    const cuts = line.map((p, i): P3[] => {
      const d = sub(line[Math.min(i + 1, line.length - 1)], line[Math.max(i - 1, 0)]), l = Math.hypot(...d);
      const up: P3 = [(across[1] * d[2] - across[2] * d[1]) / l, (across[2] * d[0] - across[0] * d[2]) / l, (across[0] * d[1] - across[1] * d[0]) / l];
      return [[-w, -h], [w, -h], [w, h], [-w, h]].map(([a, b]) => [p[0] + across[0] * a + up[0] * b, p[1] + across[1] * a + up[1] * b, p[2] + across[2] * a + up[2] * b]);
    });
    for (let i = 1; i < cuts.length; i++) this.hexa([...cuts[i - 1], ...cuts[i]], paint);
  }

  /** A face with its own normals, for curved things. */
  private smooth(p: P3[], n: P3[], paint: Colour): void {
    const u = (NAMES.indexOf(paint) + 0.5) / NAMES.length;
    for (const k of [0, 1, 2, 0, 2, 3]) { this.pos.push(...p[k]); this.nrm.push(...n[k]); this.uv.push(u, 0.5); this.lit.push(this.tall); }
  }

  /** A surface given point by point, `u` and `v` from 0 to 1. Draw it from both sides. */
  sheet(at: (u: number, v: number) => P3, nu: number, nv: number, paint: Colour | ((u: number, v: number) => Colour)): void {
    nu = sparse(nu); nv = sparse(nv);
    const e = 0.01, normal = (u: number, v: number): P3 => {
      const a = sub(at(u + e, v), at(u - e, v)), b = sub(at(u, Math.min(1, v + e)), at(u, Math.max(0, v - e)));
      const n: P3 = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...n) || 1;
      return [n[0] / l, n[1] / l, n[2] / l];
    };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]): [number, number] => [a / nu, b / nv]);
      this.smooth(c.map(([a, b]) => at(a, b)), c.map(([a, b]) => normal(a, b)), typeof paint === 'string' ? paint : paint((i + 0.5) / nu, (j + 0.5) / nv));
    }
  }

  /** A round limb along a line of points, each with its own thickness. `round`: light it as it swells and narrows, too. */
  tube(line: P3[], radii: number[], paint: Colour, sides = 10, flat = 1, round = false): void {
    sides = spare(sides);
    const rings = line.map((p, i) => {
      const d = sub(line[Math.min(i + 1, line.length - 1)], line[Math.max(i - 1, 0)]), l = Math.hypot(...d) || 1, t: P3 = [d[0] / l, d[1] / l, d[2] / l];
      const ref: P3 = Math.abs(t[1]) > 0.8 ? [0, 0, 1] : [0, 1, 0];
      let a: P3 = [ref[1] * t[2] - ref[2] * t[1], ref[2] * t[0] - ref[0] * t[2], ref[0] * t[1] - ref[1] * t[0]];
      const al = Math.hypot(...a) || 1; a = [a[0] / al, a[1] / al, a[2] / al];
      const b: P3 = [t[1] * a[2] - t[2] * a[1], t[2] * a[0] - t[0] * a[2], t[0] * a[1] - t[1] * a[0]];
      const j = Math.min(i + 1, line.length - 1), g = Math.max(i - 1, 0), swell = round ? Math.max(-6, Math.min(6, (radii[j] - radii[g]) / l)) : 0, m = Math.hypot(1, swell);
      return Array.from({ length: sides + 1 }, (_, k) => {
        const w = (k / sides) * Math.PI * 2, c = Math.cos(w), s = Math.sin(w) * flat, n: P3 = [a[0] * c + b[0] * s, a[1] * c + b[1] * s, a[2] * c + b[2] * s];
        return { p: [p[0] + n[0] * radii[i], p[1] + n[1] * radii[i], p[2] + n[2] * radii[i]] as P3, n: [(n[0] - t[0] * swell) / m, (n[1] - t[1] * swell) / m, (n[2] - t[2] * swell) / m] as P3 };
      });
    });
    for (let i = 1; i < rings.length; i++) for (let k = 0; k < sides; k++) {
      const q = [rings[i - 1][k], rings[i - 1][k + 1], rings[i][k + 1], rings[i][k]];
      this.smooth(q.map((r) => r.p), q.map((r) => r.n), paint);
    }
  }

  /** Moves whatever `make` adds. Lengths may change evenly; normals follow where the axes go. */
  placed(to: (p: P3) => P3, make: () => void): void {
    const first = this.pos.length, zero = to([0, 0, 0]);
    make();
    for (let i = first; i < this.pos.length; i += 3) {
      const p = to([this.pos[i], this.pos[i + 1], this.pos[i + 2]]), n = sub(to([this.nrm[i], this.nrm[i + 1], this.nrm[i + 2]]), zero), l = Math.hypot(...n) || 1;
      for (let k = 0; k < 3; k++) { this.pos[i + k] = p[k]; this.nrm[i + k] = n[k] / l; }
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aTall', new THREE.Float32BufferAttribute(this.lit, 1));
    return g;
  }
}

const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
