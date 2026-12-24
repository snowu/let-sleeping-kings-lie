import type { Heist } from './heist';

/** What the gallery remembers of a heist: your best, over every time you got out with the crown. */
export interface Best {
  /** Times you got out. */
  times: number;
  /** Seconds, on your quickest run. */
  time: number;
  /** Times seen, on your quietest run. */
  seen: number;
  /** Once at least, nobody saw you and you laid hands on nobody. */
  ghost: boolean;
  /** Every treasure you ever brought out, and every secret room you ever opened, by where it is. */
  loot: string[]; lootOf: number;
  rooms: string[]; roomsOf: number;
}
export type Records = Record<string, Best>;

export const ghost = (h: Heist): boolean => !h.timesSeen && !h.takedowns;

/** This one run, as if it were your first. */
export function run(h: Heist): Best {
  const loot = h.level.finds.filter((f) => f.kind === 'treasure'), { secrets } = h.map;
  return {
    times: 1, time: h.time, seen: h.timesSeen, ghost: ghost(h),
    loot: [...loot.filter((f) => f.taken).map((f) => `${f.x},${f.z},${f.y ?? 0}`), ...(h.player.prize ? ['chest'] : [])], lootOf: loot.length + +!h.level.dreamers,
    rooms: secrets.filter((s) => s.open).map((s) => `${s.x},${s.y},${s.floor}`), roomsOf: secrets.length,
  };
}

const both = (a: string[], b: string[]) => [...new Set([...a, ...b])];
export function better(old: Best | undefined, now: Best): Best {
  if (!old) return now;
  return {
    times: old.times + 1, time: Math.min(old.time, now.time), seen: Math.min(old.seen, now.seen), ghost: old.ghost || now.ghost,
    loot: both(old.loot, now.loot), lootOf: now.lootOf, rooms: both(old.rooms, now.rooms), roomsOf: now.roomsOf,
  };
}

/** Reads what was saved. Anything that is not a record is left out, and never stops the game. */
export function read(json: string | null): Records {
  const good: Records = {}, count = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0, list = (l: unknown): l is string[] => Array.isArray(l) && l.every((x) => typeof x === 'string');
  try {
    for (const [id, b] of Object.entries((JSON.parse(json ?? '{}') ?? {}) as Records)) {
      if (b && [b.times, b.time, b.seen, b.lootOf, b.roomsOf].every(count) && list(b.loot) && list(b.rooms)) good[id] = { ...b, ghost: b.ghost === true };
    }
  } catch { /* Not even JSON. */ }
  return good;
}
