import * as THREE from 'three';
import { CONFIG } from '../sim/config';
import type { Heist } from '../sim/heist';
import { DOOR_HALF, Door, PILLAR_HALF, TILE, Zone, centre } from '../sim/map';
import { approach } from '../sim/math';
import type { Art } from './art';
import { Shared, ps1Material } from './ps1';

export const WALL_H = 2.6;
export const DOOR_H = 2.1;
export const TUNNEL_H = 1.2;

type V3 = [number, number, number];
const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

/** Gathers quads for one texture. */
class Builder {
  private pos: number[] = [];
  private nrm: number[] = [];
  private uv: number[] = [];
  private idx: number[] = [];

  /** A quad from corner `p`, along `u` then `v`, facing `n`, cut in four so the warp stays gentle. */
  quad(p: V3, u: V3, v: V3, n: V3, uw = 1, vh = 1, v0 = 0, u0 = 0, sub = 2): void {
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const flip = cross[0] * n[0] + cross[1] * n[1] + cross[2] * n[2] < 0;
    const base = this.pos.length / 3;
    for (let j = 0; j <= sub; j++) for (let i = 0; i <= sub; i++) {
      const s = i / sub, t = j / sub;
      for (let k = 0; k < 3; k++) this.pos.push(p[k] + u[k] * s + v[k] * t);
      this.nrm.push(...n);
      this.uv.push(u0 + uw * s, v0 + vh * t);
    }
    for (let j = 0; j < sub; j++) for (let i = 0; i < sub; i++) {
      const a = base + j * (sub + 1) + i, b = a + 1, d = a + sub + 1, c = d + 1;
      this.idx.push(...(flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d]));
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    return g;
  }
}

const LOOK: Record<Zone, { floor: string; ceil: string; wall: string; other: string[] }> = {
  hall: { floor: 'floor_throne', ceil: 'ceil_throne', wall: 'wall_throne', other: ['wall_throne_b', 'wall_throne_arms'] },
  vault: { floor: 'floor_throne', ceil: 'ceil_throne', wall: 'wall_throne', other: ['wall_throne_arms', 'wall_throne_s'] },
  crypt: { floor: 'floor_crypt', ceil: 'ceil_crypt', wall: 'wall_crypt', other: ['wall_crypt_b'] },
};

const hash = (x: number, y: number, d: number): number => (Math.imul(x * 73856093 ^ y * 19349663 ^ d * 83492791, 2654435761) >>> 8) % 100;

/** Everything that does not move, and the doors and cracked wall that do. */
export class LevelMesh {
  readonly root = new THREE.Group();
  private readonly doors: { door: Door; pivot: THREE.Group }[] = [];
  private readonly crack: THREE.Mesh;
  private pedestal!: THREE.Mesh;
  private moss: THREE.Mesh | null = null;
  private patches = '';
  private hits = 0;
  private jolt = 0;

  constructor(private readonly heist: Heist, private readonly shared: Shared, private readonly art: Art) {
    const map = heist.map, builders = new Map<string, Builder>();
    const B = (tex: string): Builder => {
      let b = builders.get(tex);
      if (!b) builders.set(tex, (b = new Builder()));
      return b;
    };
    /** A wall on side (dx, dy) of a tile, from y0 to y1, facing back into it. */
    const wall = (tex: string, x: number, y: number, dx: number, dy: number, y0: number, y1: number) => {
      const c = centre({ x, y }), h = TILE / 2;
      B(tex).quad(
        [c.x + dx * h + dy * h, y0, c.z + dy * h - dx * h], [-dy * TILE, 0, dx * TILE], [0, y1 - y0, 0],
        [-dx, 0, -dy], 1, (y1 - y0) / WALL_H, y0 / WALL_H,
      );
    };
    for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
      const c = map.at(x, y);
      if (c === '#') continue;
      const look = LOOK[map.zone(x, y)], x0 = x * TILE, z0 = y * TILE;
      const top = map.isTunnel(x, y) ? TUNNEL_H : WALL_H;
      B(map.isMoss(x, y) ? 'floor_cave_moss' : look.floor).quad([x0, 0, z0], [TILE, 0, 0], [0, 0, TILE], [0, 1, 0]);
      B(look.ceil).quad([x0, top, z0], [TILE, 0, 0], [0, 0, TILE], [0, -1, 0]);
      SIDES.forEach(([dx, dy], d) => {
        const nx = x + dx, ny = y + dy, r = hash(nx, ny, d);
        // The way out of a doorway or a tunnel is part of the wall it goes through.
        if (map.at(nx, ny) === '#') {
          const plain = c === 'v' || c === '+' || c === 'D' || c === 'c' || heist.light.torches.some((t) => t.nx === -dx && t.nz === -dy && Math.floor(t.x / TILE) === x && Math.floor(t.z / TILE) === y);
          wall(!plain && r < 22 ? look.other[r % look.other.length] : look.wall, x, y, dx, dy, 0, top);
        } else if (map.isTunnel(nx, ny) && !map.isTunnel(x, y)) wall(look.wall, x, y, dx, dy, TUNNEL_H, WALL_H);
      });
      if (c === 'P') {
        const m = centre({ x, y }), p = PILLAR_HALF;
        for (const [dx, dy] of SIDES) {
          B(look.wall).quad([m.x + dx * p + dy * p, 0, m.z + dy * p - dx * p], [-dy * 2 * p, 0, dx * 2 * p], [0, WALL_H, 0], [dx, 0, dy], PILLAR_HALF);
        }
      }
    }
    for (const [tex, b] of builders) this.root.add(new THREE.Mesh(b.build(), ps1Material(shared, art.get(tex))));

    const leaf = new THREE.BoxGeometry(TILE - 0.04, DOOR_H, DOOR_HALF * 2);
    leaf.translate((TILE - 0.04) / 2, DOOR_H / 2, 0);
    const lintel = new THREE.BoxGeometry(TILE, WALL_H - DOOR_H, 0.5);
    lintel.translate(0, (WALL_H + DOOR_H) / 2, 0);
    for (const door of map.doors) {
      const c = centre(door), frame = new THREE.Group(), pivot = new THREE.Group();
      frame.position.set(c.x, 0, c.z);
      if (!door.ns) frame.rotation.y = Math.PI / 2;
      pivot.position.x = -(TILE - 0.04) / 2;
      const mat = ps1Material(shared, art.get(door.vault ? 'door_locked' : 'door_wood'));
      pivot.add(new THREE.Mesh(leaf, mat));
      frame.add(pivot, new THREE.Mesh(lintel, ps1Material(shared, art.get('wall_crypt'))));
      this.root.add(frame);
      this.doors.push({ door, pivot });
    }

    const box = new THREE.BoxGeometry(TILE, WALL_H, TILE), at = centre(map.crack);
    box.translate(0, WALL_H / 2, 0);
    this.crack = new THREE.Mesh(box, ps1Material(shared, art.get('wall_crypt_cracked')));
    this.crack.position.set(at.x, 0, at.z);
    this.root.add(this.crack);

    // Tall enough underneath to rise without showing its foot.
    const stand = new THREE.BoxGeometry(0.56, 1.2, 0.56);
    stand.translate(0, 0.2, 0);
    for (const p of map.props) {
      if (p.kind !== 'pedestal') continue;
      const m = new THREE.Mesh(stand, ps1Material(shared, art.get('wall_crypt')));
      m.position.set(p.x, 0, p.z);
      this.pedestal = m;
      this.root.add(m);
    }
  }

  update(dt: number): void {
    for (const d of this.doors) d.pivot.rotation.y = -1.7 * d.door.t * (2 - d.door.t);
    this.pedestal.position.y = this.heist.pedestal * 0.35;
    this.growMoss();
    const map = this.heist.map, at = centre(map.crack);
    if (map.crackHits !== this.hits) { this.hits = map.crackHits; this.jolt = 0.2; }
    this.jolt = approach(this.jolt, 0, dt);
    this.crack.position.x = at.x + Math.sin(this.jolt * 90) * 0.04 * (this.jolt > 0 ? 1 : 0);
    if (map.crackBroken) {
      this.crack.position.y -= dt * 4;
      this.crack.visible = this.crack.position.y > -WALL_H;
    }
  }

  /** Moss from arrows, drawn exactly where the rules say the floor is quiet. */
  private growMoss(): void {
    const { map } = this.heist, now = map.moss.map((m) => `${m.x},${m.z}`).join(' ');
    if (now === this.patches) return;
    this.patches = now;
    if (this.moss) {
      this.root.remove(this.moss);
      this.moss.geometry.dispose();
      (this.moss.material as THREE.Material).dispose();
      this.moss = null;
    }
    if (!map.moss.length) return;
    const b = new Builder(), cell = 0.125, r = CONFIG.bow.mossRadius, done = new Set<string>();
    for (const m of map.moss) for (let i = Math.floor((m.x - r) / cell); i < (m.x + r) / cell; i++) for (let j = Math.floor((m.z - r) / cell); j < (m.z + r) / cell; j++) {
      const x = i * cell, z = j * cell, cx = x + cell / 2, cz = z + cell / 2;
      if (done.has(`${i},${j}`) || map.solidAt(cx, cz) || !map.mossPatch(cx, cz)) continue;
      done.add(`${i},${j}`);
      b.quad([x, 0.012, z], [cell, 0, 0], [0, 0, cell], [0, 1, 0], cell / TILE, cell / TILE, z / TILE, x / TILE, 1);
    }
    this.moss = new THREE.Mesh(b.build(), ps1Material(this.shared, this.art.get('floor_cave_moss')));
    this.root.add(this.moss);
  }

  dispose(): void {
    this.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    });
  }
}
