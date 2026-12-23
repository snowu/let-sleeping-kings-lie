import type { GuardState } from '../sim/guard';
import type { Heist, HeistEvent } from '../sim/heist';
import { clamp } from '../sim/math';
import type { Hud } from '../hud';
import { audio } from './sfx';

const LINES: Record<Exclude<GuardState, 'down'>, string[]> = {
  suspicious: ['Hm?', 'Who is there?', 'Did something move?'],
  search: ['I will have a look.', 'Come out of there.', 'Someone is in here.'],
  chase: ['Thief!', 'There you are!', 'Stop!'],
  patrol: ['Nothing. Just rats.', 'Must have been the wind.', 'Back to it, then.'],
};
/** What a find is good for, said once as you pick it up. */
const FOUND: Record<string, string> = { 'the soft boots': ' Your steps are half as loud.', 'two sleep arrows': ' Press 5.' };
const pick = (l: string[]): string => l[Math.floor(Math.random() * l.length)];

/** Turns what happened in the last sim step into sound and words. */
export function voice(h: Heist, hud: Hud): void {
  for (const e of h.events) {
    const { pan, volume } = placed(h, e);
    switch (e.type) {
      case 'step':
        audio.play(e.moss || e.crouched ? 'soft_step' : 'step', { volume: 0.12 + e.loudness * 0.9 });
        if (e.clink) audio.play('gold', { volume: 0.35, rate: 1.4 });
        break;
      case 'guardStep': audio.play('bone_step', { volume: volume * 0.8, pan }); break;
      case 'body': hud.say('A body! To arms!', 'search', pan); break;
      case 'dark': hud.say('That torch was lit.', 'search', pan); break;
      case 'breach': hud.say('The vault is open!', 'search', pan); break;
      case 'raised':
        audio.play('kingturn', { volume: 0.9 });
        hud.say(e.tunnel ? 'The crown is gone! Watch the tunnel!' : 'The crown is gone! Watch the way out!', 'chase', pan);
        break;
      case 'grind': audio.play('secret', { volume: 0.8, rate: 0.7 }); break;
      case 'thud': audio.play('blow', { volume: 0.7, pan, rate: 0.7 }); break;
      case 'state': {
        // A body, a dark torch or an open vault has already been remarked on.
        const said = h.events.some((o) => ((o.type === 'body' || o.type === 'dark' || o.type === 'breach' || o.type === 'fire') && o.guard === e.guard) || o.type === 'raised');
        const sound = { suspicious: 'say_suspicious', search: 'say_search', chase: 'say_chase', patrol: 'say_calm' } as const;
        if (e.to === 'down') break;
        audio.play(sound[e.to], { volume: Math.max(0.25, volume), pan });
        if (!said) hud.say(pick(LINES[e.to]), e.to, pan);
        break;
      }
      case 'door': audio.play('door', { volume, pan }); break;
      case 'crown': case 'prize': audio.play('gold'); break;
      case 'key': audio.play('pickup'); break;
      case 'torch': audio.play(h.player.torch ? 'relight' : 'snuff', { volume: 0.5 }); break;
      case 'draw': audio.play('soft_step', { volume: 0.4, rate: 0.6 }); break;
      case 'loose': audio.play('shoot', { volume: 0.5 }); break;
      case 'land':
        if (e.kind !== 'noise') audio.play(({ water: 'splash', moss: 'plop', fire: 'lava_burst', sleep: 'snuff' } as const)[e.kind], { volume, pan });
        break;
      case 'hook': audio.play('hit', { volume: 0.5 * volume + 0.2, pan, rate: 1.5 }); break;
      case 'climb': break;
      case 'roll': audio.play('soft_step', { volume: 0.7, rate: 0.6 }); break;
      case 'pull': audio.play('takedown', { volume: 0.6 }); audio.play('soft_step', { volume: 0.8, rate: 0.7 }); break;
      case 'creak': audio.play('door', { volume: 0.22, rate: 1.9 }); break;
      case 'lower': audio.play('soft_step', { volume: 0.4 }); break;
      case 'fall': audio.play('blow', { volume: 0.5, rate: 1.3 }); break;
      case 'secret': audio.play('secret', { volume: 0.8 }); break;
      case 'find':
        audio.play('chest', { volume: 0.7 });
        hud.say(`You found ${e.name}.${FOUND[e.name] ?? ''}`, 'find', 0);
        break;
      case 'fire': hud.say('Fire!', 'search', pan); break;
      case 'swing': audio.play('swing', { volume: Math.max(0.5, volume), pan }); break;
      case 'pick': audio.play('pickup', { volume: 0.5 }); break;
      case 'caught': audio.play('death', { volume: 0.7 }); break;
      case 'won': audio.play('chest'); break;
      default: audio.play(e.type, { volume, pan });
    }
  }
}

/** Where a sound sits: to one side, quieter with distance, and dull through a wall. */
function placed(h: Heist, e: HeistEvent): { pan: number; volume: number } {
  const p = h.player, dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz, (e.y ?? 0) - p.y);
  const right = dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw);
  const wall = h.map.hidden(p, 1, e, 0.5, false) ? 0.45 : 1;
  return { pan: d < 0.5 ? 0 : clamp(right / d, -1, 1), volume: clamp(1.15 - d / 20, 0.03, 1) * wall };
}
