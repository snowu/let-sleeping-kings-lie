import { expect, test } from 'vitest';
import { before, bedside, gallery } from '../src/sim/gallery';
import { Heist, idle } from '../src/sim/heist';
import { LEVELS } from '../src/sim/levels';
import { TILE, tileOf } from '../src/sim/map';
import { yawTo } from '../src/sim/math';
import { Rng } from '../src/sim/math';

/** Walks straight from the way in up the middle, across to a picture, and uses it. */
function visit(k: number): string | null {
  const h = new Heist(gallery()), f = h.level.frames![k], p = h.player, goal = before(f);
  for (const to of [{ x: h.map.width, z: goal.z }, goal, { x: f.x + f.nx * 1.2, z: f.z }]) {
    for (let i = 0; i < 1200 && Math.hypot(to.x - p.x, to.z - p.z) > 0.15; i++) h.step({ ...idle(yawTo(to.x - p.x, to.z - p.z)), ahead: 1 });
  }
  h.step(idle(yawTo(-f.nx, -f.nz)));
  const a = h.action();
  if (a?.kind !== 'enter' || a.frame !== f) return `cannot reach ${f.name}`;
  h.step({ ...idle(p.yaw), use: true });
  const e = h.events.find((e) => e.type === 'enter');
  return e?.type === 'enter' ? e.frame.id! : null;
}

test('every heist has a picture, and going in opens that heist', () => {
  const frames = gallery().frames!;
  expect(frames).toHaveLength(6);
  expect(frames.filter((f) => f.id).map((f) => f.id).sort()).toEqual([...LEVELS.map((l) => l.id), 'noon'].sort());
  frames.forEach((f, k) => { if (!f.curtain) expect(visit(k)).toBe(f.id ?? null); });
});

test('nobody reaches the king, leaves the hall, or uses a bow or a hook there', () => {
  const h = new Heist(gallery()), rng = new Rng(4), p = h.player, bed = bedside(h.map);
  let yaw = 0;
  for (let i = 0; i < 10 * 3600; i++) {
    if (i % 30 === 0) yaw = rng.next() < 0.6 ? rng.next() * 1.4 - 0.7 : rng.next() * 6.283;
    h.step({ ...idle(yaw), pitch: 0.6, ahead: 1, run: true, roll: i % 30 === 12, hook: i % 30 === 3, draw: i % 30 > 15, crouch: i % 90 > 60 });
    const t = tileOf(p.x, p.z);
    if (h.map.solidAt(p.x, p.z) || p.climb || p.drawn || p.y !== 0 || p.z < bed.z + TILE + 1) throw new Error(`${t.x},${t.y} at ${p.y}`);
  }
  expect(h.phase).toBe('playing');
});

test('Noon hangs behind a curtain that only opens once its torch is out', () => {
  const h = new Heist(gallery()), f = h.level.frames!.find((o) => o.curtain)!, p = h.player, torch = h.light.torches[f.curtain!.torch];
  const face = (x: number, z: number) => { Object.assign(p, { x: f.x + f.nx * 1.4, z }); h.step(idle(yawTo(x - p.x, z - p.z))); return h.action(); };
  const use = () => h.step({ ...idle(p.yaw), use: true });
  expect(face(f.x, f.z)?.kind).toBe('curtain');
  use();
  expect(f.curtain!.open).toBe(false);
  const lit = h.lightAt(f.x + f.nx, f.z);
  expect(face(torch.x, torch.z)?.kind).toBe('snuff');
  use();
  // A little light comes round it, less than the torch gave.
  expect(h.lightAt(f.x + f.nx, f.z)).toBeGreaterThan(0.1);
  expect(h.lightAt(f.x + f.nx, f.z)).toBeLessThan(lit);
  expect(face(f.x, f.z)?.kind).toBe('curtain');
  use();
  expect(f.curtain!.open).toBe(true);
  h.step(idle(p.yaw));
  expect(h.action()?.kind).toBe('enter');
  expect(gallery({}, true).frames!.find((o) => o.curtain)!.curtain!.open).toBe(true);
});
