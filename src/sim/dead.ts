import { CONFIG } from './config';
import type { Heist } from './heist';
import { Tile, Vec, centre, floorAt, tileOf } from './map';
import { approach, clamp, forwardX, forwardZ, wrap, yawTo } from './math';
import { findPath } from './path';

/**
 * `wander`: from place to place, in the dark. `hunt`: to where a noise was. `grope`: it was
 * about here; keep still. `shrink`: there is light on them, and they back out of it.
 */
export type DeadState = 'wander' | 'hunt' | 'grope' | 'shrink';

/**
 * One of the kings' dead. Blind: they go by what they hear, and they never know where
 * you are, only where the last noise was. They will not go into light, and it is the
 * same light the screen shows. In it, they cannot touch you.
 */
export class Dead {
  x: number; z: number; px: number; pz: number;
  readonly y: number;
  yaw = 0; pyaw = 0;
  state: DeadState = 'wander';
  /** 0 to 1: how far their arms are up. */
  reach = 0; preach = 0;
  /** Metres walked, for the drag of the linen and the limp. */
  walked = 0; pwalked = 0;
  private goal: Vec;
  private path: Vec[] = [];
  /** How near to the noise they go before they stop to listen. None, if it was at arm's length. */
  private short = 0;
  private wait = 0;
  private lookYaw = 0;
  private stuck = 0;
  private breath: number;

  constructor(readonly name: string, private readonly points: Tile[]) {
    const at = centre(points[0]);
    this.x = this.px = at.x;
    this.z = this.pz = at.z;
    this.y = at.y ?? 0;
    this.goal = at;
    this.breath = 1 + name.length % 3;
    this.wait = 1;
  }

  /** `d` is how far off the noise was. */
  hear(h: Heist, at: Vec, d: number): void {
    const c = CONFIG.dead;
    if (this.state === 'shrink') return;
    // From far off they only know roughly where.
    const off = Math.min(c.vagueMost, Math.max(0, d - c.close) * c.vague), a = h.random.next() * Math.PI * 2;
    // Never off their own level: they come and stand below you.
    this.goal = { x: at.x + Math.cos(a) * off, y: this.y, z: at.z + Math.sin(a) * off };
    this.path = [];
    this.short = d < c.close ? 0 : c.stopShort;
    if (this.state !== 'hunt') h.emit({ type: 'dead hears', x: this.x, y: this.y, z: this.z });
    this.state = 'hunt';
    this.stuck = 0;
  }

  step(h: Heist, dt: number): void {
    const c = CONFIG.dead, p = h.player, floor = floorAt(this.y);
    this.px = this.x; this.pz = this.z; this.pyaw = this.yaw; this.preach = this.reach; this.pwalked = this.walked;
    const light = h.lightAt(this.x, this.z, floor);
    if (light > c.bears) {
      if (this.state !== 'shrink') { this.state = 'shrink'; h.emit({ type: 'dead shrinks', x: this.x, y: this.y, z: this.z }); }
      this.flee(h, dt);
    } else if (this.state === 'shrink') this.listen(c.gropeTime * 0.5);
    else if (this.state === 'hunt') this.hunt(h, dt);
    else if (this.state === 'grope') {
      this.wait -= dt;
      this.turn(this.lookYaw + Math.sin(this.wait * 1.4) * 0.8, 1.6, dt);
      if (this.wait <= 0) this.wander(h);
    } else if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) this.wander(h); }
    else if (this.go(h, c.walkSpeed, 0.4, dt)) this.wait = c.pause * (0.6 + h.random.next() * 0.8);
    this.reach = approach(this.reach, this.state === 'hunt' || this.state === 'grope' ? 1 : 0, dt * 2.2);
    if ((this.breath -= dt) <= 0) {
      this.breath = this.state === 'hunt' ? 1.7 : 3.4;
      h.emit({ type: 'dead breathes', x: this.x, y: this.y, z: this.z });
    }
    if (light <= c.bears && p.y - this.y > -1 && p.y - this.y < c.arms && Math.hypot(p.x - this.x, p.z - this.z) < c.touch && !h.map.blocked(this.x, this.z, p.x, p.z, true, floor)) h.taken(this);
  }

  /** It was somewhere here. */
  private listen(time: number): void { this.state = 'grope'; this.wait = time; this.lookYaw = this.yaw; }

  private hunt(h: Heist, dt: number): void {
    const c = CONFIG.dead;
    // Light in the way: they wait at the edge of it.
    if (this.go(h, this.short ? c.huntSpeed : c.lungeSpeed, Math.max(0.15, this.short), dt) || this.stuck > 0.8) this.listen(c.gropeTime);
  }

  /** Off somewhere else, and not straight through whoever is standing beside them. */
  private wander(h: Heist): void {
    const p = h.player, near = Math.hypot(p.x - this.x, p.z - this.z) < 3.5, to = yawTo(p.x - this.x, p.z - this.z);
    const at = this.points.map((t) => centre(t)).filter((v) => Math.hypot(v.x - this.x, v.z - this.z) > 3 && h.lightAt(v.x, v.z, floorAt(v.y ?? 0)) < CONFIG.dead.bears && !(near && Math.abs(wrap(yawTo(v.x - this.x, v.z - this.z) - to)) < 0.9));
    this.state = 'wander';
    this.path = [];
    this.stuck = 0;
    if (!at.length) { this.wait = 1.5; return; }
    this.goal = at[Math.floor(h.random.next() * at.length)];
    this.wait = 0;
  }

  private turn(to: number, speed: number, dt: number): void { this.yaw = wrap(this.yaw + clamp(wrap(to - this.yaw), -speed * dt, speed * dt)); }

  /** Away from the light, whichever way is darkest. With their backs to a wall they only cower. */
  private flee(h: Heist, dt: number): void {
    const floor = floorAt(this.y);
    let best = h.lightAt(this.x, this.z, floor) - 0.01, way: [number, number] | null = null;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, at = { x: this.x + Math.cos(a) * 0.9, y: this.y, z: this.z + Math.sin(a) * 0.9 };
      if (h.map.blocked(this.x, this.z, at.x, at.z, true, floor)) continue;
      const l = h.lightAt(at.x, at.z, floor);
      if (l < best) { best = l; way = [Math.cos(a), Math.sin(a)]; }
    }
    if (!way) return;
    // Backwards: they face what hurts them.
    this.turn(yawTo(-way[0], -way[1]), 5, dt);
    this.shift(h, way[0], way[1], CONFIG.dead.fleeSpeed * dt, true);
  }

  /** One step that way. False if there is light there, or something solid. */
  private shift(h: Heist, dx: number, dz: number, s: number, anyhow = false): boolean {
    const floor = floorAt(this.y), at = { x: this.x + dx * s, y: this.y, z: this.z + dz * s };
    if (!anyhow && h.lightAt(this.x + dx * 0.35, this.z + dz * 0.35, floor) > CONFIG.dead.bears) return false;
    for (const o of h.dead) {
      const ox = at.x - o.x, oz = at.z - o.z, d = Math.hypot(ox, oz);
      if (o !== this && d < 0.8 && d > 0.01) { at.x += (ox / d) * s * 0.7; at.z += (oz / d) * s * 0.7; }
    }
    h.map.resolve(at, CONFIG.guard.radius, false, floor);
    const t = tileOf(at.x, at.z);
    // They keep off the stairs, and do not fall down holes.
    if (h.map.ramp(t.x, t.y, floor) || !h.map.standable(t.x, t.y, floor)) return false;
    const moved = Math.hypot(at.x - this.x, at.z - this.z);
    this.x = at.x; this.z = at.z;
    const was = Math.floor(this.walked / CONFIG.dead.stride);
    this.walked += moved;
    if (Math.floor(this.walked / CONFIG.dead.stride) > was) h.emit({ type: 'dead step', x: this.x, y: this.y, z: this.z });
    return moved > s * 0.3;
  }

  /** True once within `near` of where they are going. */
  private go(h: Heist, speed: number, near: number, dt: number): boolean {
    if (Math.hypot(this.goal.x - this.x, this.goal.z - this.z) <= near) return true;
    if (!this.path.length) this.path = findPath(h.map, this, this.goal);
    while (this.path.length && Math.hypot(this.path[0].x - this.x, this.path[0].z - this.z) < 0.3) this.path.shift();
    const next = this.path[0];
    if (!next) return true;
    this.turn(yawTo(next.x - this.x, next.z - this.z), 3.4, dt);
    const fx = forwardX(this.yaw), fz = forwardZ(this.yaw), dx = next.x - this.x, dz = next.z - this.z, d = Math.hypot(dx, dz) || 1;
    const facing = Math.max(0, (fx * dx + fz * dz) / d), s = speed * facing * dt;
    if (!s) return false;
    // Round the edge of a light, if there is a way round.
    for (const a of [0, 0.7, -0.7, 1.4, -1.4]) {
      const cos = Math.cos(a), sin = Math.sin(a);
      if (this.shift(h, (dx * cos - dz * sin) / d, (dx * sin + dz * cos) / d, s)) { if (Math.abs(a) < 1) this.stuck = Math.max(0, this.stuck - dt); else this.stuck += dt; return false; }
    }
    this.stuck += dt;
    if (this.stuck > 1.2 && this.state === 'wander') { this.wait = 0.6; this.stuck = 0; }
    return false;
  }
}

