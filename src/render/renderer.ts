import * as THREE from 'three';
import { CONFIG } from '../sim/config';
import type { ArrowKind } from '../sim/arrows';
import type { Guard } from '../sim/guard';
import type { Heist } from '../sim/heist';
import { centre } from '../sim/map';
import { Rng, approach, clamp, forwardX, forwardZ, lerp, wrap, yawTo } from '../sim/math';
import type { Art } from './art';
import { SPIRE } from './chapel';
import { LevelMesh } from './level-mesh';
import { Royal } from './royal';
import { PS1Material, PostPass, createLowResTarget, createShared, ps1Material } from './ps1';

/** About how many lines of picture. Low enough to look old, high enough to read a guard across the hall. */
const LINES = 360;
/** Each pixel of the picture is the mean of this many squared, so that edges do not crawl. */
const FINE = 2;

const ARROW_ART: Record<ArrowKind, string> = { water: 'proj_arrow_frost', moss: 'proj_arrow_moss', noise: 'proj_arrow_holy', fire: 'proj_arrow_fire', sleep: 'proj_arrow_shadow' };

interface Sprite { mesh: THREE.Mesh; mat: PS1Material }

/** Draws a heist. It reads the sim and never changes it. */
export class Renderer {
  readonly gl: THREE.WebGLRenderer;
  readonly shared = createShared();
  private readonly camera = new THREE.PerspectiveCamera(64, 1, 0.05, 190);
  private readonly handCamera = new THREE.OrthographicCamera(-1, 1, 1, 0, -1, 1);
  private readonly hands = new THREE.Scene();
  private readonly post = new PostPass();
  private readonly quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  private target = createLowResTarget(4, 4);
  private scene = new THREE.Scene();
  private heist!: Heist;
  private level!: LevelMesh;
  private lit: { data: Uint8Array; texture: THREE.DataTexture } | null = null;
  private sky: THREE.Object3D | null = null;
  private leaves: Sprite[] = [];
  private lightVersion = -1;
  private guards: { guard: Guard; sprite: Sprite; lantern: Sprite | null; hop: number; state: string }[] = [];
  private flames: { torch: number; sprite: Sprite }[] = [];
  private still: { sprite: Sprite; shown: () => boolean }[] = [];
  private arrows: Sprite[] = [];
  private readonly fire: Sprite;
  private readonly bow: Sprite;
  private readonly nocked: Sprite;
  private readonly string: THREE.Line;
  private readonly bowArm = new THREE.Group();
  private readonly hand: Sprite;
  private readonly heldTorch: Sprite;
  private readonly heldFlame: Sprite;
  /** Leaves at the edges of your view while you hide in them. */
  private readonly cover: Sprite[];
  private readonly rope = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(6, 3)), new THREE.LineBasicMaterial());
  private torchUp = 0;
  private flash = 0;
  private royals: Royal[] = [];
  /** Draws the chapel, its guard and the colours as they might become. */
  private sample = false;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly art: Art) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.gl.setPixelRatio(1);
    this.gl.autoClear = false;
    this.camera.rotation.order = 'YXZ';
    this.hand = this.sprite('vm_hand', { fixed: 0 });
    this.heldTorch = this.sprite('vm_torch', { fixed: 1 });
    this.heldFlame = this.sprite('flame_0', { fixed: 1 });
    this.fire = this.sprite('fx_flame_0', { fixed: 1 });
    this.bow = this.sprite('vm_bow', { fixed: 0 });
    this.nocked = this.sprite('proj_arrow_fire', { fixed: 0 });
    this.string = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(9, 3)), new THREE.LineBasicMaterial());
    this.string.frustumCulled = false;
    this.bowArm.add(this.bow.mesh, this.string, this.nocked.mesh);
    this.cover = [0, 1, 2, 3].map(() => this.sprite('bush', { fixed: 0 }));
    this.hands.add(...this.cover.map((c) => c.mesh), this.bowArm, this.heldFlame.mesh, this.heldTorch.mesh, this.hand.mesh);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  private resize(): void {
    // Every pixel of the picture covers the same whole number of the screen's own.
    // Uneven ones crawl across the view as you turn.
    const dpr = window.devicePixelRatio || 1, each = Math.max(1, Math.round((window.innerHeight * dpr) / LINES));
    const w = Math.ceil((window.innerWidth * dpr) / each), h = Math.ceil((window.innerHeight * dpr) / each);
    this.gl.setSize(w * each, h * each, false);
    this.canvas.style.width = `${(w * each) / dpr}px`;
    this.canvas.style.height = `${(h * each) / dpr}px`;
    this.target.depthTexture?.dispose();
    this.target.dispose();
    this.target = createLowResTarget(w * FINE, h * FINE);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.handCamera.left = -w / h / 2;
    this.handCamera.right = w / h / 2;
    this.handCamera.updateProjectionMatrix();
  }

  private sprite(tex: string, opts: { fixed?: number } = {}): Sprite {
    const mat = ps1Material(this.shared, this.art.get(tex), { sprite: true, side: THREE.DoubleSide, ...opts });
    return { mesh: new THREE.Mesh(this.quad, mat), mat };
  }

  /** Points the renderer at a new attempt. */
  show(heist: Heist, sample = false): void {
    this.sample = sample && heist.level.id === 'estate';
    this.shared.uLook.value = this.post.material.uniforms.uLook.value = +this.sample;
    // What you see is what you bump into.
    const { props } = heist.map, spire = props.indexOf(SPIRE);
    if (this.sample && spire < 0) props.push(SPIRE); else if (!this.sample && spire >= 0) props.splice(spire, 1);
    for (const r of this.royals) r.dispose();
    this.level?.dispose();
    for (const s of [...this.guards.flatMap((g) => (g.lantern ? [g.sprite, g.lantern] : [g.sprite])), ...this.flames.map((f) => f.sprite), ...this.still.map((s) => s.sprite), ...this.arrows, ...this.leaves]) s.mat.dispose();
    this.heist = heist;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(!heist.map.sky ? 0 : this.sample ? 0x0b0d2a : 0x070b18);
    this.level = new LevelMesh(heist, this.shared, this.art, this.sample);
    this.scene.add(this.level.root);
    this.royals = this.sample ? heist.guards.filter((g) => g.name === 'chapel').map((g) => new Royal(g, this.shared, this.art)) : [];
    for (const r of this.royals) this.scene.add(r.root);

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
    this.sky = heist.map.sky ? this.night() : null;
    if (this.sky) this.scene.add(this.sky);

    const add = (tex: string, x: number, y: number, z: number, size: number, opts = {}): Sprite => {
      const s = this.sprite(tex, opts);
      s.mesh.position.set(x, y, z);
      s.mesh.scale.setScalar(size);
      this.scene.add(s.mesh);
      return s;
    };
    this.still = [];
    const always = () => true;
    this.flames = light.torches.map((t, torch) => {
      if (t.hearth) return { torch, sprite: add('fx_flame_0', t.x + t.nx * 0.04, t.y, t.z + t.nz * 0.04, 1.3, { fixed: 1 }) };
      this.still.push({ sprite: add('sconce', t.x - t.nx * 0.03, t.y + 1.0, t.z - t.nz * 0.03, 0.55), shown: always });
      return { torch, sprite: add('flame_0', t.x + t.nx * 0.04, t.y + 1.36, t.z + t.nz * 0.04, 0.5, { fixed: 1 }) };
    });
    for (const p of heist.map.props) if (p.kind !== 'pedestal' && p !== SPIRE) this.still.push({ sprite: add(p.kind, p.x, p.y ?? 0, p.z, p.kind === 'urn' ? 0.8 : 1.1), shown: always });
    const crown = centre(heist.map.crown), key = heist.keyHook(), prize = centre(heist.level.prize);
    this.still.push(
      { sprite: add('crown', crown.x, 0.8, crown.z, 0.45), shown: () => !heist.player.crown },
      { sprite: add('ic_key', key.x, 1.2, key.z, 0.32), shown: () => !heist.player.key },
      { sprite: add('chest', prize.x, 0, prize.z, 0.9), shown: () => !heist.player.prize },
    );
    for (const f of heist.level.finds) this.still.push({ sprite: add(f.art, f.x, (f.y ?? 0) + 0.05, f.z, 0.55), shown: () => !f.taken });
    this.guards = heist.guards.map((guard) => ({ guard, sprite: add('skeleton_0', guard.x, guard.y, guard.z, 1.95), lantern: guard.lantern < 0 ? null : add('lantern', guard.x, guard.y, guard.z, 0.5), hop: 0, state: guard.state }));
    this.leaves = [];
    for (let y = 0; y < heist.map.height; y++) for (let tx = 0; tx < heist.map.width; tx++) {
      if (!heist.map.isBush(tx, y)) continue;
      const c = centre({ x: tx, y });
      for (const [ox, oz] of [[-0.55, -0.45], [0.5, -0.5], [-0.45, 0.5], [0.55, 0.45]]) this.leaves.push(add('bush', c.x + ox, 0, c.z + oz, 1.25 + ((tx * 7 + y * 3) % 5) * 0.05));
    }
    for (const t of heist.map.trees) this.leaves.push(add('tree', t.x, 0, t.z, 5.2));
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
    const bob = Math.sin(p.walked * (p.crouched ? 5.2 : 4.2)) * 0.018 * (p.rolled < CONFIG.player.rollTime ? 0 : clamp(speed / 2, 0, 1.4));
    cam.position.set(x + Math.cos(yaw) * lean, lerp(p.py, p.y, alpha) + lerp(p.peye, p.eye, alpha) + bob - Math.abs(lean) * 0.12, z - Math.sin(yaw) * lean);
    cam.rotation.set(pitch, yaw, -lean * 0.3);

    this.uploadLight(x, z);
    this.level.update(dt);
    const face = (s: Sprite) => { s.mesh.rotation.y = yaw; };
    const frame = (offset: number) => this.art.get(`flame_${Math.floor(now * 9 + offset) % 3}`);
    for (const f of this.flames) {
      f.sprite.mesh.visible = h.light.torches[f.torch].lit;
      f.sprite.mat.uniforms.map.value = h.light.torches[f.torch].hearth ? this.art.get(`fx_flame_${Math.floor(now * 7 + f.torch) % 2}`) : frame(f.torch * 1.7);
      face(f.sprite);
    }
    for (const s of this.still) { s.sprite.mesh.visible = s.shown(); face(s.sprite); }
    for (const r of this.royals) r.pose(alpha, dt);
    for (const g of this.guards) {
      this.poseGuard(g, alpha, dt, yaw);
      if (this.royals.some((r) => r.guard === g.guard)) g.sprite.mesh.visible = false;
      if (!g.lantern) continue;
      const { guard, lantern: { mesh } } = g, at = guard.pyaw + wrap(guard.yaw - guard.pyaw) * alpha;
      mesh.visible = h.light.lanterns[guard.lantern].lit;
      // Held out in the left hand, a little ahead.
      mesh.position.set(lerp(guard.px, guard.x, alpha) - Math.cos(at) * 0.42 + forwardX(at) * 0.25, guard.y + 0.75, lerp(guard.pz, guard.z, alpha) + Math.sin(at) * 0.42 + forwardZ(at) * 0.25);
      face(g.lantern);
    }
    this.drawArrows(alpha, yaw);
    this.drawRope(yaw);
    const { fire } = h.light;
    this.fire.mesh.visible = fire.lit;
    this.sky?.position.copy(cam.position);
    // Not the leaves you are crouching in: you look out between them.
    for (const l of this.leaves) { face(l); l.mesh.visible = Math.hypot(l.mesh.position.x - x, l.mesh.position.z - z) > 0.9; }
    this.fire.mesh.position.set(fire.x, fire.y, fire.z);
    this.fire.mesh.scale.setScalar(0.8);
    this.fire.mat.uniforms.map.value = this.art.get(`fx_flame_${Math.floor(now * 8) % 2}`);
    face(this.fire);

    this.torchUp = approach(this.torchUp, p.torch ? 1 : 0, dt * 5);
    const half = this.handCamera.right, sway = Math.sin(p.walked * 2.4) * 0.012, dip = Math.abs(Math.cos(p.walked * 2.4)) * 0.012;
    // Your own hand is lit as you are: a second light gem, in the world.
    this.hand.mat.uniforms.uFixed.value = h.gem();
    this.hand.mesh.scale.setScalar(0.34);
    this.hand.mesh.position.set(-half + 0.2 + sway, -0.1 - dip - (p.crouched ? 0.03 : 0), 0);
    this.heldTorch.mesh.visible = this.heldFlame.mesh.visible = this.torchUp > 0;
    const tx = half - 0.3 - sway, ty = -0.16 - dip - (1 - this.torchUp) * 0.5;
    this.heldTorch.mesh.scale.setScalar(0.52);
    this.heldTorch.mesh.position.set(tx, ty, 0);
    this.heldFlame.mesh.scale.setScalar(0.3);
    this.heldFlame.mesh.position.set(tx - 0.02, ty + 0.34, 0.1);
    this.heldFlame.mat.uniforms.map.value = frame(0);

    const half2 = this.handCamera.right, hid = h.inLeaves();
    this.cover.forEach((c, i) => {
      c.mesh.visible = hid;
      c.mat.uniforms.uFixed.value = h.gem() * 0.8;
      c.mesh.scale.setScalar(i < 2 ? 0.8 : 0.5);
      c.mesh.position.set((i % 2 ? 1 : -1) * (half2 - (i < 2 ? 0.05 : 0.42)) + sway, (i < 2 ? -0.12 : -0.28) - dip, -0.5);
    });

    this.poseBow(sway, dip);

    this.gl.setRenderTarget(this.target);
    this.gl.clear();
    this.gl.render(this.scene, cam);
    if (this.shared.uShowLight.value === 0) {
      this.gl.clearDepth();
      this.gl.render(this.hands, this.handCamera);
    }
    this.flash = approach(this.flash, h.phase === 'caught' ? 0.55 : 0, dt * 4);
    this.post.material.uniforms.uFlash.value.set(0.45, 0.02, 0.02, this.flash);
    this.post.render(this.gl, this.target, FINE);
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
      const s = this.sprite('proj_arrow_fire');
      this.scene.add(s.mesh);
      this.arrows.push(s);
    }
    this.arrows.forEach(({ mesh, mat }, i) => {
      const a = arrows[i];
      mesh.visible = !!a;
      if (!a) return;
      mat.uniforms.map.value = this.art.get(ARROW_ART[a.kind]);
      // Turned to point the way it flies on screen, and shorter the straighter it flies from you.
      const across = a.vx * Math.cos(yaw) - a.vz * Math.sin(yaw), side = Math.hypot(across, a.vy), speed = Math.hypot(a.vx, a.vy, a.vz);
      const size = a.rest ? 0.5 : 0.6 * Math.max(0.4, speed ? side / speed : 1);
      // The art points up and to the right; lying down, it points right.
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
    this.hand.mesh.visible = !up;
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
    this.nocked.mat.uniforms.map.value = this.art.get(ARROW_ART[p.arrow]);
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

  /** Stars, and a moon where the moonlight comes from. */
  private night(): THREE.Object3D {
    const root = new THREE.Group(), pos: number[] = [], rng = new Rng(7);
    for (let i = 0; i < 500; i++) {
      const a = rng.next() * Math.PI * 2, up = 0.05 + rng.next() * 0.95, r = Math.sqrt(1 - up * up);
      pos.push(Math.cos(a) * r * 150, up * 150, Math.sin(a) * r * 150);
    }
    const stars = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)),
      new THREE.PointsMaterial({ color: 0x8890b0, size: FINE, sizeAttenuation: false }),
    );
    stars.frustumCulled = false;
    const { x, z } = CONFIG.light.moonFrom;
    const moon = new THREE.Mesh(new THREE.PlaneGeometry(11, 11), new THREE.MeshBasicMaterial({ map: this.art.get('moon'), alphaTest: 0.5 }));
    moon.position.set(x, 1, z).normalize().multiplyScalar(145);
    moon.lookAt(0, 0, 0);
    root.add(stars, moon);
    return root;
  }

  /** Front, side or back by where they face; sword and stance by what they are thinking. */
  private poseGuard(g: Renderer['guards'][number], alpha: number, dt: number, camYaw: number): void {
    const { guard, sprite: { mesh, mat } } = g, cam = this.camera.position;
    const x = lerp(guard.px, guard.x, alpha), z = lerp(guard.pz, guard.z, alpha);
    const yaw = guard.pyaw + wrap(guard.yaw - guard.pyaw) * alpha;
    mesh.position.set(x, guard.y, z);
    mesh.rotation.set(0, camYaw, 0);
    if (guard.state === 'down' && guard.asleep > 0) {
      // Flat on their back, but whole: this one will get up.
      mat.uniforms.map.value = this.art.get('skeleton_0');
      mesh.scale.set(1.95, 1.95, 1);
      mesh.rotation.z = Math.PI / 2;
      mesh.position.set(x + Math.cos(camYaw) * 0.95, guard.y + 0.35, z - Math.sin(camYaw) * 0.95);
      return;
    }
    if (guard.state === 'down') {
      mat.uniforms.map.value = this.art.get('bones');
      mesh.scale.set(1.3, 1.3, 1);
      return;
    }
    if (g.state !== guard.state) {
      // A start when something catches their attention.
      if (guard.state !== 'patrol') g.hop = 1;
      g.state = guard.state;
    }
    g.hop = approach(g.hop, 0, dt * 4);
    const off = Math.abs(wrap(yawTo(cam.x - x, cam.z - z) - yaw)) * (180 / Math.PI);
    const view = off < 50 ? '' : off > 130 ? 'back_' : 'side_';
    const armed = guard.state === 'chase' || guard.state === 'search' ? 'atk' : '0';
    mat.uniforms.map.value = this.art.get(`skeleton_${view}${armed}`);
    // The side view is drawn facing right.
    const right = forwardX(yaw) * Math.cos(camYaw) - forwardZ(yaw) * Math.sin(camYaw);
    const chase = guard.state === 'chase', size = 1.95;
    mesh.scale.set(view === 'side_' && right < 0 ? -size : size, guard.state === 'suspicious' ? size * 1.04 : size, 1);
    const stride = Math.sin(guard.walked * (chase ? 3.4 : 4.6));
    mesh.position.y = guard.y + Math.abs(stride) * (chase ? 0.1 : 0.04) + Math.sin(g.hop * Math.PI) * 0.14;
    // The blow: drawn back, then brought down. Your cue to step away.
    const blow = guard.swing > 0 ? 1 - guard.swing / CONFIG.guard.swingTime : 0;
    if (blow > 0) mesh.scale.multiplyScalar(1 + blow * 0.12);
    mesh.rotation.z = (blow > 0 ? (blow < 0.6 ? 0.3 : -0.35) : 0) + stride * (chase ? 0.09 : 0.035) - (view === 'side_' && chase ? Math.sign(right) * 0.14 : 0);
  }

  /** For the check that the screen never lies: the light value drawn at a spot, 0 … 1, or null if off screen. */
  drawnLight(x: number, z: number, y = 0): number | null {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1 || v.z > 1) return null;
    const px = new Uint8Array(4);
    this.gl.readRenderTargetPixels(this.target, Math.floor((v.x * 0.5 + 0.5) * this.target.width), Math.floor((v.y * 0.5 + 0.5) * this.target.height), 1, 1, px);
    return px[0] / 255;
  }
}
