import * as THREE from 'three';
import { CONFIG } from '../sim/config';
import type { Heist } from '../sim/heist';
import { DOOR_HALF, Door, floorAt, ROOM, STOREY, Secret, TILE, Zone, centre } from '../sim/map';
import { approach } from '../sim/math';
import { buildChapel } from './chapel';
import { dress } from './dress';
import { type Curtain, buildGallery } from './gallery';
import { buildLandmarks, greatBell } from './landmarks';
import { orchard } from './orchard';
import { Rng } from '../sim/math';
import { clump } from './models';
import { Solid } from './solid';
import type { Surface } from './style';

export type Paint = (tex: Surface) => THREE.Material;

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

  /** A quad from corner `p`, along `u` then `v`, facing `n`. */
  quad(p: V3, u: V3, v: V3, n: V3, uw = 1, vh = 1, v0 = 0, u0 = 0, tall = 0): void {
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const flip = cross[0] * n[0] + cross[1] * n[1] + cross[2] * n[2] < 0;
    const base = this.pos.length / 3;
    for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      for (let k = 0; k < 3; k++) this.pos.push(p[k] + u[k] * s + v[k] * t);
      this.nrm.push(...n);
      this.tall.push(tall);
      this.uv.push(u0 + uw * s, v0 + vh * t);
    }
    this.idx.push(...(flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]).map((i) => base + i));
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

interface Look { floor: Surface; ceil: Surface; wall: Surface; out: Surface }
const STONE: Look = { floor: 'flags', ceil: 'ceil_stone', wall: 'stone', out: 'stone' };
const HALL: Look = { floor: 'flags', ceil: 'ceil_boards', wall: 'ashlar', out: 'stone' };
const LOOK: Record<Zone, Look> = {
  hall: HALL,
  vault: HALL,
  crypt: STONE,
  yard: { ...STONE, floor: 'grass' },
  roof: STONE,
  scaffold: { floor: 'boards', ceil: 'boards', wall: 'timber', out: 'timber' },
  house: { floor: 'flags', ceil: 'boards', wall: 'timber', out: 'timber' },
  chapel: { floor: 'flags', ceil: 'ceiling', wall: 'plaster', out: 'ashlar' },
};
/** What the open ground is made of. */
const GROUND: Record<string, Surface> = { ':': 'gravel', '"': 'moss', ',': 'grass', T: 'grass' };
/** Tiles to a side of each piece of the mesh, so that what is behind you is not drawn. */
const CHUNK = 12;
const SUNK = 0.16;

/** Everything that does not move, and the doors and cracked wall that do. */
export class LevelMesh {
  readonly root = new THREE.Group();
  private readonly doors: { door: Door; pivot: THREE.Group }[] = [];
  private readonly crack: THREE.Mesh;
  private readonly secrets: { secret: Secret; mesh: THREE.Mesh; base: number }[] = [];
  private pedestal: THREE.Mesh | null = null;
  private breath: THREE.Object3D | null = null;
  private curtain: Curtain | null = null;
  private bell: THREE.Mesh | null = null;
  private moss: THREE.Mesh | null = null;
  private patches = '';
  private hits = 0;
  private jolt = 0;
  private sway = 0;
  private slept = 0;

  constructor(private readonly heist: Heist, private readonly paint: Paint) {
    const map = heist.map, builders = new Map<string, { tex: Surface; b: Builder }>();
    let chunk = '';
    const B = (tex: Surface): Builder => {
      const key = `${tex} ${chunk}`;
      let e = builders.get(key);
      if (!e) builders.set(key, (e = { tex, b: new Builder() }));
      return e.b;
    };
    /** A wall on side (dx, dy) of a tile, from y0 to y1, facing back into it. Its art starts at `base`. */
    const wall = (tex: Surface, x: number, y: number, dx: number, dy: number, y0: number, y1: number, base = 0, tall = false) => {
      const c = centre({ x, y }), h = TILE / 2;
      B(tex).quad(
        [c.x + dx * h + dy * h, y0, c.z + dy * h - dx * h], [-dy * TILE, 0, dx * TILE], [0, y1 - y0, 0],
        [-dx, 0, -dy], 1, (y1 - y0) / WALL_H, (y0 - base) / WALL_H, 0, +tall,
      );
    };
    for (let floor = 0; floor < map.floors + +map.sky; floor++) for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
      const c = map.at(x, y, floor);
      if (c === '#') continue;
      chunk = `${Math.floor(x / CHUNK)},${Math.floor(y / CHUNK)}`;
      const look = LOOK[map.zone(x, y, floor)], x0 = x * TILE, z0 = y * TILE, base = floor * STOREY;
      const low = map.isTunnel(x, y, floor), top = base + (low ? TUNNEL_H : WALL_H), open = map.isOpen(x, y, floor), out = map.outside(x, y, floor);
      // Something to stand on, unless it is air. The top of a wall is something.
      const zone = map.zone(x, y, floor);
      if (!map.ramp(x, y, floor) && (!floor || !map.isOpen(x, y, floor - 1))) {
        const tex = floor <= map.earth ? (out && GROUND[c]) || (map.isMoss(x, y) && !floor ? 'moss' : look.floor)
          : low ? 'flags' : !out || zone === 'scaffold' ? 'boards' : map.stairs ? 'leads' : 'slates';
        // Water lies a hand below the floor round it.
        const wet = c === 'w', y0 = base - (wet ? SUNK : 0);
        B(wet ? 'water' : tex).quad([x0, y0, z0], [TILE, 0, 0], [0, 0, TILE], [0, 1, 0]);
        if (wet) for (const [dx, dy] of SIDES) if (map.at(x + dx, y + dy, floor) !== 'w') wall('stone', x, y, dx, dy, y0, base, y0);
      }
      if (floor === map.floors) continue;
      if (!open) B(look.ceil).quad([x0, top, z0], [TILE, 0, 0], [0, 0, TILE], [0, -1, 0]);
      for (const [dx, dy] of SIDES) {
        const nx = x + dx, ny = y + dy;
        // Above the walls round the place there is only the night.
        if (floor && map.sky && (nx < 0 || ny < 0 || nx >= map.width || ny >= map.height)) continue;
        // Out of doors, a wall looks like the building it belongs to.
        const face = out || zone === 'scaffold' ? LOOK[map.zone(nx, ny, floor)].out : look.wall;
        if (map.at(nx, ny, floor) === '#') {
          const way = heist.level.exits.some((e) => (e.floor ?? 0) === floor && e.x === x && e.y === y && e.dx === dx && e.dy === dy);
          wall(way ? 'door' : face, x, y, dx, dy, base, top, base, open);
        } else if (map.isTunnel(nx, ny, floor) && !low) wall(face, x, y, dx, dy, base + TUNNEL_H, base + WALL_H, base, open);
        // Between the storeys: more wall, or the edge of the boards above.
        if (open && !map.isOpen(nx, ny, floor)) wall(out || map.at(nx, ny, floor + 1) === '#' || map.at(nx, ny, floor) === 's' ? face : floor < map.earth ? 'stone' : 'boards', x, y, dx, dy, base + WALL_H, base + STOREY, base + WALL_H, true);
      }
    }
    for (const { tex, b } of builders.values()) this.root.add(new THREE.Mesh(b.build(), paint(tex)));

    this.root.add(new THREE.Mesh(map.noon ? orchard(heist) : dress(heist), paint('palette')), new THREE.Mesh(buildLandmarks(map.props), paint('palette')));
    for (const p of map.props) if (p.kind === 'bell') {
      this.bell = new THREE.Mesh(greatBell(), paint('palette'));
      this.bell.position.set(p.x, (p.y ?? 0) + 4.6, p.z);
      this.root.add(this.bell);
    }
    if (!map.noon) {
      // Tufts of grass where the ground is open.
      const tufts = new Map<string, Solid>(), rng = new Rng(21);
      for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) if (map.at(x, y) === ',' || map.at(x, y) === 'T') {
        const key = `${Math.floor(x / CHUNK)},${Math.floor(y / CHUNK)}`, s = tufts.get(key) ?? new Solid();
        s.tall = 0;
        tufts.set(key, s);
        for (let i = 0; i < 3; i++) clump(s, 2, [(x + rng.next()) * TILE, 0.12, (y + rng.next()) * TILE], 0.18 + rng.next() * 0.14, rng);
      }
      for (const s of tufts.values()) { const m = new THREE.Mesh(s.build(), paint('palette')); m.name = 'tufts'; this.root.add(m); }
    }
    if (heist.level.id === 'estate') this.root.add(buildChapel(paint));
    if (heist.level.frames) { const g = buildGallery(heist, paint); this.breath = g.breath; this.curtain = g.curtain; this.root.add(g.root); }

    const leaf = new THREE.BoxGeometry(TILE - 0.04, DOOR_H, DOOR_HALF * 2);
    leaf.translate((TILE - 0.04) / 2, DOOR_H / 2, 0);
    const lintel = new THREE.BoxGeometry(TILE, WALL_H - DOOR_H, 0.5);
    lintel.translate(0, (WALL_H + DOOR_H) / 2, 0);
    for (const door of map.doors) {
      const c = centre(door), frame = new THREE.Group(), pivot = new THREE.Group();
      frame.position.set(c.x, c.y ?? 0, c.z);
      if (!door.ns) frame.rotation.y = Math.PI / 2;
      pivot.position.x = -(TILE - 0.04) / 2;
      const mat = paint('door');
      pivot.add(new THREE.Mesh(leaf, mat));
      frame.add(pivot, new THREE.Mesh(lintel, paint('stone')));
      this.root.add(frame);
      this.doors.push({ door, pivot });
    }

    const box = new THREE.BoxGeometry(TILE, WALL_H, TILE), at = centre(map.crack);
    box.translate(0, WALL_H / 2, 0);
    this.crack = new THREE.Mesh(box, paint('cracked'));
    this.crack.position.set(at.x, at.y ?? 0, at.z);
    if (map.crack.x >= 0) this.root.add(this.crack);

    // A false wall is a little wrong, if you look: a sealed arch.
    for (const secret of map.secrets) {
      const mesh = new THREE.Mesh(box, paint('sealed')), c = centre(secret), base = secret.floor * STOREY;
      mesh.position.set(c.x, base, c.z);
      this.secrets.push({ secret, mesh, base });
      this.root.add(mesh);
    }

    // Tall enough underneath to rise without showing its foot.
    const stand = new THREE.BoxGeometry(0.56, 1.2, 0.56);
    stand.translate(0, 0.2, 0);
    for (const p of map.props) {
      if (p.kind !== 'pedestal') continue;
      const m = new THREE.Mesh(stand, paint('stone'));
      m.position.set(p.x, p.y ?? 0, p.z);
      this.pedestal = m;
      this.root.add(m);
    }
  }

  update(dt: number): void {
    for (const d of this.doors) d.pivot.rotation.y = -1.7 * d.door.t * (2 - d.door.t);
    if (this.pedestal) this.pedestal.position.y = (this.heist.map.crown.floor ?? 0) * STOREY + this.heist.pedestal * 0.35;
    if (this.bell) {
      // It gathers way, swings with each stroke, and comes slowly to rest.
      const ringing = this.heist.tolling();
      this.sway = approach(this.sway, ringing ? 0.32 : 0, dt * (ringing ? 0.3 : 0.07));
      this.bell.rotation.z = Math.sin((this.heist.time * Math.PI) / CONFIG.bellStrike) * this.sway;
    }
    // Slow and deep: he will not wake.
    this.curtain?.update(dt);
    if (this.breath) this.breath.scale.y = 1 + 0.05 * Math.sin((this.slept += dt) * 1.15);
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
      b.quad([x, floor * STOREY + 0.012, z], [cell, 0, 0], [0, 0, cell], [0, 1, 0], cell / TILE, cell / TILE, z / TILE, x / TILE);
    }
    this.moss = new THREE.Mesh(b.build(), this.paint('moss'));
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
