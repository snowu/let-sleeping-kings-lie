import * as THREE from 'three';

export type P3 = [number, number, number];
/** Flat colours for things that are modelled, not papered: stone trim, robes, gold. */
const COLOURS = {
  stone: [206, 194, 172], pale: [232, 220, 190], gold: [232, 180, 70], red: [170, 48, 40], wine: [112, 28, 40], navy: [36, 48, 104],
  ink: [40, 30, 40], steel: [176, 186, 196], wood: [96, 58, 42], skin: [226, 208, 176], cream: [236, 226, 202], lead: [92, 98, 116], dark: [22, 18, 30],
  /** Alpha 250: it glows, as eyes do. */
  eye: [255, 150, 50, 250],
} satisfies Record<string, number[]>;
export type Colour = keyof typeof COLOURS;
const NAMES = Object.keys(COLOURS) as Colour[];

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
    const k = 1 / Math.cos(Math.PI / sides);
    const at = (r: number, y: number, i: number): P3 => { const a = ((i + turn) / sides) * Math.PI * 2; return [x + Math.cos(a) * r * k, y, z + Math.sin(a) * r * k * depth]; };
    for (let j = 1; j < rings.length; j++) {
      const [r0, y0] = rings[j - 1], [r1, y1, paint = 'stone'] = rings[j];
      const mid: P3 = [x, y1 === y0 ? y0 + (r1 < r0 ? -1 : 1) : (y0 + y1) / 2, z];
      for (let i = 0; i < sides; i++) this.face(r1 < 1e-4 ? [at(r0, y0, i), at(r0, y0, i + 1), at(r1, y1, i)] : r0 < 1e-4 ? [at(r1, y1, i), at(r1, y1, i + 1), at(r0, y0, i)] : [at(r0, y0, i), at(r0, y0, i + 1), at(r1, y1, i + 1), at(r1, y1, i)], mid, paint);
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
