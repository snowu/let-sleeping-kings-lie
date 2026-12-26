import { Hearing, seems } from './hearing';
import { CONFIG } from './config';
import { Dead } from './dead';
import { Dreamer } from './dreamer';
import { type Frame, plinth } from './gallery';
import { Guard, GuardState, NoiseKind } from './guard';
import { Arrow, ArrowKind, fly } from './arrows';
import { Climb, Edge, aim, ceilingFor, overEdge } from './hook';
import { King } from './king';
import { LightField, falloff, handDrop, type WallTorch } from './light';
import { Door, Floor, ROOM, STOREY, Secret, VaultMap, Vec, centre, floorAt, tileOf } from './map';
import { Rng, approach, forwardX, forwardZ, wrap, yawTo } from './math';
import { flood } from './path';
import { Find, Level, vault01 } from './vault-01';

export interface Input {
  /** -1 … 1: right, and forward. */
  right: number; ahead: number;
  yaw: number; pitch: number;
  run: boolean; crouch: boolean;
  /** -1 left … 1 right. */
  lean: number;
  /** These three are true for one step only. */
  use: boolean; torch: boolean;
  /** Put the bow down without shooting. */
  ease: boolean;
  /** Held to draw the bow; letting go looses. */
  draw: boolean;
  /** Throw the grappling hook, or let yourself down. For one step only. */
  hook: boolean;
  /** Let go of the rope. For one step only. */
  drop: boolean;
  /** Roll the way you are moving, or ahead. For one step only. */
  roll: boolean;
  /** Change to this arrow. */
  arrow: ArrowKind | null;
}
export const idle = (yaw = 0): Input =>
  ({ right: 0, ahead: 0, yaw, pitch: 0, run: false, crouch: false, lean: 0, use: false, torch: false, ease: false, draw: false, hook: false, drop: false, roll: false, arrow: null });

export interface Player extends Vec {
  /** The height of your feet. */
  y: number;
  px: number; py: number; pz: number;
  /** How fast you are falling, upwards positive. */
  vy: number;
  climb: Climb | null;
  /** Hanging: where the hook holds. */
  hang: Required<Vec> | null;
  vx: number; vz: number;
  yaw: number;
  crouched: boolean;
  /** Seconds since the last roll began, and which way it went. */
  rolled: number; rollX: number; rollZ: number;
  /** Whose body you are dragging. */
  dragging: Guard | null;
  /** Seconds until your hands are free again. */
  busy: number;
  eye: number; peye: number;
  /** Metres leaned to the right, after walls have had their say. */
  lean: number; plean: number;
  torch: boolean;
  /** 0 to 1: how well your torch has caught. */
  flare: number;
  arrow: ArrowKind;
  quiver: Record<ArrowKind, number>;
  /** 0 at rest … 1 at full draw. */
  drawn: number;
  key: boolean; crown: boolean; prize: boolean;
  /** Soft boots, from a secret room. */
  boots: boolean;
  /** Metres walked, for the bob of the view. */
  walked: number;
}

export type HeistEvent = { x: number; z: number; y?: number } & (
  | { type: 'step'; loudness: number; clink: boolean; moss: boolean; crouched: boolean }
  | { type: 'guardStep' | 'body' | 'dark' | 'breach'; guard: string }
  | { type: 'fire' | 'swing' | 'missed' | 'aim' | 'throw' | 'call'; guard: string }
  | { type: 'land'; kind: ArrowKind; y: number }
  | { type: 'raised'; guard: string; tunnel: boolean }
  | { type: 'state'; guard: string; from: GuardState; to: GuardState }
  | { type: 'door' | 'locked' | 'unlock' | 'snuff' | 'relight' | 'blow' | 'rubble' | 'tap' | 'key' | 'crown' | 'prize' | 'takedown' | 'torch' | 'caught' | 'won' | 'pick' | 'grind' | 'thud' | 'draw' | 'loose' | 'hook' | 'climb' | 'lower' | 'fall' | 'creak' | 'roll' | 'pull' | 'grab' | 'scrape' | 'let go' | 'secret' | 'toll' | 'wind' | 'curtain' | 'hiss' }
  | { type: 'dreamer turns' | 'dreamer stirs' | 'woken' }
  | { type: 'dead hears' | 'dead shrinks' | 'dead breathes' | 'dead step' | 'taken' }
  | { type: 'king wakes' | 'king step' }
  | { type: 'fright'; guard: string }
  | { type: 'find'; name: string }
  | { type: 'enter'; frame: Frame }
);

export type Action =
  | { kind: 'takedown'; guard: Guard } | { kind: 'pull'; guard: Guard } | { kind: 'drag'; guard: Guard } | { kind: 'let go'; guard: Guard } | { kind: 'crown' } | { kind: 'key' } | { kind: 'prize' } | { kind: 'exit' }
  | { kind: 'door'; door: Door } | { kind: 'crack' } | { kind: 'arrow'; arrow: Arrow } | { kind: 'snuff'; torch: number } | { kind: 'light'; torch: number }
  | { kind: 'secret'; secret: Secret } | { kind: 'find'; find: Find } | { kind: 'enter'; frame: Frame } | { kind: 'crown stand'; frame: Frame } | { kind: 'curtain'; frame: Frame };

/** Thrown at where you were. Move, and it goes by. */
export interface Knife extends Required<Vec> { px: number; py: number; pz: number; vx: number; vy: number; vz: number; by: Guard; left: number }

/** One attempt at one vault. Rules only: no three.js, no DOM, no clock. */
export class Heist {
  readonly map: VaultMap;
  readonly light: LightField;
  readonly guards: Guard[];
  readonly dreamers: Dreamer[];
  readonly dead: Dead[];
  readonly king: King | null;
  readonly player: Player;
  readonly arrows: Arrow[] = [];
  /** Knives in the air. */
  readonly knives: Knife[] = [];
  /** Every ledge the hook can catch. The hook works them out once. */
  edges?: Edge[];
  /** Arrows shot, for the result. */
  loosed = 0;
  private eased = false;
  private fireLeft = 0;
  readonly random: Rng;
  phase: 'playing' | 'caught' | 'won' = 'playing';
  time = 0;
  timesSeen = 0;
  /** When a guard last called the others. */
  called = -9;
  /** 0 with the crown on it … 1 when the empty pedestal has ground all the way up. */
  pedestal = 0;
  /** They know the crown is gone. */
  raised = false;
  /** When the crown set the great bell ringing. */
  private alarmed = -Infinity;
  /** You turned the key in the vault door yourself, so it stands unlocked. */
  private picked = false;
  /** Ways into the vault that a guard has already remarked on. */
  readonly breachSeen = { crack: false, door: false };
  takedowns = 0;
  /** How many frights the guards have had. Each leaves them sharper. */
  wary = 0;
  /** The last noise you made, for the HUD: how far it carried, and when. */
  noise = { radius: 0, at: -10 };
  events: HeistEvent[] = [];
  private stride = 0;
  private swing = 0;
  private scraped = 0;

  /** How noises reach the guards and the dead. */
  private readonly hearing: Hearing;

  constructor(readonly level: Level = vault01(), seed = 1) {
    this.map = level.map;
    this.hearing = new Hearing(level.map);
    this.light = new LightField(level.map, level.torches, level.id, level.patrols.filter((p) => p.lantern).map((p) => (centre({ floor: p.floor, ...p.points[0] }))), level.moonFrom);
    this.random = new Rng(seed);
    this.guards = level.patrols.map((p) => new Guard(p.name, p.points.map((t) => centre({ floor: p.floor, ...t })), p.loop, (p.raised ?? []).map((t) => centre({ floor: p.floor, ...t }))));
    this.dreamers = (level.dreamers ?? []).map((d) => new Dreamer(d));
    this.dead = (level.dead ?? []).map((d) => new Dead(d.name, d.points));
    this.king = level.king ? new King(level.king.at, level.king.yaw) : null;
    let lanterns = 0;
    level.patrols.forEach((p, i) => { if (p.lantern) this.guards[i].lantern = lanterns++; });
    const s = centre(level.map.start);
    this.player = {
      x: s.x, y: s.y ?? 0, z: s.z, px: s.x, py: s.y ?? 0, pz: s.z, vy: 0, climb: null, hang: null, vx: 0, vz: 0, yaw: level.facing ?? -Math.PI / 2, crouched: false, rolled: 9, rollX: 0, rollZ: 0, busy: 0, dragging: null,
      eye: CONFIG.player.eyeStand, peye: CONFIG.player.eyeStand, lean: 0, plean: 0,
      torch: false, flare: 0, arrow: 'water', quiver: { ...CONFIG.bow.quiver }, drawn: 0, key: false, crown: false, prize: false, boots: false, walked: 0,
    };
  }

  emit(e: HeistEvent): void { this.events.push(e); }
  private say(type: 'door' | 'locked' | 'unlock' | 'snuff' | 'relight' | 'blow' | 'rubble' | 'tap' | 'key' | 'crown' | 'prize' | 'takedown' | 'torch' | 'caught' | 'won' | 'pick' | 'grind' | 'thud' | 'draw' | 'loose' | 'hook' | 'climb' | 'lower' | 'fall' | 'creak' | 'roll' | 'pull' | 'grab' | 'scrape' | 'let go' | 'secret' | 'toll' | 'wind' | 'curtain' | 'hiss', at: Vec): void {
    this.emit({ type, x: at.x, y: at.y, z: at.z });
  }

  step(input: Input): void {
    const dt = CONFIG.step;
    this.events = [];
    if (this.phase !== 'playing') return;
    this.time += dt;
    if (this.level.frames || this.level.dreamers) input = { ...input, draw: false, hook: false, arrow: null, torch: input.torch && !this.level.dreamers };
    this.swing -= dt;
    this.burn(dt);
    if (this.player.busy > 0) {
      this.player.busy -= dt;
      input = { ...input, right: 0, ahead: 0, roll: false, use: false, hook: false, draw: false, crouch: true };
    }
    if (this.player.dragging) {
      // Rolling, or reaching for anything else, lets go. Then you are free to do it.
      if (input.roll || input.hook || input.draw || input.torch) this.release();
      else input = { ...input, run: false, crouch: true, lean: 0 };
    }
    if (this.player.climb) this.haul(input, dt); else if (this.player.hang) this.dangle(input, dt); else this.move(input, dt);
    if (input.hook) this.throwHook(input);
    if (input.drop && (this.player.climb || this.player.hang)) this.letGo();
    if (input.torch) this.toggleTorch();
    this.bow(input, dt);
    if (input.use) this.use();
    for (const a of this.arrows) fly(this, a, dt);
    for (let i = this.arrows.length - 1; i >= 0; i--) if (this.arrows[i].gone) this.arrows.splice(i, 1);
    this.stepKnives(dt);
    if (this.light.fire.lit) {
      this.fireLeft -= dt;
      // It takes hold in half a second, and sinks for the last three.
      this.light.stoke(Math.min(0.4 + (CONFIG.bow.fireTime - this.fireLeft) * 1.2, 0.1 + this.fireLeft * 0.3));
      if (this.fireLeft <= 0) this.light.fire.lit = false;
    }
    this.stepDoors(dt);
    this.stepPedestal(dt);
    this.stepBell(dt);
    for (const g of this.guards) g.step(this, dt);
    for (const d of this.dead) { d.step(this, dt); if (this.phase !== 'playing') return; }
    this.king?.step(this, dt);
    if (this.phase !== 'playing') return;
    for (const d of this.dreamers) { d.step(this, dt); if (this.phase !== 'playing') return; }
  }

  /** Someone has seen you, and so the king turns in his sleep. */
  wakeDream(by: Dreamer): void {
    this.phase = 'caught';
    this.emit({ type: 'woken', x: by.x, z: by.z });
  }

  /** Your torch takes hold. Where the dead walk, run with it and it all but blows out. */
  private burn(dt: number): void {
    const p = this.player, c = CONFIG.dead, fast = this.dead.length > 0 && Math.hypot(p.vx, p.vz) > CONFIG.player.walkSpeed * 1.15;
    p.flare = approach(p.flare, fast ? c.gutters : 1, dt * (fast ? 2.2 : 1.6));
  }

  /** Cold hands. */
  taken(by: Dead | King): void {
    this.phase = 'caught';
    this.emit({ type: 'taken', x: by.x, y: by.y, z: by.z });
  }

  /** Nothing burns near the First King. */
  smother(by: Required<Vec>, radius: number): void {
    const near = (t: Vec) => Math.abs((t.y ?? 0) - by.y) < 1 && Math.hypot(t.x - by.x, t.z - by.z) < radius;
    for (const t of this.light.torches) if (t.lit && !t.hearth && near(t)) this.snuff(t);
    if (this.light.fire.lit && near(this.light.fire)) this.fireLeft = Math.min(this.fireLeft, 0.6);
  }

  /** He leans on a door until it gives. */
  shove(d: Door): void { d.locked = false; d.open = true; d.autoClose = 0; this.say('door', centre(d)); }

  throwKnife(by: Guard): void {
    const p = this.player, from = { x: by.x, y: by.y + 1.5, z: by.z }, dx = p.x - from.x, dy = p.y + p.eye * 0.6 - from.y, dz = p.z - from.z;
    const d = Math.hypot(dx, dy, dz) || 1, v = CONFIG.guard.knifeSpeed;
    this.knives.push({ ...from, px: from.x, py: from.y, pz: from.z, vx: (dx / d) * v, vy: (dy / d) * v, vz: (dz / d) * v, by, left: 2 });
    this.emit({ type: 'throw', ...from, guard: by.name });
  }

  private stepKnives(dt: number): void {
    const p = this.player;
    for (let i = this.knives.length - 1; i >= 0; i--) {
      const k = this.knives[i];
      k.px = k.x; k.py = k.y; k.pz = k.z;
      k.x += k.vx * dt; k.y += k.vy * dt; k.z += k.vz * dt;
      k.left -= dt;
      if (Math.hypot(k.x - p.x, k.z - p.z) < CONFIG.player.radius + 0.05 && k.y > p.y && k.y < p.y + p.eye + 0.2) { this.knives.splice(i, 1); this.caught(k.by); return; }
      const stuck = this.map.buried(k.x, k.y, k.z);
      if (stuck) this.say('tap', k);
      if (stuck || k.left <= 0) this.knives.splice(i, 1);
    }
  }

  /** Leave the body here. In the leaves, nobody will find it. */
  release(): void {
    const g = this.player.dragging;
    if (!g) return;
    this.player.dragging = null;
    const t = tileOf(g.x, g.z);
    g.stowed = !g.floor && this.map.isBush(t.x, t.y);
    this.say('let go', g);
  }

  /** The body scrapes along, louder on gravel and boards. Called as it moves. */
  scrape(g: Guard, moved: number): void {
    this.scraped += moved;
    if (this.scraped < CONFIG.noise.strideDrag) return;
    this.scraped = 0;
    this.say('scrape', g);
    this.makeNoise(g, CONFIG.noise.drag * this.map.stepFactor(g.x, g.z, g.floor), 'step');
  }

  // --- The vault ----------------------------------------------------------

  /** Lifting the crown is never free: however you got in, someone comes to look. */
  private stepPedestal(dt: number): void {
    if (!this.player.crown || this.pedestal >= 1 || this.level.dreamers) return;
    this.pedestal = Math.min(1, this.pedestal + dt / CONFIG.pedestalTime);
    if (this.pedestal < 1) return;
    const at = centre(this.map.crown);
    this.say('thud', at);
    this.wakeDead(at, CONFIG.dead.grind);
    if (this.king) {
      // The guards feel it through the floor. None of them goes down there to look.
      this.king.wake(this);
      this.raised = true;
      for (const g of this.guards) if (g.state !== 'down') g.raise();
      return;
    }
    this.map.guardsUnlock = true;
    if (this.raised) return;
    // The nearest on foot goes. The other keeps to their round, so the way out is never simply empty.
    if (this.level.bell) {
      // Everyone hears that. Those with a gate to watch go and watch it. The rest climb.
      this.alarmed = this.time;
      this.raised = true;
      this.emit({ type: 'raised', x: at.x, y: at.y, z: at.z, guard: '', tunnel: false });
      this.level.patrols.forEach((p, i) => { this.guards[i]?.raise(); if (!p.raised) this.guards[i]?.alarm(this, at); });
      return;
    }
    const steps = flood(this.map, this.map.crown);
    const far = (g: Guard) => { const t = tileOf(g.x, g.z); return steps.get(this.map.id(t.x, t.y))?.steps ?? Infinity; };
    const up = this.guards.filter((g) => !g.floor && g.state !== 'down' && g.state !== 'chase').sort((a, b) => far(a) - far(b));
    up[0]?.alarm(this, at);
  }

  /** Openings into the vault that no guard has noticed yet. */
  breaches(): { name: 'crack' | 'door'; at: Vec }[] {
    const out: { name: 'crack' | 'door'; at: Vec }[] = [];
    if (this.raised) return out;
    if (this.map.crackBroken && !this.breachSeen.crack) out.push({ name: 'crack', at: centre(this.map.crack) });
    const door = this.map.doors.find((d) => d.vault);
    // Not one that a guard opened: those shut by themselves.
    if (door && door.t >= 0.5 && door.autoClose <= 0 && !this.breachSeen.door) out.push({ name: 'door', at: centre(door) });
    return out;
  }

  raise(by: Guard): void {
    this.raised = true;
    // The wall is whole and the door was still locked: it can only have been the
    // tunnel. They reason from what is in front of them, never from where you are.
    const tunnel = !!this.level.tunnelMouth && !this.map.crackBroken && !this.picked;
    const mouth = centre(this.level.tunnelMouth ?? this.map.crown);
    this.emit({ type: 'raised', x: by.x, z: by.z, guard: by.name, tunnel });
    const told = this.hearShout(by);
    for (const g of this.guards) {
      if (g.state === 'down') continue;
      g.raise(tunnel && g.name === this.level.tunnelGuard ? mouth : undefined);
      if (tunnel && !g.floor && told.includes(g)) g.alarm(this, mouth);
    }
    by.alarm(this, centre(this.map.crown));
  }

  // --- Light --------------------------------------------------------------

  /** All the light at a spot: wall torches plus the one in your hand. */
  lightAt(x: number, z: number, floor: Floor = 0): number {
    let l = this.light.at(x, z, floor);
    const p = this.player;
    const hand = this.handLight();
    const y = floor * STOREY;
    if (hand.power && !this.map.hidden(p, 1.4, { x, y, z }, 0.01)) l += falloff(Math.hypot(x - p.x, z - p.z, handDrop(p.y, y)), hand.radius) * hand.power;
    return Math.min(1, l);
  }
  /** What you are holding that burns: your torch, or a fire arrow on the string. */
  handLight(): { radius: number; power: number } {
    const p = this.player, { light, bow } = CONFIG;
    if (p.torch) return { radius: light.handRadius, power: light.handPower * p.flare };
    return { radius: bow.nockRadius, power: p.arrow === 'fire' && p.drawn > 0 ? bow.nockPower * Math.min(1, 0.4 + p.drawn) : 0 };
  }
  floor(): Floor { const p = this.player; return this.map.storey(p.x, p.z, p.y); }
  lightOnBody(): number { return this.lightOn(this.player.x, this.player.z); }
  lightOnHead(): number { const h = this.head(); return this.lightOn(h.x, h.z); }
  /** On the stairs the light of one storey runs into the next, as the shader draws it. */
  private lightOn(x: number, z: number): number {
    if (!this.map.onStairs(this.player)) return this.lightAt(x, z, this.floor());
    const up = (this.player.y + 0.05) / STOREY, f = Math.floor(up);
    return this.lightAt(x, z, f) * (1 - up + f) + this.lightAt(x, z, f + 1) * (up - f);
  }
  /** What the gem shows: the brightest part of you. */
  gem(): number { return Math.max(this.lightOnBody(), this.lightOnHead()); }

  head(): Required<Vec> {
    const p = this.player;
    return { x: p.x + Math.cos(p.yaw) * p.lean, y: p.y, z: p.z - Math.sin(p.yaw) * p.lean };
  }

  relight(i: number): void {
    const t = this.light.torches[i];
    t.lit = true;
    t.noticed = false;
    this.say('relight', t);
  }

  // --- Sound --------------------------------------------------------------

  /** How far off a noise seems to someone at `to`, by the same rules that bring sounds to your ears. */
  seems(from: Vec, to: Vec): number {
    this.noiseFrom(from);
    return seems(this.hearing.hear(to));
  }

  /** Who hears this guard shout. It goes round corners and through things like any noise, and the great bell drowns it. */
  hearShout(by: Guard): Guard[] {
    if (this.tolling()) return [];
    const far = CONFIG.guard.shoutRadius;
    // From the mouth, not the boots.
    this.hearing.listen({ x: by.x, y: by.y + 1.6, z: by.z });
    return this.guards.filter((g) => g !== by && g.state !== 'down' && Math.hypot(g.x - by.x, g.z - by.z, g.y - by.y) < far && seems(this.hearing.hear(g)) < far);
  }

  private noiseFrom(at: Vec): void {
    const y = at.y ?? 0;
    this.hearing.listen({ x: at.x, y: Math.min(y + 0.5, Math.max(y, floorAt(y) * STOREY + ROOM)), z: at.z });
  }

  /** Seconds into the ringing of the great bell, or 0. It rings by the clock, and again when the crown goes. */
  tolling(): number {
    const b = this.level.bell;
    if (!b) return 0;
    const since = this.time - b.first, by = since < 0 ? Infinity : since % b.every, alarm = this.time - this.alarmed;
    return alarm <= b.lasts ? Math.max(alarm, 1e-6) : by <= b.lasts ? Math.max(by, 1e-6) : 0;
  }

  /** The clock winds itself up, and then the bell strikes. */
  private stepBell(dt: number): void {
    const b = this.level.bell;
    if (!b) return;
    const until = (t: number) => (t < b.first ? b.first - t : b.every - ((t - b.first) % b.every));
    if (until(this.time) <= b.warns && until(this.time - dt) > b.warns) this.say('wind', b.at);
    const now = this.tolling(), every = CONFIG.bellStrike;
    if (now && (now <= dt || Math.floor(now / every) > Math.floor((now - dt) / every))) this.say('toll', b.at);
  }

  makeNoise(at: Vec, radius: number, kind: NoiseKind): void {
    // While the great bell rings, nobody hears anything else.
    if (this.tolling()) { this.noise = { radius: 0, at: this.time }; return; }
    const t = tileOf(at.x, at.z), floor = floorAt(at.y ?? 0);
    if (this.map.zone(t.x, t.y, floor) === 'chapel' && !this.map.outside(t.x, t.y, floor)) radius *= CONFIG.noise.echoFactor;
    this.noise = { radius, at: this.time };
    this.noiseFrom(at);
    for (const g of this.guards) {
      // Nothing makes a noise seem nearer than it is.
      if (Math.hypot(g.x - at.x, g.z - at.z, g.y - (at.y ?? 0)) > radius + 1) continue;
      const d = seems(this.hearing.hear(g));
      if (d < radius) g.hear(at, 1 - d / radius, kind);
    }
    this.wakeDead(at, radius * CONFIG.dead.ears);
  }

  /** Everything a guard would hear of you, the dead hear from further off. */
  private wakeDead(at: Vec, radius: number): void {
    for (const d of this.dead) {
      const far = Math.hypot(d.x - at.x, d.z - at.z, d.y - (at.y ?? 0));
      if (far < radius + 1 && seems(this.hearing.hear(d)) < radius) d.hear(this, at, far);
    }
  }

  // --- You ----------------------------------------------------------------

  private move(input: Input, dt: number): void {
    const p = this.player, c = CONFIG.player;
    p.px = p.x; p.py = p.y; p.pz = p.z; p.peye = p.eye; p.plean = p.lean;
    p.yaw = wrap(input.yaw);
    const here = tileOf(p.x, p.z), floor = this.floor();
    // The tunnel is too low to stand in, and that includes its lip.
    const low = [-1, 1].some((sx) => [-1, 1].some((sz) => {
      const t = tileOf(p.x + sx * c.radius, p.z + sz * c.radius);
      return this.map.isTunnel(t.x, t.y, floor);
    }));
    p.rolled += dt;
    if (input.roll && !low && p.vy === 0 && p.rolled >= c.rollEvery) this.roll(input);
    const rolling = p.rolled < c.rollTime, rising = !rolling && p.rolled < c.rollTime + c.rollRise;
    p.crouched = input.crouch || low || rolling || rising;
    if (p.torch && (this.map.isTunnel(here.x, here.y, floor) || (p.crouched && this.map.isWater(p.x, p.z, p.y)))) this.toggleTorch();
    let r = input.right, a = input.ahead;
    const len = Math.hypot(r, a);
    if (len > 1) { r /= len; a /= len; }
    const top = p.dragging ? c.dragSpeed : p.crouched ? c.crouchSpeed : input.run && p.drawn === 0 ? c.runSpeed : c.walkSpeed;
    const fx = forwardX(p.yaw), fz = forwardZ(p.yaw);
    const wx = (fx * a - fz * r) * top, wz = (fz * a + fx * r) * top;
    const dvx = wx - p.vx, dvz = wz - p.vz, dv = Math.hypot(dvx, dvz);
    // Eased, not ramped: quick to answer, with no hard edge at either end.
    const ease = 1 - Math.exp(-dt / (len > 0 ? c.startTime : c.stopTime));
    // A roll bursts off and runs out into a creep.
    const burst = c.rollSpeed * (1.4 - 0.8 * (p.rolled / c.rollTime));
    if (rolling) { p.vx = p.rollX * burst; p.vz = p.rollZ * burst; } else if (dv < 0.02) { p.vx = wx; p.vz = wz; } else { p.vx += dvx * ease; p.vz += dvz * ease; }
    const wasX = p.x, wasZ = p.z;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    // Creeping, you never step off an edge by mistake. Walking, you do.
    if (p.crouched && !rolling && p.vy === 0 && p.y > 0 && overEdge(this, p.x, p.z, p.y) && !overEdge(this, wasX, wasZ, p.y)) {
      if (!overEdge(this, wasX, p.z, p.y)) p.x = wasX;
      else if (!overEdge(this, p.x, wasZ, p.y)) p.z = wasZ;
      else { p.x = wasX; p.z = wasZ; }
    }
    this.map.resolve(p, c.radius, p.crouched, floor);
    this.fall(dt);
    const moved = Math.hypot(p.x - p.px, p.z - p.pz);
    // Sliding along a wall is as slow as it looks.
    if (moved < Math.hypot(p.vx, p.vz) * dt * 0.98) { p.vx = (p.x - p.px) / dt; p.vz = (p.z - p.pz) / dt; }
    if (!rolling) p.walked += moved;
    // The view dips and slides. It never tumbles.
    this.settle(rolling ? c.eyeCrouch * 0.6 : p.crouched ? c.eyeCrouch : c.eyeStand, dt);

    const want = input.lean * c.lean;
    let room = 0;
    const rx = Math.cos(p.yaw) * Math.sign(want), rz = -Math.sin(p.yaw) * Math.sign(want);
    for (; room < Math.abs(want); room += 0.05) {
      const at = { x: p.x + rx * (room + 0.05), y: p.y, z: p.z + rz * (room + 0.05) }, was = { ...at };
      this.map.resolve(at, 0.16, p.crouched, floor);
      if (Math.hypot(at.x - was.x, at.z - was.z) > 0.001) break;
    }
    p.lean += (Math.sign(want) * Math.min(room, Math.abs(want)) - p.lean) * (1 - Math.exp((-dt * 2.5) / c.leanTime));

    const n = CONFIG.noise, speed = moved / dt;
    if (rolling) this.stride = 0; else this.stride += moved;
    const kind = p.crouched ? [n.crouch, n.strideCrouch] : speed > c.walkSpeed * 1.15 ? [n.run, n.strideRun] : [n.walk, n.strideWalk];
    if (speed < 0.2) this.stride = Math.min(this.stride, kind[1] * 0.5);
    if (this.stride >= kind[1] && p.vy === 0) {
      this.stride = 0;
      const factor = this.map.stepFactor(p.x, p.z, floor) * (p.boots ? n.bootFactor : 1) * (!p.crouched && this.map.isWater(p.x, p.z, p.y) ? n.waterFactor : 1);
      const clink = !p.crown || p.crouched ? 0 : kind[0] === n.run ? n.clinkRun : n.clinkWalk;
      const radius = Math.max(kind[0] * factor, clink);
      this.makeNoise(p, radius, 'step');
      this.emit({ type: 'step', x: p.x, y: p.y, z: p.z, loudness: Math.min(1, radius / n.run), clink: clink > 0, moss: factor < 1, crouched: p.crouched });
    }
  }

  /** Your eyes come to a new height quickly, then gently. */
  private settle(eye: number, dt: number): void {
    const p = this.player;
    p.eye += (eye - p.eye) * (1 - Math.exp(-dt / CONFIG.player.eyeTime));
  }

  private roll(input: Input): void {
    const p = this.player, r = input.right, a = input.right || input.ahead ? input.ahead : 1, len = Math.hypot(r, a), n = CONFIG.noise;
    const fx = forwardX(p.yaw), fz = forwardZ(p.yaw);
    p.rollX = (fx * a - fz * r) / len;
    p.rollZ = (fz * a + fx * r) / len;
    p.rolled = 0;
    p.drawn = 0;
    this.eased = true;
    this.say('roll', p);
    this.makeNoise(p, Math.max(n.roll * this.map.stepFactor(p.x, p.z, this.floor()) * (p.boots ? n.bootFactor : 1), p.crown ? n.clinkWalk : 0), 'step');
  }

  /** Crouched among leaves, with nothing burning in your hand. */
  inLeaves(): boolean {
    const p = this.player, t = tileOf(p.x, p.z);
    return p.crouched && p.y === 0 && !p.climb && !p.hang && !this.handLight().power && this.map.isBush(t.x, t.y);
  }

  /** Down through an opening. Land on a guard and they will not get up. */
  private fall(dt: number): void {
    const p = this.player, ground = this.map.ground(p.x, p.z, p.y);
    // Up and down the stairs, a step at a time.
    if (this.map.stairs && p.vy === 0 && Math.abs(p.y - ground) < 0.5) { p.y = ground; return; }
    if (p.y <= ground && p.vy === 0) return;
    p.vy -= CONFIG.gravity * dt;
    p.y += p.vy * dt;
    // Against the floor you were above, not the one you are at now: in one step of
    // a fast fall you can pass right through the boards.
    if (p.y > ground) return;
    p.y = ground;
    const hard = p.vy < -4, storeys = Math.max(1, Math.round((p.vy * p.vy) / (2 * CONFIG.gravity) / STOREY));
    p.vy = 0;
    if (!hard) return;
    const under = this.guards.find((g) => g.state !== 'down' && g.y === p.y && Math.hypot(g.x - p.x, g.z - p.z) < 0.9);
    if (under) {
      under.takeDown();
      this.takedowns++;
      this.say('takedown', under);
    }
    this.say('fall', p);
    this.makeNoise(p, p.crouched || under ? CONFIG.noise.fallCrouched : CONFIG.noise.fall + (storeys - 1) * CONFIG.noise.fallFurther, 'door');
  }

  /** What the hook would do now. The HUD and the crosshair show it. */
  hookAim(yaw: number, pitch: number): Climb | null { return this.player.vy === 0 && !this.level.frames && !this.level.dreamers ? aim(this, yaw, pitch) : null; }

  private throwHook(input: Input): void {
    const p = this.player;
    // Again while on the rope: let go.
    if (p.climb) { this.letGo(); return; }
    const climb = this.hookAim(input.yaw, input.pitch);
    if (!climb) return;
    if (p.torch) this.toggleTorch();
    p.climb = climb;
    p.hang = null;
    p.vx = p.vz = 0;
    p.drawn = 0;
    if (climb.kind === 'down') { this.say('lower', p); return; }
    this.say('hook', climb.anchor);
    this.makeNoise(climb.anchor, CONFIG.noise.hook, 'door');
    if (p.crown) this.makeNoise(p, CONFIG.noise.clinkWalk, 'step');
  }

  /** On the rope: hands full, and in plain view of anyone who looks. */
  private haul(input: Input, dt: number): void {
    const p = this.player, climb = p.climb!, c = CONFIG.player;
    p.px = p.x; p.py = p.y; p.pz = p.z; p.peye = p.eye; p.plean = p.lean;
    p.yaw = wrap(input.yaw);
    p.lean = approach(p.lean, 0, (c.lean / c.leanTime) * dt);
    p.crouched = true;
    this.settle(c.eyeCrouch, dt);
    // The rope takes up the slack, then pulls, then sets you down.
    climb.time = (climb.time ?? 0) + dt;
    const end = climb.points.at(-1), near = end ? Math.hypot(end.x - p.x, end.y - p.y, end.z - p.z) : 0;
    const pull = Math.min(1, 0.2 + climb.time * 3.5, 0.3 + near * 0.6);
    let left = (climb.kind === 'down' ? CONFIG.hook.lowerSpeed : CONFIG.hook.speed) * pull * dt;
    while (left > 0 && climb.points.length) {
      const to = climb.points[0], dx = to.x - p.x, dy = to.y - p.y, dz = to.z - p.z, d = Math.hypot(dx, dy, dz);
      const k = d <= left ? 1 : left / d;
      p.x += dx * k; p.y += dy * k; p.z += dz * k;
      left -= d;
      if (k === 1) climb.points.shift();
    }
    // Down the rope onto a guard's head: as good as from behind, and quieter than jumping.
    if (climb.kind === 'down') this.landOn(1.9);
    if (climb.points.length) return;
    p.climb = null;
    this.stride = 0;
    if (climb.kind === 'cling' && p.y > this.map.ground(p.x, p.z, p.y) + 0.3) p.hang = climb.anchor;
  }

  /** On the rope with a guard's head just below: as good as from behind, and quieter than jumping. */
  private landOn(above: number): void {
    const p = this.player;
    const under = this.guards.find((g) => g.state !== 'down' && p.y >= g.y && p.y - g.y < above && Math.hypot(g.x - p.x, g.z - p.z) < 0.7);
    if (!under) return;
    under.takeDown();
    this.takedowns++;
    this.say('takedown', under);
  }

  private letGo(): void {
    this.player.climb = this.player.hang = null;
    this.player.vy = -0.01;
  }

  /** Hanging: still and silent, for as long as you like. Up and down the rope with forward and back. */
  private dangle(input: Input, dt: number): void {
    const p = this.player, c = CONFIG.player, ground = this.map.ground(p.x, p.z, p.y);
    p.px = p.x; p.py = p.y; p.pz = p.z; p.peye = p.eye; p.plean = p.lean;
    p.yaw = wrap(input.yaw);
    p.crouched = true;
    this.settle(c.eyeCrouch, dt);
    const top = Math.min(p.hang!.y - 0.5, ceilingFor(this.map, p.x, p.z, this.floor()));
    const want = p.y + input.ahead * CONFIG.hook.ropeSpeed * dt;
    p.y = Math.max(ground, input.ahead > 0 ? Math.max(p.y, Math.min(want, top)) : want);
    this.stride += Math.abs(p.y - p.py);
    if (this.stride >= CONFIG.noise.strideRope) {
      this.stride = 0;
      this.makeNoise(p, CONFIG.noise.creak, 'step');
      this.say('creak', p);
    }
    if (input.ahead < 0) this.landOn(1.4);
    if (p.y > ground) return;
    p.hang = null;
    this.stride = 0;
  }

  private toggleTorch(): void {
    const p = this.player, t = tileOf(p.x, p.z);
    if (!p.torch && this.map.isTunnel(t.x, t.y, this.floor())) return;
    if (!p.torch && p.crouched && this.map.isWater(p.x, p.z, p.y)) { this.say('hiss', p); return; }
    // The crown of the dead is cold. Nothing you could carry will burn beside it.
    if (!p.torch && p.crown && this.dead.length) { this.say('hiss', p); return; }
    p.torch = !p.torch;
    p.flare = 0.4;
    this.say('torch', p);
  }

  /** What the use key would do now, or null. The HUD shows it. */
  action(): Action | null {
    const p = this.player;
    const from = this.head();
    const reachable = (g: Guard) => {
      const d = Math.hypot(g.x - p.x, g.z - p.z);
      if (Math.abs(g.y - p.y) > 1 || g.state === 'down' || g.state === 'chase' || d > CONFIG.guard.takedownReach) return false;
      const behind = Math.abs(wrap(yawTo(p.x - g.x, p.z - g.z) - g.yaw - Math.PI));
      return behind <= (CONFIG.guard.takedownArc / 2) * (Math.PI / 180) && !this.map.blocked(p.x, p.z, g.x, g.z, true, g.floor);
    };
    if (p.climb || p.hang) return null;
    if (p.dragging) return { kind: 'let go', guard: p.dragging };
    const floor = this.floor();
    if (this.inLeaves()) {
      // Anyone who comes too near and has not seen you, whichever way they face.
      let prey: Guard | null = null, near: number = CONFIG.player.pullReach;
      for (const g of this.guards) {
        const d = Math.hypot(g.x - p.x, g.z - p.z);
        if (g.floor || g.state === 'down' || g.state === 'chase' || g.sees || d >= near || this.map.blocked(p.x, p.z, g.x, g.z)) continue;
        near = d;
        prey = g;
      }
      if (prey) return { kind: 'pull', guard: prey };
    }
    const guard = this.guards.find(reachable);
    if (guard) return { kind: 'takedown', guard };
    let best: Action | null = null, score = Infinity;
    const offer = (at: Vec, action: Action, reach: number = CONFIG.player.reach) => {
      if (floorAt((at.y ?? 0) + 0.1) !== floor) return;
      const dx = at.x - p.x, dz = at.z - p.z, d = Math.hypot(dx, dz);
      const facing = d < 0.3 ? 1 : (dx * forwardX(p.yaw) + dz * forwardZ(p.yaw)) / d;
      if (d > reach || facing < 0.55 || d - facing >= score) return;
      // Reach to just short of it, so that a door or a crack does not hide itself.
      const k = Math.max(0, 1 - 0.3 / Math.max(d, 0.3));
      if (action.kind !== 'crack' && action.kind !== 'door' && action.kind !== 'secret' && this.map.blocked(from.x, from.z, p.x + dx * k, p.z + dz * k, true, floor)) return;
      best = action;
      score = d - facing;
    };
    if (!p.crown) offer(centre(this.map.crown), { kind: 'crown' });
    if (!p.key) offer(this.keyHook(), { kind: 'key' });
    if (!p.prize) offer(centre(this.level.prize), { kind: 'prize' });
    if (!this.map.crackBroken) offer(centre(this.map.crack), { kind: 'crack' }, 2.2);
    for (const frame of this.level.frames ?? []) offer({ x: frame.x + frame.nx * 0.3, z: frame.z + frame.nz * 0.3 }, { kind: frame.curtain && !frame.curtain.open ? 'curtain' : 'enter', frame }, 3.2);
    for (const frame of this.level.frames ?? []) if (frame.id && frame.curtain?.open !== false) offer(plinth(frame), { kind: 'crown stand', frame }, 2);
    for (const door of this.map.doors) offer(centre(door), { kind: 'door', door }, 2.1);
    this.light.torches.forEach((t, torch) => { if (t.lit && !t.hearth) offer(t, { kind: 'snuff', torch }); else if (t.brazier) offer(t, { kind: 'light', torch }); });
    for (const guard of this.guards) if (guard.state === 'down' && !guard.stowed && !guard.pulledTo) offer(guard, { kind: 'drag', guard });
    for (const arrow of this.arrows) if (arrow.rest) offer(arrow, { kind: 'arrow', arrow });
    for (const find of this.level.finds) if (!find.taken) offer(find, { kind: 'find', find });
    // A false wall only gives itself away to someone right in front of it.
    for (const secret of this.map.secrets) {
      if (!secret.open) offer({ ...centre(secret), y: secret.floor * STOREY }, { kind: 'secret', secret }, 1.6);
    }
    if (!best && p.crown) {
      const t = tileOf(p.x, p.z);
      if (this.level.exits.some((e) => t.x === e.x && t.y === e.y && floor === (e.floor ?? 0))) best = { kind: 'exit' };
    }
    return best;
  }

  /** The light a picture gives. */
  private behind(f: Frame): WallTorch { return this.light.torches[this.level.frames!.filter((o) => o.id).indexOf(f)]; }

  /** The key hangs on the east wall of its tile. */
  keyHook(): Vec { const c = centre(this.map.key); return { ...c, x: c.x + 0.9 }; }

  private use(): void {
    const p = this.player, a = this.action();
    if (!a) return;
    switch (a.kind) {
      case 'takedown':
        a.guard.takeDown();
        this.takedowns++;
        this.say('takedown', a.guard);
        break;
      case 'pull':
        a.guard.takeDown();
        a.guard.pulledTo = { x: p.x, z: p.z };
        this.takedowns++;
        p.busy = CONFIG.player.pullTime;
        this.say('pull', a.guard);
        this.makeNoise(p, CONFIG.noise.pull, 'step');
        break;
      case 'drag':
        p.dragging = a.guard;
        p.drawn = 0;
        this.scraped = 0;
        // It takes both hands.
        if (p.torch) this.toggleTorch();
        this.say('grab', a.guard);
        break;
      case 'let go': this.release(); break;
      case 'crown': if (p.torch && this.dead.length) this.toggleTorch(); p.crown = true; this.say('crown', p); if (!this.level.dreamers) this.say('grind', centre(this.map.crown)); break;
      case 'key': p.key = true; this.say('key', p); break;
      case 'arrow':
        a.arrow.gone = true;
        p.quiver[a.arrow.kind]++;
        this.say('pick', p);
        break;
      case 'prize': p.prize = true; this.say('prize', p); break;
      case 'find':
        a.find.taken = true;
        if (a.find.arrow) { p.quiver[a.find.arrow] += a.find.count ?? 1; p.arrow = a.find.arrow; }
        if (a.find.kind === 'boots') p.boots = true;
        this.emit({ type: 'find', x: p.x, y: p.y, z: p.z, name: a.find.name });
        break;
      case 'secret':
        a.secret.open = true;
        this.light.changed(a.secret);
        this.say('secret', p);
        this.makeNoise(p, CONFIG.noise.secret, 'door');
        break;
      case 'enter': if (a.frame.id) this.emit({ type: 'enter', x: a.frame.x, y: 0, z: a.frame.z, frame: a.frame }); break;
      case 'curtain': {
        const { curtain } = a.frame, glow = this.behind(a.frame);
        if (!curtain || this.light.torches[curtain.torch].lit) break;
        curtain.open = true;
        // Out and in again, so that it is added up afresh.
        glow.lit = false;
        this.light.sync();
        Object.assign(glow, { glow: 1, lit: true });
        this.say('curtain', { x: a.frame.x, z: a.frame.z });
        break;
      }
      case 'exit': this.phase = 'won'; this.say('won', p); break;
      case 'light': if (p.torch) this.relight(a.torch); break;
      case 'snuff': {
        this.snuff(this.light.torches[a.torch]);
        // With that out, you can see the light that comes round the edges of the curtain.
        for (const f of this.level.frames ?? []) if (f.curtain?.torch === a.torch) Object.assign(this.behind(f), { glow: 0.22, lit: true });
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
      if (Math.abs(e.y - d.floor * STOREY) >= STOREY - 0.5) return false;
      const through = Math.abs(d.ns ? e.z - c.z : e.x - c.x), across = Math.abs(d.ns ? e.x - c.x : e.z - c.z);
      return through < 0.5 && across < 1.2;
    });
  }

  private stepDoors(dt: number): void {
    for (const d of this.map.doors) {
      if (d.open && d.autoClose > 0) {
        const c = centre(d);
        const near = this.guards.some((g) => g.floor === d.floor && g.state !== 'down' && Math.hypot(g.x - c.x, g.z - c.z) < 1.3);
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

  // --- The bow ------------------------------------------------------------

  private bow(input: Input, dt: number): void {
    const p = this.player, c = CONFIG.bow;
    if (input.arrow && input.arrow !== p.arrow) { p.arrow = input.arrow; p.drawn = 0; }
    if (!input.draw) this.eased = false;
    if (input.ease) { p.drawn = 0; this.eased = true; }
    if (input.draw && !p.climb && !p.hang && !this.eased && p.quiver[p.arrow] > 0) {
      if (p.drawn === 0) {
        // It takes both hands.
        if (p.torch) this.toggleTorch();
        this.say('draw', p);
      }
      p.drawn = Math.min(1, p.drawn + dt / c.drawTime);
      return;
    }
    if (!input.draw && p.drawn >= c.least) this.loose(input.pitch);
    p.drawn = 0;
  }

  private loose(pitch: number): void {
    const p = this.player, c = CONFIG.bow, h = this.head(), v = c.slow + (c.fast - c.slow) * p.drawn;
    p.quiver[p.arrow]--;
    this.loosed++;
    const y = p.y + p.eye - 0.05;
    this.arrows.push({
      kind: p.arrow, x: h.x, y, z: h.z, px: h.x, py: y, pz: h.z,
      vx: forwardX(p.yaw) * Math.cos(pitch) * v, vy: Math.sin(pitch) * v, vz: forwardZ(p.yaw) * Math.cos(pitch) * v,
      rest: false, rattle: 0, gone: false,
    });
    this.say('loose', p);
    this.makeNoise(p, c.twang, 'step');
  }

  /** An arrow has hit something: the last clear point is where it is. */
  land(a: Arrow, guard: Guard | null): void {
    const c = CONFIG.bow, floor = floorAt(a.y);
    const near = (t: Vec & { brazier?: boolean }) => t.brazier ? floorAt(t.y ?? 0) === floor && Math.hypot(t.x - a.x, t.z - a.z) < 0.85 : Math.hypot(t.x - a.x, t.z - a.z, a.y - (t.y ?? 0) - 1.45) < c.splash;
    a.gone = a.kind !== 'noise';
    this.emit({ type: 'land', x: a.x, z: a.z, y: a.y, kind: a.kind });
    switch (a.kind) {
      case 'water': {
        for (const t of [...this.light.torches, ...this.light.lanterns]) if (t.lit && !t.hearth && near(t)) this.snuff(t);
        const { fire } = this.light;
        if (fire.lit && fire.y === floor * STOREY && Math.hypot(fire.x - a.x, fire.z - a.z) < 1.4) this.snuff(fire);
        this.makeNoise(a, c.lands.water, 'step');
        guard?.alarm(this, guard);
        break;
      }
      case 'moss':
        this.map.moss.push({ x: a.x, y: floor * STOREY, z: a.z });
        this.makeNoise(a, c.lands.moss, 'step');
        guard?.alarm(this, guard);
        break;
      case 'noise':
        a.y = this.map.ground(a.x, a.z, a.y) + 0.06;
        a.vx = a.vy = a.vz = 0;
        a.rest = true;
        a.rattle = c.rattleTime;
        this.rattle(a);
        break;
      case 'fire': {
        const torch = this.light.torches.findIndex((t) => !t.lit && near(t));
        if (guard) {
          guard.takeDown();
          this.takedowns++;
          this.say('takedown', guard);
        } else if (torch >= 0) {
          this.relight(torch);
          break;
        }
        this.light.burn(a.x, a.z, floor);
        this.fireLeft = c.fireTime;
        // Moss does not outlast a fire.
        for (let i = this.map.moss.length - 1; i >= 0; i--) {
          if (this.map.moss[i].y === floor * STOREY && Math.hypot(this.map.moss[i].x - a.x, this.map.moss[i].z - a.z) < c.mossRadius) this.map.moss.splice(i, 1);
        }
        this.makeNoise(a, c.lands.fire, 'blow');
        break;
      }
      case 'sleep':
        for (const g of this.guards) {
          if (g.state === 'down' || g.floor !== floor || Math.hypot(g.x - a.x, g.z - a.z) > c.sleepRadius) continue;
          if (g !== guard && this.map.blocked(a.x, a.z, g.x, g.z, true, floor)) continue;
          g.takeDown(c.sleepTime);
          this.say('takedown', g);
        }
        this.makeNoise(a, c.lands.sleep, 'step');
    }
  }

  rattle(a: Arrow): void {
    this.say('tap', a);
    this.makeNoise(a, CONFIG.bow.lands.noise, 'rattle');
  }

  private snuff(t: { x: number; y: number; z: number; lit: boolean; noticed: boolean }): void {
    t.lit = false;
    t.noticed = false;
    this.say('snuff', t);
  }

  caught(by: Guard): void {
    if (this.phase !== 'playing') return;
    this.phase = 'caught';
    this.say('caught', by);
  }
}
