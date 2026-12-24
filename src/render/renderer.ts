import * as THREE from 'three';
import { CONFIG } from '../sim/config';
import type { ArrowKind } from '../sim/arrows';
import type { Heist } from '../sim/heist';
import { centre, floorAt } from '../sim/map';
import { approach, clamp, forwardX, forwardZ, lerp } from '../sim/math';
import type { Art } from './art';
import { isLandmark } from './landmarks';
import { LevelMesh } from './level-mesh';
import { bush, model, skyline, tree } from './models';
import { ui } from '../ui';
import { Warden } from './warden';
import { createShared } from './light';
import { Finish, Stylist } from './style';

const ARROW_ART: Record<ArrowKind, string> = { water: 'proj_arrow_frost', moss: 'proj_arrow_moss', noise: 'proj_arrow_holy', fire: 'proj_arrow_fire', sleep: 'proj_arrow_shadow' };

/** A model, or a flame, which turns to face you. */
interface Thing { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; flat: boolean }

/** Draws a heist. It reads the sim and never changes it. */
export class Renderer {
  readonly gl: THREE.WebGLRenderer;
  readonly shared = createShared();
  private readonly camera = new THREE.PerspectiveCamera(64, 1, 0.05, 190);
  private readonly handCamera = new THREE.OrthographicCamera(-1, 1, 1, 0, -1, 1);
  private readonly hands = new THREE.Scene();
  private readonly quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  private scene = new THREE.Scene();
  private heist!: Heist;
  private level!: LevelMesh;
  private lit: { data: Uint8Array; texture: THREE.DataTexture } | null = null;
  private sky: THREE.Object3D | null = null;
  private lightVersion = -1;
  private lanterns: { warden: Warden; thing: Thing }[] = [];
  private flames: { torch: number; thing: Thing }[] = [];
  private still: { thing: Thing; shown: () => boolean }[] = [];
  private arrows: Thing[] = [];
  private readonly fire: Thing;
  private readonly bow: Thing;
  private readonly nocked: Thing;
  private readonly string: THREE.Line;
  private readonly bowArm = new THREE.Group();
  private readonly heldTorch: Thing;
  private readonly heldFlame: Thing;
  /** Leaves at the edges of your view while you hide in them. */
  private readonly cover: Thing[];
  private readonly rope = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(6, 3)), new THREE.LineBasicMaterial());
  private torchUp = 0;
  private flash = 0;
  private readonly stylist: Stylist;
  private finish!: Finish;
  private wardens: Warden[] = [];
  private knives: Thing[] = [];
  /** Where you are in a step, how hard you are stepping, and how far a landing has pushed your knees. */
  private stepAt = 0; private stepping = 0; private sink = 0; private wasFalling = 0; private walkedTo = 0;
  private readonly at = new THREE.Vector3();
  private brush: { mesh: THREE.Mesh; x: number; y: number }[] = [];
  /** How much sky is over you: it eases as you go in and out. */
  private open = 0;

  constructor(canvas: HTMLCanvasElement, art: Art) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.gl.setPixelRatio(1);
    this.gl.autoClear = false;
    this.camera.rotation.order = 'YXZ';
    this.stylist = new Stylist(this.shared, (name) => art.get(name));
    this.heldTorch = this.thing('vm_torch', 0.8);
    this.heldFlame = this.flame();
    this.fire = this.flame();
    this.bow = this.thing('vm_bow', 0);
    this.nocked = this.thing('proj_arrow_fire', 0);
    this.string = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(9, 3)), new THREE.LineBasicMaterial());
    this.string.frustumCulled = false;
    this.bowArm.add(this.bow.mesh, this.string, this.nocked.mesh);
    this.cover = [0, 1, 2, 3].map(() => this.thing('bush', 0));
    this.hands.add(...this.cover.map((c) => c.mesh), this.bowArm, this.heldFlame.mesh, this.heldTorch.mesh);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  /** The most lines to draw. It comes down until the picture runs smoothly, and never creeps back up by itself. */
  private lines = ui.touch ? 720 : 1080;
  private slow = { time: 0, frames: 0, before: 0, settled: false };

  /** Every second and a half of play: if frames take too long, draw fewer pixels. If that does not help, pixels were not the trouble. */
  pace(dt: number): void {
    const s = this.slow;
    if (s.settled) return;
    s.time += dt;
    s.frames++;
    if (s.time < 1.5) return;
    const mean = s.time / s.frames, least = ui.touch ? 432 : 720;
    s.time = s.frames = 0;
    if (s.before && mean > s.before * 0.92) { this.lines = Math.round(this.lines / 0.8); s.settled = true; }
    else if (mean > 1 / 48 && this.lines * 0.8 >= least) { s.before = mean; this.lines = Math.round(this.lines * 0.8); }
    else { s.before = 0; return; }
    this.resize();
  }

  private resize(): void {
    this.finish?.dispose();
    // Full resolution, up to what a laptop can keep up with.
    const dpr = window.devicePixelRatio || 1, k = Math.min(dpr, this.lines / Math.min(window.innerWidth, window.innerHeight)), w = Math.ceil(window.innerWidth * k), h = Math.ceil(window.innerHeight * k);
    this.gl.setSize(w, h, false);
    this.finish = new Finish(this.shared, this.stylist, w, h);
    this.frame(w / h);
  }

  private frame(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.handCamera.left = -aspect / 2;
    this.handCamera.right = aspect / 2;
    this.handCamera.updateProjectionMatrix();
  }

  /** `fixed` is a set light value instead of the one where it stands: for what you hold. */
  private thing(name: string, fixed?: number): Thing {
    const mat = this.stylist.model(fixed);
    return { mesh: new THREE.Mesh(name === 'bush' ? bush(0) : model(name), mat), mat, flat: false };
  }

  private flame(): Thing {
    const mat = this.stylist.flame(this.flames.length * 1.7);
    return { mesh: new THREE.Mesh(this.quad, mat), mat, flat: true };
  }

  /** Points the renderer at a new attempt. */
  show(heist: Heist): void {
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh && o.userData.own) (o.material as THREE.Material).dispose(); });
    for (const w of this.wardens) w.dispose();
    this.level?.dispose();
    for (const s of [...this.lanterns, ...this.flames, ...this.still].map((s) => s.thing).concat(this.arrows)) s.mat.dispose();
    this.heist = heist;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(heist.map.sky ? 0x070b18 : 0);
    this.level = new LevelMesh(heist, (tex) => this.stylist.surface(tex));
    this.scene.add(this.level.root);

    const light = heist.light;
    this.lit?.texture.dispose();
    const data = new Uint8Array(light.total.length * 2);
    const texture = new THREE.DataTexture(data, light.cols, light.rows * heist.map.floors, THREE.RGFormat, THREE.UnsignedByteType);
    texture.magFilter = texture.minFilter = THREE.LinearFilter;
    texture.unpackAlignment = 1;
    this.lit = { data, texture };
    light.dirty = { r0: 0, r1: light.rows };
    this.shared.uLight.value = texture;
    this.shared.uFloors.value = heist.map.floors;
    this.shared.uGrid.value.set(light.cols * CONFIG.light.cell, light.rows * CONFIG.light.cell);
    this.lightVersion = -1;
    this.sky = heist.map.sky ? this.night(heist.light.moonFrom) : null;
    if (this.sky) this.scene.add(this.sky);

    const put = (s: Thing, x: number, y: number, z: number, size: number): Thing => {
      s.mesh.position.set(x, y, z);
      s.mesh.scale.setScalar(size);
      this.scene.add(s.mesh);
      return s;
    };
    const add = (name: string, x: number, y: number, z: number, size: number) => put(this.thing(name), x, y, z, size);
    this.still = [];
    const always = () => true;
    this.flames = [];
    light.torches.forEach((t, torch) => {
      if (!t.hearth) this.still.push({ thing: add('sconce', t.x - t.nx * 0.03, t.y + 1.0, t.z - t.nz * 0.03, 0.55), shown: always });
      this.flames.push({ torch, thing: put(this.flame(), t.x + t.nx * 0.04, t.y + (t.hearth ? 0 : 1.36), t.z + t.nz * 0.04, t.hearth ? 1.3 : 0.5) });
    });
    for (const p of heist.map.props) if (p.kind !== 'pedestal' && !isLandmark(p.kind)) this.still.push({ thing: add(p.kind, p.x, p.y ?? 0, p.z, p.kind === 'urn' ? 0.8 : 1.1), shown: always });
    const crown = centre(heist.map.crown), key = heist.keyHook(), prize = centre(heist.level.prize);
    this.still.push(
      { thing: add('crown', crown.x, (crown.y ?? 0) + 0.8, crown.z, 0.45), shown: () => !heist.player.crown },
      { thing: add('ic_key', key.x, (key.y ?? 0) + 1.2, key.z, 0.32), shown: () => !heist.player.key },
      { thing: add('chest', prize.x, prize.y ?? 0, prize.z, 0.9), shown: () => !heist.player.prize },
    );
    for (const f of heist.level.finds) this.still.push({ thing: add(f.art, f.x, (f.y ?? 0) + 0.05, f.z, 0.55), shown: () => !f.taken });
    const mat = this.stylist.model(), keep = (m: THREE.Mesh) => { m.userData.own = true; this.scene.add(m); return m; };
    this.wardens = heist.guards.map((g) => new Warden(g, mat));
    this.lanterns = [];
    this.knives = [0, 1, 2, 3].map(() => add('knife', 0, -5, 0, 1.4));
    for (const w of this.wardens) {
      this.scene.add(w.root);
      if (w.guard.lantern >= 0) this.lanterns.push({ warden: w, thing: add('lantern', w.guard.x, w.guard.y, w.guard.z, 0.5) });
    }
    this.brush = [];
    for (let y = 0; y < heist.map.height; y++) for (let x = 0; x < heist.map.width; x++) if (heist.map.isBush(x, y)) {
      const c = centre({ x, y }), m = keep(new THREE.Mesh(bush((x + y) % 3), mat));
      m.position.set(c.x, 0, c.z);
      m.rotation.y = ((x * 7 + y * 3) % 4) * (Math.PI / 2);
      this.brush.push({ mesh: m, x, y });
    }
    heist.map.trees.forEach((t, i) => { const m = keep(new THREE.Mesh(tree(i % 3), mat)); m.position.set(t.x, 0, t.z); m.rotation.y = i * 2.1; });
    this.arrows = [];
    this.scene.add(this.fire.mesh, this.rope);
    this.rope.frustumCulled = false;
    this.flash = 0;
  }

  /** `alpha` is how far we are between the last sim step and the next. */
  draw(alpha: number, dt: number, yaw: number, pitch: number, now: number): void {
    const h = this.heist, p = h.player, cam = this.camera;
    const x = lerp(p.px, p.x, alpha), z = lerp(p.pz, p.z, alpha), lean = lerp(p.plean, p.lean, alpha);
    const speed = Math.hypot(p.vx, p.vz);
    // The view dips once for every footfall. The step keeps its place when your stride changes, so nothing jumps.
    const n = CONFIG.noise, stride = p.crouched ? n.strideCrouch : speed > CONFIG.player.walkSpeed * 1.15 ? n.strideRun : n.strideWalk;
    this.stepAt += (Math.max(0, Math.min(1, p.walked - this.walkedTo)) / stride) * Math.PI * 2;
    this.walkedTo = p.walked;
    this.stepping += ((p.rolled < CONFIG.player.rollTime || p.climb || p.hang ? 0 : clamp(speed / 3, 0, 1.3)) - this.stepping) * (1 - Math.exp(-dt * 7));
    if (this.wasFalling < -4 && p.vy === 0) this.sink = Math.min(0.32, -this.wasFalling * 0.035);
    this.wasFalling = p.vy;
    this.sink *= Math.exp(-dt * 7);
    const bob = Math.sin(this.stepAt) * 0.02 * this.stepping - this.sink;
    cam.position.set(x + Math.cos(yaw) * lean, lerp(p.py, p.y, alpha) + lerp(p.peye, p.eye, alpha) + bob - Math.abs(lean) * 0.12, z - Math.sin(yaw) * lean);
    cam.rotation.set(pitch, yaw, -lean * 0.22);

    this.uploadLight(x, z);
    this.level.update(dt);
    const face = (s: Thing) => { s.mesh.rotation.y = yaw; };
    this.stylist.uTime.value = now;
    for (const f of this.flames) { f.thing.mesh.visible = h.light.torches[f.torch].lit; face(f.thing); }
    for (const s of this.still) s.thing.mesh.visible = s.shown();
    for (const w of this.wardens) {
      // Cloth moves only where you could see it move.
      const gx = w.guard.x - x, gz = w.guard.z - z, d = Math.hypot(gx, gz);
      w.pose(alpha, dt, now, d < 3 || (d < 28 && gx * forwardX(yaw) + gz * forwardZ(yaw) > d * 0.4));
    }
    for (const b of this.brush) b.mesh.visible = !h.inLeaves() || Math.floor(x / 2) !== b.x || Math.floor(z / 2) !== b.y;
    for (const { warden, thing: { mesh } } of this.lanterns) {
      const { guard } = warden;
      mesh.visible = h.light.lanterns[guard.lantern].lit;
      // It hangs from the left hand by its ring.
      warden.hand.getWorldPosition(this.at);
      mesh.position.set(this.at.x, this.at.y - 0.47, this.at.z);
      mesh.rotation.y = warden.root.rotation.y;
    }
    this.drawArrows(alpha, yaw);
    this.knives.forEach((s, i) => {
      const k = h.knives[i];
      s.mesh.visible = !!k;
      if (!k) return;
      s.mesh.position.set(lerp(k.px, k.x, alpha), lerp(k.py, k.y, alpha), lerp(k.pz, k.z, alpha));
      s.mesh.lookAt(s.mesh.position.x + k.vx, s.mesh.position.y + k.vy, s.mesh.position.z + k.vz);
    });
    this.drawRope(yaw);
    const { fire } = h.light;
    this.fire.mesh.visible = fire.lit;
    this.sky?.position.copy(cam.position);
    this.fire.mesh.position.set(fire.x, fire.y, fire.z);
    this.fire.mesh.scale.setScalar(0.8);
    face(this.fire);

    this.torchUp = approach(this.torchUp, p.torch ? 1 : 0, dt * 5);
    const half = this.handCamera.right, sway = Math.sin(p.walked * 2.4) * 0.012, dip = Math.abs(Math.cos(p.walked * 2.4)) * 0.012;
    this.heldTorch.mesh.visible = this.heldFlame.mesh.visible = this.torchUp > 0;
    const tx = half - 0.3 - sway, ty = -0.16 - dip - (1 - this.torchUp) * 0.5;
    this.heldTorch.mesh.scale.setScalar(0.52);
    this.heldTorch.mesh.position.set(tx, ty, 0);
    this.heldFlame.mesh.scale.setScalar(0.3);
    this.heldFlame.mesh.position.set(tx - 0.02, ty + 0.34, 0.1);

    const half2 = this.handCamera.right, hid = h.inLeaves();
    this.cover.forEach((c, i) => {
      c.mesh.visible = hid;
      c.mat.uniforms.uFixed.value = h.gem() * 0.8;
      c.mesh.scale.setScalar(i < 2 ? 0.8 : 0.5);
      c.mesh.position.set((i % 2 ? 1 : -1) * (half2 - (i < 2 ? 0.05 : 0.42)) + sway, (i < 2 ? -0.12 : -0.28) - dip, -0.5);
    });

    this.poseBow(sway, dip);

    this.flash = approach(this.flash, h.phase === 'caught' ? 0.55 : 0, dt * 4);
    this.gl.setRenderTarget(this.finish.scene);
    this.gl.clear();
    this.gl.render(this.scene, cam);
    if (this.shared.uShowLight.value) return;
    const t = { x: Math.floor(x / 2), y: Math.floor(z / 2) };
    this.open = approach(this.open, h.map.outside(t.x, t.y, Math.min(h.map.floors - 1, floorAt(p.y))) ? 1 : 0, dt * 1.5);
    this.finish.run(this.gl, cam, this.open, this.flash);
    this.gl.clearDepth();
    this.gl.render(this.hands, this.handCamera);
  }

  /** From your hand to where the hook bites. */
  private drawRope(yaw: number): void {
    const { climb, hang } = this.heist.player, cam = this.camera.position, anchor = climb?.anchor ?? hang;
    this.rope.visible = !!anchor;
    if (!anchor) return;
    const pos = this.rope.geometry.getAttribute('position') as THREE.BufferAttribute, lit = 0.12 + this.heist.gem() * 0.6;
    pos.setXYZ(0, cam.x + Math.cos(yaw) * 0.12 + forwardX(yaw) * 0.2, cam.y - 0.25, cam.z - Math.sin(yaw) * 0.12 + forwardZ(yaw) * 0.2);
    pos.setXYZ(1, anchor.x, anchor.y + 0.02, anchor.z);
    pos.needsUpdate = true;
    (this.rope.material as THREE.LineBasicMaterial).color.setRGB(lit, lit * 0.85, lit * 0.6);
  }

  private drawArrows(alpha: number, yaw: number): void {
    const { arrows } = this.heist;
    while (this.arrows.length < arrows.length) {
      const s = this.thing('proj_arrow_fire');
      this.scene.add(s.mesh);
      this.arrows.push(s);
    }
    this.arrows.forEach(({ mesh }, i) => {
      const a = arrows[i];
      mesh.visible = !!a;
      if (!a) return;
      mesh.geometry = model(ARROW_ART[a.kind]);
      // Turned to point the way it flies on screen, and shorter the straighter it flies from you.
      const across = a.vx * Math.cos(yaw) - a.vz * Math.sin(yaw), side = Math.hypot(across, a.vy), speed = Math.hypot(a.vx, a.vy, a.vz);
      const size = a.rest ? 0.5 : 0.6 * Math.max(0.4, speed ? side / speed : 1);
      // The model points up and to the right; lying down, it points right.
      const turn = (a.rest ? 0 : Math.atan2(a.vy, across)) - Math.PI / 4;
      const x = lerp(a.px, a.x, alpha), y = lerp(a.py, a.y, alpha), z = lerp(a.pz, a.z, alpha);
      const up = size / 2, out = -Math.sin(turn) * up;
      mesh.scale.setScalar(size);
      mesh.rotation.set(0, yaw, turn);
      mesh.position.set(x - out * Math.cos(yaw), y - Math.cos(turn) * up + (a.rest ? 0.06 : 0), z + out * Math.sin(yaw));
    });
  }

  /** The bow comes up as you draw, and the string and arrow come back. */
  private poseBow(sway: number, dip: number): void {
    const p = this.heist.player, d = p.drawn, lit = this.heist.gem(), size = 0.6;
    const up = d > 0;
    this.bowArm.visible = up;
    if (!up) return;
    // Held low on the right, pointing at the middle of the view.
    const x = 0.3 - sway, y = 0.2 - dip - (1 - Math.min(1, d * 4)) * 0.2, shake = d >= 1 ? Math.sin(performance.now() / 45) * 0.0015 : 0;
    this.bowArm.position.set(x + shake, y, 0);
    this.bowArm.rotation.z = Math.atan2(0.5 - y, -x);
    this.bow.mat.uniforms.uFixed.value = lit;
    this.bow.mesh.scale.setScalar(size);
    this.bow.mesh.position.set(0, -size / 2, 0);
    const px = size / 48, tip = -12 * px, back = tip - d * 0.12;
    const pos = this.string.geometry.getAttribute('position') as THREE.BufferAttribute;
    pos.setXYZ(0, tip, size / 2 - 3 * px, 0.05); pos.setXYZ(1, back, 0, 0.05); pos.setXYZ(2, tip, 3 * px - size / 2, 0.05);
    pos.needsUpdate = true;
    (this.string.material as THREE.LineBasicMaterial).color.setRGB(0.6 * lit + 0.06, 0.56 * lit + 0.06, 0.45 * lit + 0.06);
    const s = 0.32, turn = -Math.PI / 4;
    this.nocked.mesh.geometry = model(ARROW_ART[p.arrow]);
    this.nocked.mat.uniforms.uFixed.value = p.arrow === 'fire' ? 1 : lit;
    this.nocked.mesh.scale.setScalar(s);
    this.nocked.mesh.rotation.z = turn;
    // Its tail is on the string.
    this.nocked.mesh.position.set(back + s * 0.55 + Math.sin(turn) * s / 2, -Math.cos(turn) * s / 2, 0.1);
  }

  private uploadLight(x: number, z: number): void {
    const { light } = this.heist, hand = this.heist.handLight();
    this.shared.uHand.value.set(x, z, hand.radius, hand.power);
    this.shared.uHandY.value = this.heist.player.y;
    light.sync();
    if (this.lightVersion === light.version) return;
    this.lightVersion = light.version;
    const { data, texture } = this.lit!, { total, moon } = light;
    // Lanterns change a few rows many times a second. The rest stays as it is.
    const n = light.cols * light.rows;
    for (let start = 0; start < total.length; start += n) {
      for (let c = start + light.dirty.r0 * light.cols, end = start + light.dirty.r1 * light.cols; c < end; c++) { data[c * 2] = total[c]; data[c * 2 + 1] = moon[c]; }
    }
    light.dirty = { r0: light.rows, r1: 0 };
    texture.needsUpdate = true;
  }

  /** The sky, with the moon where the moonlight comes from, and the far towers. */
  private night(moon: { x: number; z: number }): THREE.Object3D {
    const root = new THREE.Group();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(175, 32, 20), this.stylist.sky(new THREE.Vector3(moon.x, 1, moon.z)));
    const towers = new THREE.Mesh(skyline(), this.stylist.far());
    for (const m of [dome, towers]) { m.frustumCulled = false; m.userData.own = true; }
    dome.renderOrder = -2;
    root.add(dome, towers);
    return root;
  }

  /** For the check that the screen never lies: the light value drawn at a spot, 0 … 1, or null if off screen. */
  drawnLight(x: number, z: number, y = 0): number | null {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1 || v.z > 1) return null;
    const px = new Uint8Array(4);
    const from = this.finish.scene;
    this.gl.readRenderTargetPixels(from, Math.floor((v.x * 0.5 + 0.5) * from.width), Math.floor((v.y * 0.5 + 0.5) * from.height), 1, 1, px);
    return px[0] / 255;
  }
}
