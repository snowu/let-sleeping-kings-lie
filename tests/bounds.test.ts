import { expect, test } from 'vitest';
import { crypt } from '../src/sim/crypt';
import { estate } from '../src/sim/estate';
import { Heist, idle } from '../src/sim/heist';
import { TILE, floorAt, tileOf } from '../src/sim/map';
import { Rng } from '../src/sim/math';
import { tower } from '../src/sim/tower';
import { Level, vault01 } from '../src/sim/vault-01';

/** Thieves who throw the hook at everything and jump off whatever they reach. None may leave the map, or end up inside a wall. */
function romp(make: () => Level, seed: number, minutes: number): string[] {
  const h = new Heist(make()), rng = new Rng(seed), { map, player: p } = h, bad = new Set<string>();
  h.guards.length = 0; h.dead.length = 0; if (h.king) h.king.step = () => {};
  let yaw = 0, pitch = 0, ahead = 1, crouch = false;
  // Start all over the place, not only at the gate.
  for (let k = 0; k < 200; k++) {
    const t = { x: Math.floor(rng.next() * map.width), y: Math.floor(rng.next() * map.height) };
    const f = map.earth ? Math.floor(rng.next() * (map.earth + 1)) : 0;
    if (map.standable(t.x, t.y, f) && !map.ramp(t.x, t.y, f) && !map.solidAt((t.x + 0.5) * TILE, (t.y + 0.5) * TILE, f)) { p.y = p.py = f * 3; p.x = (t.x + 0.5) * TILE; p.z = (t.y + 0.5) * TILE; break; }
  }
  for (let i = 0; i < minutes * 3600; i++) {
    if (i % 40 === 0) {
      yaw = rng.next() * 6.283; pitch = rng.next() * 1.9 - 0.5; ahead = rng.next() < 0.15 ? -1 : 1; crouch = rng.next() < 0.2;
    }
    const was = p.y;
    h.step({ ...idle(yaw), pitch, ahead, run: true, crouch, hook: i % 40 === 1, roll: i % 40 === 25, drop: i % 40 === 39 && rng.next() < 0.5 });
    const t = tileOf(p.x, p.z), at = `${t.x},${t.y} at ${p.y.toFixed(1)} m`;
    if (p.x < 0 || p.z < 0 || p.x > map.width * TILE || p.z > map.height * TILE) { bad.add(`outside: ${at}`); break; }
    if (!p.climb && map.solidAt(p.x, p.z, floorAt(p.y))) bad.add(`in a wall: ${at}`);
    if (!p.climb && !p.hang && p.y < map.ground(p.x, p.z, was) - 0.01) bad.add(`through a floor: ${at}`);
  }
  return [...bad].slice(0, 4);
}

for (const [name, make] of [['vault', vault01], ['estate', estate], ['tower', tower], ['crypt', crypt]] as const) {
  for (let seed = 1; seed <= 6; seed++) test(`nobody gets out of the ${name}, thief ${seed}`, () => { expect(romp(make, seed, 10)).toEqual([]); }, 30000);
}
