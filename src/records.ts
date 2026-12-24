import type { Heist } from './sim/heist';
import { Best, Records, better, read, run } from './sim/records';

/** Kept on this device only. Other games share the address, so the name is ours alone. */
const KEY = 'kings:records';
/** For a private window, where nothing can be saved: it lasts as long as the page. */
let kept: Records = {};

export function records(): Records {
  try { return { ...kept, ...read(localStorage.getItem(KEY)) }; } catch { return kept; }
}

/** Writes down a heist you got out of. Gives back what stood there before. */
export function keep(h: Heist): Best | undefined {
  const all = records(), old = all[h.level.id];
  kept = { ...all, [h.level.id]: better(old, run(h)) };
  try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* It still stands in the gallery until you close it. */ }
  return old;
}

const CURTAIN = 'kings:curtain';
let drawn = false;
/** Once you have found what is behind the curtain, it stays open. */
export function curtainOpen(): boolean {
  try { return drawn || localStorage.getItem(CURTAIN) === 'open'; } catch { return drawn; }
}
export function openCurtain(): void {
  drawn = true;
  try { localStorage.setItem(CURTAIN, 'open'); } catch { /* Until you close the page, then. */ }
}
