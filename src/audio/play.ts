import type { Hud } from '../hud';
import type { Guard, GuardState } from '../sim/guard';
import type { Heist } from '../sim/heist';
import { CONFIG } from '../sim/config';
import { STOREY, TILE, Vec, VaultMap, floorAt, tileOf } from '../sim/map';
import { clamp } from '../sim/math';
import { Heard, Hearing, arrives } from '../sim/hearing';
import { Line, MEN, Play, Sample, lines, sound } from './sound';

/** What a find is good for, said once as you pick it up. */
const FOUND: Record<string, string> = { 'the soft boots': ' Your steps are half as loud.', 'two sleep arrows': ' Press 5.' };
const pick = <T>(l: readonly T[]): T => l[Math.floor(Math.random() * l.length)];

type Ground = 'stone' | 'grass' | 'gravel' | 'boards' | 'soft' | 'leaves';
/** Footfalls by what is underfoot: how loud, and how fast played. */
const STEP: Record<Ground, [number, number]> = { stone: [1, 1], grass: [0.9, 1], gravel: [0.9, 1], boards: [1, 1], soft: [0.6, 1], leaves: [0.8, 1] };

function groundAt(h: Heist, at: Vec): Ground {
  const t = tileOf(at.x, at.z), floor = floorAt(at.y ?? 0);
  if ((!floor && h.map.isMoss(t.x, t.y)) || h.map.mossPatch(at.x, at.z, floor)) return 'soft';
  if (floor && floor === h.map.earth && h.map.zone(t.x, t.y, floor) === 'yard') return 'grass';
  if (h.map.outside(t.x, t.y, floor)) return floor ? 'stone' : ({ ',': 'grass', '"': 'leaves', ':': 'gravel' } as Record<string, Ground>)[h.map.at(t.x, t.y)] ?? 'stone';
  return floor > h.map.earth ? 'boards' : 'stone';
}

const STIRRED = ['Was that tree there before?', 'Something moved.', 'Who is that?', 'I dreamt I saw someone.'];

let ears: { map: VaultMap; hearing: Hearing } | null = null;
/** What reaches your ears in this place, from where you are now. */
function hearing(h: Heist): Hearing {
  if (ears?.map !== h.map) ears = { map: h.map, hearing: new Hearing(h.map) };
  // Lean round a corner, and your ears go with you.
  const p = h.player;
  ears.hearing.listen({ x: p.x + Math.cos(p.yaw) * p.lean, y: p.y + p.eye, z: p.z - Math.sin(p.yaw) * p.lean });
  return ears.hearing;
}
/** How far to your right something is: -1 … 1. */
function side(h: Heist, e: { x: number; z: number }): number {
  const p = h.player, dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz);
  return d < 0.5 ? 0 : clamp((dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)) / d, -1, 1);
}

/** When each guard's throat was last heard, so that four of them never shout as one. */
let shouted = { heist: null as Heist | null, at: -9, n: 0 };
/** What each guard is saying, so that a shout cuts a mutter short, and when the next one talks to himself. */
const speaking = new Map<Guard, { until: number; stop?: () => void }>();
let murmur = 6;
const lastSaid = new Map<Line, number>();
/** What a man on a long watch lets out without a word, and how it is written. */
const BODILY: readonly [Sample, string][] = [['throat', '(clears his throat)'], ['throat', '(clears his throat)'], ['cough', '(coughs)'], ['sniff', '(sniffs)'], ['yawn', '(yawns)'], ['sigh', '(sighs)']];

/** Something a long way off, on a side of its own. Nothing near you ever sounds like it. */
function far(h: Heist, name: Sample, gain: number, after = 0, dull = 2600): void {
  const p = h.player, a = Math.random() * Math.PI * 2;
  sound.play(name, { from: { x: p.x + Math.cos(a) * 20, y: p.y + p.eye, z: p.z + Math.sin(a) * 20, far: 20, muffle: 0.3 }, gain, after, reach: 7, dull });
}

/** How loud each is said, how far it carries, and how it looks on the screen. */
const TELL: Record<Exclude<Line, 'hurt'>, [gain: number, reach: number, look: GuardState]> = {
  idle: [0.42, 2, 'patrol'], patrol: [0.5, 2, 'patrol'], suspicious: [0.75, 2.5, 'suspicious'], missed: [0.75, 2.5, 'suspicious'], dark: [0.75, 2.5, 'search'],
  search: [1, 3.5, 'search'], body: [1.6, 5, 'search'], breach: [1.6, 5, 'search'], fire: [1.6, 5, 'search'], chase: [1.8, 5, 'chase'], aim: [1.8, 5, 'chase'], crown: [1.8, 6, 'chase'], fear: [1.8, 6, 'chase'],
};

/** A guard says something: the words you hear are the words you read. `n` picks the line; without it, any but the last one said. */
function speak(h: Heist, hud: Hud, g: Guard | undefined, line: Exclude<Line, 'hurt'>, from: Heard, n?: number): void {
  const who = Math.max(0, g ? h.guards.indexOf(g) : 0), all = lines(line, who % MEN), [gain, reach, look] = TELL[line];
  if (n === undefined) { n = Math.floor(Math.random() * all.length); if (all.length > 1 && n === lastSaid.get(line)) n = (n + 1) % all.length; }
  lastSaid.set(line, n);
  // Too far off to hear is too far off to read.
  if (arrives(from, reach) * gain < 0.012) return;
  hud.say(all[n], look, side(h, from));
  // They wait for one another, and no more than three can be made out.
  if (h.time - shouted.at > 1) shouted = { heist: h, at: h.time, n: 0 };
  const turn = shouted.n++;
  if (g) speaking.get(g)?.stop?.();
  if (turn > 2) return;
  // Four men, and no two guards of the same one quite alike.
  const rate = 1 + ((Math.floor(who / MEN) % 3) - 1) * 0.045;
  const stop = sound.play(`say/${who % MEN}-${line}-${n}`, { from, by: g, reach, rate, vary: 0.01, gain: gain * (turn ? 0.75 : 1), after: turn * (0.4 + Math.random() * 0.3) });
  if (g) speaking.set(g, { until: h.time + 2.6, stop });
}

/** All a guard gets out as your arm goes round their neck. */
function choked(h: Heist, e: Vec, from: Heard): void {
  const g = h.guards.reduce((a, b) => (Math.hypot(a.x - e.x, a.z - e.z) + Math.abs(a.y - (e.y ?? 0)) < Math.hypot(b.x - e.x, b.z - e.z) + Math.abs(b.y - (e.y ?? 0)) ? a : b));
  speaking.get(g)?.stop?.();
  sound.play(`say/${h.guards.indexOf(g) % MEN}-hurt-${Math.floor(Math.random() * 2)}`, { from, gain: 0.5, dull: 1600 });
}

/** On a quiet round, someone near you talks to himself now and then. It tells you where he is. */
export function murmurs(h: Heist, hud: Hud, dt: number): void {
  if (h.phase !== 'playing' || shouted.heist !== h || (murmur -= dt) > 0) return;
  murmur = 2;
  const p = h.player, near = h.guards.filter((g) => g.state === 'patrol' && !g.sees && g.awareness < 0.1 && (speaking.get(g)?.until ?? 0) < h.time && Math.hypot(g.x - p.x, g.z - p.z, (g.y - p.y) * 2) < 13);
  if (!near.length || h.time - shouted.at < 6) return;
  const g = pick(near), at = hearing(h).hear({ x: g.x, y: g.y, z: g.z });
  if (at.far > 13) return;
  murmur = 12 + Math.random() * 12;
  // As often as not it is no word at all.
  if (Math.random() < 0.6) { speak(h, hud, g, 'idle', at); return; }
  const [name, said] = pick(BODILY), who = h.guards.indexOf(g);
  hud.say(said, 'patrol', side(h, at));
  const stop = sound.play(name, { from: at, by: g, gain: 0.55, reach: 2, rate: 0.92 + (who % MEN) * 0.05, vary: 0.02 });
  speaking.set(g, { until: h.time + 2, stop });
}

/** Turns what happened in the last sim step into sound and words. */
export function voice(h: Heist, hud: Hud): void {
  const p = h.player;
  if (shouted.heist !== h) { shouted = { heist: h, at: -9, n: 0 }; speaking.clear(); murmur = 6; }
  for (const e of h.events) {
    // What a guard says and does comes from the guard, whatever they are looking at.
    const who = 'guard' in e ? h.guards.find((g) => g.name === e.guard) : undefined;
    let heard: Heard | undefined;
    const from = () => (heard ??= hearing(h).hear(who ?? e));
    /** Several sounds make one: each is a little late, or a little lower, than the last. */
    const here = (name: Sample, gain: number, o: Play = {}) => sound.play(name, { from: from(), by: who ?? { x: e.x, y: e.y, z: e.z }, gain, ...o });
    /** Yours: close, dry and never muffled. */
    const mine = (name: Sample, gain: number, o: Play = {}) => sound.play(name, { gain, ...o });
    const tell = (line: Exclude<Line, 'hurt'>, n?: number) => speak(h, hud, who, line, from(), n);
    switch (e.type) {
      case 'step': {
        const g = groundAt(h, p), [loud, rate] = STEP[g];
        // Creeping is felt more than heard; running is a clatter.
        const weight = e.crouched ? 0.2 : e.loudness > 0.7 ? 0.95 : 0.5;
        mine(g, loud * weight * (p.boots ? 0.6 : 1), { rate: rate * (e.crouched ? 0.92 : 1), dull: e.crouched ? 1800 : 6000 });
        if (!e.crouched) mine('cloth', 0.05 * weight, { dull: 2500 });
        if (e.clink) mine('chink', 0.1, { rate: 1.15 });
        if (h.map.isWater(p.x, p.z, p.y)) mine('wade', e.crouched ? 0.12 : 0.4, { rate: e.crouched ? 0.8 : 1, dull: e.crouched ? 1200 : 5000 });
        break;
      }
      case 'guardStep': {
        const g = groundAt(h, e), [loud, rate] = STEP[g], heavy = h.guards.find((o) => o.name === e.guard)?.state === 'chase' ? 1.5 : 1;
        // Iron on his heels, mail on his shoulders. Nothing you wear sounds like it, and no two of them weigh the same.
        const lag = Math.random() * 0.12 * clamp((from().far - 6) / 8, 0, 1);
        const size = 0.94 + (h.guards.findIndex((o) => o.name === e.guard) % 5) * 0.03;
        // Beyond what you could see him plant, his foot may be a little late: no two men march as one.
        if (g === 'stone') here('boot', 1.4 * heavy, { rate: size, reach: 2.2, after: lag }); else here(g, loud * 1.7 * heavy, { rate: rate * 0.86 * size, reach: 2.2, after: lag });
        here('mail', (g === 'stone' ? 0.3 : 0.42) * heavy, { rate: size, after: lag + 0.05, reach: 1.6 });
        break;
      }
      case 'body': tell('body'); break;
      case 'dark': tell('dark'); break;
      case 'breach': tell('breach'); break;
      case 'missed': tell('missed'); break;
      case 'call': tell('chase'); break;
      case 'raised':
        // The great bell: the whole place knows.
        if (h.level.bell) { tell('crown', 2); break; }
        for (let i = 0; i < 3; i++) mine('toll', 0.4 - i * 0.07, { rate: 1.9, after: i * 1.5, vary: 0, dull: 3500 });
        tell('crown', e.tunnel ? 1 : 0);
        // Somewhere beyond the walls, the rest of them take it up.
        far(h, 'arms', 0.8, 3.4);
        break;
      case 'toll': {
        // You feel it in the stairs. Never quite loud enough to hurt, even beside it.
        const h3 = from(), through = { ...h3, muffle: Math.min(0.45, h3.muffle) };
        here('toll', 0.95, { from: through, reach: 16, vary: 0, dull: 5000 });
        break;
      }
      case 'wind': { const h3 = from(); here('gate', 0.4, { from: { ...h3, muffle: Math.min(0.45, h3.muffle) }, reach: 9, rate: 0.7, dull: 2500 }); for (let i = 0; i < 9; i++) here('latch', 0.3, { from: { ...h3, muffle: Math.min(0.45, h3.muffle) }, reach: 9, rate: 0.5, after: i * 0.75, vary: 0.05, dull: 1800 }); break; }
      case 'grind': here('grind', 0.6, { vary: 0.02, reach: 3 }); break;
      case 'thud': here('thump', 0.8, { rate: 0.7, reach: 5 }); here('rock', 0.5, { rate: 0.6, reach: 5 }); break;
      case 'state': {
        if (e.to === 'down') break;
        // A body, a dark torch or an open vault has already been remarked on.
        const said = h.events.some((o) => ((o.type === 'body' || o.type === 'dark' || o.type === 'breach' || o.type === 'fire' || o.type === 'missed') && o.guard === e.guard) || o.type === 'raised');
        if (e.to === 'chase' && (h.time - shouted.at > 1 || !shouted.n)) { mine('bowl', 0.35, { rate: 0.5, vary: 0, dull: 900 }); here('steel', 0.45, { after: 0.35, reach: 3 }); }
        if (!said) tell(e.to);
        break;
      }
      case 'door': {
        const door = h.map.doors.reduce((a, b) => (Math.hypot(a.x * 2 + 1 - e.x, a.y * 2 + 1 - e.z, a.floor * STOREY - (e.y ?? 0)) < Math.hypot(b.x * 2 + 1 - e.x, b.y * 2 + 1 - e.z, b.floor * STOREY - (e.y ?? 0)) ? a : b));
        if (door.open) { here('latch', 0.3); here('open', 0.4, { after: 0.08, reach: 3 }); here('creak', 0.24, { rate: 0.95, after: 0.16, reach: 3 }); } else { here('shut', 0.55, { reach: 3 }); here('latch', 0.2, { after: 0.1 }); }
        break;
      }
      case 'locked': here('latch', 0.35); here('wood', 0.2, { after: 0.05 }); break;
      case 'unlock': here('keys', 0.3); here('unlock', 0.6, { after: 0.3 }); here('iron', 0.2, { after: 0.7 }); break;
      case 'key': mine('click', 0.2); mine('keys', 0.35, { after: 0.05 }); break;
      case 'crown': mine('bowl', 0.45, { rate: 1.2, vary: 0 }); mine('coins', 0.25, { after: 0.05, rate: 0.85 }); break;
      case 'prize': mine('coins', 0.26, { rate: 0.9 }); break;
      case 'snuff': here('hiss', 0.4); break;
      case 'hiss': mine('hiss', 0.25); break;
      case 'relight': here('catch', 0.6); break;
      case 'torch': mine(p.torch ? 'catch' : 'hiss', p.torch ? 0.5 : 0.22); mine('leather', 0.15); break;
      case 'draw': mine('string', 0.22); mine('leather', 0.12); break;
      case 'loose': mine('twang', 0.45); mine('flight', 0.25, { after: 0.05 }); break;
      case 'land':
        here('chop', 0.45, { reach: 3 });
        if (e.kind === 'water') { here('splash', 0.4); here('hiss', 0.12, { after: 0.05 }); }
        if (e.kind === 'moss') here('soft', 0.6, { rate: 0.7 });
        if (e.kind === 'fire') here('catch', 0.8, { rate: 0.8 });
        if (e.kind === 'sleep') here('hiss', 0.25, { rate: 0.6 });
        break;
      case 'tap': here('metal', 0.6, { reach: 4 }); break;
      case 'pick': mine('leather', 0.18); break;
      case 'takedown': here('punch', 0.6); here('cloth', 0.3, { after: 0.08 }); choked(h, e, from()); here('thump', 0.5, { after: 0.45 }); here('mail', 0.35, { after: 0.42, rate: 0.85 }); break;
      case 'pull': choked(h, e, from()); here('leaves', 0.5); here('punch', 0.45, { after: 0.1 }); here('leaves', 0.35, { after: 0.4, rate: 0.85 }); break;
      case 'grab': here('cloth', 0.35); here('mail', 0.2, { after: 0.06 }); break;
      case 'scrape': here('drag', 0.35, { dull: 2600 }); here(groundAt(h, e as Vec & { y: number }), 0.22, { rate: 0.6, after: 0.05 }); if (Math.random() < 0.4) here('mail', 0.16, { rate: 0.85, after: 0.1 }); break;
      case 'let go': here('thump', 0.25, { rate: 1.1 }); here(h.guards.some((g) => g.stowed && g.x === e.x && g.z === e.z) ? 'leaves' : 'cloth', 0.35); break;
      case 'swing': here('swing', 0.7, { reach: 3 }); break;
      case 'aim': here('string', 0.6, { rate: 0.9, reach: 5 }); tell('aim'); break;
      case 'throw': here('flight', 0.5, { reach: 4 }); break;
      case 'hook': mine('swing', 0.14, { rate: 1.25 }); here('iron', 0.4, { rate: 1.2, reach: 4 }); here('latch', 0.3, { after: 0.04, reach: 4 }); mine('rope', 0.2, { after: 0.1 }); break;
      case 'climb': break;
      case 'lower': mine('cloth', 0.22); mine('rope', 0.2, { rate: 0.85 }); break;
      case 'creak': mine(h.player.hang || h.player.climb ? 'rope' : 'timber', 0.35, { vary: 0.12 }); break;
      case 'roll': mine('cloth', 0.2, { rate: 0.85, dull: 3000 }); mine('soft', 0.35, { after: 0.12 }); mine(groundAt(h, p), 0.18, { after: 0.3 }); break;
      case 'fall': mine('thump', 0.55); mine(groundAt(h, p), 0.5, { rate: 0.75 }); mine('cloth', 0.2, { after: 0.05 }); break;
      case 'blow': here('rock', 0.8, { rate: 0.85, reach: 4 }); here('thump', 0.5, { reach: 4 }); break;
      case 'rubble': for (let i = 0; i < 6; i++) here('rock', 0.7 - i * 0.09, { rate: 0.65 + i * 0.08, after: i * 0.13, vary: 0.2, reach: 4 }); break;
      case 'secret': mine('grind', 0.35, { rate: 1.2 }); mine('click', 0.25); break;
      case 'find':
        mine('coins', 0.32); mine('cloth', 0.15);
        hud.say(`You found ${e.name}.${FOUND[e.name] ?? ''}`, 'find', 0);
        break;
      case 'fire': tell('fire'); break;
      case 'caught': mine('crunch', 0.9, { vary: 0 }); mine('toll', 0.35, { rate: 0.8, after: 0.12, vary: 0, dull: 1500 }); break;
      case 'curtain': here('cloth', 0.6, { rate: 0.55 }); here('keys', 0.12, { rate: 1.2, after: 0.1 }); here('cloth', 0.4, { rate: 0.6, after: 0.5 }); break;
      // A long robe turning on the grass.
      case 'dreamer turns': here('cloth', 0.5, { rate: 0.6, dull: 3000, reach: 4 }); break;
      // The dead: dry breath, and linen dragged over stone.
      case 'dead breathes': here('breath', 0.5, { rate: 0.85, vary: 0.08, reach: 2.6 }); break;
      case 'dead step': if (h.map.isWater(e.x, e.z, e.y)) here('wade', 0.45, { rate: 0.7, dull: 1800, reach: 2.6 }); here('drag', 0.5, { rate: 0.9, dull: 2600, reach: 2.4 }); here('cloth', 0.2, { rate: 0.55, dull: 2600, reach: 2.4 }); here('soft', 0.4, { rate: 0.62, dull: 1800, reach: 2.4, after: 0.12 }); break;
      case 'dead hears': here('gasp', 0.7, { rate: 0.85, reach: 4 }); break;
      case 'dead shrinks': here('gasp', 0.5, { rate: 0.62, reach: 3 }); here('cloth', 0.4, { rate: 0.7, reach: 3 }); break;
      case 'taken': here('gasp', 0.8, { rate: 0.55 }); mine('cloth', 0.5, { rate: 0.6 }); mine('toll', 0.3, { rate: 0.75, after: 0.15, vary: 0, dull: 1200 }); break;
      // Stone groaning, and a breath that has been held for four hundred years.
      case 'king wakes': here('grind', 1, { rate: 0.55, reach: 8 }); here('breath', 0.9, { rate: 0.42, after: 1.2, reach: 8 }); here('moan', 0.5, { rate: 0.6, after: 2.2, reach: 8, dull: 1500 }); mine('toll', 0.4, { rate: 0.5, after: 0.6, vary: 0, dull: 700 }); break;
      case 'king step': here('thump', 0.55, { rate: 0.55, dull: 1400, reach: 5 }); here('mail', 0.3, { rate: 0.55, after: 0.18, dull: 2600, reach: 4 }); here('cloth', 0.25, { rate: 0.45, after: 0.1, reach: 3 }); break;
      case 'fright': tell('fear'); break;
      case 'dreamer stirs': here('mutter', 0.4, { rate: 0.6, dull: 1800, reach: 4 }); hud.say(pick(STIRRED), 'suspicious', side(h, e)); break;
      case 'woken': here('growl', 0.55, { rate: 0.5, dull: 1800, reach: 5 }); mine('bowl', 0.5, { rate: 0.5, vary: 0, dull: 1500 }); break;
      case 'enter': mine('cloth', 0.4, { rate: 0.7 }); mine('swing', 0.35, { rate: 0.45, dull: 1400 }); mine('bowl', 0.35, { rate: 0.75, after: 0.5, vary: 0, dull: 1800 }); break;
      case 'won': mine('bowl', 0.6, { vary: 0 }); mine('coins', 0.35, { after: 0.3 }); break;
    }
  }
}

let beat = 0, dread = 0, winded = 0, gulp = 0, stray = 8;
let brook: { map: VaultMap; tiles: { x: number; z: number }[] } | null = null;
/** Running water, nearest to you. A moat lies still. */
function river(h: Heist): { x: number; y: number; z: number } | null {
  if (!h.map.haunted) return null;
  if (brook?.map !== h.map) {
    brook = { map: h.map, tiles: [] };
    for (let y = 0; y < h.map.height; y++) for (let x = 0; x < h.map.width; x++) if (h.map.at(x, y) === 'w') brook.tiles.push({ x: x * TILE + 1, z: y * TILE + 1 });
  }
  const p = h.player, away = (t: { x: number; z: number }) => Math.hypot(t.x - p.x, t.z - p.z);
  return brook.tiles.length ? { ...brook.tiles.reduce((a, b) => (away(a) <= away(b) ? a : b)), y: 0 } : null;
}

type Place = 'trees' | 'halls' | 'nave' | 'crypt' | 'heights';
/** What a place lets out now and then, when nobody is there: how loud. */
const STRAY: Record<Place, readonly (readonly [Sample, number])[]> = {
  trees: [['owl', 0.5], ['owl', 0.5], ['dog', 0.4], ['whistle', 0.35], ['wings', 0.3]],
  halls: [['timber', 0.5], ['timber', 0.5], ['whistle', 0.35], ['rat', 0.4], ['settle', 0.35]],
  nave: [['wings', 0.5], ['timber', 0.5], ['whistle', 0.5], ['settle', 0.4]],
  crypt: [['drip', 0.6], ['drip', 0.6], ['drip', 0.6], ['settle', 0.6], ['whistle', 0.4]],
  heights: [['rope', 0.4], ['whistle', 0.5], ['wings', 0.5], ['timber', 0.5]],
};

/** The sounds that are always there: the place, nearby fires, and your own body. Once a frame, with where you look. */
export function ambience(h: Heist, dt: number, yaw: number, pitch: number): void {
  const p = h.player, t = tileOf(p.x, p.z), floor = h.floor(), out = h.map.outside(t.x, t.y, floor), zone = h.map.zone(t.x, t.y, floor);
  const under = !!h.map.haunted && !out && zone !== 'chapel' && zone !== 'house';
  sound.listen(p.x + Math.cos(yaw) * p.lean, p.y + p.eye, p.z - Math.sin(yaw) * p.lean, yaw, pitch);
  sound.space(out ? 'open' : under ? 'crypt' : zone === 'chapel' || h.level.frames ? 'hall' : 'room');
  const ear = hearing(h);
  sound.follow((at) => ear.hear(at));
  const quiet = 1 - dread * 0.75, high = Math.min(1, p.y / (4 * STOREY));
  // Each place has an air of its own, and one fades into the next as you go through the door.
  const place: Place = out || zone === 'scaffold' ? (high > 0.4 ? 'heights' : 'trees') : under ? 'crypt' : zone === 'chapel' || h.level.frames ? 'nave' : 'halls';
  sound.loop(place, { trees: 0.11, halls: 0.07, nave: 0.08, crypt: 0.11, heights: 0.08 + high * 0.08 }[place] * quiet, `air ${place}`, undefined, out ? 9000 : 6000, 2, 0.7);
  if (h.map.sky && !h.map.haunted) sound.loop('night', out ? 0.016 * (1 - high * 0.7) * quiet : 0.003, 'night', undefined, out ? 8000 : 900, 2, 0.7);
  const water = river(h);
  if (water) sound.loop('river', 0.55 * (1 - dread * 0.4), 'river', ear.hear(water), 6000, 2.4, 0.2, true);
  // Now and then the place itself: an owl, a beam settling, a drop. Never while somebody has your attention.
  if (h.phase === 'playing' && (stray -= dt) < 0) {
    stray = (place === 'crypt' ? 5 : 13) + Math.random() * (place === 'crypt' ? 12 : 22);
    if (dread < 0.25 && !h.map.noon) { const [name, gain] = pick(STRAY[place]); far(h, name, gain); }
  }
  // The four nearest fires crackle, each from its own hearth or bracket.
  const fires = [...h.light.torches.filter((f) => f.lit && (f.flame === undefined || f.brazier)).map((f) => ({ x: f.x, y: f.y, z: f.z, big: f.hearth ? 1.8 : 1 })), ...(h.light.fire.lit ? [{ ...h.light.fire, y: h.light.fire.y ?? 0, big: 1.6 }] : [])]
    .map((f) => ({ f, d: Math.hypot(f.x - p.x, f.z - p.z, f.y - p.y) })).filter((o) => o.d < 14).sort((a, b) => a.d - b.d).slice(0, 4);
  for (const { f } of fires) sound.loop('fire', 0.3 * f.big, `fire ${f.x} ${f.y} ${f.z}`, ear.hear(f), 7000, 1.3, 0.2, true);

  // How near somebody is to having you.
  let worst = Math.max(0, ...h.guards.filter((g) => g.state !== 'down' && Math.hypot(g.x - p.x, g.z - p.z) < 18).map((g) => (g.state === 'chase' ? 1 : g.sees || g.state === 'search' ? g.awareness : 0)));
  for (const d of h.dreamers) worst = Math.max(worst, d.awake);
  for (const d of h.dead) if (d.state === 'hunt' || d.state === 'grope') worst = Math.max(worst, 0.9 - Math.hypot(d.x - p.x, d.z - p.z) * 0.09);
  if (h.king?.awake) worst = Math.max(worst, 0.95 - Math.hypot(h.king.x - p.x, h.king.z - p.z, (h.king.y - p.y) * 2) * 0.05);
  const live = h.phase === 'playing';
  // The place holds its breath, and something low comes up from under it. It rises quicker than it lets go.
  const to = live ? worst : 0;
  dread += (to - dread) * Math.min(1, dt / (to > dread ? 0.9 : 3.5));
  sound.loop('dread', dread ** 1.5 * 0.4, 'dread', undefined, 500 + dread * 2500, 2, 0.4);

  // Your own lungs: a run has to be paid for, and fear is hard to keep quiet. Nobody hears it but you.
  winded = clamp(winded + dt * (live && Math.hypot(p.vx, p.vz) > CONFIG.player.walkSpeed * 1.2 ? 0.16 : -0.14), 0, 1);
  if (live && winded > 0.35) sound.loop('pant', (winded - 0.35) * 0.55, 'pant', undefined, 5000, 2, 0.5);
  gulp -= dt;
  if (live && worst > 0.55 && winded < 0.35 && gulp < 0) { gulp = 5 + Math.random() * 4; sound.play('scared', { gain: 0.16 + worst * 0.12, rate: 0.95, dull: 4500 }); }

  beat -= dt;
  if (worst < 0.2 || beat > 0 || !live) return;
  beat = 1.5 - worst * 0.65;
  sound.play('heart', { gain: 0.25 + worst * 0.5, rate: 1 + worst * 0.35, vary: 0 });
}
