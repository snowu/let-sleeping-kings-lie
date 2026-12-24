import { CONFIG } from './config';
import type { Heist } from './heist';
import { Tile, Vec, centre } from './map';
import { approach, clamp, lerp, wrap, yawTo } from './math';

/** One who stands and turns from look to look, or one who walks a path. */
export interface DreamerPlan {
  name: string;
  at?: Tile;
  /** Where they look, in turn, and for how many seconds. `late`: how far into it they are when you come. */
  looks?: { yaw: number; hold: number }[];
  late?: number;
  path?: Tile[]; loop?: boolean; along?: number;
}

/**
 * Someone the king dreams. They do not hear, and they see a long way, but only what
 * moves: stand still and you are part of the orchard. Each one keeps to a rhythm you
 * can learn, and bows their head before they turn.
 */
export class Dreamer {
  readonly name: string;
  x: number; z: number; px: number; pz: number;
  yaw: number; pyaw: number;
  /** How near they are to knowing you are there. At 1 the dream breaks. */
  awake = 0;
  /** You are in plain view of this one now: if you move, they see it. */
  watching = false;
  /** 0 to 1: about to turn, or turning. They bow. */
  bow = 0; pbow = 0;
  private readonly looks: { yaw: number; hold: number }[];
  private readonly path: Vec[];
  private readonly loop: boolean;
  private look = 0;
  private left = 0;
  private way = 1;
  private step1 = 1;
  private calm = 9;
  private stirred = false;
  walks: boolean;

  constructor(plan: DreamerPlan) {
    this.name = plan.name;
    this.path = (plan.path ?? []).map((t) => centre(t));
    this.loop = !!plan.loop;
    this.walks = this.path.length > 0;
    this.looks = plan.looks ?? [];
    const at = this.walks ? this.path[0] : centre(plan.at!);
    this.x = this.px = at.x;
    this.z = this.pz = at.z;
    this.yaw = this.pyaw = this.walks ? yawTo(this.path[1].x - at.x, this.path[1].z - at.z) : this.looks[0].yaw;
    this.left = this.walks ? 0 : this.looks[0].hold - (plan.late ?? 0);
    if (plan.along) {
      const long = (i: number) => { const a = this.path[i], b = this.path[(i + 1) % this.path.length]; return Math.hypot(b.x - a.x, b.z - a.z); };
      let go = this.path.reduce((n, _, i) => n + long(i), 0) * plan.along, i = 0;
      while (go > long(i)) go -= long(i++);
      const a = this.path[i], b = this.path[(i + 1) % this.path.length], k = go / long(i);
      this.x = this.px = lerp(a.x, b.x, k); this.z = this.pz = lerp(a.z, b.z, k);
      this.yaw = this.pyaw = yawTo(b.x - a.x, b.z - a.z);
      this.way = (i + 1) % this.path.length;
    }
  }

  step(h: Heist, dt: number): void {
    this.px = this.x; this.pz = this.z; this.pyaw = this.yaw; this.pbow = this.bow;
    // With his crown gone the dream runs a little faster.
    const pace = h.player.crown ? CONFIG.dream.stirred : 1;
    if (this.walks) this.walk(dt * pace); else this.stand(h, dt * pace);
    this.see(h, dt);
  }

  private turn(to: number, dt: number): boolean {
    const off = wrap(to - this.yaw), most = CONFIG.dream.turnSpeed * dt;
    this.yaw = wrap(this.yaw + clamp(off, -most, most));
    return Math.abs(off) <= most;
  }

  private stand(h: Heist, dt: number): void {
    const d = CONFIG.dream, was = this.left;
    this.left -= dt;
    if (was > d.warn && this.left <= d.warn) h.emit({ type: 'dreamer turns', x: this.x, z: this.z });
    this.bow = approach(this.bow, this.left < d.warn ? 1 : 0, dt / (d.warn * 0.7));
    if (this.left > 0) return;
    const next = (this.look + 1) % this.looks.length;
    if (!this.turn(this.looks[next].yaw, dt)) { this.left = 0; return; }
    this.look = next;
    this.left = this.looks[next].hold;
  }

  private walk(dt: number): void {
    const to = this.path[this.way], dx = to.x - this.x, dz = to.z - this.z, d = Math.hypot(dx, dz), s = CONFIG.dream.walkSpeed * dt;
    const off = Math.abs(wrap(yawTo(dx, dz) - this.yaw));
    this.bow = approach(this.bow, off > 1.6 ? 1 : 0, dt * 2);
    if (d > s) this.turn(yawTo(dx, dz), dt);
    // Round a gentle corner they keep going. To come about, they stop.
    if (off > 1) return;
    if (d > s) { this.x += (dx / d) * s; this.z += (dz / d) * s; return; }
    this.x = to.x; this.z = to.z;
    if (this.loop) this.way = (this.way + 1) % this.path.length;
    else { if (!this.path[this.way + this.step1]) this.step1 = -this.step1; this.way += this.step1; }
  }

  private see(h: Heist, dt: number): void {
    const p = h.player, c = CONFIG.dream, dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz);
    const off = Math.abs(wrap(yawTo(dx, dz) - this.yaw)) * (180 / Math.PI);
    const touching = d < CONFIG.player.radius + CONFIG.guard.radius + 0.1;
    this.watching = touching || (d < c.sight && off < c.cone / 2 && !h.map.hidden(this, 1.8, p, p.crouched ? 0.8 : 1.4));
    let rate = 0;
    if (this.watching) {
      const speed = Math.hypot(p.x - p.px, p.z - p.pz) / dt, near = clamp((c.sight - d) / (c.sight - 5), 0, 1);
      if (speed > c.still) rate = (c.rate + c.rateSpeed * (speed / CONFIG.player.walkSpeed)) * lerp(c.far, 1, near);
      // Nobody is part of the orchard at arm's length.
      if (d < c.close) rate = Math.max(rate, c.rateClose);
      if (touching) rate = 4;
    }
    if (rate) { this.awake = Math.min(1, this.awake + rate * dt); this.calm = 0; } else if ((this.calm += dt) > c.settleAfter) this.awake = approach(this.awake, 0, c.settle * dt);
    if (!this.stirred && this.awake >= c.stirAt) {
      this.stirred = true;
      h.timesSeen++;
      h.emit({ type: 'dreamer stirs', x: this.x, z: this.z });
    } else if (this.awake < c.stirAt / 2) this.stirred = false;
    if (this.awake >= 1) h.wakeDream(this);
  }
}
