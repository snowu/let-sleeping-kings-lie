export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Moves `v` towards `to` by at most `by`. */
export const approach = (v: number, to: number, by: number): number =>
  v < to ? Math.min(to, v + by) : Math.max(to, v - by);

/** An angle wrapped to (-PI, PI]. */
export function wrap(a: number): number {
  a %= Math.PI * 2;
  if (a > Math.PI) a -= Math.PI * 2;
  if (a <= -Math.PI) a += Math.PI * 2;
  return a;
}

/** Yaw 0 looks along -z, as a three.js camera does; positive turns left. */
export const forwardX = (yaw: number): number => -Math.sin(yaw);
export const forwardZ = (yaw: number): number => -Math.cos(yaw);
export const yawTo = (dx: number, dz: number): number => Math.atan2(-dx, -dz);

/** Small seeded generator, so a heist replays exactly. */
export class Rng {
  constructor(private a: number) {}
  next(): number {
    this.a = (this.a + 0x6d2b79f5) >>> 0;
    let t = this.a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
}
