import { CONFIG } from './config';
import type { Heist } from './heist';
import { Floor, Vec, centre, floorAt, tileOf } from './map';
import { approach, clamp, forwardX, forwardZ, lerp, wrap, yawTo } from './math';
import { findPath, flood, guardCanEnter, walkClear } from './path';

export type GuardState = 'patrol' | 'suspicious' | 'search' | 'chase' | 'down';
export type NoiseKind = 'step' | 'door' | 'rattle' | 'blow';

const RAD = Math.PI / 180;
/** How startling each kind of noise is: what you add at the edge of earshot, and how much more up close. */
const STARTLE: Record<NoiseKind, [number, number]> = {
  step: [0.1, 0.5], door: [0.15, 0.4], rattle: [0.5, 0.5], blow: [0.7, 0.3],
};

/**
 * How fast a guard makes something out: awareness per second, 0 if not at all.
 * `light` is the same value the screen shows at that spot.
 */
export function noticeRate(distance: number, degreesOff: number, light: number, crouched: boolean, cone = CONFIG.guard.cone): number {
  const g = CONFIG.guard;
  if (degreesOff > cone / 2) return 0;
  const range = lerp(g.sightDark, g.sightLit, light);
  if (distance >= range) return 0;
  const near = Math.min(2, (range - distance) / (range - 4));
  const full = g.fullCone / 2;
  const angle = degreesOff <= full ? 1 : lerp(1, 0.3, (degreesOff - full) / (cone / 2 - full));
  return lerp(g.rateDark, g.rateLit, light) * near * angle * (crouched ? g.crouchFactor : 1);
}

export class Guard {
  x: number; z: number; yaw = 0;
  px: number; pz: number; pyaw = 0;
  /** The height of their feet, and the storey they are on. It only changes where there are stairs. */
  y: number; py: number;
  floor: Floor;
  state: GuardState = 'patrol';
  awareness = 0;
  /** Where they last saw or heard you. The only thing they act on. */
  lastKnown: Vec | null = null;
  sees = false;
  /** Metres walked, for footfalls and the stride. */
  walked = 0;
  /** Footfalls so far, and the part of the next one: the feet you see are the feet you hear. */
  gait = 0; pgait = 0;
  bodyFound = false;
  /** Being dragged into the leaves, and then out of sight there for good. */
  pulledTo: Vec | null = null;
  stowed = false;
  /** Which of the level's lanterns they carry, or -1. */
  lantern = -1;
  /** Which way their head is turned from the way they walk: they see where they look. */
  head = 0; phead = 0;
  /** How fast they are walking now. */
  speed = 0;
  /** Seconds they have been down without anyone finding or missing them. */
  gone = 0;

  private way = 0;
  private wayStep = 1;
  private wait = 0;
  private lookYaw = 0;
  private path: Vec[] = [];
  private goal: Vec | null = null;
  private repath = 0;
  private calm = 0;
  private unseen = 0;
  private held = 0;
  private searched = 0;
  private arrived = false;
  private spots: Vec[] = [];
  private errand = -1;
  /** Seconds of sleep left, for a guard who is down but will get up. */
  asleep = 0;
  /** Seconds left of standing and shouting; of a blow on its way; of getting over a miss; of fumbling at a door. */
  private shout = 0;
  swing = 0;
  private recover = 0;
  /** Seconds of aiming a knife at someone out of reach. Below nothing: getting out the next one. */
  aim = 0;
  private fumble = 0;
  private pace = 0;
  private going = false;
  private gazed = 0;
  /** Seconds left of running from the dead. */
  fright = 0;

  constructor(readonly name: string, private points: Vec[], private loop: boolean, private readonly raised: Vec[]) {
    this.y = this.py = points[0].y ?? 0;
    this.floor = floorAt(this.y);
    this.x = this.px = points[0].x;
    this.z = this.pz = points[0].z;
    this.yaw = this.pyaw = yawTo(points[1].x - points[0].x, points[1].z - points[0].z);
    this.way = 1;
  }

  /** Every way a guard learns something goes through here or `look`. */
  hear(at: Vec, closeness: number, kind: NoiseKind): void {
    if (this.state === 'down') return;
    const [edge, more] = STARTLE[kind];
    // A noise alone can send them searching, never straight into a chase.
    this.awareness = Math.max(this.awareness, Math.min(0.9, this.awareness + edge + more * closeness));
    this.calm = 0;
    if (this.state === 'chase' && this.sees) return;
    this.lastKnown = { x: at.x, y: at.y, z: at.z };
    if (this.state === 'search') this.resumeSearch();
  }

  /** Told where to look: by a shout, a body, or a torch that has gone out. */
  alarm(h: Heist, at: Vec): void {
    if (this.state === 'down' || this.state === 'chase') return;
    this.awareness = Math.max(this.awareness, 0.8);
    this.lastKnown = { x: at.x, y: at.y, z: at.z };
    if (this.state === 'search') this.resumeSearch(); else this.enter(h, 'search');
  }

  /** The crown is gone: walk the rounds that cover the way out, from the nearest end. */
  raise(watch?: Vec): void {
    const near = (v: Vec) => Math.hypot(v.x - this.x, v.z - this.z);
    // If they think you used the tunnel, its mouth is on the round too.
    if (!this.raised.length) return;
    const raised = watch ? [watch, ...this.raised.slice(1)] : this.raised;
    this.points = near(raised[0]) <= near(raised.at(-1)!) ? raised : [...raised].reverse();
    this.loop = false;
    this.way = 0;
    this.wayStep = 1;
    if (this.state === 'patrol') { this.goal = null; this.wait = 0; }
  }

  /** `sleep` seconds, or for good. */
  takeDown(sleep = 0): void { this.asleep = sleep; this.bodyFound = this.stowed = false; this.gone = 0; this.state = 'down'; this.sees = false; this.awareness = 0; this.path = []; }

  step(h: Heist, dt: number): void {
    this.px = this.x; this.py = this.y; this.pz = this.z; this.pyaw = this.yaw; this.phead = this.head; this.pgait = this.gait;
    if (this.state === 'down') {
      this.speed = 0;
      if (!this.bodyFound) this.miss(h, dt);
      if (this.pulledTo) {
        const dx = this.pulledTo.x - this.x, dz = this.pulledTo.z - this.z, d = Math.hypot(dx, dz), s = 4 * dt;
        if (d > 0.5) { this.x += (dx / d) * s; this.z += (dz / d) * s; } else { this.pulledTo = null; this.stowed = true; }
      }
      if (h.player.dragging === this) this.trail(h, dt);
      // It goes out as they fall.
      if (this.lantern >= 0) h.light.lanterns[this.lantern].lit = false;
      if (this.asleep <= 0) return;
      this.asleep -= dt;
      if (this.asleep <= 0) { this.asleep = -1; this.wake(h); }
      return;
    }
    this.look(h, dt);
    this.going = false;
    if (!this.afraid(h, dt)) {
      this.decide(h, dt);
      this.act(h, dt);
    }
    if (!this.going) this.speed = approach(this.speed, 0, 8 * dt);
    this.gaze(dt);
    if (this.lantern >= 0) h.light.carry(this.lantern, this.x, this.z, this.y);
  }

  /** On their round they look about them as they walk. Once something is up, they look where they are going. */
  private gaze(dt: number): void {
    const g = CONFIG.guard;
    this.gazed += dt;
    const to = this.state === 'patrol' && this.going ? Math.sin(this.gazed * g.gazeSpeed + this.name.length) * g.gaze : 0;
    this.head += clamp((to - this.head) * 6 * dt, -2.5 * dt, 2.5 * dt);
  }

  /** In the dark with one of the dead beside them, anyone runs: back to where their round begins, for a light. */
  private afraid(h: Heist, dt: number): boolean {
    const c = CONFIG.dead;
    if (this.fright <= 0) {
      const by = h.dead.find((d) => Math.abs(d.y - this.y) < 1.5 && Math.hypot(d.x - this.x, d.z - this.z) < c.fearAt && !h.map.blocked(d.x, d.z, this.x, this.z, true, this.floor));
      if (!by || h.lightAt(this.x, this.z, this.floor) > c.bears) return false;
      this.fright = c.fearTime;
      this.enter(h, 'patrol');
      h.wary++;
      h.emit({ type: 'fright', x: this.x, y: this.y, z: this.z, guard: this.name });
    }
    this.fright -= dt;
    this.awareness = Math.min(this.awareness, 0.5);
    if (this.go(h, this.points[0], CONFIG.guard.chaseSpeed, dt)) this.sweep(1.2, 5, dt);
    if (this.fright > 0) return true;
    if (this.lantern >= 0) h.light.lanterns[this.lantern].lit = true;
    this.goal = null;
    this.way = 0;
    // They come back angry, and careful.
    this.awareness = CONFIG.guard.suspiciousAt - 0.05;
    return true;
  }

  /** Down, and nobody knows. Sooner or later someone wonders where they have got to, and looks along their round. */
  private miss(h: Heist, dt: number): void {
    const was = this.gone, after = CONFIG.guard.missedAfter;
    this.gone += dt;
    if (was >= after || this.gone < after) return;
    const by = h.guards.filter((g) => g !== this && g.state === 'patrol' && g.floor === this.floor && Math.hypot(g.x - this.x, g.z - this.z) < CONFIG.guard.missedBy)
      .sort((a, b) => Math.hypot(a.x - this.x, a.z - this.z) - Math.hypot(b.x - this.x, b.z - this.z))[0];
    // Nobody free to go: ask again in a while.
    if (!by) { this.gone = after - 5; return; }
    h.emit({ type: 'missed', x: by.x, y: by.y, z: by.z, guard: by.name });
    h.wary++;
    // To where they were heading, not to where they lie: nobody knows that.
    by.alarm(h, this.points[this.way]);
  }

  /** Dragged by the arms, on a short rope: it comes only as far as you pull it, and catches on corners. */
  private trail(h: Heist, dt: number): void {
    const p = h.player, c = CONFIG.player, dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz), from = { x: this.x, z: this.z };
    if (d > c.dragLength) {
      const s = Math.min(d - c.dragLength, 3 * dt);
      this.x += (dx / d) * s;
      this.z += (dz / d) * s;
      h.map.resolve(this, 0.25, true, this.floor);
      this.tread(h);
      h.scrape(this, Math.hypot(this.x - from.x, this.z - from.z));
    }
    // Head first. Those who only sleep lie on their backs, so their head is behind them.
    if (d > 0.3) this.yaw = wrap(this.yaw + wrap(yawTo(dx, dz) + (this.asleep > 0 ? Math.PI : 0) - this.yaw) * (1 - Math.exp(-dt * 6)));
    if (Math.hypot(p.x - this.x, p.z - this.z) > c.dragSlip || Math.abs(p.y - this.y) > 1.2) h.release();
  }

  /** Up again, and sure that someone did this. */
  wake(h: Heist): void {
    if (this.state !== 'down' || this.asleep === 0) return;
    if (h.player.dragging === this) h.release();
    this.asleep = 0;
    this.state = 'patrol';
    this.goal = null;
    this.path = [];
    this.alarm(h, this);
  }

  /** Can this guard see a spot, given its light? Used for bodies and torches. */
  private canSee(h: Heist, at: Vec, light: number): boolean {
    const d = Math.hypot(at.x - this.x, at.z - this.z, (at.y ?? 0) - this.y);
    return this.offAngle(at) < CONFIG.guard.cone / 2 && d < lerp(CONFIG.guard.sightDark, CONFIG.guard.sightLit, light)
      && !h.map.hidden(this, 1.6, at, 0.6);
  }

  private offAngle(at: Vec): number {
    return Math.abs(wrap(yawTo(at.x - this.x, at.z - this.z) - this.yaw - this.head)) / RAD;
  }

  private look(h: Heist, dt: number): void {
    const p = h.player;
    const cone = this.state === 'chase' ? CONFIG.guard.chaseCone : CONFIG.guard.cone;
    let rate = 0;
    // Leaves hide you, unless they watched you go in. Moving about in them shows a little.
    const g = CONFIG.guard, leaves = h.inLeaves(), d = Math.hypot(p.x - this.x, p.z - this.z);
    const watched = this.state === 'chase' && !!this.lastKnown && Math.hypot(this.lastKnown.x - p.x, this.lastKnown.z - p.z) < 3;
    const poking = this.state === 'search' && d < g.leavesPoke;
    const leavesFactor = poking ? 1 : watched ? +(d < g.leavesNear) : Math.hypot(p.vx, p.vz) > 0.3 ? g.bushFactor : 0;
    const consider = (at: Vec, light: number, weight: number) => {
      // People seldom look up, or down. And leaves are for hiding in.
      const other = (Math.abs(p.y - this.y) < 1.5 ? 1 : CONFIG.guard.otherFloorFactor) * (leaves ? leavesFactor : 1)
        * (p.hang && p.y === p.py ? CONFIG.guard.hangFactor : 1);
      const r = noticeRate(Math.hypot(at.x - this.x, at.z - this.z, p.y - this.y), this.offAngle(at), light, p.crouched, cone) * weight * other;
      if (r > rate && !h.map.hidden(this, 1.6, { x: at.x, y: p.y, z: at.z }, p.crouched ? 0.8 : 1.4)) rate = r;
    };
    consider(p, h.lightOnBody(), 1);
    // Leaning out shows only your head.
    if (Math.abs(p.lean) > 0.1) consider(h.head(), h.lightOnHead(), 0.5);
    const touching = Math.hypot(p.x - this.x, p.z - this.z) < CONFIG.guard.radius + CONFIG.player.radius + 0.06
      && Math.abs(p.y - this.y) < 1.2 && !h.map.blocked(this.x, this.z, p.x, p.z, true, this.floor);
    if (touching) this.awareness = 1;
    this.sees = rate > 0 || touching;
    if (this.sees) {
      this.awareness = Math.min(1, this.awareness + rate * (1 + g.waryRate * Math.min(g.waryMost, h.wary)) * dt);
      this.lastKnown = { x: p.x, y: p.y, z: p.z };
      this.calm = 0;
    } else {
      this.calm += dt;
      if (this.calm > CONFIG.guard.decayDelay) {
        this.awareness = approach(this.awareness, this.state === 'search' ? 0.5 : 0, CONFIG.guard.decay * dt);
      }
    }
    for (const other of h.guards) {
      if (other.state !== 'down' || other.stowed || other.bodyFound || !this.canSee(h, other, h.lightAt(other.x, other.z, other.floor))) continue;
      other.bodyFound = true;
      h.wary++;
      h.emit({ type: 'body', x: other.x, z: other.z, guard: this.name });
      // Someone only asleep gets shaken awake.
      if (other.asleep > 0 && other.floor === this.floor) other.wake(h);
      this.alarm(h, other);
      for (const g of h.hearShout(this)) g.alarm(h, other);
    }
    if (this.state === 'chase') return;
    const { fire } = h.light;
    if (fire.lit && !fire.noticed && this.canSee(h, fire, 1)) {
      fire.noticed = true;
      h.emit({ type: 'fire', x: fire.x, z: fire.z, guard: this.name });
      this.alarm(h, fire);
    }
    for (const t of h.light.torches) if (t.brazier && t.lit && !t.noticed && this.canSee(h, t, 1)) { t.noticed = true; this.alarm(h, t); }
    // An empty pedestal, or a way into the vault that should not be there.
    const stand = centre(h.map.crown);
    if (h.player.crown && !h.raised && this.canSee(h, stand, h.lightAt(stand.x, stand.z, h.map.crown.floor))) h.raise(this);
    for (const way of h.breaches()) {
      if (!this.canSee(h, way.at, h.lightAt(way.at.x, way.at.z, floorAt(way.at.y ?? 0)))) continue;
      h.breachSeen[way.name] = true;
      h.emit({ type: 'breach', x: way.at.x, z: way.at.z, guard: this.name });
      this.alarm(h, stand);
    }
    h.light.torches.forEach((t) => {
      // A torch that should be burning is missed from as far as eight metres.
      if (t.lit || t.noticed || t.brazier || Math.hypot(t.x - this.x, t.z - this.z, t.y - this.y) > 8 || !this.canSee(h, t, 1)) return;
      t.noticed = true;
      h.emit({ type: 'dark', x: t.x, z: t.z, guard: this.name });
      this.alarm(h, t);
    });
  }

  private decide(h: Heist, dt: number): void {
    const g = CONFIG.guard;
    if (this.state !== 'chase' && this.awareness >= 1) { this.enter(h, 'chase'); return; }
    if (this.state === 'patrol' && this.awareness >= g.suspiciousAt) this.enter(h, 'suspicious');
    if (this.state === 'suspicious') {
      if (this.awareness >= g.searchAt) this.enter(h, 'search');
      else if (this.awareness < g.calmAt) this.enter(h, 'patrol');
    }
    if (this.state === 'chase') {
      this.unseen = this.sees ? 0 : this.unseen + dt;
      if (this.unseen > g.loseTime) this.enter(h, 'search');
    }
    if (this.state === 'search' && this.searched > g.searchTime) this.enter(h, 'patrol');
  }

  private enter(h: Heist, state: GuardState): void {
    const from = this.state;
    this.state = state;
    this.goal = null;
    this.path = [];
    this.wait = 0;
    h.emit({ type: 'state', x: this.x, z: this.z, guard: this.name, from, to: state });
    if (state === 'search') { this.resumeSearch(); this.awareness = Math.min(this.awareness, 0.8); }
    if (state === 'chase') {
      this.unseen = 0;
      this.awareness = 1;
      this.shout = CONFIG.guard.shoutTime;
      this.swing = this.recover = this.fumble = this.pace = this.aim = 0;
      if (from !== 'chase') { h.timesSeen++; h.wary++; }
      h.called = h.time;
      for (const g of h.hearShout(this)) if (this.lastKnown) g.alarm(h, this.lastKnown);
    }
    if (state === 'patrol') {
      this.lookYaw = this.yaw;
      if (from === 'search') {
        this.awareness = 0;
        this.lastKnown = null;
      }
    }
  }

  private resumeSearch(): void {
    this.searched = 0;
    this.arrived = false;
    this.spots = [];
    this.wait = 0;
  }

  private act(h: Heist, dt: number): void {
    switch (this.state) {
      case 'patrol': return this.patrol(h, dt);
      case 'suspicious':
        if (this.lastKnown) this.turn(yawTo(this.lastKnown.x - this.x, this.lastKnown.z - this.z), 4, dt);
        return;
      case 'search': return this.search(h, dt);
      case 'chase': return this.chase(h, dt);
    }
  }

  /** Shout, run, swing. Each gives you a moment, and none gives you two. */
  private chase(h: Heist, dt: number): void {
    const g = CONFIG.guard, at = this.lastKnown!, p = h.player;
    const face = (speed: number) => this.turn(yawTo(at.x - this.x, at.z - this.z), speed, dt);
    // One of them calls out where you are, for as long as they can see you: whoever you run past hears it.
    if (this.sees && h.time - h.called > g.callEvery) {
      h.called = h.time;
      h.emit({ type: 'call', x: this.x, y: this.y, z: this.z, guard: this.name });
      for (const o of h.hearShout(this)) o.alarm(h, at);
    }
    if (this.shout > 0) { this.shout -= dt; face(7); return; }
    const d = Math.hypot(p.x - this.x, p.z - this.z, (p.y - this.y) * 2), t = tileOf(p.x, p.z);
    const reach = h.map.isTunnel(t.x, t.y, this.floor) ? g.tunnelReach : g.swingReach;
    if (this.swing > 0) {
      this.swing -= dt;
      if (this.swing > 0) return;
      // Only what they can see can be caught.
      if (this.sees && d < reach + 0.2) h.caught(this);
      else { this.recover = g.recoverTime; this.pace = 0; }
      return;
    }
    if (this.recover > 0) { this.recover -= dt; face(5); return; }
    if (this.sees && d < reach) {
      this.swing = g.swingTime;
      h.emit({ type: 'swing', x: this.x, z: this.z, guard: this.name });
      return;
    }
    if (this.aim < 0) this.aim = Math.min(0, this.aim + dt);
    // Where there are stairs they come for you, and throw when they have a knife ready. On the same flight, they just come.
    const after = h.map.stairs && (this.aim < 0 || h.map.onStairs(p) || h.map.onStairs(this));
    if (this.sees && Math.abs(p.y - this.y) > 1.2 && d < g.throwRange && !after) {
      this.pace = 0;
      face(9);
      if (this.aim === 0) h.emit({ type: 'aim', x: this.x, y: this.y, z: this.z, guard: this.name });
      if (this.aim >= 0) this.aim += dt;
      if (this.aim >= g.aimTime) { this.aim = -g.aimAgain; h.throwKnife(this); }
      return;
    }
    this.aim = Math.min(0, this.aim);
    this.pace = approach(this.pace, g.chaseSpeed, g.chaseAccel * dt);
    if (this.go(h, at, this.pace, dt)) this.sweep(1.2, 3, dt);
  }

  private patrol(h: Heist, dt: number): void {
    const g = CONFIG.guard;
    if (this.errand < 0) {
      this.errand = h.light.torches.findIndex((t, i) => !t.lit && t.noticed && !t.brazier && floorAt(t.y) === this.floor && !h.guards.some((o) => o !== this && o.state !== 'down' && o.errand === i));
    }
    if (this.errand >= 0) {
      const t = h.light.torches[this.errand];
      if (t.lit) { this.errand = -1; return; }
      if (this.go(h, { x: t.x + t.nx * 0.55, y: t.y, z: t.z + t.nz * 0.55 }, g.patrolSpeed, dt)) {
        this.turn(yawTo(t.x - this.x, t.z - this.z), 4, dt);
        this.wait += dt;
        if (this.wait > 1) { h.relight(this.errand); this.errand = -1; this.wait = 0; this.goal = null; }
      }
      return;
    }
    if (!this.go(h, this.points[this.way], h.raised ? g.raisedSpeed : g.patrolSpeed, dt)) { this.wait = 0; this.lookYaw = this.yaw; return; }
    this.wait += dt;
    this.sweep(1.4, Math.PI, dt);
    if (this.wait < g.pause) return;
    this.wait = 0;
    if (this.loop) this.way = (this.way + 1) % this.points.length;
    else {
      if (this.way + this.wayStep < 0 || this.way + this.wayStep >= this.points.length) this.wayStep *= -1;
      this.way += this.wayStep;
    }
  }

  private search(h: Heist, dt: number): void {
    const g = CONFIG.guard;
    if (this.sees && this.lastKnown) {
      // Something moved over there: keep eyes on it and close in.
      this.resumeSearch();
      this.go(h, this.lastKnown, g.patrolSpeed, dt);
      this.turn(yawTo(this.lastKnown.x - this.x, this.lastKnown.z - this.z), 5, dt);
      return;
    }
    if (!this.arrived) {
      if (this.wait === 0 && !this.go(h, this.lastKnown!, g.searchSpeed, dt)) { this.lookYaw = this.yaw; return; }
      this.wait += dt;
      this.searched += dt;
      this.sweep(1.3, 3.2, dt);
      if (this.wait > 1.4) { this.arrived = true; this.wait = 0; this.pickSpots(h); }
      return;
    }
    this.searched += dt;
    if (!this.spots.length) { this.sweep(1.3, 2, dt); this.wait += dt; return; }
    if (this.wait === 0 && !this.go(h, this.spots[0], g.searchSpeed, dt)) { this.lookYaw = this.yaw; return; }
    this.wait += dt;
    this.sweep(1.3, 4, dt);
    if (this.wait > 1) { this.spots.shift(); this.wait = 0; }
  }

  /** Nearby corners worth a look: the more walls around a tile, the likelier. */
  private pickSpots(h: Heist): void {
    const map = h.map, options: { at: Vec; score: number }[] = [];
    for (const t of flood(map, tileOf(this.x, this.z), CONFIG.guard.searchSteps, map.drawnOn(this.x, this.z, this.y)).values()) {
      const at = centre(t);
      const d = Math.hypot(at.x - this.x, at.z - this.z);
      if (d < 2.5) continue;
      const walls = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([x, y]) => '#P'.includes(map.at(t.x + x, t.y + y, t.floor))).length;
      // Leaves are the first place anyone would hide.
      options.push({ at, score: walls + (!t.floor && map.isBush(t.x, t.y) ? 2 : 0) + h.random.next() * 2.5 });
    }
    options.sort((a, b) => b.score - a.score);
    this.spots = options.slice(0, CONFIG.guard.searchSpots).map((o) => o.at);
  }

  /** Feet on the stairs. */
  private tread(h: Heist): void {
    if (!h.map.stairs) return;
    const y = h.map.ground(this.x, this.z, this.y);
    if (Math.abs(y - this.y) < 0.6) this.y = y;
    this.floor = h.map.storey(this.x, this.z, this.y);
  }

  private turn(to: number, speed: number, dt: number): void {
    const d = wrap(to - this.yaw);
    this.yaw = wrap(this.yaw + clamp(d * 9 * dt, -speed * dt, speed * dt));
  }

  /** Look from side to side around where they were facing. */
  private sweep(width: number, speed: number, dt: number): void {
    this.turn(this.lookYaw + Math.sin(this.wait * speed) * width, 4, dt);
  }

  /** Walks towards a place, opening doors. True once there, or as near as they can get. */
  private go(h: Heist, to: Vec, speed: number, dt: number): boolean {
    const map = h.map;
    this.repath -= dt;
    if (!this.goal || (Math.hypot(this.goal.x - to.x, this.goal.z - to.z, map.stairs ? (this.goal.y ?? 0) - (to.y ?? 0) : 0) > 0.4 && this.repath <= 0)) {
      this.goal = { x: to.x, y: to.y, z: to.z };
      this.path = findPath(map, this, to);
      this.repath = 0.25;
      this.held = 0;
    }
    while (this.path.length > 1 && (!map.stairs || (this.path[1].y === this.y && this.path[0].y === this.y)) && walkClear(map, this, this.path[1], this.floor)) this.path.shift();
    const next = this.path[0];
    if (!next) return true;
    const dx = next.x - this.x, dz = next.z - this.z, d = Math.hypot(dx, dz);
    // Two of them in one doorway: near enough will do, or neither gets through.
    const jam = map.stairs && this.path.length > 1 && h.guards.some((o) => o !== this && o.state !== 'down' && Math.abs(o.y - this.y) < 1 && Math.hypot(o.x - this.x, o.z - this.z) < 0.9);
    if (d < (jam ? 0.9 : 0.12)) { this.path.shift(); return this.path.length === 0; }
    this.turn(yawTo(dx, dz), this.state === 'chase' ? 9 : 4.5, dt);
    for (const door of map.doors) {
      if (door.floor !== this.floor || (door.locked && !map.guardsUnlock) || door.t >= 0.5) continue;
      const c = centre(door), ahead = (c.x - this.x) * dx + (c.z - this.z) * dz;
      if (ahead > 0 && Math.hypot(c.x - this.x, c.z - this.z) < 1.5) {
        if (this.state === 'chase' && !door.open) {
          this.pace = 0;
          this.fumble += dt;
          if (this.fumble < CONFIG.guard.fumble) return false;
        }
        this.fumble = 0;
        h.guardOpens(door);
        return false;
      }
    }
    // Turn first, then walk: a guard never slides sideways.
    const facing = Math.max(0, forwardX(this.yaw) * (dx / d) + forwardZ(this.yaw) * (dz / d));
    // They set off and pull up like people, not like carts.
    const last = this.path.length === 1 && this.state !== 'chase' ? Math.min(1, 0.35 + d) : 1;
    this.going = true;
    this.speed = approach(this.speed, speed * facing * facing * last, (this.state === 'chase' ? 14 : 5) * dt);
    const s = Math.min(d, this.speed * dt);
    const from = { x: this.x, z: this.z };
    this.x += (dx / d) * s;
    this.z += (dz / d) * s;
    for (const o of h.guards) {
      const ox = this.x - o.x, oz = this.z - o.z, od = Math.hypot(ox, oz);
      if (o === this || o.state === 'down' || o.floor !== this.floor || od > 0.7) continue;
      // Step round each other, both to their own right.
      this.x += (-dz / d) * dt * 0.8 + (od > 0.01 ? (ox / od) * dt * 0.4 : 0);
      this.z += (dx / d) * dt * 0.8 + (od > 0.01 ? (oz / od) * dt * 0.4 : 0);
    }
    map.resolve(this, CONFIG.guard.radius, false, this.floor);
    // Nobody walks off a balcony.
    this.tread(h);
    if (this.floor && !map.onStairs(this) && !guardCanEnter(map, tileOf(this.x, this.z).x, tileOf(this.x, this.z).y, this.floor)) { this.x = from.x; this.z = from.z; }
    const moved = Math.hypot(this.x - from.x, this.z - from.z);
    this.walked += moved;
    const foot = Math.floor(this.gait);
    this.gait += moved / (this.state === 'chase' ? CONFIG.guard.strideRun : CONFIG.guard.stride);
    if (Math.floor(this.gait) > foot) {
      h.emit({ type: 'guardStep', x: this.x, y: this.y, z: this.z, guard: this.name });
    }
    // Wedged on something: think again.
    this.held = facing > 0.9 && moved < speed * dt * 0.2 ? this.held + dt : 0;
    if (this.held > 0.6) { this.goal = null; this.held = 0; }
    return false;
  }
}
