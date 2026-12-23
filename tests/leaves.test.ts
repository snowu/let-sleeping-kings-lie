import { describe, expect, test } from 'vitest';
import { CONFIG } from '../src/sim/config';
import { estate } from '../src/sim/estate';
import { Heist, idle } from '../src/sim/heist';
import { TILE } from '../src/sim/map';
import { yawTo } from '../src/sim/math';

/** A quiet corner of the garden: you in the hedge at (30, 11), and one guard who stays where they are put. */
function hedge(dx: number, dz: number, faceYou = true) {
  const h = new Heist(estate()), p = h.player, g = h.guards.find((q) => q.name === 'garden')!;
  h.guards.splice(0, h.guards.length, g);
  Object.assign(p, { x: 30.5 * TILE, z: 11.5 * TILE, px: 30.5 * TILE, pz: 11.5 * TILE });
  const put = () => { Object.assign(g, { x: p.x + dx, z: p.z + dz }); g.yaw = yawTo(-dx, -dz) + (faceYou ? 0 : Math.PI); };
  put();
  const wait = (s: number, input = {}) => { for (let i = 0; i < s / CONFIG.step; i++) { put(); h.step({ ...idle(yawTo(dx, dz)), crouch: true, ...input }); } };
  return { h, p, g, wait };
}

describe('leaves', () => {
  test('hide you while you keep still, even from someone looking right at you', () => {
    const { h, g, wait } = hedge(0, 2.5);
    wait(10);
    expect(g.state).toBe('patrol');
    expect(h.timesSeen).toBe(0);
  });
  test('do not hide you standing up, or with a torch in your hand', () => {
    const up = hedge(0, 2.5);
    up.wait(5, { crouch: false });
    expect(up.h.timesSeen).toBe(1);
    const lit = hedge(0, 2.5);
    lit.p.torch = true;
    lit.wait(5);
    expect(lit.h.timesSeen).toBe(1);
  });
  test('do not hide you from someone searching, once they poke about in them', () => {
    const { g, wait } = hedge(0, 1.4);
    g.state = 'search';
    g.lastKnown = { x: 0, z: 0 };
    wait(3);
    expect(g.state).toBe('chase');
  });
  test('do not hide you from someone who watched you go in', () => {
    const { h, g, wait } = hedge(0, 3);
    wait(5, { crouch: false });
    g.state = 'chase';
    wait(0.5);
    expect(g.sees).toBe(true);
    expect(h.phase).toBe('playing');
  });
  test('let you pull a guard in from any side, and nobody finds the body', () => {
    const { h, p, g, wait } = hedge(0, 1.9);
    wait(0.2);
    expect(h.action()?.kind).toBe('pull');
    h.step({ ...idle(p.yaw), crouch: true, use: true });
    for (let i = 0; i < 60; i++) h.step({ ...idle(p.yaw), crouch: true });
    expect(g.state).toBe('down');
    expect(g.stowed).toBe(true);
    expect(h.map.isBush(Math.floor(g.x / TILE), Math.floor(g.z / TILE))).toBe(true);
    const other = new Heist(estate()).guards.find((q) => q.name === 'garden')!;
    h.guards.push(other);
    for (let i = 0; i < 300; i++) { Object.assign(other, { x: g.x, z: g.z + 3, yaw: yawTo(0, -3) }); h.step({ ...idle(p.yaw), crouch: true }); }
    expect(g.bodyFound).toBe(false);
    expect(other.state).toBe('patrol');
  });
  test('are no help against someone out of reach, or already after you', () => {
    const far = hedge(0, 2.6);
    far.wait(0.2);
    expect(far.h.action()?.kind).not.toBe('pull');
    const after = hedge(0, 1.9);
    after.wait(0.1);
    after.g.state = 'chase';
    expect(after.h.action()?.kind).not.toBe('pull');
  });
});

describe('the roll', () => {
  const open = () => {
    const h = new Heist(estate());
    h.guards.length = 0;
    Object.assign(h.player, { x: 60, z: 85, px: 60, pz: 85 });
    return h;
  };
  test('goes the way you are moving, and ahead if you stand still', () => {
    for (const [right, ahead, x, z] of [[1, 0, 1, 0], [-1, 0, -1, 0], [0, -1, 0, 1], [0, 0, 0, -1]] as const) {
      const h = open(), p = h.player;
      h.step({ ...idle(0), right, ahead, roll: true });
      for (let i = 1; i < CONFIG.player.rollTime / CONFIG.step; i++) h.step(idle(0));
      expect((p.x - 60) * x + (p.z - 85) * z).toBeCloseTo(CONFIG.player.rollSpeed * CONFIG.player.rollTime, 0);
      expect(p.crouched).toBe(true);
    }
  });
  test('is no faster than running, however often you do it', () => {
    const far = (roll: boolean) => {
      const h = open();
      for (let i = 0; i < 360; i++) h.step({ ...idle(Math.PI / -2), ahead: 1, run: true, roll });
      return h.player.x - 60;
    };
    expect(far(true)).toBeLessThanOrEqual(far(false));
    expect(far(true)).toBeGreaterThan(far(false) * 0.75);
  });
  test('gets you out from under a blow', () => {
    const run = (roll: boolean) => {
      const h = new Heist(estate()), p = h.player, g = h.guards.find((q) => q.name === 'court')!;
      h.guards.splice(0, h.guards.length, g);
      Object.assign(p, { x: 80, z: 84.5, px: 80, pz: 84.5 });
      Object.assign(g, { x: 77, z: 84.5, yaw: yawTo(1, 0) });
      for (let i = 0; i < 600 && h.phase === 'playing'; i++) {
        h.step({ ...idle(-Math.PI / 2), roll: roll && g.swing > 0 });
        if (roll && g.swing <= 0 && p.rolled < 1 && p.rolled > 0.5) return 'away';
      }
      return h.phase;
    };
    expect(run(false)).toBe('caught');
    expect(run(true)).toBe('away');
  });
});
