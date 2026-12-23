import { ARROWS } from './sim/arrows';
import { CONFIG } from './sim/config';
import type { GuardState } from './sim/guard';
import type { Climb } from './sim/hook';
import type { Action, Heist } from './sim/heist';

const $ = (id: string): HTMLElement => document.getElementById(id)!;
const key = (k: string, text: string): string => `<b>${k}</b>${text}`;

export const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function describe(a: Action, h: Heist): string {
  switch (a.kind) {
    case 'takedown': return key('F', 'Take down');
    case 'crown': return key('F', 'Take the crown');
    case 'key': return key('F', 'Take the key');
    case 'prize': return key('F', 'Empty the chest');
    case 'exit': return key('F', 'Leave with the crown');
    case 'snuff': return key('F', 'Snuff the torch');
    case 'secret': return key('F', 'Push the loose stone');
    case 'find': return key('F', `Take ${a.find.name}`);
    case 'arrow': return key('F', 'Pick up the arrow');
    case 'crack': return key('F', `Break the wall (loud) ${h.map.crackHits}/3`);
    case 'door':
      if (a.door.locked) return h.player.key ? key('F', 'Unlock the vault') : 'Locked. The key must be near.';
      return key('F', a.door.open ? 'Close the door' : 'Open the door');
  }
}

/** The light gem, the noise bar, what you hold, and what the guards say. */
export class Hud {
  private readonly gem = $('gem').firstElementChild as HTMLElement;
  private readonly ear = $('ear').firstElementChild as HTMLElement;
  private last: Record<string, string> = {};

  private set(id: string, html: string): void {
    if (this.last[id] === html) return;
    this.last[id] = html;
    $(id).innerHTML = html;
  }

  update(h: Heist, hook: Climb | null): void {
    const p = h.player;
    const a = h.phase === 'playing' ? h.action() : null;
    this.set('prompt', a ? describe(a, h) : p.climb ? key('G', 'Let go') : hook ? key('G', hook.down ? 'Let yourself down, quietly' : 'Hook up there') : '');
    this.set('goal', !p.crown ? 'Steal the crown' : h.raised ? 'They know. Get back to where you came in' : 'Someone will have heard that. Get back to where you came in');
    const bag = ARROWS.map((k, i) => k === 'sleep' && !h.level.finds.some((f) => f.kind === 'sleep' && f.taken) ? '' : `<span class="${k === p.arrow ? 'on' : ''}${p.quiver[k] ? '' : ' none'}">${i + 1} ${k[0].toUpperCase()}${k.slice(1)} ×${p.quiver[k]}</span>`);
    if (!bag.at(-1)) bag.pop();
    if (p.boots) bag.push('Soft boots');
    if (p.key) bag.push('Vault key');
    if (p.crown) bag.push('The crown');
    this.set('bag', bag.join('<br>'));
    $('cross').className = p.drawn >= 1 ? 'drawn' : hook && !p.climb ? 'hook' : '';
    this.set('stance', p.crouched ? 'creeping' : 'standing');
    this.gem.style.opacity = h.gem().toFixed(2);
    const fade = Math.max(0, 1 - (h.time - h.noise.at) / 0.7);
    this.ear.style.width = `${Math.min(1, h.noise.radius / CONFIG.noise.run) * fade * 100}%`;
  }

  /** A guard's words, placed left or right by where they come from. `side` is -1 … 1. */
  say(text: string, state: GuardState | 'find', side: number): void {
    const el = document.createElement('p');
    el.className = state;
    el.textContent = side < -0.95 ? `‹ ${text}` : side > 0.95 ? `${text} ›` : text;
    el.style.left = `${50 + side * 42}%`;
    el.style.top = `${$('says').childElementCount * 28}px`;
    $('says').append(el);
    setTimeout(() => { el.style.opacity = '0'; }, state === 'find' ? 3400 : 1900);
    setTimeout(() => el.remove(), state === 'find' ? 3900 : 2400);
  }

  hush(): void { $('says').replaceChildren(); }
  show(on: boolean): void { $('hud').hidden = !on; }
}

export function card(html: string, kind = ''): void {
  const el = $('card');
  el.className = html ? `on ${kind}` : '';
  el.innerHTML = html;
}

export const TITLE = `<div>
  <h1>Let Sleeping Kings Lie</h1>
  <p>The crown is in the vault beyond the hall. Take it, and leave the way you came in.</p>
  <p>There are more ways in than doors. Look up.</p>
  <p>If a place looks dark to you, it is dark to the guards.</p>
  <dl>
    <dt><b>W A S D</b></dt><dd>Move</dd>
    <dt><b>Shift</b></dt><dd>Run (loud)</dd>
    <dt><b>C</b></dt><dd>Creep, or stand up</dd>
    <dt><b>Q</b><b>E</b></dt><dd>Lean</dd>
    <dt><b>F</b></dt><dd>Use, snuff, take down from behind</dd>
    <dt><b>T</b></dt><dd>Your torch</dd>
    <dt><b>Click</b></dt><dd>Hold to draw the bow, let go to shoot. Right click: ease it</dd>
    <dt><b>1 – 4</b></dt><dd>Water, moss, noise, fire. Or the mouse wheel</dd>
    <dt><b>G</b></dt><dd>Grappling hook: up to a ledge, or down over one</dd>
    <dt><b>R</b></dt><dd>Start again, at once</dd>
    <dt><b>M</b></dt><dd>Sound on or off</dd>
  </dl>
  <p class="go">Click to begin</p>
</div>`;

export const PAUSED = '<div><h1>Paused</h1><p class="go">Click to go on</p></div>';
export const CAUGHT = '<div><h1>Caught</h1><p><b>R</b>Try again</p></div>';

export function result(h: Heist): string {
  const seen = h.timesSeen, down = h.takedowns, loot = h.level.finds.filter((f) => f.kind === 'treasure');
  return `<div>
    <h1>${!seen && !down ? 'Not a soul woke' : 'The crown is yours'}</h1>
    <dl>
      <dt>Time</dt><dd>${clock(h.time)}</dd>
      <dt>Times seen</dt><dd>${seen}</dd>
      <dt>Takedowns</dt><dd>${down}</dd>
      <dt>Arrows shot</dt><dd>${h.loosed}</dd>
      <dt>Treasures</dt><dd>${loot.filter((f) => f.taken).length + +h.player.prize} of ${loot.length + 1}</dd>
      <dt>Secret rooms</dt><dd>${h.map.secrets.filter((s) => s.open).length} of ${h.map.secrets.length}</dd>
    </dl>
    <p class="go"><b>R</b>Again</p>
  </div>`;
}
