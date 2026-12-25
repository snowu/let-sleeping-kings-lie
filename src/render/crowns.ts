import { Colour, P3, Solid } from './solid';

const around = (a: number, r: number, y: number): P3 => [Math.cos(a) * r, y, Math.sin(a) * r];
const ring = (s: Solid, r: number, y: number, thick: number, paint: Colour, n = 40) => s.tube(Array.from({ length: n + 1 }, (_, i) => around((i / n) * Math.PI * 2, r, y)), Array(n + 1).fill(thick), paint, 8);
const ball = (s: Solid, [x, y, z]: P3, r: number, paint: Colour) => s.tube([-1, -0.7, 0, 0.7, 1].map((k): P3 => [x, y + k * r, z]), [0.02, 0.71, 1, 0.71, 0.02].map((k) => k * r), paint, 10, 1, true);
/** A band that leans out a little towards the top. */
const band = (s: Solid, r: number, y0: number, y1: number, out: number, paint: Colour) => {
  for (const d of [0, -0.02]) s.sheet((u, v) => around(u * Math.PI * 2, r + d + v * out, y0 + (y1 - y0) * v), 40, 2, paint);
};
/** A flat shape standing on the band and curling out: half as wide at each height as `half` says. */
function blade(s: Solid, a: number, r: number, y: number, high: number, half: (v: number) => number, out: (v: number) => number, paint: Colour, thick = 0.014): void {
  const at = (side: number, u: number, v: number): P3 => {
    const w = (u * 2 - 1) * half(v), k = r + out(v) + side * thick * (1 - (u * 2 - 1) ** 2);
    return [Math.cos(a) * k - Math.sin(a) * w, y + high * v, Math.sin(a) * k + Math.cos(a) * w];
  };
  for (const side of [1, -1]) s.sheet((u, v) => at(side, u, v), 6, 14, paint);
}

/** The Old Vault: the king's own, all gold and stones, over a cap of red velvet. */
function jewelled(s: Solid): void {
  const R = 0.31;
  s.sheet((u, v) => around(u * Math.PI * 2, (R - 0.02) * Math.cos(v * Math.PI / 2) ** 0.7, 0.16 + Math.sin(v * Math.PI / 2) * 0.17 + 0.012 * Math.sin(u * Math.PI * 16) * Math.sin(v * Math.PI)), 48, 10, 'feather');
  band(s, R, 0.04, 0.2, 0.02, 'brass');
  ring(s, R + 0.004, 0.045, 0.02, 'brass'); ring(s, R + 0.022, 0.2, 0.02, 'brass');
  for (let i = 0; i < 48; i++) ball(s, around((i / 48) * Math.PI * 2, R + 0.026, 0.072), 0.009, 'bone');
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, tall = i % 2 === 0, h = tall ? 0.36 : 0.19;
    ball(s, around(a, R + 0.022, 0.13), tall ? 0.034 : 0.022, tall ? (['feather', 'aqua', 'violet'] as const)[(i / 2) % 3] : 'bone');
    if (tall) for (let k = 0; k < 10; k++) { const t = (k / 10) * Math.PI * 2, b = a + (Math.cos(t) * 0.044) / R; ball(s, around(b, R + 0.02, 0.13 + Math.sin(t) * 0.044), 0.008, 'brass'); }
    // A lily on the tall ones, a plain point between.
    blade(s, a, R + 0.02, 0.2, h, tall ? (v) => 0.018 + 0.034 * (1 - v) ** 3 + 0.05 * Math.exp(-((v - 0.68) ** 2) * 34) * (v < 0.98 ? 1 : 0) : (v) => 0.045 * (1 - v) + 0.004, (v) => v * v * 0.055, 'brass');
    if (tall) for (const k of [-1, 1]) {
      const b = (t: number) => a + (k * t) / R;
      s.tube([around(b(0.012), R + 0.035, 0.38), around(b(0.06), R + 0.045, 0.43), around(b(0.088), R + 0.055, 0.41), around(b(0.08), R + 0.055, 0.375)], [0.012, 0.014, 0.012, 0.004], 'brass', 7, 1, true);
    }
    ball(s, around(a, R + 0.077, 0.2 + h + 0.012), tall ? 0.026 : 0.017, 'bone');
  }
}

/** The estate: oak, cast in gold, as if someone had only just picked it. */
function oaken(s: Solid): void {
  const R = 0.3;
  for (const k of [0, 1, 2]) {
    const n = 60, line = Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI * 2, t = a * 7 + (k * Math.PI * 2) / 3; return around(a, R + Math.cos(t) * 0.018, 0.1 + Math.sin(t) * 0.022); });
    s.tube(line, line.map(() => 0.014), k ? 'brass' : 'yew', 7);
  }
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + Math.sin(i * 7) * 0.05, row = i % 2, high = row ? 0.25 + 0.03 * Math.sin(i * 5) : 0.35 + 0.05 * Math.cos(i * 3), lean = row ? 0.15 : 0.04;
    // Lobes, as an oak leaf has.
    blade(s, a, R + (row ? 0.014 : 0), 0.09, high, (v) => (0.012 + 0.062 * Math.sin(Math.min(1, v * 1.03) * Math.PI) ** 0.8) * (0.78 + 0.22 * Math.cos(v * Math.PI * 7)) * (v > 0.97 ? 0.4 : 1), (v) => lean * v * v + 0.015 * Math.sin(v * 5 + i), 'brass', 0.01);
    s.tube([around(a, R + (row ? 0.026 : 0.012), 0.09), around(a, R + (row ? 0.026 : 0.012) + lean * 0.25, 0.09 + high * 0.5), around(a, R + (row ? 0.024 : 0.01) + lean * 0.8, 0.09 + high * 0.9)], [0.008, 0.006, 0.002], 'yew', 6);
  }
  for (let i = 0; i < 7; i++) {
    const [x, y, z] = around((i / 7) * Math.PI * 2 + 0.2, R + 0.05, 0.075);
    s.tube([[x, y - 0.045, z], [x, y - 0.035, z], [x, y - 0.005, z], [x, y + 0.012, z]], [0.003, 0.014, 0.021, 0.019], 'bone', 10, 1, true);
    s.tube([[x, y + 0.006, z], [x, y + 0.02, z], [x, y + 0.036, z]], [0.025, 0.024, 0.004], 'yew', 10, 1, true);
  }
}

/** The tower: iron and silver, pointed like a church, with a little bell that no longer rings. */
function belled(s: Solid): void {
  const R = 0.3, n = 8;
  band(s, R, 0.04, 0.15, 0, 'cloth');
  for (const y of [0.04, 0.15]) ring(s, R + 0.004, y, 0.016, 'bone');
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, step = (Math.PI * 2) / n, tall = i % 2 ? 0.27 : 0.4;
    ball(s, around(a + step / 2, R + 0.006, 0.095), 0.022, 'violet');
    // A pinnacle, with its crockets.
    const [x, , z] = around(a, R + 0.006, 0);
    s.turned(x, z, 4, [[0.026, 0.13], [0.026, 0.27, 'cloth'], [0.036, 0.275, 'bone'], [0.036, 0.29, 'bone'], [0.024, 0.292, 'bone'], [0.0001, 0.29 + tall, 'cloth']], a / step);
    for (let k = 1; k < 5; k++) for (const side of [-1, 1]) { const v = k / 5.4, w = 0.026 * (1 - v) + 0.004; ball(s, [x - Math.sin(a) * side * w, 0.29 + tall * v, z + Math.cos(a) * side * w], 0.0085, 'bone'); }
    ball(s, [x, 0.295 + tall, z], 0.016, 'brass');
    // A pointed arch to the next one.
    for (const [grow, thick, paint] of [[0, 0.013, 'bone'], [-0.022, 0.007, 'cloth']] as const) {
      const arch = Array.from({ length: 13 }, (_, k) => { const u = k / 12, c = Math.abs(u * 2 - 1); return around(a + step * (0.1 + 0.8 * (0.5 + (u - 0.5) * (1 + grow * 8))), R + 0.004, 0.15 + (0.16 + grow) * Math.sqrt(Math.max(0, 1 - c ** 1.6))); });
      s.tube(arch, arch.map(() => thick), paint, 6);
    }
  }
  // Two hoops over the head, and the bell where they cross.
  for (const a of [Math.PI / 8, (Math.PI * 5) / 8]) {
    const hoop = Array.from({ length: 21 }, (_, k): P3 => { const t = (k / 20) * Math.PI, r = Math.cos(t) * R; return [Math.cos(a) * r, 0.15 + Math.sin(t) ** 0.8 * 0.33, Math.sin(a) * r]; });
    s.tube(hoop, hoop.map(() => 0.013), 'cloth', 8);
  }
  s.turned(0, 0, 20, [[0.062, 0.27], [0.066, 0.285, 'brass'], [0.05, 0.31, 'brass'], [0.038, 0.36, 'brass'], [0.034, 0.4, 'brass'], [0.018, 0.425, 'brass'], [0.012, 0.47, 'brass'], [0, 0.47, 'brass']]);
  ball(s, [0, 0.265, 0], 0.017, 'horn');
}

/** Noon: what he made himself when he was a boy, out of the orchard. */
function plaited(s: Solid): void {
  const R = 0.29;
  for (const k of [0, 1, 2]) { const n = 60, line = Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI * 2, t = a * 9 + (k * Math.PI * 2) / 3; return around(a, R + Math.cos(t) * 0.02, 0.09 + Math.sin(t) * 0.022); }); s.tube(line, line.map(() => 0.012), k ? 'mossy' : 'yew', 6); }
  for (let i = 0; i < 17; i++) {
    const a = (i / 17) * Math.PI * 2, big = i % 2 ? 0.062 : 0.085, c = around(a, R + 0.02, 0.13 + (i % 2 ? -0.02 : 0.045) + 0.012 * Math.sin(i * 4)), out: P3 = [Math.cos(a) * 0.8, 0.6, Math.sin(a) * 0.8], side: P3 = [-Math.sin(a), 0, Math.cos(a)], up: P3 = [-Math.cos(a) * 0.6, 0.8, -Math.sin(a) * 0.6];
    const p = (t: number, r: number, d: number): P3 => [0, 1, 2].map((q) => c[q] + (side[q] * Math.cos(t) + up[q] * Math.sin(t)) * r + out[q] * d) as P3;
    for (let k = 0; k < 6; k++) { const t = (k / 6) * Math.PI * 2 + i; s.tube([p(t, 0.012, 0.01), p(t, big * 0.55, 0.016), p(t, big, 0.032)], [0.008, big * 0.3, 0.006], 'bone', 6, 1, true); }
    ball(s, p(0, 0, 0.02), 0.018, 'brass');
    blade(s, a + 0.18, R + 0.01, 0.08, 0.13 + 0.05 * Math.sin(i * 3), (v) => 0.028 * Math.sin(Math.min(1, v * 1.02) * Math.PI), (v) => 0.07 * v * v, 'mossy', 0.004);
  }
}

/** The First King: gold leaf beaten thin, made in a night, for a burial. */
function buried(s: Solid): void {
  const R = 0.3;
  band(s, R, 0.05, 0.12, 0.004, 'brass');
  ring(s, R + 0.004, 0.05, 0.007, 'brass'); ring(s, R + 0.008, 0.12, 0.007, 'brass');
  // Laurel, all leaning one way. A few leaves are gone.
  for (let i = 0; i < 26; i++) {
    if (i === 7 || i === 15 || i === 16) continue;
    const a = (i / 26) * Math.PI * 2, high = 0.17 + 0.05 * Math.sin(i * 4.1), lean = 0.32 + 0.1 * Math.sin(i * 2.7);
    for (const side of [0.006, -0.006]) s.sheet((u, v) => {
      const w = (u * 2 - 1) * 0.034 * Math.sin(Math.min(1, v * 1.02) * Math.PI) ** 0.8, k = R + 0.006 + side + 0.05 * v * v - 0.012 * (1 - (u * 2 - 1) ** 2), t = a + (v * lean * high + w) / R;
      return [Math.cos(t) * k, 0.1 + high * v - w * 0.3, Math.sin(t) * k];
    }, 4, 9, 'brass');
    if (i % 4 === 1) ball(s, around(a + 0.09, R + 0.02, 0.15), 0.012, 'bone');
  }
  // One dark stone, over the brow.
  ball(s, [0, 0.09, R + 0.012], 0.026, 'violet');
}

/** The crown each heist is about. */
export const CROWNS: Record<string, (s: Solid) => void> = { 'crown-vault-01': jewelled, 'crown-estate': oaken, 'crown-tower': belled, 'crown-crypt': buried, 'crown-noon': plaited };

/** What a crown lies on in the gallery. */
export function cushion(s: Solid, paint: Colour): void {
  const q = (t: number, p: number) => Math.sign(t) * Math.abs(t) ** p;
  s.sheet((u, v) => {
    const a = u * Math.PI * 2, b = (v - 0.5) * Math.PI, c = Math.cos(b);
    return [q(Math.cos(a), 0.45) * q(c, 0.6) * 0.42, 0.1 + Math.sin(b) * 0.1 * (1 - 0.3 * Math.exp(-((Math.cos(a) * c * 3) ** 2))), q(Math.sin(a), 0.45) * q(c, 0.6) * 0.42];
  }, 40, 14, paint);
  for (const x of [-1, 1]) for (const z of [-1, 1]) s.tube([[x * 0.35, 0.1, z * 0.35], [x * 0.41, 0.09, z * 0.41], [x * 0.45, 0.05, z * 0.45], [x * 0.47, -0.05, z * 0.47]], [0.012, 0.032, 0.022, 0.03], 'brass', 8, 1, true);
}
