import { describe, expect, test } from 'vitest';
import { CONFIG } from '../src/sim/config';
import { Heist, Input, idle } from '../src/sim/heist';
import { STOREY } from '../src/sim/map';

/** You on the balcony of the hall, seen by guard A on the floor below. */
function above(move: Partial<Input>): { phase: string; flew: boolean } {
  const h = new Heist(), g = h.guards[0], p = h.player;
  h.guards.length = 1;
  Object.assign(g, { x: 17, px: 17, z: 11, pz: 11, awareness: 1, lastKnown: { x: 17, z: 7 } });
  Object.assign(p, { x: 17, px: 17, z: 7.7, pz: 7.7, y: STOREY, py: STOREY, torch: true });
  let aimed = -1, flew = false;
  while (h.phase === 'playing' && h.time < 8 && (aimed < 0 || h.time - aimed < CONFIG.guard.aimTime + 0.6)) {
    h.step({ ...idle(), ...(aimed < 0 ? {} : move) });
    if (h.events.some((e) => e.type === 'aim')) aimed = h.time;
    flew ||= h.knives.length > 0;
  }
  return { phase: h.phase, flew };
}

describe('knives', () => {
  test('are thrown at a thief they can see and not reach, and find one who stands still', () => {
    expect(above({})).toEqual({ phase: 'caught', flew: true });
  });
  test('miss one who runs while they aim', () => {
    const h = above({ right: -1, run: true });
    expect(h.phase).toBe('playing');
  });
  test('are not thrown at someone in reach', () => {
    const h = new Heist(), g = h.guards[0], p = h.player;
    h.guards.length = 1;
    Object.assign(p, { x: 15, px: 15, z: 7, pz: 7 });
    Object.assign(g, { x: 25, px: 25, z: 7, pz: 7, awareness: 1, lastKnown: { x: 15, z: 7 } });
    while (h.phase === 'playing' && h.time < 8) { h.step(idle()); expect(h.knives.length).toBe(0); }
    expect(h.phase).toBe('caught');
  });
});
