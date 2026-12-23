import { describe, expect, test } from 'vitest';
import type { ArrowKind } from '../src/sim/arrows';
import { CONFIG } from '../src/sim/config';
import { Heist, idle } from '../src/sim/heist';
import { Vec, centre } from '../src/sim/map';
import { yawTo } from '../src/sim/math';
import { flee, spotted } from './flee';

const place = (e: Vec, p: Vec) => { e.x = p.x; e.z = p.z; };
/** You at a tile, and the guards far away behind walls. */
function alone(x: number, y: number): Heist {
  const h = new Heist();
  h.guards.forEach((g) => { place(g, centre({ x: 1, y: 11 })); g.step = () => {}; });
  place(h.player, centre({ x, y }));
  return h;
}
/** Draw fully, aim at a point, let go, and wait for it to land. */
function shoot(h: Heist, arrow: ArrowKind, at: Vec, height: number, wait = 1.5): string[] {
  const p = h.player, yaw = yawTo(at.x - p.x, at.z - p.z), d = Math.hypot(at.x - p.x, at.z - p.z), seen: string[] = [];
  const pitch = Math.atan2(height - 1.55 + (9.8 / 2) * (d / CONFIG.bow.fast) ** 2, d);
  const step = (draw: boolean) => { h.step({ ...idle(yaw), pitch, draw, arrow }); seen.push(...h.events.map((e) => e.type)); };
  for (let i = 0; i < 45; i++) step(true);
  for (let i = 0; i < wait * 60; i++) step(false);
  return seen;
}

describe('arrows', () => {
  test('water puts out a wall torch, and the spot under it goes dark', () => {
    const h = alone(11, 1), t = h.light.torches[1], before = h.lightAt(t.x, t.z + 1);
    shoot(h, 'water', t, 1.45);
    expect(t.lit).toBe(false);
    expect(h.lightAt(t.x, t.z + 1)).toBeLessThan(before / 3);
    expect(h.player.quiver.water).toBe(CONFIG.bow.quiver.water - 1);
  });

  test('fire lights it again', () => {
    const h = alone(11, 1), t = h.light.torches[1];
    t.lit = false;
    shoot(h, 'fire', t, 1.45);
    expect(t.lit).toBe(true);
    expect(h.light.fire.lit).toBe(false);
  });

  test('moss makes stone quiet, but not through a wall', () => {
    const h = alone(11, 5), at = centre({ x: 14, y: 5 });
    expect(h.map.mossPatch(at.x, at.z)).toBe(false);
    shoot(h, 'moss', at, 0);
    expect(h.map.moss).toHaveLength(1);
    expect(h.map.mossPatch(at.x, at.z)).toBe(true);
    h.map.moss[0] = centre({ x: 14, y: 5 });
    h.map.moss[0].z += 0.9;
    expect(h.map.mossPatch(at.x, 14.2)).toBe(false);
  });

  test('noise rattles for a while, and can be picked up', () => {
    const h = alone(11, 5), at = centre({ x: 14, y: 5 });
    expect(shoot(h, 'noise', at, 0, 5).filter((e) => e === 'tap').length).toBeGreaterThan(2);
    const [a] = h.arrows;
    place(h.player, { x: a.x - 0.6, z: a.z });
    h.step({ ...idle(yawTo(1, 0)), pitch: -1, use: true });
    h.step(idle());
    expect(h.arrows).toHaveLength(0);
    expect(h.player.quiver.noise).toBe(CONFIG.bow.quiver.noise);
  });

  test('a fire on the floor lights the dark, burns moss away, and dies', () => {
    const h = alone(11, 5), at = centre({ x: 14, y: 5 });
    shoot(h, 'moss', at, 0);
    const dark = h.lightAt(at.x, at.z);
    shoot(h, 'fire', at, 0);
    expect(h.lightAt(at.x, at.z)).toBeGreaterThan(dark + 0.3);
    expect(h.map.moss).toHaveLength(0);
    for (let i = 0; i < (CONFIG.bow.fireTime + 1) * 60; i++) h.step(idle());
    expect(h.lightAt(at.x, at.z)).toBeCloseTo(dark, 5);
  });

  test('fire takes a guard down, water only wakes them up to you', () => {
    for (const [kind, state] of [['fire', 'down'], ['water', 'search']] as const) {
      const h = alone(12, 5), g = h.guards[0];
      place(g, centre({ x: 14, y: 5 }));
      shoot(h, kind, g, 1.1);
      expect(g.state).toBe(state);
    }
  });

  test('a shut door stops an arrow', () => {
    const h = alone(4, 2), at = centre({ x: 7, y: 2 });
    shoot(h, 'noise', at, 1);
    expect(h.arrows[0].x).toBeLessThan(centre({ x: 5, y: 2 }).x);
  });

  test('easing the bow keeps the arrow, and a nocked fire arrow gives you away', () => {
    const h = alone(12, 5), p = h.player, dark = h.lightOnBody();
    for (let i = 0; i < 40; i++) h.step({ ...idle(), draw: true, arrow: 'fire' });
    expect(h.lightOnBody()).toBeGreaterThan(dark + 0.3);
    h.step({ ...idle(), draw: true, ease: true });
    for (let i = 0; i < 30; i++) h.step({ ...idle(), draw: i < 20 });
    expect(p.quiver.fire).toBe(CONFIG.bow.quiver.fire);
    expect(h.lightOnBody()).toBeCloseTo(dark, 5);
  });
});

describe('the chase', () => {
  /** Guard A in full chase, `gap` metres from you down the hall. */
  const chased = (gap: number) => {
    const h = new Heist(), g = h.guards[0], p = h.player;
    h.guards.splice(1);
    place(p, centre({ x: 8, y: 1 }));
    place(g, { x: p.x + gap, z: p.z });
    g.yaw = yawTo(-1, 0);
    g.awareness = 1;
    h.step(idle(yawTo(1, 0)));
    expect(g.state).toBe('chase');
    return { h, g, p };
  };

  test('they stand and shout before they run', () => {
    const { h, g } = chased(5), x = g.x;
    for (let t = 0.1; t < CONFIG.guard.shoutTime; t += CONFIG.step) h.step(idle());
    expect(g.x).toBeCloseTo(x, 5);
    for (let i = 0; i < 60; i++) h.step(idle());
    expect(g.x).toBeLessThan(x - 1);
  });

  test('stand still and the blow lands; run as it comes and it misses', () => {
    const still = chased(3);
    for (let i = 0; i < 300 && still.h.phase === 'playing'; i++) still.h.step(idle());
    expect(still.h.phase).toBe('caught');
    const quick = chased(3);
    for (let i = 0; i < 300 && !quick.g.swing; i++) quick.h.step(idle());
    for (let i = 0; i < 60; i++) quick.h.step({ ...idle(yawTo(-1, 0)), ahead: 1, run: true });
    expect(quick.h.phase).toBe('playing');
  });

  test('they reach into the mouth of the tunnel, but not to its middle', () => {
    for (const [deep, phase] of [[1.5, 'caught'], [4, 'playing']] as const) {
      const { h, g, p } = chased(3), mouth = centre({ x: 15, y: 9 });
      place(g, mouth);
      place(p, deep < 2 ? { x: mouth.x, z: mouth.z + deep } : centre({ x: 19, y: 10 }));
      g.lastKnown = { x: p.x, z: p.z };
      for (let i = 0; i < 240 && h.phase === 'playing'; i++) h.step({ ...idle(), crouch: true });
      expect(h.phase).toBe(phase);
    }
  });

  test('only running, with no hook and no arrows, seldom works', () => {
    let caught = 0, n = 0;
    for (const h of spotted(4, 6, 40)) { n++; if (flee(h) === 'caught') caught++; }
    expect(n).toBe(40);
    expect(caught / n).toBeGreaterThan(0.75);
    expect(caught / n).toBeLessThan(1);
  }, 15000);
});
