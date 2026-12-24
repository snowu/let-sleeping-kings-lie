import { describe, expect, test } from 'vitest';
import { CONFIG } from '../src/sim/config';
import { estate } from '../src/sim/estate';
import { Heist, Input, idle } from '../src/sim/heist';
import { TILE } from '../src/sim/map';
import { yawTo } from '../src/sim/math';

/** The garden: you south of the hedge at (32, 11), and a guard who is down near you. */
function garden(dx: number, dz: number, sleep = 0) {
  const h = new Heist(estate()), p = h.player, g = h.guards.find((q) => q.name === 'garden')!;
  h.guards.splice(0, h.guards.length, g);
  Object.assign(p, { x: 32.5 * TILE, z: 11.5 * TILE + 5, px: 32.5 * TILE, pz: 11.5 * TILE + 5 });
  Object.assign(g, { x: p.x + dx, z: p.z + dz });
  g.takeDown(sleep);
  const go = (s: number, input: Partial<Input> = {}) => { for (let i = 0; i < s / CONFIG.step; i++) h.step({ ...idle(p.yaw), ...input }); };
  p.yaw = yawTo(dx, dz);
  return { h, p, g, go, hedge: { x: 32.5 * TILE, z: 11.5 * TILE } };
}

describe('dragging a body', () => {
  test('into the leaves hides it for good', () => {
    const { h, p, g, go, hedge } = garden(0, 1.2);
    expect(h.action()?.kind).toBe('drag');
    h.step({ ...idle(p.yaw), use: true });
    expect(p.dragging).toBe(g);
    // Backwards or forwards, it comes along. Up to the hedge and a little through it.
    for (let i = 0; i < 1200 && Math.hypot(g.x - hedge.x, g.z - hedge.z) > 0.5; i++) h.step({ ...idle(yawTo(0, -1)), ahead: 1, run: true });
    expect(Math.hypot(g.x - hedge.x, g.z - hedge.z)).toBeLessThan(0.6);
    expect(g.stowed).toBe(false);
    h.step({ ...idle(p.yaw), use: true });
    expect(p.dragging).toBe(null);
    expect(g.stowed).toBe(true);
    const other = new Heist(estate()).guards.find((q) => q.name === 'garden')!;
    Object.assign(p, { x: 6, z: 80 });
    h.guards.push(other);
    for (let i = 0; i < 300; i++) { Object.assign(other, { x: g.x, z: g.z + 3, yaw: yawTo(0, -3) }); h.step(idle()); }
    expect(g.bodyFound).toBe(false);
    expect(CONFIG.player.dragSpeed).toBeLessThan(CONFIG.player.crouchSpeed);
    go(0.1);
  });
  test('is slow, even if you try to run, and makes a little noise', () => {
    const { h, p } = garden(0, 1.2);
    h.step({ ...idle(p.yaw), use: true });
    const from = p.z;
    let loudest = 0;
    for (let i = 0; i < 120; i++) { h.step({ ...idle(yawTo(0, -1)), ahead: 1, run: true }); if (h.events.some((e) => e.type === 'scrape')) loudest = h.noise.radius; }
    expect(from - p.z).toBeGreaterThan(1.5);
    expect(from - p.z).toBeLessThan(CONFIG.player.dragSpeed * 2 + 0.05);
    expect(loudest).toBeGreaterThan(0);
    expect(loudest).toBeLessThan(CONFIG.noise.walk);
  });
  test('ends the moment you roll, or when a sleeper wakes in your hands', () => {
    const a = garden(0, 1.2);
    a.h.step({ ...idle(a.p.yaw), use: true });
    a.h.step({ ...idle(0), roll: true });
    expect(a.p.dragging).toBe(null);
    expect(a.p.rolled).toBeLessThan(0.1);
    const b = garden(0, 1.2, 2);
    b.h.step({ ...idle(b.p.yaw), use: true });
    expect(b.p.dragging).toBe(b.g);
    b.go(2.5);
    expect(b.p.dragging).toBe(null);
    expect(b.g.state).not.toBe('down');
  });
  test('slips from your grip rather than coming through a wall', () => {
    const h = new Heist(), p = h.player, g = h.guards[0];
    h.guards.length = 1;
    for (let seed = 0; seed < 12; seed++) {
      Object.assign(p, { x: 17, z: 7, px: 17, pz: 7, vx: 0, vz: 0 });
      Object.assign(g, { x: 18, z: 7 });
      g.takeDown();
      p.dragging = g;
      const yaw = (seed / 12) * Math.PI * 2;
      for (let i = 0; i < 900; i++) {
        h.step({ ...idle(yaw + Math.sin(i / 60 + seed) * 1.2), ahead: 1 });
        expect(h.map.solidAt(g.x, g.z, 0)).toBe(false);
        if (p.dragging) expect(Math.hypot(p.x - g.x, p.z - g.z)).toBeLessThan(CONFIG.player.dragSlip + 0.1);
      }
    }
  });
});
