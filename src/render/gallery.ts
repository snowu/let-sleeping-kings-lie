import * as THREE from 'three';
import type { Heist } from '../sim/heist';
import { Frame, PICTURE, bedside, plinth } from '../sim/gallery';
import { Face, at } from './chapel';
import type { Paint } from './level-mesh';
import { Colour, P3, Solid } from './solid';

const { wide: W, high: H, middle: Y } = PICTURE;
const face = (f: Frame): Face => ({ o: [f.x, f.z], t: [0, f.nx], n: [f.nx, 0] });
/** A picture stands this far off the wall, in front of the stone trim. */
const OFF = 0.13;

/** Everything in the king's gallery but the pictures: their frames and cloths, the vaults, the rail, and the king. */
export function buildGallery(heist: Heist, paint: Paint): { root: THREE.Object3D; breath: THREE.Object3D; curtain: Curtain } {
  const s = new Solid(), { map } = heist, frames = heist.level.frames!, x0 = 4, x1 = map.width * 2 - 4, mid = map.width;
  s.tall = 2;
  for (const f of frames) {
    surround(s, face(f), f.id ? 'brass' : 'horn');
    if (!f.id) cloth(s, face(f), 'cloth');
    const p = plinth(f);
    s.turned(p.x, p.z, 8, [[0.24, 0], [0.24, 0.12, 'stone'], [0.17, 0.18, 'pale'], [0.15, 0.9, 'stone'], [0.21, 0.98, 'pale'], [0.23, 1.04, 'pale'], [0, 1.04, 'pale']]);
  }
  // Between the pictures: half columns, and an arch over the hall from each pair.
  const columns = map.props.filter((p) => p.kind === 'column');
  for (const z of new Set(columns.map((p) => p.z))) {
    for (const { x } of columns.filter((p) => p.z === z)) s.turned(x, z, 16, [[0.33, 0], [0.33, 0.2, 'stone'], [0.27, 0.3, 'pale'], [0.21, 0.36, 'pale'], [0.19, 3.0, 'stone'], [0.24, 3.08, 'pale'], [0.21, 3.14, 'pale'], [0.31, 3.42, 'pale'], [0.31, 3.5, 'stone'], [0, 3.5, 'stone']]);
    const line = (grow: number): P3[] => Array.from({ length: 21 }, (_, i) => { const a = (i / 20) * Math.PI; return [mid - Math.cos(a) * (mid - x0 - 0.1 + grow), 3.45 + Math.sin(a) ** 0.85 * (2.0 + grow), z]; });
    s.rib(line(0), [0, 0, 1], 0.17, 0.1, 'stone');
    s.rib(line(-0.09), [0, 0, 1], 0.08, 0.06, 'pale');
  }
  // The rail: turned posts, and a rope of brass.
  const rail = map.props.find((p) => p.kind === 'rail')!.z;
  for (let x = x0 + 1; x < x1; x += 2) s.turned(x, rail, 12, [[0.16, 0], [0.16, 0.05, 'brass'], [0.05, 0.12, 'brass'], [0.035, 0.5, 'brass'], [0.055, 0.54, 'brass'], [0.035, 0.58, 'brass'], [0.045, 0.94, 'brass'], [0.075, 1.0, 'brass'], [0.045, 1.07, 'brass'], [0, 1.09, 'brass']]);
  for (let x = x0 - 1; x < x1; x += 2) {
    const sag = Array.from({ length: 9 }, (_, i): P3 => [Math.min(x1, Math.max(x0, x + (i / 8) * 2)), 0.92 - Math.sin((i / 8) * Math.PI) * 0.16, rail]);
    s.tube(sag, sag.map(() => 0.03), 'feather', 8);
  }
  const b = bedside(map), root = new THREE.Group();
  bed(s, b.x, b.z);
  // Candles on tall stands.
  for (const t of heist.light.torches) if (t.flame) {
    s.turned(t.x, t.z, 12, [[0.2, 0], [0.2, 0.04, 'horn'], [0.05, 0.1, 'horn'], [0.03, 0.7, 'horn'], [0.05, 0.74, 'horn'], [0.03, 0.78, 'horn'], [0.03, 1.24, 'horn'], [0.12, 1.3, 'brass'], [0.12, 1.32, 'brass'], [0.035, 1.32, 'brass'], [0.035, 1.53, 'bone'], [0, 1.53, 'bone']]);
  }
  root.add(new THREE.Mesh(s.build(), paint('palette')));
  const breath = new THREE.Mesh(sleeper(), paint('palette'));
  breath.position.set(b.x, 0.86, b.z);
  root.add(breath);
  const veiled = frames.find((f) => f.curtain)!, curtain = new Curtain(veiled, heist, paint);
  root.add(curtain.root);
  return { root, breath, curtain };
}

/** The curtain before the secret picture. It runs back along its rail, and the folds close up as it goes. */
export class Curtain {
  readonly root = new THREE.Group();
  private readonly cloth: THREE.Mesh;
  private readonly edges: THREE.Mesh;
  private drawn: number;
  constructor(private readonly frame: Frame, private readonly heist: Heist, paint: Paint) {
    const s = new Solid(), rail = new Solid(), f = face(frame), half = W / 2 + 0.36, edge = at(f, half, 0, 0);
    s.tall = rail.tall = 2;
    cloth(s, f, 'feather', false);
    const g = s.build().translate(-edge[0], 0, -edge[2]);
    this.cloth = new THREE.Mesh(g, paint('palette'));
    this.cloth.position.set(edge[0], 0, edge[2]);
    pole(rail, f);
    // What shows of the light behind it, once the torch is out.
    this.edges = new THREE.Mesh(new THREE.PlaneGeometry(half * 2 + 1.6, H + 2.4), new THREE.ShaderMaterial({
      uniforms: { uHalf: { value: new THREE.Vector2(half, H / 2 + 0.38) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec2 uHalf; varying vec2 vAt;
        void main() { float d = length(max(abs(vAt) - uHalf, 0.0)); gl_FragColor = vec4(vec3(1.0, 0.8, 0.44) * (1.1 * exp(-d * 11.0) + 0.3 * exp(-d * 3.5)) * smoothstep(0.8, 0.4, d), 1.0); }`,
    }));
    this.edges.position.set(...at(f, 0, Y, 0.1));
    this.edges.rotation.y = (frame.nx * Math.PI) / 2;
    this.root.add(this.cloth, new THREE.Mesh(rail.build(), paint('palette')), this.edges);
    this.drawn = +!!frame.curtain!.open;
    this.update(0);
  }
  update(dt: number): void {
    const { open, torch } = this.frame.curtain!;
    this.drawn = Math.min(1, this.drawn + (open ? dt / 1.6 : 0));
    const k = this.drawn * this.drawn * (3 - 2 * this.drawn);
    this.cloth.scale.z = 1 - 0.86 * k;
    this.edges.visible = !this.heist.light.torches[torch].lit && !open;
  }
}

/** A carved frame, mitred at the corners: the same moulding run round all four sides. */
export function surround(s: Solid, f: Face, paint: Colour): void {
  // How far out from the picture, and how far off the wall.
  const run: [number, number][] = [[-0.03, OFF + 0.01], [0, OFF + 0.05], [0.035, OFF + 0.05], [0.05, OFF + 0.02], [0.1, OFF + 0.03], [0.17, OFF + 0.13], [0.21, OFF + 0.145], [0.25, OFF + 0.12], [0.265, OFF + 0.06], [0.31, OFF + 0.05], [0.33, OFF], [0.33, 0]];
  const corner = (k: number, i: number): P3 => { const [o, d] = run[i], a = k === 0 || k === 3 ? -1 : 1, b = k < 2 ? -1 : 1; return at(f, a * (W / 2 + o), Y + b * (H / 2 + o), d); };
  for (let i = 1; i < run.length; i++) for (let k = 0; k < 4; k++) s.face([corner(k, i - 1), corner((k + 1) % 4, i - 1), corner((k + 1) % 4, i), corner(k, i)], at(f, 0, Y, -3), i === 4 || i === 9 ? 'horn' : paint);
  // Bosses down the sides, and a bigger one at each corner.
  const boss = (a: number, y: number, r: number) => s.tube([at(f, a, y, OFF + 0.08), at(f, a, y, OFF + 0.13), at(f, a, y, OFF + 0.13 + r * 0.45), at(f, a, y, OFF + 0.13 + r * 0.6)], [r, r, r * 0.6, 0.004], paint, 10, 1, true);
  for (const a of [-1, 1]) {
    for (const b of [-1, 1]) boss(a * (W / 2 + 0.19), Y + b * (H / 2 + 0.19), 0.15);
    for (let i = -3; i <= 3; i++) boss(a * (W / 2 + 0.19), Y + i * 0.38, 0.045);
  }
  for (const b of [-1, 1]) for (let i = -2; i <= 2; i++) boss(i * 0.4, Y + b * (H / 2 + 0.19), i ? 0.045 : 0.13);
}

/** Heavy cloth hung over a frame, in folds. */
function cloth(s: Solid, f: Face, paint: Colour, hung = true): void {
  const n = 72, half = W / 2 + 0.36, top = Y + H / 2 + 0.38, deep = (a: number, v: number) => OFF + 0.33 + (0.055 * Math.sin(a * 15 + Math.sin(a * 4) * 1.4) + 0.025 * Math.sin(a * 37 + 1)) * (0.25 + 0.75 * v);
  const foot = (a: number) => Y - H / 2 - 0.4 + 0.05 * Math.sin(a * 5 + 1) + 0.02 * Math.sin(a * 15);
  const point = (i: number, v: number): P3 => { const a = -half + (i / n) * half * 2; return at(f, a, top + (foot(a) - top) * v, deep(a, v)); };
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) s.face([point(i, j / 4), point(i + 1, j / 4), point(i + 1, (j + 1) / 4), point(i, (j + 1) / 4)], at(f, 0, Y, -8), paint);
  for (const k of [-1, 1]) s.face([at(f, k * half, top, 0), at(f, k * half, top, 0.44), at(f, k * half, foot(k * half), 0.47), at(f, k * half, foot(k * half), 0)], at(f, 0, Y, 0), paint);
  if (hung) pole(s, f);
}
function pole(s: Solid, f: Face): void {
  const half = W / 2 + 0.48, y = Y + H / 2 + 0.4;
  s.tube([at(f, -half, y, OFF + 0.33), at(f, half, y, OFF + 0.33)], [0.045, 0.045], 'brass', 10);
}

/** The king's bed: four posts, a canopy, and curtains drawn back. The head is to the north. */
function bed(s: Solid, x: number, z: number): void {
  const w = 1.25, n = z - 1.6, e = z + 1.6;
  s.box(x - w, 0.12, n, x + w, 0.55, e, 'yew');
  s.box(x - w + 0.06, 0.55, n + 0.06, x + w - 0.06, 0.84, e - 0.06, 'bone');
  for (const px of [x - w, x + w]) for (const pz of [n, e]) s.turned(px, pz, 12, [[0.12, 0], [0.12, 0.6, 'yew'], [0.07, 0.68, 'yew'], [0.1, 1.0, 'yew'], [0.06, 1.35, 'yew'], [0.08, 1.4, 'brass'], [0.05, 1.46, 'yew'], [0.05, 3.0, 'yew'], [0.1, 3.08, 'brass'], [0, 3.1, 'brass']]);
  s.box(x - w - 0.14, 3.06, n - 0.14, x + w + 0.14, 3.24, e + 0.14, 'yew');
  s.box(x - w - 0.2, 3.24, n - 0.2, x + w + 0.2, 3.3, e + 0.2, 'brass');
  // The headboard, and a sun with long thin rays: the sign he sleeps under.
  s.box(x - w, 0.55, n - 0.02, x + w, 2.0, n + 0.05, 'yew');
  for (let i = 0; i < 13; i++) { const a = ((i / 12) * 2 - 1) * 1.5, l = 0.62 + (i % 2) * 0.2; s.tube([[x + Math.sin(a) * 0.2, 1.75 + Math.cos(a) * 0.2, n + 0.08], [x + Math.sin(a) * l, 1.75 + Math.cos(a) * l, n + 0.08]], [0.035, 0.004], 'brass', 6); }
  s.tube([[x, 1.75, n + 0.05], [x, 1.75, n + 0.12], [x, 1.75, n + 0.13]], [0.18, 0.15, 0.004], 'brass', 20);
  // A short curtain all round under the canopy, and long ones tied to the posts.
  const drape = (a: P3, b: P3, top: number, foot: number, out: P3, folds: number, tied = false) => {
    const k = folds * 6, P = (i: number, v: number): P3 => { const u = i / k, waist = tied ? 1 - 0.62 * Math.exp(-((v - 0.62) ** 2) * 26) : 1, t = u * waist, d = 0.045 * Math.sin(u * folds * Math.PI * 2) * (0.5 + v * 0.5); return [a[0] + (b[0] - a[0]) * t + out[0] * d, top + (foot - top) * v, a[2] + (b[2] - a[2]) * t + out[2] * d]; };
    const rows = tied ? 12 : 2;
    for (let i = 0; i < k; i++) for (let j = 0; j < rows; j++) { const q = [P(i, j / rows), P(i + 1, j / rows), P(i + 1, (j + 1) / rows), P(i, (j + 1) / rows)]; for (const side of [-5, 5]) s.face(q, [q[0][0] + out[0] * side, q[0][1], q[0][2] + out[2] * side], 'feather'); }
  };
  drape([x - w, 0, e + 0.05], [x + w, 0, e + 0.05], 3.08, 2.72, [0, 0, 1], 14);
  for (const k of [-1, 1]) {
    drape([x + k * (w + 0.05), 0, n], [x + k * (w + 0.05), 0, e], 3.08, 2.72, [k, 0, 0], 16);
    drape([x + k * (w + 0.04), 0, e + 0.07], [x + k * (w - 0.62), 0, e + 0.07], 3.05, 0.2, [0, 0, 1], 5, true);
    drape([x + k * (w + 0.07), 0, n + 0.1], [x + k * (w + 0.07), 0, n + 0.9], 3.05, 0.2, [k, 0, 0], 5, true);
  }
}

/** The king under his covers, about the middle of the bed. It rises and falls. */
function sleeper(): THREE.BufferGeometry {
  const s = new Solid();
  s.tall = 2;
  // The cover, over a long thin body.
  const body = (u: number, v: number): P3 => {
    const x = -1.22 + u * 2.44, z = -0.75 + v * 2.36, along = Math.exp(-((v - 0.16) ** 2) * 9) * 0.1 + 0.15 + Math.exp(-((v - 0.86) ** 2) * 160) * 0.12;
    return [x, Math.max(-0.28 + 0.34 * (1 - Math.abs(u * 2 - 1) ** 14), 0) * 0.35 + along * Math.exp(-((x * (2.6 - v * 0.2)) ** 2)) + 0.012 * Math.sin(x * 19 + v * 9) - (Math.abs(u * 2 - 1) > 0.97 ? 0.35 : 0), z];
  };
  const nu = 40, nv = 36;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) s.face([[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => body(a / nu, b / nv)), [0, -6, 0], j < 3 ? 'bone' : j % 12 === 5 ? 'brass' : 'feather');
  // He sleeps propped high.
  s.placed(([x, y, z]) => [x * 1.12, y * 1.15 + 0.02 + Math.max(0, -z - 0.6) * 0.4, z], () => {
  // The pillow, his head, his beard, and the crown he will not take off.
  for (const [h, z, w] of [[0.0, -1.28, 0.78], [0.13, -1.2, 0.6]]) s.sheet((u, v) => {
    // A pillow is a cushion with four soft corners.
    const a = u * Math.PI * 2, b = (v - 0.5) * Math.PI, c = Math.cos(b), q = (t: number, p: number) => Math.sign(t) * Math.abs(t) ** p;
    return [q(Math.cos(a), 0.5) * q(c, 0.6) * w, h + Math.sin(b) * 0.13 * (1 - 0.35 * Math.exp(-((Math.cos(a) * c * 3) ** 2))), z + q(Math.sin(a), 0.5) * q(c, 0.6) * 0.27];
  }, 32, 12, 'bone');
  s.tube([[0, 0.27, -1.3], [0, 0.31, -1.22], [0, 0.33, -1.1], [0, 0.31, -0.98], [0, 0.27, -0.92]], [0.03, 0.105, 0.125, 0.105, 0.04], 'pale', 18, 1, true);
  // Brow, closed eyes, a long nose, hollow cheeks.
  s.tube([[-0.09, 0.415, -1.15], [-0.045, 0.447, -1.15], [0, 0.445, -1.145], [0.045, 0.447, -1.15], [0.09, 0.415, -1.15]], [0.008, 0.016, 0.012, 0.016, 0.008], 'bone', 8, 1, true);
  for (const k of [-1, 1]) {
    s.tube([[k * 0.075, 0.415, -1.115], [k * 0.045, 0.432, -1.11], [k * 0.02, 0.432, -1.115]], [0.006, 0.016, 0.006], 'horn', 8, 1, true);
    s.tube([[k * 0.03, 0.42, -1.045], [k * 0.07, 0.39, -1.02], [k * 0.095, 0.33, -0.96], [k * 0.09, 0.27, -0.86]], [0.012, 0.022, 0.02, 0.004], 'bone', 8, 1, true);
  }
  s.tube([[0, 0.44, -1.14], [0, 0.475, -1.08], [0, 0.482, -1.055], [0, 0.44, -1.04]], [0.012, 0.019, 0.022, 0.012], 'pale', 10, 1, true);
  // Hair over the pillow, and a long beard down the covers, both in locks.
  for (let i = 0; i < 15; i++) {
    const k = i / 7 - 1, w = Math.sin(i * 5.1) * 0.015;
    s.tube([[k * 0.075, 0.375 - k * k * 0.05, -1.0], [k * 0.11 + w, 0.37 - k * k * 0.08, -0.88], [k * 0.13 - w, 0.3 - k * k * 0.06, -0.7], [k * 0.09 + w * 2, 0.265 - k * k * 0.04, -0.52 + k * k * 0.16]], [0.018, 0.026, 0.022, 0.003], 'bone', 7, 1, true);
    if (Math.abs(k) > 0.4) s.tube([[k * 0.1, 0.36, -1.24], [k * 0.19, 0.3, -1.2 + w * 3], [k * 0.27, 0.2, -1.05 + w * 6], [k * 0.3 + w, 0.15, -0.9 + w * 9]], [0.02, 0.028, 0.022, 0.003], 'bone', 7, 1, true);
  }
  for (let i = 0; i < 9; i++) { const a = ((i / 8) * 2 - 1) * 1.7, l = 0.2 + (i % 2 ? 0 : 0.09); s.tube([[Math.sin(a) * 0.12, 0.33 + Math.cos(a) * 0.12, -1.2], [Math.sin(a) * (0.12 + l * 0.6), 0.33 + Math.cos(a) * (0.12 + l * 0.6), -1.2 - l * 0.5]], [0.016, 0.002], 'brass', 6); }
  });
  // One arm out of the covers, across his chest.
  s.tube([[0.4, 0.2, -0.62], [0.42, 0.29, -0.4], [0.3, 0.36, -0.2], [0.12, 0.37, -0.12]], [0.06, 0.062, 0.05, 0.036], 'bone', 12, 1, true);
  for (let i = 0; i < 4; i++) s.tube([[0.12, 0.375, -0.145 + i * 0.02], [0.05, 0.39, -0.165 + i * 0.03], [-0.02, 0.36, -0.17 + i * 0.034]], [0.014, 0.012, 0.006], 'pale', 7, 1, true);
  return s.build();
}

/** The pictures themselves, each on a flat canvas. */
export function canvases(frames: Frame[], paint: (id: string) => THREE.Material): THREE.Mesh[] {
  return frames.filter((f) => f.id).map((f) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), paint(f.id!));
    m.position.set(f.x + f.nx * OFF, Y, f.z);
    m.rotation.y = (f.nx * Math.PI) / 2;
    return m;
  });
}
