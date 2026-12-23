import { CONFIG } from './config';
import { Guard, GuardState, NoiseKind } from './guard';
import { LightField, falloff } from './light';
import { Door, VaultMap, Vec, centre, tileOf } from './map';
import { Rng, approach, clamp, forwardX, forwardZ, wrap, yawTo } from './math';
import { flood } from './path';
import { Level, vault01 } from './vault-01';

export interface Input {
  /** -1 … 1: right, and forward. */
  right: number; ahead: number;
  yaw: number; pitch: number;
  run: boolean; crouch: boolean;
  /** -1 left … 1 right. */
  lean: number;
  /** These three are true for one step only. */
  use: boolean; torch: boolean; toss: boolean;
}
export const idle = (yaw = 0): Input =>
  ({ right: 0, ahead: 0, yaw, pitch: 0, run: false, crouch: false, lean: 0, use: false, torch: false, toss: false });

export interface Player extends Vec {
  px: number; pz: number;
  vx: number; vz: number;
  yaw: number;
  crouched: boolean;
  eye: number; peye: number;
  /** Metres leaned to the right, after walls have had their say. */
  lean: number; plean: number;
  torch: boolean;
  pebbles: number;
  key: boolean; crown: boolean; prize: boolean;
  /** Metres walked, for the bob of the view. */
  walked: number;
}

export interface Pebble { x: number; y: number; z: number; px: number; py: number; pz: number; vx: number; vy: number; vz: number; bounces: number; rest: boolean }

export type HeistEvent = { x: number; z: number } & (
  | { type: 'step'; loudness: number; clink: boolean; moss: boolean; crouched: boolean }
  | { type: 'guardStep' | 'body' | 'dark' | 'breach'; guard: string }
  | { type: 'raised'; guard: string; tunnel: boolean }
  | { type: 'state'; guard: string; from: GuardState; to: GuardState }
  | { type: 'door' | 'locked' | 'unlock' | 'snuff' | 'relight' | 'blow' | 'rubble' | 'tap' | 'key' | 'crown' | 'prize' | 'takedown' | 'torch' | 'caught' | 'won' | 'toss' | 'grind' | 'thud' }
);

export type Action =
  | { kind: 'takedown'; guard: Guard } | { kind: 'crown' } | { kind: 'key' } | { kind: 'prize' } | { kind: 'exit' }
  | { kind: 'door'; door: Door } | { kind: 'crack' } | { kind: 'snuff'; torch: number };

/** One attempt at one vault. Rules only: no three.js, no DOM, no clock. */
export class Heist {
  readonly map: VaultMap;
  readonly light: LightField;
  readonly guards: Guard[];
  readonly player: Player;
  readonly pebbles: Pebble[] = [];
  readonly random: Rng;
  phase: 'playing' | 'caught' | 'won' = 'playing';
  time = 0;
  timesSeen = 0;
  /** 0 with the crown on it … 1 when the empty pedestal has ground all the way up. */
  pedestal = 0;
  /** They know the crown is gone. */
  raised = false;
  /** You turned the key in the vault door yourself, so it stands unlocked. */
  private picked = false;
  /** Ways into the vault that a guard has already remarked on. */
  readonly breachSeen = { crack: false, door: false };
  takedowns = 0;
  /** The last noise you made, for the HUD: how far it carried, and when. */
  noise = { radius: 0, at: -10 };
  events: HeistEvent[] = [];
  private stride = 0;
  private swing = 0;

  constructor(readonly level: Level = vault01(), seed = 1) {
    this.map = level.map;
    this.light = new LightField(level.map, level.torches);
    this.random = new Rng(seed);
    this.guards = level.patrols.map((p) => new Guard(p.name, p.points.map(centre), p.loop, p.raised.map(centre)));
    const s = centre(level.map.start);
    this.player = {
      x: s.x, z: s.z, px: s.x, pz: s.z, vx: 0, vz: 0, yaw: -Math.PI / 2, crouched: false,
      eye: CONFIG.player.eyeStand, peye: CONFIG.player.eyeStand, lean: 0, plean: 0,
      torch: false, pebbles: CONFIG.player.pebbles, key: false, crown: false, prize: false, walked: 0,
    };
  }

  emit(e: HeistEvent): void { this.events.push(e); }
  private say(type: 'door' | 'locked' | 'unlock' | 'snuff' | 'relight' | 'blow' | 'rubble' | 'tap' | 'key' | 'crown' | 'prize' | 'takedown' | 'torch' | 'caught' | 'won' | 'toss' | 'grind' | 'thud', at: Vec): void {
    this.emit({ type, x: at.x, z: at.z });
  }

  step(input: Input): void {
    const dt = CONFIG.step;
    this.events = [];
    if (this.phase !== 'playing') return;
    this.time += dt;
    this.swing -= dt;
    this.move(input, dt);
    if (input.torch) this.toggleTorch();
    if (input.toss) this.toss(input.pitch);
    if (input.use) this.use();
    this.stepPebbles(dt);
    this.stepDoors(dt);
    this.stepPedestal(dt);
    for (const g of this.guards) g.step(this, dt);
  }

  // --- The vault ----------------------------------------------------------

  /** Lifting the crown is never free: however you got in, someone comes to look. */
  private stepPedestal(dt: number): void {
    if (!this.player.crown || this.pedestal >= 1) return;
    this.pedestal = Math.min(1, this.pedestal + dt / CONFIG.pedestalTime);
    if (this.pedestal < 1) return;
    const at = centre(this.map.crown);
    this.say('thud', at);
    this.map.guardsUnlock = true;
    if (this.raised) return;
    // The nearest on foot goes. The other keeps to their round, so the way out is never simply empty.
    const steps = flood(this.map, this.map.crown);
    const far = (g: Guard) => { const t = tileOf(g.x, g.z); return steps.get(t.y * this.map.width + t.x)?.steps ?? Infinity; };
    const up = this.guards.filter((g) => g.state !== 'down' && g.state !== 'chase').sort((a, b) => far(a) - far(b));
    up[0]?.alarm(this, at);
  }

  /** Openings into the vault that no guard has noticed yet. */
  breaches(): { name: 'crack' | 'door'; at: Vec }[] {
    const out: { name: 'crack' | 'door'; at: Vec }[] = [];
    if (this.raised) return out;
    if (this.map.crackBroken && !this.breachSeen.crack) out.push({ name: 'crack', at: centre(this.map.crack) });
    const door = this.map.doors.find((d) => d.vault)!;
    // Not one that a guard opened: those shut by themselves.
    if (door.t >= 0.5 && door.autoClose <= 0 && !this.breachSeen.door) out.push({ name: 'door', at: centre(door) });
    return out;
  }

  raise(by: Guard): void {
    this.raised = true;
    // The wall is whole and the door was still locked: it can only have been the
    // tunnel. They reason from what is in front of them, never from where you are.
    const tunnel = !this.map.crackBroken && !this.picked;
    const mouth = centre(this.level.tunnelMouth);
    this.emit({ type: 'raised', x: by.x, z: by.z, guard: by.name, tunnel });
    this.guards.forEach((g, i) => {
      if (g.state === 'down') return;
      g.raise(tunnel && i === this.guards.length - 1 ? mouth : undefined);
      if (tunnel && g !== by) g.alarm(this, mouth);
    });
    by.alarm(this, centre(this.map.crown));
  }

  // --- Light --------------------------------------------------------------

  /** All the light at a spot: wall torches plus the one in your hand. */
  lightAt(x: number, z: number): number {
    let l = this.light.at(x, z);
    const p = this.player;
    if (p.torch && !this.map.blocked(p.x, p.z, x, z)) {
      l += falloff(Math.hypot(x - p.x, z - p.z), CONFIG.light.handRadius) * CONFIG.light.handPower;
    }
    return Math.min(1, l);
  }
  lightOnBody(): number { return this.lightAt(this.player.x, this.player.z); }
  lightOnHead(): number { const h = this.head(); return this.lightAt(h.x, h.z); }
  /** What the gem shows: the brightest part of you. */
  gem(): number { return Math.max(this.lightOnBody(), this.lightOnHead()); }

  head(): Vec {
    const p = this.player;
    return { x: p.x + Math.cos(p.yaw) * p.lean, z: p.z - Math.sin(p.yaw) * p.lean };
  }

  relight(i: number): void {
    const t = this.light.torches[i];
    t.lit = true;
    t.noticed = false;
    this.say('relight', t);
  }

  // --- Sound --------------------------------------------------------------

  /** How far a noise carries towards a spot: half as far through a wall or a shut door. */
  carries(from: Vec, to: Vec, radius: number): number {
    return this.map.blocked(from.x, from.z, to.x, to.z, false) ? radius * CONFIG.noise.wallFactor : radius;
  }

  makeNoise(at: Vec, radius: number, kind: NoiseKind): void {
    this.noise = { radius, at: this.time };
    for (const g of this.guards) {
      const r = this.carries(at, g, radius), d = Math.hypot(g.x - at.x, g.z - at.z);
      if (d < r) g.hear(at, 1 - d / r, kind);
    }
  }

  // --- You ----------------------------------------------------------------

  private move(input: Input, dt: number): void {
    const p = this.player, c = CONFIG.player;
    p.px = p.x; p.pz = p.z; p.peye = p.eye; p.plean = p.lean;
    p.yaw = wrap(input.yaw);
    const here = tileOf(p.x, p.z);
    // The tunnel is too low to stand in, and that includes its lip.
    const low = [-1, 1].some((sx) => [-1, 1].some((sz) => {
      const t = tileOf(p.x + sx * c.radius, p.z + sz * c.radius);
      return this.map.isTunnel(t.x, t.y);
    }));
    p.crouched = input.crouch || low;
    if (p.torch && this.map.isTunnel(here.x, here.y)) this.toggleTorch();
    let r = input.right, a = input.ahead;
    const len = Math.hypot(r, a);
    if (len > 1) { r /= len; a /= len; }
    const top = p.crouched ? c.crouchSpeed : input.run ? c.runSpeed : c.walkSpeed;
    const fx = forwardX(p.yaw), fz = forwardZ(p.yaw);
    const wx = (fx * a - fz * r) * top, wz = (fz * a + fx * r) * top;
    const dvx = wx - p.vx, dvz = wz - p.vz, dv = Math.hypot(dvx, dvz);
    const gain = (Math.max(top, Math.hypot(p.vx, p.vz)) / c.accelTime) * dt;
    if (dv <= gain) { p.vx = wx; p.vz = wz; } else { p.vx += (dvx / dv) * gain; p.vz += (dvz / dv) * gain; }
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    this.map.resolve(p, c.radius, p.crouched);
    const moved = Math.hypot(p.x - p.px, p.z - p.pz);
    // Sliding along a wall is as slow as it looks.
    if (moved < Math.hypot(p.vx, p.vz) * dt * 0.98) { p.vx = (p.x - p.px) / dt; p.vz = (p.z - p.pz) / dt; }
    p.walked += moved;
    p.eye = approach(p.eye, p.crouched ? c.eyeCrouch : c.eyeStand, dt * 5);

    const want = input.lean * c.lean;
    let room = 0;
    const rx = Math.cos(p.yaw) * Math.sign(want), rz = -Math.sin(p.yaw) * Math.sign(want);
    for (; room < Math.abs(want); room += 0.05) {
      const at = { x: p.x + rx * (room + 0.05), z: p.z + rz * (room + 0.05) }, was = { ...at };
      this.map.resolve(at, 0.16, p.crouched);
      if (Math.hypot(at.x - was.x, at.z - was.z) > 0.001) break;
    }
    p.lean = approach(p.lean, Math.sign(want) * Math.min(room, Math.abs(want)), (c.lean / c.leanTime) * dt);

    const n = CONFIG.noise, speed = moved / dt;
    this.stride += moved;
    const kind = p.crouched ? [n.crouch, n.strideCrouch] : speed > c.walkSpeed * 1.15 ? [n.run, n.strideRun] : [n.walk, n.strideWalk];
    if (speed < 0.2) this.stride = Math.min(this.stride, kind[1] * 0.5);
    if (this.stride >= kind[1]) {
      this.stride = 0;
      const factor = this.map.stepFactor(p.x, p.z);
      const clink = !p.crown || p.crouched ? 0 : kind[0] === n.run ? n.clinkRun : n.clinkWalk;
      const radius = Math.max(kind[0] * factor, clink);
      this.makeNoise(p, radius, 'step');
      this.emit({ type: 'step', x: p.x, z: p.z, loudness: Math.min(1, radius / n.run), clink: clink > 0, moss: factor < 1, crouched: p.crouched });
    }
  }

  private toggleTorch(): void {
    const p = this.player, t = tileOf(p.x, p.z);
    if (!p.torch && this.map.isTunnel(t.x, t.y)) return;
    p.torch = !p.torch;
    this.say('torch', p);
  }

  /** What the use key would do now, or null. The HUD shows it. */
  action(): Action | null {
    const p = this.player;
    const from = this.head();
    const reachable = (g: Guard) => {
      const d = Math.hypot(g.x - p.x, g.z - p.z);
      if (g.state === 'down' || g.state === 'chase' || d > CONFIG.guard.takedownReach) return false;
      const behind = Math.abs(wrap(yawTo(p.x - g.x, p.z - g.z) - g.yaw - Math.PI));
      return behind <= (CONFIG.guard.takedownArc / 2) * (Math.PI / 180) && !this.map.blocked(p.x, p.z, g.x, g.z);
    };
    const guard = this.guards.find(reachable);
    if (guard) return { kind: 'takedown', guard };
    let best: Action | null = null, score = Infinity;
    const offer = (at: Vec, action: Action, reach: number = CONFIG.player.reach) => {
      const dx = at.x - p.x, dz = at.z - p.z, d = Math.hypot(dx, dz);
      const facing = d < 0.3 ? 1 : (dx * forwardX(p.yaw) + dz * forwardZ(p.yaw)) / d;
      if (d > reach || facing < 0.55 || d - facing >= score) return;
      // Reach to just short of it, so that a door or a crack does not hide itself.
      const k = Math.max(0, 1 - 0.3 / Math.max(d, 0.3));
      if (action.kind !== 'crack' && action.kind !== 'door' && this.map.blocked(from.x, from.z, p.x + dx * k, p.z + dz * k)) return;
      best = action;
      score = d - facing;
    };
    if (!p.crown) offer(centre(this.map.crown), { kind: 'crown' });
    if (!p.key) offer(this.keyHook(), { kind: 'key' });
    if (!p.prize) offer(centre(this.level.prize), { kind: 'prize' });
    if (!this.map.crackBroken) offer(centre(this.map.crack), { kind: 'crack' }, 2.2);
    for (const door of this.map.doors) offer(centre(door), { kind: 'door', door }, 2.1);
    this.light.torches.forEach((t, torch) => { if (t.lit) offer(t, { kind: 'snuff', torch }); });
    if (!best && p.crown) {
      const t = tileOf(p.x, p.z);
      if (t.x === this.map.start.x && t.y === this.map.start.y) best = { kind: 'exit' };
    }
    return best;
  }

  /** The key hangs on the east wall of its tile. */
  keyHook(): Vec { const c = centre(this.map.key); return { x: c.x + 0.9, z: c.z }; }

  private use(): void {
    const p = this.player, a = this.action();
    if (!a) return;
    switch (a.kind) {
      case 'takedown':
        a.guard.takeDown();
        this.takedowns++;
        this.say('takedown', a.guard);
        break;
      case 'crown': p.crown = true; this.say('crown', p); this.say('grind', centre(this.map.crown)); break;
      case 'key': p.key = true; this.say('key', p); break;
      case 'prize': p.prize = true; this.say('prize', p); break;
      case 'exit': this.phase = 'won'; this.say('won', p); break;
      case 'snuff': {
        const t = this.light.torches[a.torch];
        t.lit = false;
        t.noticed = false;
        this.say('snuff', t);
        break;
      }
      case 'crack': {
        if (this.swing > 0) return;
        this.swing = 0.7;
        const c = centre(this.map.crack);
        this.map.crackHits++;
        this.say('blow', c);
        this.makeNoise(p, CONFIG.noise.blow, 'blow');
        if (this.map.crackHits >= 3) {
          this.map.crackBroken = true;
          this.light.changed(this.map.crack);
          this.say('rubble', c);
        }
        break;
      }
      case 'door': {
        const d = a.door, c = centre(d);
        if (d.locked) {
          if (!p.key) { this.say('locked', c); return; }
          d.locked = false;
          this.picked = true;
          this.say('unlock', c);
        }
        if (d.open && this.inDoorway(d)) return;
        d.open = !d.open;
        d.autoClose = 0;
        this.say('door', c);
        this.makeNoise(c, CONFIG.noise.door, 'door');
      }
    }
  }

  // --- Doors --------------------------------------------------------------

  guardOpens(d: Door): void {
    d.locked = false;
    if (!d.open) { d.open = true; this.say('door', centre(d)); }
    // They shut what they opened. A door you left open stays open.
    d.autoClose = 1.5;
  }

  private inDoorway(d: Door): boolean {
    const c = centre(d);
    return [this.player, ...this.guards].some((e) => {
      const through = Math.abs(d.ns ? e.z - c.z : e.x - c.x), across = Math.abs(d.ns ? e.x - c.x : e.z - c.z);
      return through < 0.5 && across < 1.2;
    });
  }

  private stepDoors(dt: number): void {
    for (const d of this.map.doors) {
      if (d.open && d.autoClose > 0) {
        const c = centre(d);
        const near = this.guards.some((g) => g.state !== 'down' && Math.hypot(g.x - c.x, g.z - c.z) < 1.3);
        if (!near) d.autoClose -= dt;
        if (d.autoClose <= 0) {
          if (this.inDoorway(d)) d.autoClose = 0.5;
          else { d.open = false; d.autoClose = 0; this.say('door', c); }
        }
      }
      const shut = d.t < 0.5;
      // Someone stepping into a closing door holds it.
      if (!d.open && d.t >= 0.5 && d.t < 0.6 && this.inDoorway(d)) continue;
      d.t = approach(d.t, d.open ? 1 : 0, dt / 0.4);
      if (shut !== d.t < 0.5) this.light.changed(d);
    }
  }

  // --- Pebbles ------------------------------------------------------------

  private toss(pitch: number): void {
    const p = this.player;
    if (p.pebbles <= 0) return;
    p.pebbles--;
    const h = this.head(), up = clamp(pitch + 0.18, -1.2, 1.2), v = 10;
    const vx = forwardX(p.yaw) * Math.cos(up) * v, vz = forwardZ(p.yaw) * Math.cos(up) * v;
    this.pebbles.push({ x: h.x, y: p.eye - 0.1, z: h.z, px: h.x, py: p.eye - 0.1, pz: h.z, vx, vy: Math.sin(up) * v, vz, bounces: 0, rest: false });
    this.say('toss', p);
  }

  private stepPebbles(dt: number): void {
    for (const s of this.pebbles) {
      s.px = s.x; s.py = s.y; s.pz = s.z;
      if (s.rest) continue;
      s.vy -= 9.8 * dt;
      let hit = false;
      const bounce = (axis: 'x' | 'z', v: 'vx' | 'vz') => {
        s[axis] += s[v] * dt;
        if (!this.map.solidAt(s.x, s.z)) return;
        s[axis] -= s[v] * dt;
        s[v] *= -0.35;
        hit = true;
      };
      bounce('x', 'vx');
      bounce('z', 'vz');
      s.y += s.vy * dt;
      const t = tileOf(s.x, s.z), roof = this.map.isTunnel(t.x, t.y) ? 1.1 : 2.55;
      if (s.y > roof) { s.y = roof; s.vy = -Math.abs(s.vy) * 0.3; hit = true; }
      if (s.y < 0.05) { s.y = 0.05; s.vy = Math.abs(s.vy) * 0.35; s.vx *= 0.5; s.vz *= 0.5; hit = true; }
      if (!hit) continue;
      s.bounces++;
      if (Math.hypot(s.vx, s.vy, s.vz) < 0.8 || s.bounces > 6) { s.rest = true; s.y = 0.05; }
      if (s.bounces > 3) continue;
      this.say('tap', s);
      // Only the first knock is loud enough to matter.
      if (s.bounces === 1) this.makeNoise(s, CONFIG.noise.pebble, 'pebble');
    }
  }

  caught(by: Guard): void {
    if (this.phase !== 'playing') return;
    this.phase = 'caught';
    this.say('caught', by);
  }
}
