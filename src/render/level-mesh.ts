import * as THREE from 'three';
import { CONFIG } from '../sim/config';
import type { Heist } from '../sim/heist';
import { DOOR_HALF, Door, PILLAR_HALF, floorAt, ROOM, STOREY, Secret, TILE, Zone, centre } from '../sim/map';
import { approach } from '../sim/math';
import { buildChapel } from './chapel';
import { dress } from './dress';
import { buildLandmarks } from './landmarks';

/** Makes the surface for a picture, in whichever way the game is being drawn. */
export type Paint = (tex: string) => THREE.Material;

export const WALL_H = ROOM;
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
  private tall: number[] = [];

  /** A quad from corner `p`, along `u` then `v`, facing `n`, cut in four so the warp stays gentle. */
  quad(p: V3, u: V3, v: V3, n: V3, uw = 1, vh = 1, v0 = 0, u0 = 0, sub = 2, tall = 0): void {
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const flip = cross[0] * n[0] + cross[1] * n[1] + cross[2] * n[2] < 0;
    const base = this.pos.length / 3;
    for (let j = 0; j <= sub; j++) for (let i = 0; i <= sub; i++) {
      const s = i / sub, t = j / sub;
      for (let k = 0; k < 3; k++) this.pos.push(p[k] + u[k] * s + v[k] * t);
      this.nrm.push(...n);
      this.tall.push(tall);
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
    g.setAttribute('aTall', new THREE.Float32BufferAttribute(this.tall, 1));
    g.setIndex(this.idx);
    return g;
  }
}

interface Look { floor: string; ceil: string; wall: string; other: string[]; out: string }
const STONE: Look = { floor: 'floor_crypt', ceil: 'ceil_crypt', wall: 'wall_crypt', other: ['wall_crypt_b'], out: 'wall_crypt' };
const LOOK: Record<Zone, Look> = {
  hall: { floor: 'floor_throne', ceil: 'ceil_throne', wall: 'wall_throne', other: ['wall_throne_b', 'wall_throne_arms'], out: 'wall_crypt' },
  vault: { floor: 'floor_throne', ceil: 'ceil_throne', wall: 'wall_throne', other: ['wall_throne_arms', 'wall_throne_s'], out: 'wall_crypt' },
  crypt: STONE,
  yard: { ...STONE, floor: 'floor_cave' },
  roof: STONE,
  house: { floor: 'floor_crypt', ceil: 'floor_boards', wall: 'wall_mine', other: ['wall_mine_set'], out: 'wall_mine_set' },
  chapel: { floor: 'floor_crypt', ceil: 'ceil_crypt', wall: 'wall_catacombs', other: ['wall_catacombs_b', 'wall_crypt_epitaph'], out: 'wall_catacombs' },
};
/** What the open ground is made of. */
const GROUND: Record<string, string> = { ':': 'floor_mine', '"': 'floor_cave_moss', ',': 'floor_cave', T: 'floor_cave' };
/** Tiles to a side of each piece of the mesh, so that what is behind you is not drawn. */
const CHUNK = 12;

const hash = (x: number, y: number, d: number): number => (Math.imul(x * 73856093 ^ y * 19349663 ^ d * 83492791, 2654435761) >>> 8) % 100;

/** Everything that does not move, and the doors and cracked wall that do. */
export class LevelMesh {
  readonly root = new THREE.Group();
  private readonly doors: { door: Door; pivot: THREE.Group }[] = [];
  private readonly crack: THREE.Mesh;
  private readonly secrets: { secret: Secret; mesh: THREE.Mesh; base: number }[] = [];
  private pedestal!: THREE.Mesh;
  private moss: THREE.Mesh | null = null;
  private patches = '';
  private hits = 0;
  private jolt = 0;

  constructor(private readonly heist: Heist, private readonly paint: Paint, styled: boolean | 'estate' = false) {
    const looks: typeof LOOK = styled ? { ...LOOK, chapel: { floor: 'floor_crypt', ceil: 'chapel_ceil', wall: 'wall_catacombs', other: [], out: 'chapel_out' } } : LOOK;
    const map = heist.map, builders = new Map<string, { tex: string; b: Builder }>();
    let chunk = '';
    const B = (tex: string): Builder => {
      const key = `${tex} ${chunk}`;
      let e = builders.get(key);
      if (!e) builders.set(key, (e = { tex, b: new Builder() }));
      return e.b;
    };
    /** A wall on side (dx, dy) of a tile, from y0 to y1, facing back into it. Its art starts at `base`. */
    const wall = (tex: string, x: number, y: number, dx: number, dy: number, y0: number, y1: number, base = 0, tall = false) => {
      const c = centre({ x, y }), h = TILE / 2;
      B(tex).quad(
        [c.x + dx * h + dy * h, y0, c.z + dy * h - dx * h], [-dy * TILE, 0, dx * TILE], [0, y1 - y0, 0],
        [-dx, 0, -dy], 1, (y1 - y0) / WALL_H, (y0 - base) / WALL_H, 0, 2, +tall,
      );
    };
    const lamps = new Set(heist.light.torches.map((t) => `${Math.floor(t.x / TILE)},${Math.floor(t.z / TILE)},${floorAt(t.y)},${t.nx},${t.nz}`));
    for (let floor = 0; floor < map.floors + +map.sky; floor++) for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
      const c = map.at(x, y, floor);
      if (c === '#') continue;
      chunk = `${Math.floor(x / CHUNK)},${Math.floor(y / CHUNK)}`;
      const look = looks[map.zone(x, y, floor)], x0 = x * TILE, z0 = y * TILE, base = floor * STOREY;
      const low = map.isTunnel(x, y, floor), top = base + (low ? TUNNEL_H : WALL_H), open = map.isOpen(x, y, floor), out = map.outside(x, y, floor);
      // Something to stand on, unless it is air. The top of a wall is something.
      if (!floor || !map.isOpen(x, y, floor - 1)) {
        const tex = !floor ? (out && GROUND[c]) || (map.isMoss(x, y) ? 'floor_cave_moss' : look.floor)
          : low ? 'floor_crypt' : !out ? 'floor_boards' : map.zone(x, y, 0) === 'house' ? 'wall_emberworks' : styled ? 'lead' : 'floor_crypt';
        B(tex).quad([x0, base, z0], [TILE, 0, 0], [0, 0, TILE], [0, 1, 0]);
      }
      if (floor === map.floors) continue;
      if (!open) B(look.ceil).quad([x0, top, z0], [TILE, 0, 0], [0, 0, TILE], [0, -1, 0]);
      SIDES.forEach(([dx, dy], d) => {
        const nx = x + dx, ny = y + dy, r = hash(nx, ny, d + floor * 4);
        // Out of doors, a wall looks like the building it belongs to.
        const face = out ? looks[map.zone(nx, ny, floor)].out : look.wall;
        if (map.at(nx, ny, floor) === '#') {
          const plain = out || low || c === '+' || c === 'D' || c === 'c' || lamps.has(`${x},${y},${floor},${-dx},${-dy}`);
          const way = !floor && heist.level.exits.some((e) => e.x === x && e.y === y && e.dx === dx && e.dy === dy);
          wall(way ? 'door_wood' : !plain && !styled && r < 22 ? look.other[r % look.other.length] : face, x, y, dx, dy, base, top, base, open);
        } else if (map.isTunnel(nx, ny, floor) && !low) wall(face, x, y, dx, dy, base + TUNNEL_H, base + WALL_H, base, open);
        // Between the storeys: more wall, or the edge of the boards above.
        if (open && !map.isOpen(nx, ny, floor)) wall(out || map.at(nx, ny, floor + 1) === '#' || (styled && map.at(nx, ny, floor) === 's') ? face : 'floor_boards', x, y, dx, dy, base + WALL_H, base + STOREY, base + WALL_H, true);
      });
      if (c === 'P' && !styled) {
        const m = centre({ x, y }), p = PILLAR_HALF;
        const side = (y0: number, y1: number, v0: number) => {
          for (const [dx, dy] of SIDES) B(look.wall).quad([m.x + dx * p + dy * p, y0, m.z + dy * p - dx * p], [-dy * 2 * p, 0, dx * 2 * p], [0, y1 - y0, 0], [dx, 0, dy], p, (y1 - y0) / WALL_H, v0, 0, 2, +open);
        };
        side(base, base + WALL_H, 0);
        if (open) side(base + WALL_H, base + STOREY, 0);
        if (open && map.at(x, y, floor + 1) !== 'P') B(look.wall).quad([m.x - p, base + STOREY, m.z - p], [2 * p, 0, 0], [0, 0, 2 * p], [0, 1, 0], p, p);
      }
    }
    for (const { tex, b } of builders.values()) this.root.add(new THREE.Mesh(b.build(), paint(tex)));

    if (styled) this.root.add(new THREE.Mesh(dress(heist), paint('palette')), new THREE.Mesh(buildLandmarks(map.props), paint('palette')));
    if (styled === 'estate') this.root.add(buildChapel(paint));

    const leaf = new THREE.BoxGeometry(TILE - 0.04, DOOR_H, DOOR_HALF * 2);
    leaf.translate((TILE - 0.04) / 2, DOOR_H / 2, 0);
    const lintel = new THREE.BoxGeometry(TILE, WALL_H - DOOR_H, 0.5);
    lintel.translate(0, (WALL_H + DOOR_H) / 2, 0);
    for (const door of map.doors) {
      const c = centre(door), frame = new THREE.Group(), pivot = new THREE.Group();
      frame.position.set(c.x, 0, c.z);
      if (!door.ns) frame.rotation.y = Math.PI / 2;
      pivot.position.x = -(TILE - 0.04) / 2;
      const mat = paint(door.vault ? 'door_locked' : 'door_wood');
      pivot.add(new THREE.Mesh(leaf, mat));
      frame.add(pivot, new THREE.Mesh(lintel, paint('wall_crypt')));
      this.root.add(frame);
      this.doors.push({ door, pivot });
    }

    const box = new THREE.BoxGeometry(TILE, WALL_H, TILE), at = centre(map.crack);
    box.translate(0, WALL_H / 2, 0);
    this.crack = new THREE.Mesh(box, paint('wall_crypt_cracked'));
    this.crack.position.set(at.x, 0, at.z);
    this.root.add(this.crack);

    // A false wall is a little wrong, if you look: a sealed arch below, a split seam above.
    for (const secret of map.secrets) {
      const mesh = new THREE.Mesh(box, paint(styled && map.zone(secret.x, secret.y) === 'chapel' ? 'sealed' : secret.floor ? 'wall_throne_split' : 'wall_crypt_sealed')), c = centre(secret), base = secret.floor * STOREY;
      mesh.position.set(c.x, base, c.z);
      this.secrets.push({ secret, mesh, base });
      this.root.add(mesh);
    }

    // Tall enough underneath to rise without showing its foot.
    const stand = new THREE.BoxGeometry(0.56, 1.2, 0.56);
    stand.translate(0, 0.2, 0);
    for (const p of map.props) {
      if (p.kind !== 'pedestal') continue;
      const m = new THREE.Mesh(stand, paint('wall_crypt'));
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
    for (const q of this.secrets) {
      if (!q.secret.open || !q.mesh.visible) continue;
      // Down into the floor, or up into the ceiling when there is a room below.
      q.mesh.position.y += (q.base ? 1 : -1) * dt * 2.2;
      q.mesh.visible = Math.abs(q.mesh.position.y - q.base) < WALL_H;
    }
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
    for (const m of map.moss) for (const floor of [floorAt(m.y ?? 0)]) for (let i = Math.floor((m.x - r) / cell); i < (m.x + r) / cell; i++) for (let j = Math.floor((m.z - r) / cell); j < (m.z + r) / cell; j++) {
      const x = i * cell, z = j * cell, cx = x + cell / 2, cz = z + cell / 2;
      if (done.has(`${floor},${i},${j}`) || map.solidAt(cx, cz, floor) || !map.mossPatch(cx, cz, floor)) continue;
      done.add(`${floor},${i},${j}`);
      b.quad([x, floor * STOREY + 0.012, z], [cell, 0, 0], [0, 0, cell], [0, 1, 0], cell / TILE, cell / TILE, z / TILE, x / TILE, 1);
    }
    this.moss = new THREE.Mesh(b.build(), this.paint('floor_cave_moss'));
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
