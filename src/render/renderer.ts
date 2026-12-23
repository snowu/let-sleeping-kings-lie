import * as THREE from 'three';
import { CONFIG } from '../sim/config';
import type { Guard } from '../sim/guard';
import type { Heist } from '../sim/heist';
import { centre } from '../sim/map';
import { approach, clamp, forwardX, forwardZ, lerp, wrap, yawTo } from '../sim/math';
import type { Art } from './art';
import { LevelMesh } from './level-mesh';
import { MAX_TORCHES, PS1Material, PostPass, createLowResTarget, createShared, ps1Material } from './ps1';

/** Lines of picture. Low enough to look old, high enough to read a guard across the hall. */
const LINES = 300;

interface Sprite { mesh: THREE.Mesh; mat: PS1Material }

/** Draws a heist. It reads the sim and never changes it. */
export class Renderer {
  readonly gl: THREE.WebGLRenderer;
  readonly shared = createShared();
  private readonly camera = new THREE.PerspectiveCamera(64, 1, 0.05, 60);
  private readonly handCamera = new THREE.OrthographicCamera(-1, 1, 1, 0, -1, 1);
  private readonly hands = new THREE.Scene();
  private readonly post = new PostPass();
  private readonly quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  private target = createLowResTarget(4, 4);
  private scene = new THREE.Scene();
  private heist!: Heist;
  private level!: LevelMesh;
  private reach: { data: Uint8Array; texture: THREE.DataTexture }[] = [];
  private lightVersion = -1;
  private guards: { guard: Guard; sprite: Sprite; hop: number; state: string }[] = [];
  private flames: { torch: number; sprite: Sprite }[] = [];
  private still: { sprite: Sprite; shown: () => boolean }[] = [];
  private pebbles: Sprite[] = [];
  private readonly hand: Sprite;
  private readonly heldTorch: Sprite;
  private readonly heldFlame: Sprite;
  private torchUp = 0;
  private flash = 0;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly art: Art) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.gl.setPixelRatio(1);
    this.gl.autoClear = false;
    this.camera.rotation.order = 'YXZ';
    this.hand = this.sprite('vm_hand', { fixed: 0 });
    this.heldTorch = this.sprite('vm_torch', { fixed: 1 });
    this.heldFlame = this.sprite('flame_0', { fixed: 1 });
    this.hands.add(this.heldFlame.mesh, this.heldTorch.mesh, this.hand.mesh);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  private resize(): void {
    const w = window.innerWidth, h = window.innerHeight, wide = Math.round((LINES * w) / h);
    this.gl.setSize(w, h, false);
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.target.dispose();
    this.target = createLowResTarget(wide, LINES);
    // Twice as fine as the picture: at one to one, slow creeping makes the walls swim.
    this.shared.uSnap.value.set(wide * 2, LINES * 2);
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
  show(heist: Heist): void {
    this.level?.dispose();
    for (const s of [...this.guards.map((g) => g.sprite), ...this.flames.map((f) => f.sprite), ...this.still.map((s) => s.sprite), ...this.pebbles]) s.mat.dispose();
    this.heist = heist;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0);
    this.level = new LevelMesh(heist, this.shared, this.art);
    this.scene.add(this.level.root);

    const light = heist.light;
    if (light.torches.length > MAX_TORCHES) throw new Error(`The shader holds ${MAX_TORCHES} wall torches`);
    this.reach.forEach((r) => r.texture.dispose());
    this.reach = [0, 1].map(() => {
      const data = new Uint8Array(light.cols * light.rows * 4);
      const texture = new THREE.DataTexture(data, light.cols, light.rows, THREE.RGBAFormat, THREE.UnsignedByteType);
      texture.magFilter = texture.minFilter = THREE.LinearFilter;
      return { data, texture };
    });
    this.shared.uReachA.value = this.reach[0].texture;
    this.shared.uReachB.value = this.reach[1].texture;
    this.shared.uGrid.value.set(light.cols * CONFIG.light.cell, light.rows * CONFIG.light.cell);
    this.shared.uTorchRadius.value = CONFIG.light.torchRadius;
    this.lightVersion = -1;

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
      this.still.push({ sprite: add('sconce', t.x - t.nx * 0.03, 1.0, t.z - t.nz * 0.03, 0.55), shown: always });
      return { torch, sprite: add('flame_0', t.x + t.nx * 0.04, 1.36, t.z + t.nz * 0.04, 0.5, { fixed: 1 }) };
    });
    for (const p of heist.map.props) if (p.kind !== 'pedestal') this.still.push({ sprite: add(p.kind, p.x, 0, p.z, p.kind === 'urn' ? 0.8 : 1.1), shown: always });
    const crown = centre(heist.map.crown), key = heist.keyHook(), prize = centre(heist.level.prize);
    this.still.push(
      { sprite: add('crown', crown.x, 0.8, crown.z, 0.45), shown: () => !heist.player.crown },
      { sprite: add('ic_key', key.x, 1.2, key.z, 0.32), shown: () => !heist.player.key },
      { sprite: add('chest', prize.x, 0, prize.z, 0.9), shown: () => !heist.player.prize },
    );
    this.guards = heist.guards.map((guard) => ({ guard, sprite: add('skeleton_0', guard.x, 0, guard.z, 1.95), hop: 0, state: guard.state }));
    this.pebbles = [];
    this.flash = 0;
  }

  /** `alpha` is how far we are between the last sim step and the next. */
  draw(alpha: number, dt: number, yaw: number, pitch: number, now: number): void {
    const h = this.heist, p = h.player, cam = this.camera;
    const x = lerp(p.px, p.x, alpha), z = lerp(p.pz, p.z, alpha), lean = lerp(p.plean, p.lean, alpha);
    const speed = Math.hypot(p.vx, p.vz);
    const bob = Math.sin(p.walked * (p.crouched ? 5.2 : 4.2)) * 0.018 * clamp(speed / 2, 0, 1.4);
    cam.position.set(x + Math.cos(yaw) * lean, lerp(p.peye, p.eye, alpha) + bob - Math.abs(lean) * 0.12, z - Math.sin(yaw) * lean);
    cam.rotation.set(pitch, yaw, -lean * 0.3);

    this.uploadLight(x, z);
    this.level.update(dt);
    const face = (s: Sprite) => { s.mesh.rotation.y = yaw; };
    const frame = (offset: number) => this.art.get(`flame_${Math.floor(now * 9 + offset) % 3}`);
    for (const f of this.flames) {
      f.sprite.mesh.visible = h.light.torches[f.torch].lit;
      f.sprite.mat.uniforms.map.value = frame(f.torch * 1.7);
      face(f.sprite);
    }
    for (const s of this.still) { s.sprite.mesh.visible = s.shown(); face(s.sprite); }
    for (const g of this.guards) this.poseGuard(g, alpha, dt, yaw);
    while (this.pebbles.length < h.pebbles.length) {
      const s = this.sprite('pebble');
      s.mesh.scale.setScalar(0.12);
      this.scene.add(s.mesh);
      this.pebbles.push(s);
    }
    h.pebbles.forEach((q, i) => {
      this.pebbles[i].mesh.position.set(lerp(q.px, q.x, alpha), lerp(q.py, q.y, alpha) - 0.05, lerp(q.pz, q.z, alpha));
      face(this.pebbles[i]);
    });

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

    this.gl.setRenderTarget(this.target);
    this.gl.clear();
    this.gl.render(this.scene, cam);
    if (this.shared.uShowLight.value === 0) {
      this.gl.clearDepth();
      this.gl.render(this.hands, this.handCamera);
    }
    this.flash = approach(this.flash, h.phase === 'caught' ? 0.55 : 0, dt * 4);
    this.post.material.uniforms.uFlash.value.set(0.45, 0.02, 0.02, this.flash);
    this.post.render(this.gl, this.target);
  }

  private uploadLight(x: number, z: number): void {
    const { light, player } = this.heist;
    light.torches.forEach((t, i) => this.shared.uTorch.value[i].set(t.x, CONFIG.light.torchHeight, t.z, t.lit ? CONFIG.light.torchPower : 0));
    for (let i = light.torches.length; i < MAX_TORCHES; i++) this.shared.uTorch.value[i].set(0, 0, 0, 0);
    this.shared.uHand.value.set(x, z, CONFIG.light.handRadius, player.torch ? CONFIG.light.handPower : 0);
    if (this.lightVersion === light.version) return;
    this.lightVersion = light.version;
    light.layers.forEach((layer, i) => {
      const { data } = this.reach[i >> 2], channel = i & 3;
      for (let c = 0; c < layer.length; c++) data[c * 4 + channel] = layer[c];
    });
    for (const r of this.reach) r.texture.needsUpdate = true;
  }

  /** Front, side or back by where they face; sword and stance by what they are thinking. */
  private poseGuard(g: Renderer['guards'][number], alpha: number, dt: number, camYaw: number): void {
    const { guard, sprite: { mesh, mat } } = g, cam = this.camera.position;
    const x = lerp(guard.px, guard.x, alpha), z = lerp(guard.pz, guard.z, alpha);
    const yaw = guard.pyaw + wrap(guard.yaw - guard.pyaw) * alpha;
    mesh.position.set(x, 0, z);
    mesh.rotation.set(0, camYaw, 0);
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
    mesh.position.y = Math.abs(stride) * (chase ? 0.1 : 0.04) + Math.sin(g.hop * Math.PI) * 0.14;
    mesh.rotation.z = stride * (chase ? 0.09 : 0.035) - (view === 'side_' && chase ? Math.sign(right) * 0.14 : 0);
  }

  /** For the check that the screen never lies: the light value drawn at a spot, 0 … 1, or null if off screen. */
  drawnLight(x: number, z: number): number | null {
    const v = new THREE.Vector3(x, 0, z).project(this.camera);
    if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1 || v.z > 1) return null;
    const px = new Uint8Array(4);
    this.gl.readRenderTargetPixels(this.target, Math.floor((v.x * 0.5 + 0.5) * this.target.width), Math.floor((v.y * 0.5 + 0.5) * this.target.height), 1, 1, px);
    return px[0] / 255;
  }
}
