import { describe, expect, test } from 'vitest';
import { emptyVault, play } from './bot';
import { ROUTES } from './routes';

describe('each way in works alone', () => {
  for (const [name, orders] of Object.entries(ROUTES)) test(name, () => {
    const h = emptyVault();
    expect(play(h, orders)).toBe(true);
    expect(h.phase).toBe('won');
    expect(h.map.crackBroken).toBe(name === 'crack');
    expect(h.player.key).toBe(name === 'door');
    expect(h.map.doors.find((d) => d.vault)!.locked).toBe(name !== 'door');
  });

  test('the vault is shut until you open a way', () => {
    const h = emptyVault();
    expect(play(h, [{ go: [15, 7], gait: 'walk' }])).toBe(false);
    const g = emptyVault();
    expect(play(g, ROUTES.door.slice(0, 11))).toBe(true); // at the guardroom's west side, no key yet
    expect(play(g, [{ go: [19, 7] }, { go: [19, 5] }, { use: 'door', at: [19, 4] }])).toBe(true);
    expect(g.map.doors.find((d) => d.vault)!.locked).toBe(true);
    expect(g.map.doors.find((d) => d.vault)!.open).toBe(false);
  });
});

describe('the tunnel', () => {
  test('lets nobody stand, and puts your torch out', () => {
    const h = emptyVault();
    play(h, ROUTES.tunnel.slice(0, 8));
    play(h, [{ torch: true }]);
    expect(h.player.torch).toBe(true);
    // Walking up to it upright stops at the mouth: the tunnel is a wall to anyone standing.
    play(h, [{ go: [15, 9], gait: 'walk' }]);
    expect(h.player.crouched).toBe(false);
    play(h, [{ go: [15, 10] }]);
    expect(h.player.torch).toBe(false);
    play(h, [{ go: [17, 10], gait: 'walk' }]);
    expect(h.player.crouched).toBe(true);
  });
});
