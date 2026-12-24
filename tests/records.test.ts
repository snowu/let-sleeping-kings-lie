import { expect, test } from 'vitest';
import { gallery, plinth } from '../src/sim/gallery';
import { Heist, idle } from '../src/sim/heist';
import { LEVELS } from '../src/sim/levels';
import { yawTo } from '../src/sim/math';
import { better, read, run } from '../src/sim/records';

const won = (time: number, seen: number, took: number[] = [], opened: number[] = []) => {
  const h = new Heist(LEVELS[1].make());
  h.time = time; h.timesSeen = seen;
  const loot = h.level.finds.filter((f) => f.kind === 'treasure');
  for (const i of took) loot[i].taken = true;
  for (const i of opened) h.map.secrets[i].open = true;
  return run(h);
};

test('the best of every run is kept, and finds add up', () => {
  let b = better(undefined, won(300, 2, [0], [0]));
  expect(b).toMatchObject({ times: 1, time: 300, seen: 2, ghost: false });
  b = better(b, won(400, 0, [1], [1]));
  b = better(b, won(350, 1, [1]));
  expect(b).toMatchObject({ times: 3, time: 300, seen: 0, ghost: true });
  expect(b.loot).toHaveLength(2);
  expect(b.rooms).toHaveLength(2);
  expect(b.loot.length).toBeLessThan(b.lootOf);
});

test('what was saved reads back, and rubbish never stops the game', () => {
  const b = won(61.5, 0, [0]);
  expect(read(JSON.stringify({ estate: b }))).toEqual({ estate: b });
  for (const bad of [null, '', '{', 'null', '[]', '3', '{"estate":null}', '{"estate":{"time":"x"}}', '{"estate":{"times":1,"time":-4}}']) expect(read(bad)).toEqual({});
  expect(read(JSON.stringify({ vault: 7, estate: b }))).toEqual({ estate: b });
});

test('you can walk up to each stand and read it', () => {
  const b = won(90, 1);
  for (const f of gallery({ estate: b }).frames!.filter((f) => f.id && !f.curtain)) {
    const h = new Heist(gallery({ estate: b })), p = h.player, at = plinth(f);
    Object.assign(p, { x: at.x + f.nx * 1.3, z: at.z });
    h.step(idle(yawTo(-f.nx, 0)));
    const a = h.action();
    expect(a?.kind).toBe('crown stand');
    if (a?.kind === 'crown stand') { expect(a.frame.id).toBe(f.id); expect(!!a.frame.best).toBe(f.id === 'estate'); }
    // Looking is all you can do.
    h.step({ ...idle(p.yaw), use: true });
    expect(h.events.some((e) => e.type === 'enter')).toBe(false);
  }
});
