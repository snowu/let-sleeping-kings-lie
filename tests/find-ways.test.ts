import { test } from 'vitest';
import { estate } from '../src/sim/estate';
import { Heist } from '../src/sim/heist';
import { Hearing } from '../src/sim/hearing';
import { Order, play } from './bot';
import { RUNS } from './unseen-runs';
import { WAYS } from './ways';
import { crypt } from '../src/sim/crypt';
import { CRYPT_WAYS } from './crypt-ways';
import { tower } from '../src/sim/tower';
import { TOWER_WAYS } from './tower-ways';

/**
 * Not a test: a search for when to wait and how fast to go, so that a way through
 * a heist stays unseen. Run it after changing the guards, then copy what it prints
 * into TIMING. It tries each order from many moments at once and keeps the calmest.
 *
 *   L=estate W=sky npm run find-ways        L=vault W=crack npm run find-ways        L=tower W=ropes npm run find-ways
 *   L=crypt W=well npm run find-ways
 *
 * T: seconds to look for. K: how many moments to keep. GAITS, WL: speeds and waits to try. QUICK: settle for less, much sooner.
 */
const ENV = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
/** What never changes once made, and is big. */
const SHARED = new Set(['moon', 'floors', 'edges', 'layers', 'rows', 'ramps', 'props', 'trees', 'patrols', 'exits']);
/** A deep copy that keeps classes. */
function copy<T>(v: T, seen = new Map<object, unknown>()): T {
  if (typeof v !== 'object' || v === null) return v;
  if (seen.has(v)) return seen.get(v) as T;
  if (ArrayBuffer.isView(v)) { const c = (v as unknown as Float32Array).slice(); seen.set(v, c); return c as unknown as T; }
  if (v instanceof Map) { const c = new Map(); seen.set(v, c); for (const [k, x] of v) c.set(copy(k, seen), copy(x, seen)); return c as unknown as T; }
  if (v instanceof Set) { const c = new Set(); seen.set(v, c); for (const x of v) c.add(copy(x, seen)); return c as unknown as T; }
  if (v instanceof WeakMap) return v;
  // Only a workspace: a new one costs less than a copy.
  if (v instanceof Hearing) { const c = new Hearing(copy((v as any).map, seen)); seen.set(v, c); return c as unknown as T; }
  const c = Array.isArray(v) ? [] : Object.create(Object.getPrototypeOf(v)); seen.set(v, c);
  for (const k of Object.keys(v)) (c as any)[k] = SHARED.has(k) ? (v as any)[k] : copy((v as any)[k], seen);
  return c as T;
}
test.runIf(!!ENV.W)('find a way to steal the crown unseen', () => {
  const name = ENV.W!, big = ENV.L === 'estate', tall = ENV.L === 'tower', deep = ENV.L === 'crypt', t0 = Date.now(), T = +(ENV.T ?? 80) * 1000, K = +(ENV.K ?? 10), left = +(ENV.LEFT ?? 1);
  const base = (deep ? CRYPT_WAYS[name] : tall ? TOWER_WAYS[name] : big ? WAYS[name] : RUNS[name]).filter((o) => !('wait' in o));
  const fresh = () => (deep ? new Heist(crypt()) : tall ? new Heist(tower()) : big ? new Heist(estate()) : new Heist());
  { const h = fresh(); h.guards.length = 0; h.dead.length = 0; for (let i = 0; i < base.length; i++) if (!play(h, [base[i]])) { console.log('S', name, 'STUCK', i, JSON.stringify(base[i]), h.player.x / 2, h.player.y, h.player.z / 2); return; } }
  type N = { h: Heist; from?: N; w: number[]; g: string[]; worry: number };
  const gaits = (ENV.GAITS ?? 'crouch,walk,run').split(','), WL = (ENV.WL ?? '0,3,6,10,15,21,28,36,46').split(',').map(Number);
  let beam: N[] = [{ h: fresh(), w: [], g: [], worry: 0 }], last = '', cloned = 0;
  for (let i = 0; i < base.length; i++) {
    const next: N[] = [];
    for (const n of beam) {
      let h = copy(n.h), waited = 0; cloned++;
      for (const w of WL) {
        if (w > waited) { if (!play(h, [{ wait: w - waited }], (q) => q.timesSeen === 0)) break; waited = w; }
        for (const gait of 'go' in base[i] && !(base[i] as any).gait ? gaits : ['']) {
          const t = copy(h); cloned++;
          let worst = 0; const o = (gait ? { ...base[i], gait } : base[i]) as Order;
          if (play(t, [o], (q) => { for (const g of q.guards) if (g.state !== 'down') worst = Math.max(worst, g.awareness); return q.timesSeen === 0; })) next.push({ h: t, from: n, w: [...n.w, w], g: [...n.g, gait === 'crouch' ? '' : gait], worry: worst });
          else last = `order ${i} ${JSON.stringify(o)} you ${(t.player.x / 2).toFixed(1)},${(t.player.z / 2).toFixed(1)} ` + t.guards.filter((g) => g.state !== 'patrol').map((g) => `${g.name}:${g.state}${g.sees ? '!' : ''}@${(g.x / 2).toFixed(0)},${(g.z / 2).toFixed(0)}`).join(' ');
        }
        if (Date.now() - t0 > T) break;
        // QUICK: once there is a calm way on from here, wait no longer.
        if (ENV.QUICK && next.filter((m) => m.w.length === i + 1 && m.from === n && m.worry < (m.h.raised ? 0.97 : 0.3)).length >= 2) break;
      }
    }
    if (!next.length || Date.now() - t0 > T) { console.log('S', name, next.length ? 'TIME' : 'FAIL', `${i}/${base.length}`, last, 'copies', cloned, (Date.now() - t0) / 1000 | 0); return; }
    if (ENV.LOUD) console.log('P', name, i, next.length, (Date.now() - t0) / 1000 | 0);
    // Calm and quick first, but spread over different moments of the rounds.
    next.sort((a, b) => a.h.time + a.worry * 25 - (b.h.time + b.worry * 25));
    beam = []; for (const n of next) { if (beam.length >= K) break; if (beam.every((b) => Math.abs(b.h.time - n.h.time) > 1.5)) beam.push(n); }
    for (const b of beam) b.from = undefined;
  }
  for (const b of beam.filter((b) => b.h.phase === 'won' && b.h.raised && !b.h.takedowns).slice(0, left)) console.log('S', name, 'OK', `heist ${b.h.time.toFixed(0)}s`, 'WAITS', JSON.stringify(Object.fromEntries(b.w.map((w, i) => [i, w]).filter(([, w]) => w))), 'GAITS', JSON.stringify(Object.fromEntries(b.g.map((w, i) => [i, w]).filter(([, w]) => w))), 'took', (Date.now() - t0) / 1000 | 0);
  console.log('S', name, 'end', beam.length, 'raised', beam.filter((b) => b.h.raised).length);
}, 3000000);
