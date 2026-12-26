import { describe, expect, test } from 'vitest';
import { CONFIG } from '../src/sim/config';
import { Guard, noticeRate } from '../src/sim/guard';
import { Heist, idle } from '../src/sim/heist';
import { Vec, centre } from '../src/sim/map';
import { yawTo } from '../src/sim/math';
import { vault01 } from '../src/sim/vault-01';

/** A vault with one guard, standing where you say and looking at `at`. */
function scene(guard: [number, number], at: [number, number], you: [number, number]): { h: Heist; g: Guard } {
  const h = new Heist(vault01());
  h.guards.splice(1);
  const g = h.guards[0];
  place(g, centre({ x: guard[0], y: guard[1] }));
  const t = centre({ x: at[0], y: at[1] });
  g.yaw = g.pyaw = yawTo(t.x - g.x, t.z - g.z);
  place(h.player, centre({ x: you[0], y: you[1] }));
  return { h, g };
}
const place = (e: Vec, p: Vec) => { e.x = p.x; e.z = p.z; };
/** Steps with the guard nailed to the spot, facing the same way, until it is chasing. */
function secondsToNotice(h: Heist, g: Guard, crouch = false, limit = 20): number {
  const at = { x: g.x, z: g.z }, yaw = g.yaw;
  for (let t = 0; t < limit; t += CONFIG.step) {
    h.step({ ...idle(), crouch });
    if (g.state === 'chase') return t;
    place(g, at); g.yaw = yaw;
  }
  return Infinity;
}

describe('light', () => {
  test('falls off, casts pillar shadows and stops at walls', () => {
    const { light, map } = new Heist();
    const at = (x: number, y: number) => { const c = centre({ x, y }); return light.at(c.x, c.z); };
    expect(at(8, 1)).toBeGreaterThan(0.9);
    expect(at(10, 3)).toBeLessThan(at(10, 2));
    expect(at(8, 3)).toBeLessThan(0.1); // behind the pillar at (8, 2)
    expect(at(2, 2)).toBe(0); // the start, next door
    expect(at(18, 5)).toBeGreaterThan(0); // guardroom has its own
    expect(map.crackBroken).toBe(false);
  });

  test('a torch does not shine into the next room', () => {
    const { light } = new Heist();
    light.torches.forEach((t, i) => { t.lit = i === 1; }); // hall, east: 7 m from the vault
    for (let y = 1; y <= 3; y++) for (let x = 17; x <= 20; x++) {
      const c = centre({ x, y });
      expect(light.at(c.x, c.z)).toBe(0);
    }
  });

  test('a door lets light out only while it is open', () => {
    const h = new Heist();
    h.guards.length = 0;
    // The guardroom's torch and the corridor outside its door.
    h.light.torches.forEach((t, i) => { t.lit = i === 3; });
    const door = h.map.doorAt(16, 7)!, inside = { x: 31.5, z: 14.2 };
    const shut = h.light.at(inside.x, inside.z);
    door.open = true;
    for (let i = 0; i < 60; i++) h.step(idle());
    expect(shut).toBe(0);
    expect(h.light.at(inside.x, inside.z)).toBeGreaterThan(0.02);
    door.open = false;
    for (let i = 0; i < 60; i++) h.step(idle());
    expect(h.light.at(inside.x, inside.z)).toBe(0);
  });

  test('snuffing a torch darkens the floor and what guards see', () => {
    const { h, g } = scene([10, 1], [8, 1], [8, 1]);
    const lit = h.lightOnBody(), before = secondsToNotice(h, g);
    const two = scene([10, 1], [8, 1], [8, 1]);
    // Out, and already seen to be out, so that only the light differs.
    Object.assign(two.h.light.torches[0], { lit: false, noticed: true });
    expect(two.h.lightOnBody()).toBeLessThan(lit * 0.3);
    expect(secondsToNotice(two.h, two.g)).toBeGreaterThan(before * 3);
  });

  test('your own torch lights you up', () => {
    const { h } = scene([14, 1], [15, 1], [2, 2]);
    expect(h.gem()).toBe(0);
    h.step({ ...idle(), torch: true });
    // It takes a moment to catch.
    expect(h.gem()).toBeLessThan(0.7);
    for (let i = 0; i < 40; i++) h.step(idle());
    expect(h.gem()).toBe(1);
  });
});

describe('sight', () => {
  test('matches the plan at four metres', () => {
    expect(1 / noticeRate(4, 0, 1, false)).toBeCloseTo(1 / CONFIG.guard.rateLit);
    expect(1 / noticeRate(4, 0, 0, false)).toBeCloseTo(1 / CONFIG.guard.rateDark);
    expect(noticeRate(4, 0, 0.3, true)).toBeLessThan(noticeRate(4, 0, 0.3, false));
    expect(noticeRate(4, 50, 1, false)).toBeLessThan(noticeRate(4, 20, 1, false));
    expect(noticeRate(4, CONFIG.guard.cone / 2 + 1, 1, false)).toBe(0);
  });

  test('the dark hides you far longer than the light', () => {
    const lit = scene([10, 1], [8, 1], [8, 1]);
    const dark = scene([12, 5], [10, 5], [10, 5]);
    expect(dark.h.lightOnBody()).toBeLessThan(0.02);
    expect(secondsToNotice(dark.h, dark.g)).toBeGreaterThan(5 * secondsToNotice(lit.h, lit.g));
  });

  test('stops at walls and shut doors', () => {
    const wall = scene([6, 1], [4, 1], [4, 1]);
    wall.h.player.torch = true;
    expect(secondsToNotice(wall.h, wall.g)).toBe(Infinity);
    const door = scene([7, 2], [4, 2], [4, 2]);
    door.h.player.torch = true;
    expect(secondsToNotice(door.h, door.g)).toBe(Infinity);
    const open = scene([7, 2], [4, 2], [4, 2]);
    open.h.player.torch = true;
    Object.assign(open.h.map.doorAt(5, 2)!, { open: true, t: 1 });
    expect(secondsToNotice(open.h, open.g)).toBeLessThan(2);
  });

  test('nobody sees behind them', () => {
    const { h, g } = scene([10, 1], [12, 1], [9, 1]);
    expect(secondsToNotice(h, g)).toBe(Infinity);
  });
});

describe('sound', () => {
  test('seems farther through a wall, and hardly through a pillar', () => {
    const h = new Heist();
    const from = centre({ x: 4, y: 1 });
    expect(h.seems(from, centre({ x: 2, y: 1 }))).toBeCloseTo(4, 0);
    expect(h.seems(from, centre({ x: 6, y: 1 }))).toBeGreaterThan(8);
    // A pillar hides you but hardly muffles you.
    expect(h.seems(centre({ x: 7, y: 2 }), centre({ x: 10, y: 2 }))).toBeLessThan(9);
    const near = scene([10, 5], [12, 5], [8, 5]), far = scene([6, 1], [8, 1], [4, 1]);
    near.h.makeNoise(near.h.player, 5, 'step');
    far.h.makeNoise(far.h.player, 5, 'step');
    expect(near.g.awareness).toBeGreaterThan(0);
    expect(far.g.awareness).toBe(0);
  });

  test('moss halves your steps, crouching nearly silences them', () => {
    const loudest = (tile: [number, number], crouch: boolean) => {
      const h = new Heist(vault01());
      h.guards.length = 0;
      place(h.player, centre({ x: tile[0], y: tile[1] }));
      let max = 0;
      for (let i = 0; i < 120; i++) { h.step({ ...idle(-Math.PI / 2), ahead: 1, crouch }); max = Math.max(max, h.noise.radius); }
      return max;
    };
    expect(loudest([7, 1], false)).toBe(CONFIG.noise.walk);
    expect(loudest([9, 3], false)).toBe(CONFIG.noise.walk / 2);
    expect(loudest([7, 1], true)).toBe(CONFIG.noise.crouch);
  });

  test('a rattle draws a guard to where it is, not to you', () => {
    const { h, g } = scene([10, 5], [14, 5], [7, 5]);
    h.makeNoise(centre({ x: 12, y: 5 }), CONFIG.bow.lands.noise, 'rattle');
    h.step(idle());
    expect(g.state).toBe('search');
    expect(g.lastKnown!.x).toBeCloseTo(25);
  });
});

describe('guards', () => {
  test('never use your true position after losing you', () => {
    const { h, g } = scene([10, 1], [8, 1], [8, 1]);
    for (let i = 0; i < 600 && g.state !== 'chase'; i++) h.step(idle());
    expect(g.state).toBe('chase');
    // Vanish to the far end of the map; the guard must go on to the old spot.
    const old = { ...g.lastKnown! };
    place(h.player, centre({ x: 1, y: 11 }));
    let nearest = Infinity;
    const seen = new Set<string>();
    for (let i = 0; i < 60 * 40; i++) {
      h.step({ ...idle(), crouch: true });
      seen.add(g.state);
      if (g.lastKnown) expect(g.lastKnown).toEqual(old);
      nearest = Math.min(nearest, Math.hypot(g.x - old.x, g.z - old.z));
    }
    expect(nearest).toBeLessThan(0.5);
    expect([...seen]).toEqual(['chase', 'search', 'patrol']);
  });

  test('a chase tells the other guard, and being reached ends the heist', () => {
    const h = new Heist(vault01());
    place(h.player, centre({ x: 9, y: 1 }));
    // In the same hall, and so within a shout.
    Object.assign(h.guards[1], centre({ x: 14, y: 5 }));
    for (let i = 0; i < 600 && h.phase === 'playing'; i++) {
      h.step(idle());
      if (h.guards[0].state === 'chase') expect(['search', 'chase']).toContain(h.guards[1].state);
    }
    expect(h.phase).toBe('caught');
    expect(h.timesSeen).toBeGreaterThan(0);
  });

  test('fall only from behind, and only when not chasing', () => {
    const c = centre({ x: 10, y: 5 });
    const at = (dx: number) => {
      const { h, g } = scene([10, 5], [12, 5], [10, 5]);
      h.player.x = c.x + dx;
      h.player.yaw = dx < 0 ? -Math.PI / 2 : Math.PI / 2;
      return { h, g };
    };
    expect(at(-1).h.action()?.kind).toBe('takedown');
    expect(at(1).h.action()).toBeNull();
    expect(at(-1.4).h.action()).toBeNull();
    const chasing = at(-1);
    chasing.g.state = 'chase';
    expect(chasing.h.action()).toBeNull();
  });

  test('a guard who vanishes is missed, and one of the others goes to look along their round', () => {
    const run = (h: Heist, seconds: number) => { for (let i = 0; i < seconds / CONFIG.step; i++) h.step(idle()); };
    const h = new Heist(vault01()), [a, b] = h.guards;
    h.guards.length = 2;
    place(h.player, centre({ x: 1, y: 1 }));
    b.takeDown();
    b.stowed = true;
    run(h, CONFIG.guard.missedAfter - 1);
    expect(a.state).toBe('patrol');
    run(h, 2);
    expect(a.state).toBe('search');
    expect(h.wary).toBe(1);
  });

  test('the feet you hear are the feet you see: one footfall for every whole step', () => {
    const h = new Heist(vault01()), g = h.guards[0];
    let heard = 0;
    for (let i = 0; i < 20 / CONFIG.step; i++) { h.step(idle()); heard += h.events.filter((e) => e.type === 'guardStep' && e.guard === g.name).length; }
    expect(heard).toBe(Math.floor(g.gait));
    expect(heard).toBeGreaterThan(10);
  });

  test('a body raises the alarm, once', () => {
    const h = new Heist(vault01());
    const [a, b] = h.guards;
    place(b, centre({ x: 10, y: 1 }));
    b.takeDown();
    place(a, centre({ x: 7, y: 1 }));
    a.yaw = -Math.PI / 2;
    h.step(idle());
    expect(a.state).toBe('search');
    expect(b.bodyFound).toBe(true);
  });

  test('a snuffed torch is noticed, searched and lit again', () => {
    const h = new Heist(vault01());
    h.guards.splice(1);
    h.light.torches[1].lit = false;
    let searched = false;
    for (let i = 0; i < 60 * 60; i++) { h.step(idle()); searched ||= h.guards[0].state === 'search'; }
    expect(searched).toBe(true);
    expect(h.light.torches[1].lit).toBe(true);
  });

  test('keep to their rounds for ten minutes, shutting doors behind them', () => {
    const h = new Heist(vault01());
    const near = new Set<string>();
    for (let i = 0; i < 60 * 600; i++) {
      h.step(idle());
      for (const g of h.guards) { expect(g.state).toBe('patrol'); near.add(`${g.name}${Math.floor(g.x / 2)},${Math.floor(g.z / 2)}`); }
    }
    for (const p of ['A7,1', 'A14,1', 'A14,5', 'A7,5', 'B18,5', 'B18,7', 'B9,7', 'B9,5']) expect(near).toContain(p);
  });
});

describe('the way out', () => {
  /** Both guards on their rounds, you beside the crown with it just lifted. */
  const lifted = () => {
    const h = new Heist(vault01());
    place(h.player, centre({ x: 20, y: 2 }));
    h.player.x -= 0.7;
    h.step({ ...idle(Math.PI / 2), crouch: true, use: true });
    expect(h.player.crown).toBe(true);
    return h;
  };
  const run = (h: Heist, seconds: number, until: () => boolean = () => false) => {
    for (let i = 0; i < seconds * 60 && !until(); i++) h.step({ ...idle(), crouch: true });
  };
  /** Out of sight at the far end of the tunnel, so that only the rules move the guards. */
  const hide = (h: Heist) => place(h.player, centre({ x: 22, y: 6 }));

  test('lifting the crown brings one guard, after the pedestal has risen', () => {
    const h = lifted();
    hide(h);
    run(h, CONFIG.pedestalTime - 0.5);
    expect(h.guards.map((g) => g.state)).toEqual(['patrol', 'patrol', 'patrol']);
    run(h, 1);
    expect(h.guards.filter((g) => g.state === 'search')).toHaveLength(1);
    expect(h.raised).toBe(false);
  });

  test('an empty pedestal changes both rounds to cover the exit', () => {
    const h = lifted();
    hide(h);
    run(h, 60, () => h.raised);
    expect(h.raised).toBe(true);
    const near = new Set<string>();
    for (let i = 0; i < 60 * 120; i++) {
      h.step({ ...idle(), crouch: true });
      for (const g of h.guards) near.add(`${g.name}${Math.floor(g.x / 2)},${Math.floor(g.z / 2)}`);
    }
    expect(near).toContain('A3,2'); // the room you came in by
    expect(near).toContain('B5,10'); // and the storeroom behind it
    expect(h.timesSeen).toBe(0);
  });

  test('they work out the tunnel only when nothing else is open', () => {
    const word = (broken: boolean) => {
      const h = lifted();
      hide(h);
      h.map.crackBroken = broken;
      let tunnel: boolean | null = null;
      run(h, 60, () => { for (const e of h.events) if (e.type === 'raised') tunnel = e.tunnel; return tunnel !== null; });
      return { h, tunnel };
    };
    const shut = word(false), hole = word(true);
    expect(shut.tunnel).toBe(true);
    expect(hole.tunnel).toBe(false);
    // One goes to the mouth, not to you.
    const mouth = centre({ x: 15, y: 9 });
    expect(shut.h.guards.some((g) => g.lastKnown && Math.hypot(g.lastKnown.x - mouth.x, g.lastKnown.z - mouth.z) < 0.01)).toBe(true);
    expect(hole.h.guards.some((g) => g.lastKnown && Math.hypot(g.lastKnown.x - mouth.x, g.lastKnown.z - mouth.z) < 0.01)).toBe(false);
  });

  test('nobody opens the vault while the crown sits quietly in it', () => {
    const h = new Heist(vault01());
    h.makeNoise(centre({ x: 18, y: 5 }), 8, 'rattle');
    for (let i = 0; i < 60 * 60; i++) { h.step(idle()); expect(h.map.doorAt(19, 4)!.locked).toBe(true); }
  });

  test('a hole in the wall is noticed, but an untouched crown raises nothing', () => {
    const h = new Heist(vault01());
    h.map.crackHits = 3;
    h.map.crackBroken = true;
    h.light.changed(h.map.crack);
    let went = false;
    for (let i = 0; i < 60 * 90; i++) { h.step(idle()); went ||= h.guards.some((g) => g.x > 34 && g.z < 8); }
    expect(h.breachSeen.crack).toBe(true);
    expect(went).toBe(true);
    expect(h.raised).toBe(false);
    expect(h.guards.map((g) => g.state)).toEqual(['patrol', 'patrol', 'patrol']);
  });

  test('the crown chinks unless you creep, even on moss', () => {
    const loudest = (crouch: boolean, run = false) => {
      const h = new Heist(vault01());
      h.guards.length = 0;
      place(h.player, centre({ x: 9, y: 3 }));
      h.player.crown = true;
      let max = 0;
      for (let i = 0; i < 90; i++) { h.step({ ...idle(-Math.PI / 2), ahead: 1, crouch, run }); max = Math.max(max, h.noise.radius); }
      return max;
    };
    expect(loudest(true)).toBe(CONFIG.noise.crouch / 2);
    expect(loudest(false)).toBe(CONFIG.noise.clinkWalk);
    expect(loudest(false, true)).toBe(CONFIG.noise.clinkRun);
  });

  test('with both guards down, nobody comes', () => {
    const h = lifted();
    h.guards.forEach((g) => g.takeDown());
    run(h, 30);
    expect(h.pedestal).toBe(1);
    expect(h.raised).toBe(false);
  });
});

test('the same moves give the same heist', () => {
  const run = () => {
    const h = new Heist(vault01(), 7);
    place(h.player, centre({ x: 6, y: 5 }));
    for (let i = 0; i < 1500; i++) h.step({ ...idle(-Math.PI / 2 + i * 0.001), ahead: 1, run: true });
    return JSON.stringify([h.player, h.guards.map((g) => [g.x, g.z, g.state])]);
  };
  expect(run()).toBe(run());
});
