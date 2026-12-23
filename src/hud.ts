import { ARROWS } from './sim/arrows';
import { CONFIG } from './sim/config';
import type { GuardState } from './sim/guard';
import type { Climb } from './sim/hook';
import { BUILDINGS } from './sim/estate';
import { LEVELS } from './sim/levels';
import type { Action, Heist } from './sim/heist';

const $ = (id: string): HTMLElement => document.getElementById(id)!;
const key = (k: string, text: string): string => `<b>${k}</b>${text}`;

export const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function describe(a: Action, h: Heist): string {
  switch (a.kind) {
    case 'takedown': return key('F', 'Take down');
    case 'pull': return key('F', 'Pull them into the leaves');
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
    this.set('prompt', a ? describe(a, h) : p.climb ? key('Space', 'Let go') : p.hang ? key('W', '') + key('S', 'Up and down &nbsp; ') + key('Space', 'Let go') + (hook ? ' &nbsp; ' + key('G', 'Throw again') : '')
      : hook ? key('G', { down: 'Let yourself down, quietly', ledge: 'Climb up there', cling: 'Hang from there' }[hook.kind]) : '');
    const out = h.level.exits.length > 1 ? 'Leave by any gate, or the way you came in' : 'Get back to where you came in';
    this.set('goal', !p.crown ? 'Steal the crown' : h.raised ? `They know. ${out}` : `Someone will have heard that. ${out}`);
    const bag = ARROWS.map((k, i) => k === 'sleep' && !h.level.finds.some((f) => f.arrow === 'sleep' && f.taken) ? '' : `<span class="${k === p.arrow ? 'on' : ''}${p.quiver[k] ? '' : ' none'}">${i + 1} ${k[0].toUpperCase()}${k.slice(1)} ×${p.quiver[k]}</span>`);
    if (!bag.at(-1)) bag.pop();
    if (p.boots) bag.push('Soft boots');
    if (p.key) bag.push('Vault key');
    if (p.crown) bag.push('The crown');
    this.set('bag', bag.join('<br>'));
    $('cross').className = p.drawn >= 1 ? 'drawn' : hook && !p.climb ? hook.kind === 'cling' ? 'hook cling' : 'hook' : '';
    this.set('stance', p.hang ? 'hanging' : h.inLeaves() ? 'in leaves' : p.crouched ? 'creeping' : 'standing');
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

  /** The plan of the place, as a thief would have it: walls and names. A room with no door is for you to wonder about. */
  plan(h: Heist | null): void {
    const el = $('plan') as HTMLCanvasElement;
    el.hidden = !h;
    if (!h) return;
    const { map, level } = h, s = 10, g = el.getContext('2d')!;
    el.width = map.width * s;
    el.height = map.height * s;
    g.fillStyle = '#17140f';
    g.fillRect(0, 0, el.width, el.height);
    for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
      const c = map.at(x, y);
      g.fillStyle = c === '#' || c === 's' || c === 'c' ? '#8d7f63' : c === 'P' ? '#6d624c' : c === '+' || c === 'D' ? '#c08a3e' : c === 'T' || c === '"' ? '#2c4228' : c === ':' ? '#2b251b' : '#1f1b14';
      g.fillRect(x * s, y * s, s, s);
    }
    g.textAlign = 'center';
    g.font = 'bold 15px ui-monospace, monospace';
    const label = (text: string, x: number, y: number, ink = '#f3e6c4') => {
      g.lineWidth = 4; g.strokeStyle = '#100d09'; g.fillStyle = ink;
      const half = g.measureText(text).width / 2 + 8, at = Math.min(Math.max(x * s, half), el.width - half);
      g.strokeText(text, at, y * s); g.fillText(text, at, y * s);
    };
    if (level.id === 'estate') for (const b of BUILDINGS) if (b.name) label(b.name, (b.x0 + b.x1 + 1) / 2, (b.y0 + b.y1) / 2 + (b.name === 'The keep' ? 3 : 1));
    label('Crown', map.crown.x + 0.5, map.crown.y + 0.9, '#ffd24a');
    level.exits.forEach((e, i) => { if (i !== 2) label(i ? 'Way out' : 'You came in here', e.x + 0.5, e.y + 0.8, '#9fd0ff'); });
  }

  hush(): void { $('says').replaceChildren(); }
  show(on: boolean): void { $('hud').hidden = !on; }
}

export function card(html: string, kind = ''): void {
  const el = $('card');
  el.className = html ? `on ${kind}` : '';
  el.innerHTML = html;
}

/** One button for each handcrafted heist. */
function heists(): string {
  return `<div class="heists">${LEVELS.map((l) => `<button data-level="${l.id}"><strong>${l.name}</strong>${l.brief}</button>`).join('')}<button data-level="mist"><strong>Art A: shadow and mist</strong>The estate, starting by the chapel. Press B to switch style.</button><button data-level="paint"><strong>Art B: painterly</strong>The same place, painted. Press B to switch style.</button></div>`;
}

export const TITLE = `<div>
  <h1>Let Sleeping Kings Lie</h1>
  <p>Find the crown, take it, and get out. There are more ways in than doors. Look up.</p>
  <p>If a place looks dark to you, it is dark to the guards.</p>
  ${heists()}
  <dl class="keys">
    <dt><b>W A S D</b></dt><dd>Move</dd>
    <dt><b>Shift</b></dt><dd>Run (loud)</dd>
    <dt><b>C</b></dt><dd>Creep, or stand up</dd>
    <dt><b>Q</b><b>E</b></dt><dd>Lean</dd>
    <dt><b>F</b></dt><dd>Use, snuff, take down from behind, or pull in from the leaves</dd>
    <dt><b>T</b></dt><dd>Your torch</dd>
    <dt><b>Click</b></dt><dd>Hold to draw the bow, let go to shoot. Right click eases it</dd>
    <dt><b>1 – 4</b></dt><dd>Water, moss, noise, fire. Or the mouse wheel</dd>
    <dt><b>G</b></dt><dd>Grappling hook: climb a ledge, hang from anything else, or go down over an edge</dd>
    <dt><b>Space</b></dt><dd>Roll the way you are moving</dd>
    <dt><b>W</b><b>S</b><b>Space</b></dt><dd>While you hang: up, down, let go</dd>
    <dt><b>Tab</b></dt><dd>Hold to look at your map</dd>
    <dt><b>R</b></dt><dd>Start again, at once</dd>
    <dt><b>M</b></dt><dd>Sound on or off</dd>
  </dl>
</div>`;

export const PAUSED = `<div><h1>Paused</h1><p class="go">Click to go on</p><p>Or start another heist:</p>${heists()}</div>`;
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
    <p class="go"><b>R</b>Again. Or press Esc to choose another heist</p>
  </div>`;
}
