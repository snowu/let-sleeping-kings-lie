import type { Hud } from '../hud';
import type { GuardState } from '../sim/guard';
import type { Heist } from '../sim/heist';
import { STOREY, Vec, floorAt, tileOf } from '../sim/map';
import { clamp } from '../sim/math';
import { Play, Sample, sound } from './sound';

const LINES: Record<Exclude<GuardState, 'down'>, string[]> = {
  suspicious: ['Hm?', 'Who is there?', 'Did something move?'],
  search: ['I will have a look.', 'Come out of there.', 'Someone is in here.'],
  chase: ['Thief!', 'There you are!', 'Stop!'],
  patrol: ['Nothing. Just rats.', 'Must have been the wind.', 'Back to it, then.'],
};
const MISSED = ['Where has he got to?', 'He should have been by.', 'You there? Answer me.'];
/** What a find is good for, said once as you pick it up. */
const FOUND: Record<string, string> = { 'the soft boots': ' Your steps are half as loud.', 'two sleep arrows': ' Press 5.' };
const pick = (l: string[]): string => l[Math.floor(Math.random() * l.length)];

type Ground = 'stone' | 'grass' | 'gravel' | 'boards' | 'soft' | 'leaves';
/** Footfalls by what is underfoot: how loud, and how fast played. */
const STEP: Record<Ground, [number, number]> = { stone: [1, 0.86], grass: [0.9, 0.95], gravel: [0.5, 1.08], boards: [1, 1.1], soft: [0.55, 0.8], leaves: [0.4, 1] };

function groundAt(h: Heist, at: Vec): Ground {
  const t = tileOf(at.x, at.z), floor = floorAt(at.y ?? 0);
  if ((!floor && h.map.isMoss(t.x, t.y)) || h.map.mossPatch(at.x, at.z, floor)) return 'soft';
  if (h.map.outside(t.x, t.y, floor)) return floor ? 'stone' : ({ ',': 'grass', '"': 'leaves', ':': 'gravel' } as Record<string, Ground>)[h.map.at(t.x, t.y)] ?? 'stone';
  return floor ? 'boards' : 'stone';
}

const STIRRED = ['Was that tree there before?', 'Something moved.', 'Who is that?', 'I dreamt I saw someone.'];

/** Turns what happened in the last sim step into sound and words. */
export function voice(h: Heist, hud: Hud): void {
  const p = h.player;
  for (const e of h.events) {
    const at = placed(h, e), pan = at.pan ?? 0;
    /** Several sounds make one: each is a little late, or a little lower, than the last. */
    const here = (name: Sample, gain: number, o: Play = {}) => sound.play(name, { ...at, gain, ...o });
    /** Yours: close, dry and never muffled. */
    const mine = (name: Sample, gain: number, o: Play = {}) => sound.play(name, { gain, ...o });
    switch (e.type) {
      case 'step': {
        const g = groundAt(h, p), [loud, rate] = STEP[g];
        // Creeping is felt more than heard; running is a clatter.
        const weight = e.crouched ? 0.2 : e.loudness > 0.7 ? 0.95 : 0.5;
        mine(g, loud * weight * (p.boots ? 0.6 : 1), { rate: rate * (e.crouched ? 0.92 : 1), dull: e.crouched ? 1800 : 6000 });
        if (!e.crouched) mine('cloth', 0.05 * weight, { dull: 2500 });
        if (e.clink) mine('chink', 0.1, { rate: 1.15 });
        break;
      }
      case 'guardStep': {
        const g = groundAt(h, e), [loud, rate] = STEP[g], heavy = h.guards.find((o) => o.name === e.guard)?.state === 'chase' ? 1.5 : 1;
        here(g, loud * 1.15 * heavy, { rate: rate * 0.8 });
        // Mail shifting on the shoulders.
        here('chain', 0.05 * heavy, { rate: 0.75, after: 0.04, dull: 5000 });
        break;
      }
      case 'body': hud.say('A body! To arms!', 'search', pan); here('growl', 0.5, { rate: 0.85 }); break;
      case 'dark': hud.say('That torch was lit.', 'search', pan); break;
      case 'breach': hud.say('The vault is open!', 'search', pan); break;
      case 'missed': hud.say(pick(MISSED), 'suspicious', pan); break;
      case 'raised':
        // The great bell: the whole place knows.
        if (h.level.bell) { hud.say('The crown! To the belfry!', 'chase', pan); break; }
        for (let i = 0; i < 3; i++) mine('bell', 0.55 - i * 0.1, { rate: 0.42, after: i * 1.5, vary: 0, dull: 3500, far: 0.15 });
        hud.say(e.tunnel ? 'The crown is gone! Watch the tunnel!' : 'The crown is gone! Watch the way out!', 'chase', pan);
        break;
      case 'toll': {
        // You feel it in the stairs. Never quite loud enough to hurt, even beside it.
        const near = 1 - clamp(Math.hypot(e.x - p.x, e.z - p.z, (e.y ?? 0) - p.y) / 45, 0, 1);
        mine('bell', 0.34 + near * 0.3, { rate: 0.3, vary: 0, dull: 1600 + near * 2600, far: 0.3 - near * 0.2 });
        mine('bell', 0.12 + near * 0.12, { rate: 0.6, vary: 0, dull: 2600 });
        break;
      }
      case 'wind': for (let i = 0; i < 9; i++) mine('latch', 0.1, { rate: 0.5, after: i * 0.75, vary: 0.05, dull: 1500 }); break;
      case 'grind': here('grind', 0.2, { vary: 0.02 }); break;
      case 'thud': here('thump', 0.8, { rate: 0.7 }); here('rock', 0.5, { rate: 0.6 }); break;
      case 'state': {
        if (e.to === 'down') break;
        // A body, a dark torch or an open vault has already been remarked on.
        const said = h.events.some((o) => ((o.type === 'body' || o.type === 'dark' || o.type === 'breach' || o.type === 'fire' || o.type === 'missed') && o.guard === e.guard) || o.type === 'raised');
        // Each of them has a voice of their own.
        const throat = 0.72 + (e.guard.length % 5) * 0.045;
        if (e.to === 'suspicious') here('mutter', 0.3, { rate: throat, dull: 2200 });
        if (e.to === 'search') here('growl', 0.34, { rate: throat, dull: 2400 });
        if (e.to === 'chase') { here('roar', 0.75, { rate: throat + 0.1, dull: 3800 }); mine('bell', 0.16, { rate: 0.3, vary: 0, dull: 900 }); }
        if (e.to === 'patrol') here('mutter', 0.18, { rate: throat * 0.85, dull: 1500 });
        if (!said) hud.say(pick(LINES[e.to]), e.to, pan);
        break;
      }
      case 'door': {
        const door = h.map.doors.reduce((a, b) => (Math.hypot(a.x * 2 + 1 - e.x, a.y * 2 + 1 - e.z, a.floor * STOREY - (e.y ?? 0)) < Math.hypot(b.x * 2 + 1 - e.x, b.y * 2 + 1 - e.z, b.floor * STOREY - (e.y ?? 0)) ? a : b));
        if (door.open) { here('open', 0.4, { rate: 0.85 }); here('creak', 0.22, { rate: 0.7, after: 0.12 }); } else here('shut', 0.5, { rate: 0.85 });
        break;
      }
      case 'locked': here('latch', 0.35); here('wood', 0.2, { after: 0.05 }); break;
      case 'unlock': here('unlock', 0.5, { rate: 0.8 }); here('iron', 0.2, { after: 0.35 }); break;
      case 'key': mine('click', 0.2); mine('chain', 0.12, { after: 0.08 }); break;
      case 'crown': mine('bell', 0.22, { rate: 1.3 }); mine('coins', 0.3, { after: 0.05, rate: 0.85 }); break;
      case 'prize': mine('coins', 0.26, { rate: 0.9 }); break;
      case 'snuff': here('hiss', 0.4); break;
      case 'relight': here('catch', 0.6); break;
      case 'torch': mine(p.torch ? 'catch' : 'hiss', p.torch ? 0.5 : 0.22); mine('leather', 0.15); break;
      case 'draw': mine('string', 0.16, { rate: 0.75 }); mine('leather', 0.12, { rate: 0.8 }); break;
      case 'loose': mine('twang', 0.3); mine('puff', 0.35, { rate: 1.2 }); break;
      case 'land':
        here('thunk', 0.3);
        if (e.kind === 'water') { here('splash', 0.4); here('hiss', 0.12, { after: 0.05 }); }
        if (e.kind === 'moss') here('soft', 0.6, { rate: 0.7 });
        if (e.kind === 'fire') here('catch', 0.8, { rate: 0.8 });
        if (e.kind === 'sleep') here('hiss', 0.25, { rate: 0.6 });
        break;
      case 'tap': here('metal', 0.4); break;
      case 'pick': mine('leather', 0.18); break;
      case 'takedown': here('punch', 0.6); here('cloth', 0.3, { after: 0.08 }); here('mutter', 0.16, { rate: 0.6, dull: 900 }); here('thump', 0.5, { after: 0.45 }); here('plate', 0.12, { after: 0.48, rate: 0.7 }); break;
      case 'pull': here('leaves', 0.5); here('punch', 0.45, { after: 0.1 }); here('leaves', 0.35, { after: 0.4, rate: 0.85 }); break;
      case 'grab': here('cloth', 0.35); here('plate', 0.1, { after: 0.06, rate: 0.8 }); break;
      case 'scrape': here('cloth', 0.28, { rate: 0.6, dull: 1800 }); here(groundAt(h, e as Vec & { y: number }), 0.22, { rate: 0.6, after: 0.05 }); if (Math.random() < 0.4) here('plate', 0.07, { rate: 0.7, after: 0.1 }); break;
      case 'let go': here('thump', 0.25, { rate: 1.1 }); here(h.guards.some((g) => g.stowed && g.x === e.x && g.z === e.z) ? 'leaves' : 'cloth', 0.35); break;
      case 'swing': here('blade', 0.55, { rate: 0.75 }); here('whoosh', 0.18, { rate: 1.6 }); break;
      case 'aim': here('blade', 0.3, { rate: 1.3 }); hud.say(pick(['Up there!', 'Get down from there!', 'I can see you up there!']), 'chase', pan); break;
      case 'throw': here('whoosh', 0.4, { rate: 1.7 }); break;
      case 'hook': mine('whoosh', 0.1, { rate: 1.9 }); here('iron', 0.35, { rate: 1.2 }); here('latch', 0.3, { after: 0.04 }); mine('string', 0.14, { after: 0.1, rate: 0.6 }); break;
      case 'climb': break;
      case 'lower': mine('cloth', 0.22); mine('string', 0.12, { rate: 0.6 }); break;
      case 'creak': mine('string', 0.24, { rate: 0.6, vary: 0.15 }); break;
      case 'roll': mine('cloth', 0.2, { rate: 0.85, dull: 3000 }); mine('soft', 0.35, { after: 0.12 }); mine(groundAt(h, p), 0.18, { after: 0.3 }); break;
      case 'fall': mine('thump', 0.55); mine(groundAt(h, p), 0.5, { rate: 0.75 }); mine('cloth', 0.2, { after: 0.05 }); break;
      case 'blow': here('rock', 0.8, { rate: 0.85 }); here('thump', 0.5); break;
      case 'rubble': for (let i = 0; i < 6; i++) here('rock', 0.7 - i * 0.09, { rate: 0.65 + i * 0.08, after: i * 0.13, vary: 0.2 }); break;
      case 'secret': mine('grind', 0.18, { rate: 1.3 }); mine('click', 0.25); break;
      case 'find':
        mine('coins', 0.32); mine('cloth', 0.15);
        hud.say(`You found ${e.name}.${FOUND[e.name] ?? ''}`, 'find', 0);
        break;
      case 'fire': hud.say('Fire!', 'search', pan); break;
      case 'caught': mine('crunch', 0.9, { vary: 0 }); mine('bell', 0.4, { rate: 0.35, after: 0.12, vary: 0, dull: 1500 }); break;
      case 'curtain': here('cloth', 0.6, { rate: 0.55 }); here('chain', 0.12, { rate: 1.2, after: 0.1 }); here('cloth', 0.4, { rate: 0.6, after: 0.5 }); break;
      // A long robe turning on the grass.
      case 'dreamer turns': here('cloth', 0.4, { rate: 0.6, dull: 3000 }); break;
      case 'dreamer stirs': here('mutter', 0.3, { rate: 0.6, dull: 1800 }); hud.say(pick(STIRRED), 'suspicious', pan); break;
      case 'woken': here('growl', 0.45, { rate: 0.5, dull: 1800 }); mine('bell', 0.3, { rate: 0.4, vary: 0, dull: 1500 }); break;
      case 'enter': mine('cloth', 0.4, { rate: 0.7 }); mine('whoosh', 0.3, { rate: 0.45, dull: 1400 }); mine('bell', 0.14, { rate: 0.5, after: 0.5, vary: 0, dull: 1800 }); break;
      case 'won': mine('bell', 0.3, { rate: 0.6, vary: 0 }); mine('coins', 0.35, { after: 0.3 }); break;
    }
  }
}

let beat = 0;
/** The sounds that are always there: weather, nearby fires, and your own heart. Once a frame. */
export function ambience(h: Heist, dt: number): void {
  const p = h.player, t = tileOf(p.x, p.z), floor = h.floor(), out = h.map.outside(t.x, t.y, floor), zone = h.map.zone(t.x, t.y, floor);
  sound.space(out ? 'open' : zone === 'chapel' || h.level.frames ? 'hall' : 'room');
  const high = Math.min(1, p.y / (2 * STOREY));
  sound.loop('wind', !h.map.sky ? 0.012 : out ? 0.055 + high * 0.08 : 0.03, 'wind', 0, out ? 5000 : 350);
  sound.loop('night', h.map.sky ? (out ? 0.025 * (1 - high * 0.6) : 0.006) : 0, 'night', 0, out ? 9000 : 900);
  // The nearest fires crackle, two at most.
  const fires = [...h.light.torches.filter((f) => f.lit && f.flame === undefined).map((f) => ({ x: f.x, y: f.y, z: f.z, big: f.hearth ? 1.8 : 1 })), ...(h.light.fire.lit ? [{ ...h.light.fire, y: h.light.fire.y ?? 0, big: 1.6 }] : [])]
    .map((f) => ({ f, d: Math.hypot(f.x - p.x, f.z - p.z, f.y - p.y) })).filter((o) => o.d < 11).sort((a, b) => a.d - b.d);
  for (let i = 0; i < 2; i++) {
    const n = fires[i], at = n && placed(h, n.f);
    sound.loop('fire', n ? 0.17 * n.f.big * (1 - n.d / 11) ** 2 * (at!.wall ? 0.4 : 1) : 0, `fire${i}`, at?.pan ?? 0, at?.wall ? 600 : 7000);
  }
  // Your heart, when somebody is close to knowing.
  let worst = Math.max(0, ...h.guards.filter((g) => g.state !== 'down' && Math.hypot(g.x - p.x, g.z - p.z) < 18).map((g) => (g.state === 'chase' ? 1 : g.sees || g.state === 'search' ? g.awareness : 0)));
  for (const d of h.dreamers) worst = Math.max(worst, d.awake);
  beat -= dt;
  if (worst < 0.2 || beat > 0 || h.phase !== 'playing') return;
  beat = 1.5 - worst * 0.65;
  sound.play('heart', { gain: 0.25 + worst * 0.5, rate: 1 + worst * 0.35, vary: 0 });
}

/** Where a sound sits: to one side, fainter and duller with distance, and muffled through a wall. */
function placed(h: Heist, e: Vec): Play {
  const p = h.player, dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz, (e.y ?? 0) - p.y);
  const right = dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw);
  return { pan: d < 0.5 ? 0 : clamp(right / d, -1, 1) * Math.min(1, d / 3), far: clamp((d - 1) / 30, 0, 1), wall: h.map.hidden(p, 1, e, 0.5, false) };
}
