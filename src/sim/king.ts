import { CONFIG } from './config';
import type { Heist } from './heist';
import { Tile, Vec, centre, floorAt } from './map';
import { approach, clamp, forwardX, forwardZ, wrap, yawTo } from './math';
import { findPath } from './path';

/**
 * The First King. He sits by his crown until it is lifted. Then he gets up, and he always
 * knows where you are. He is slower than you creep. Light does not stop him, and flames
 * die as he passes. He never leaves the level he was buried on.
 */
export class King {
  x: number; z: number; px: number; pz: number;
  readonly y: number;
  yaw: number; pyaw: number;
  awake = false;
  /** 0 in his chair … 1 on his feet. */
  risen = 0; prisen = 0;
  /** Metres walked, for his step. */
  walked = 0; pwalked = 0;
  private path: Vec[] = [];
  private think = 0;
  private shoving = 0;

  constructor(at: Tile, yaw: number) {
    const c = centre(at);
    this.x = this.px = c.x; this.z = this.pz = c.z; this.y = c.y ?? 0;
    this.yaw = this.pyaw = yaw;
  }

  wake(h: Heist): void {
    if (this.awake) return;
    this.awake = true;
    // No lock down here was made to keep him in.
    for (const d of h.map.doors) if (d.floor === floorAt(this.y)) d.locked = false;
    h.emit({ type: 'king wakes', x: this.x, y: this.y, z: this.z });
  }

  step(h: Heist, dt: number): void {
    const c = CONFIG.king, p = h.player, floor = floorAt(this.y);
    this.px = this.x; this.pz = this.z; this.pyaw = this.yaw; this.prisen = this.risen; this.pwalked = this.walked;
    if (!this.awake) return;
    this.risen = approach(this.risen, 1, dt / c.riseTime);
    h.smother(this, c.chill);
    if (this.risen < 1) return;
    if (Math.hypot(p.x - this.x, p.z - this.z) < c.touch && p.y - this.y > -1 && p.y - this.y < CONFIG.dead.arms && !h.map.blocked(this.x, this.z, p.x, p.z, true, floor)) { h.taken(this); return; }
    if ((this.think -= dt) <= 0) {
      this.think = 0.35;
      this.path = findPath(h.map, this, { x: p.x, y: this.y, z: p.z }).filter((v) => (v.y ?? 0) === this.y);
    }
    // A shut door only holds him up.
    const shut = h.map.doors.find((d) => { const o = centre(d); return d.floor === floor && d.t < 0.5 && Math.hypot(o.x - this.x, o.z - this.z) < 1.2; });
    if (shut) {
      if ((this.shoving += dt) > c.shoveTime) { this.shoving = 0; h.shove(shut); }
      return;
    }
    while (this.path.length && Math.hypot(this.path[0].x - this.x, this.path[0].z - this.z) < 0.25) this.path.shift();
    const next = this.path[0];
    if (!next) return;
    const to = yawTo(next.x - this.x, next.z - this.z);
    this.yaw = wrap(this.yaw + clamp(wrap(to - this.yaw), -c.turn * dt, c.turn * dt));
    const s = c.speed * dt * Math.max(0, Math.cos(wrap(to - this.yaw))), at = { x: this.x + forwardX(this.yaw) * s, y: this.y, z: this.z + forwardZ(this.yaw) * s };
    h.map.resolve(at, CONFIG.guard.radius, false, floor);
    const was = Math.floor(this.walked / c.stride);
    this.walked += Math.hypot(at.x - this.x, at.z - this.z);
    this.x = at.x; this.z = at.z;
    if (Math.floor(this.walked / c.stride) > was) h.emit({ type: 'king step', x: this.x, y: this.y, z: this.z });
  }
}
