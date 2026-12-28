import { type Best, run } from './sim/records';
import { ARROWS } from './sim/arrows';
import { CONFIG } from './sim/config';
import type { GuardState } from './sim/guard';
import type { Climb } from './sim/hook';
import { BUILDINGS } from './sim/estate';
import { LEVELS } from './sim/levels';
import type { Action, Heist } from './sim/heist';
import { STOREY } from './sim/map';
import { sound } from './audio/sound';
import { ui } from './ui';

const $ = (id: string): HTMLElement => document.getElementById(id)!;
/** With fingers there are no keys: the buttons light up instead. */
const key = (k: string, text: string): string => (ui.touch ? text : `<b>${k}</b>${text}`);

/** Your best at a heist, in a line. */
export const tally = (b: Best): string => [
  `Best time ${clock(b.time)}`, b.ghost ? 'not a soul woke' : b.seen ? `seen ${b.seen === 1 ? 'once' : `${b.seen} times`} at best` : 'never seen',
  `${b.loot.length} of ${b.lootOf} ${b.roomsOf ? 'treasures' : 'golden apples'}`, ...(b.roomsOf ? [`${b.rooms.length} of ${b.roomsOf} secret rooms`] : []),
].join(' &nbsp;·&nbsp; ');
const inside = (name: string): string => name[0].toLowerCase() + name.slice(1);

export const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function describe(a: Action, h: Heist): string {
  switch (a.kind) {
    case 'takedown': return key('F', 'Take down');
    case 'pull': return key('F', 'Pull them into the leaves');
    case 'drag': return key('F', 'Drag the body');
    case 'let go': return key('F', h.map.isBush(Math.floor(a.guard.x / 2), Math.floor(a.guard.z / 2)) && !a.guard.floor ? 'Leave the body in the leaves' : 'Let go of the body');
    case 'crown': return key('F', 'Take the crown');
    case 'key': return key('F', 'Take the key');
    case 'prize': return key('F', 'Empty the chest');
    case 'exit': return key('F', 'Leave with the crown');
    case 'snuff': return key('F', 'Snuff the torch');
    case 'light': return h.player.torch ? key('F', 'Light the brazier') : 'A cold brazier. It wants a flame';
    case 'secret': return key('F', 'Push the loose stone');
    case 'find': return key('F', `Take ${a.find.name}`);
    case 'arrow': return key('F', 'Pick up the arrow');
    case 'crack': return key('F', `Break the wall (loud) ${h.map.crackHits}/3`);
    case 'enter': return a.frame.id ? key('F', `Climb into ${inside(a.frame.name)}`) : a.frame.name;
    case 'curtain': return h.light.torches[a.frame.curtain!.torch].lit ? 'A curtain. This close to the torch, you cannot tell what is behind it' : key('F', 'Draw the curtain. There is light behind it');
    case 'crown stand': return a.frame.best ? `The crown of ${inside(a.frame.name)}, stolen ${a.frame.best.times === 1 ? 'once' : `${a.frame.best.times} times`}<small>${tally(a.frame.best)}</small>` : `An empty stand, for the crown of ${inside(a.frame.name)}`;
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

  /** Something worth knowing, said once ever, the first time it matters. */
  private readonly told = new Set<string>();
  private hintLeft = 0;
  private hint(id: string, text: string): void {
    if (this.told.has(id)) return;
    this.told.add(id);
    // Private windows may refuse to remember. Then it is said again next time.
    try { if (localStorage.getItem(`hint-${id}`)) return; localStorage.setItem(`hint-${id}`, '1'); } catch { /* fine */ }
    this.set('hint', text);
    this.hintLeft = 9;
  }

  /** What there is to know about the dead, one thing at a time. */
  private dreading(h: Heist): void {
    const p = h.player;
    if (h.king?.awake && p.y < STOREY) this.hint('king', 'He knows where you are, and light will not stop him. Creep, and you are quicker than he is. Do not stand still.');
    const say = (id: string, text: string) => { if (this.hintLeft <= 0) this.hint(id, text); };
    const near = h.dead.filter((d) => Math.abs(d.y - p.y) < 2 && Math.hypot(d.x - p.x, d.z - p.z) < 9);
    if (h.level.test ? h.time > 1.5 : near.length) say('dead', 'The dead walk here. They are blind, but they hear you. Creep, and listen for them.');
    if (near.some((d) => d.state === 'hunt' || d.state === 'grope')) say('dead-still', 'One of them heard that. Stand quite still until it goes away.');
    else if (h.level.test ? h.time > 14 : near.length && this.told.has('dead')) say('dead-light', `The dead will not come into the light${ui.touch ? '' : ' (<b>T</b>your torch)'}, but guards will see it. Run, and your torch all but blows out.`);
    if (near.length && p.hang) say('dead-rope', 'They hear the rope, and they are tall. Under a roof they can reach you. Up through a hole they cannot.');
    if (h.map.isWater(p.x, p.z, p.y)) say('water', 'Black water. Walk, and it splashes. Creep, and it puts out your torch.');
    if (h.map.at(Math.floor(p.x / 2), Math.floor(p.z / 2), h.floor()) !== '#' && !p.torch && !p.crown && h.light.torches.some((t) => t.brazier && !t.lit && t.y === p.y && Math.hypot(t.x - p.x, t.z - p.z) < 3)) say('brazier', 'A cold brazier. Light it with your torch, or a fire arrow, and it is a safe place on the way back.');
    if (p.crown) say('dead-crown', 'The crown is cold: no torch burns beside it. A brazier still will, if you lit one.');
  }

  /** In a dream the lamp fills while someone looks your way, and the line grows as they come to notice you. */
  private dreaming(h: Heist): void {
    const looked = h.dreamers.some((d) => d.watching), near = Math.max(...h.dreamers.map((d) => d.awake));
    this.set('stance', looked ? 'watched' : 'unwatched');
    this.gem.style.opacity = looked ? '1' : '0.08';
    this.ear.style.width = `${near * 100}%`;
    if (h.time > 1) this.hint('noon', 'There is no dark here to hide in. While a dreamer looks your way, stand still, and they see nothing. Move when they turn.');
  }

  update(h: Heist, hook: Climb | null, dt: number): void {
    if (this.hintLeft > 0 && (this.hintLeft -= dt) <= 0) this.set('hint', '');
    if (h.phase === 'playing' && h.inLeaves()) this.hint('leaves', `Keep still in the leaves and you cannot be seen. When a guard comes close, ${ui.touch ? 'tap the hand' : 'press F'} to pull them in.`);
    if (h.phase === 'playing' && h.dead.length) this.dreading(h);
    const p = h.player, hall = !!h.level.frames;
    if (hall && this.hintLeft) { this.hintLeft = 0; this.set('hint', ''); }
    $('hud').classList.toggle('calm', hall);
    const a = h.phase === 'playing' ? h.action() : null;
    this.set('prompt', a ? describe(a, h) : p.climb ? key('Space', ui.touch ? '' : 'Let go') : p.hang ? ui.touch ? 'Push up or down to climb' : key('W', '') + key('S', 'Up and down &nbsp; ') + key('Space', 'Let go') + (hook ? ' &nbsp; ' + key('Right click', 'Throw again') : '')
      : hook ? key('Right click', { down: 'Let yourself down, quietly', ledge: 'Climb up there', cling: 'Hang from there' }[hook.kind]) : '');
    const out = h.level.exits.length > 1 ? 'Leave by any gate, or the way you came in' : 'Get back to where you came in';
    $('prompt').classList.toggle('low', a?.kind === 'crown stand');
    $('hud').classList.toggle('dream', !!h.level.dreamers);
    this.set('goal', h.level.dreamers ? (p.crown ? 'Back to the frame, before he wakes' : 'Take the crown he wore as a boy') : hall ? 'The king is asleep, and these are his dreams' : !p.crown ? (h.king ? 'Take the crown of the First King' : 'Steal the crown') : h.king ? (h.king.awake ? `He is awake. ${p.y < STOREY ? 'Get out of here' : out}` : 'Get out of here') : h.raised ? `They know. ${out}` : `Someone will have heard that. ${out}`);
    const bag = ARROWS.map((k, i) => k === 'sleep' && !h.level.finds.some((f) => f.arrow === 'sleep' && f.taken) ? '' : `<span class="${k === p.arrow ? 'on' : ''}${p.quiver[k] ? '' : ' none'}">${i + 1} ${k[0].toUpperCase()}${k.slice(1)} ×${p.quiver[k]}</span>`);
    if (!bag.at(-1)) bag.pop();
    if (p.boots) bag.push('Soft boots');
    if (p.key) bag.push('Vault key');
    if (p.crown) bag.push('The crown');
    this.set('bag', bag.join('<br>'));
    $('cross').className = p.drawn >= 1 ? 'drawn' : hook && !p.climb ? hook.kind === 'cling' ? 'hook cling' : 'hook' : '';
    if (hall) return;
    if (h.level.dreamers) { this.dreaming(h); return; }
    const bell = h.tolling() > 0;
    if (bell && h.phase === 'playing') this.hint('bell', 'The great bell is ringing. While it does, no guard can hear you. They can still see.');
    this.set('stance', bell ? 'unheard' : p.hang ? 'hanging' : h.inLeaves() ? 'in leaves' : p.dragging ? 'dragging' : p.crouched ? 'creeping' : 'standing');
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
    const { map, level } = h, floor = map.stairs ? map.drawnOn(h.player.x, h.player.z, map.ground(h.player.x, h.player.z, h.player.y)) : 0, s = map.stairs ? 18 : 10, g = el.getContext('2d')!;
    el.width = map.width * s;
    el.height = map.height * s;
    g.fillStyle = '#0d1214';
    g.fillRect(0, 0, el.width, el.height);
    for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
      const c = map.at(x, y, floor);
      g.fillStyle = c === '#' || c === 's' || c === 'c' ? '#6f8088' : c === 'P' ? '#4d5b62' : c === '+' || c === 'D' ? '#d8c49a' : c === 'T' || c === '"' ? '#24312f' : c === '_' ? '#0d1214' : c === 'w' ? '#16303a' : map.ramp(x, y, floor) ? '#93a2a6' : c === ':' ? '#1e272b' : '#141b1e';
      g.fillRect(x * s, y * s, s, s);
    }
    g.textAlign = 'center';
    g.font = '500 17px Spectral, serif';
    const label = (text: string, x: number, y: number, ink = '#dfe6e4') => {
      g.lineWidth = 4; g.strokeStyle = '#0a0e10'; g.fillStyle = ink;
      const half = g.measureText(text).width / 2 + 8, at = Math.min(Math.max(x * s, half), el.width - half);
      g.strokeText(text, at, y * s); g.fillText(text, at, y * s);
    };
    if (level.id === 'estate') for (const b of BUILDINGS) if (b.name) label(b.name, (b.x0 + b.x1 + 1) / 2, (b.y0 + b.y1) / 2 + (b.name === 'The keep' ? 3 : 1));
    if (map.stairs) label(level.storeys![floor], map.width / 2, 1.2, '#ecd9ae');
    if (floor === (map.crown.floor ?? 0)) label('Crown', map.crown.x + 0.5, map.crown.y + 0.9, '#e8563f');
    level.exits.forEach((e, i) => { if ((e.floor ?? 0) === floor && !(i === 2 && level.id === 'estate')) label(i ? 'Way out' : 'You came in here', e.x + 0.5, e.y + 0.8, '#a9c2cc'); });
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
function heists(hall = false): string {
  return `<div class="heists">${hall ? '<button data-level="gallery"><strong>The King\'s Gallery</strong>Back to the paintings.</button>' : ''}${LEVELS.map((l) => `<button data-level="${l.id}"><strong>${l.name}</strong>${l.brief}</button>`).join('')}</div>`;
}

/** The sound slider, for the title and the pause card. */
const volume = () => `<div class="volume"><label>Volume <input type="range" min="0" max="100" value="${sound.silent ? 0 : Math.round(sound.volume * 100)}" aria-label="Volume"></label><a href="https://github.com/snowu/let-sleeping-kings-lie/blob/main/docs/credits.md" target="_blank" rel="noopener">Sound credits</a></div>`;

const TOUCH = '<p class="how">Left thumb: move, and push far to run. Right thumb: look. Hold the bow to draw, slide to aim, let go to shoot.</p>';

const KEYS = `<dl class="keys">${[
  ['W A S D', 'Move'], ['Shift', 'Run (loud)'], ['C', 'Creep, or stand up'], ['Q E', 'Lean'], ['Space', 'Roll. While you hang: let go'],
  ['F', 'Use, snuff, take down from behind, drag a body'], ['Click', 'Hold to draw the bow. Right click while you hold eases it'], ['1 – 4', 'Water, moss, noise, fire'],
  ['Right click', 'Grappling hook: up, over, or hang (or <b>G</b>)'], ['T', 'Your torch'], ['Tab', 'Hold to see your map'], ['R', 'Start again'], ['M', 'Sound on or off'],
].map(([k, t]) => `<div><dt>${k}</dt><dd>${t}</dd></div>`).join('')}</dl>`;

const how = () => (ui.touch ? TOUCH : KEYS);

export const title = () => `<div>
  <h1>Let Sleeping <br>Kings Lie</h1>
  <p>Find the crown, take it, and get out.<br>Where it looks dark to you, it is dark to the guards.</p>
  <p class="go">${ui.touch ? 'Tap to walk into the gallery' : 'Click to walk into the gallery'}</p>
  <p>Or go straight to a heist:</p>
  ${heists()}
  ${volume()}<p class="install"></p>
  <p class="more"><a href="https://snowu.github.io/">More from snowu</a></p>
</div>${how()}`;

/** The way into the test room, for whoever has the link. */
export const testing = () => `<div>
  <h1>Test Room</h1>
  <p>A guard walks the lit passage on your left. In the dark hall walk two of the dead.<br>Take the crown at the far end, and bring it back here.</p>
  <p>The dead are blind, but they hear you. They will not step into light. Guards come to it.</p>
  <p class="go">${ui.touch ? 'Tap to begin' : 'Click to begin'}</p>
  ${volume()}
</div>${how()}`;

export const paused = (hall: boolean) => `<div><h1>Paused</h1><p class="go">${ui.touch ? 'Tap' : 'Click'} to go on</p><p>${hall ? 'Or go straight to a heist:' : 'Or leave this one:'}</p>${heists(!hall)}${volume()}<p class="install"></p></div>${how()}`;
export const caught = (dream = false, dead = false) => `<div><h1>${dream ? 'The dream broke' : dead ? 'Cold hands' : 'Caught'}</h1><p>${ui.touch ? 'Tap to try' : '<b>R</b>Try'} again</p></div>`;

/** `old` is your best before this run, if you had one. */
export function result(h: Heist, old?: Best): string {
  const now = run(h), best = (now: number, was: number, say: (n: number) => string = String) => (!old || now === was ? '' : now < was ? ' <em>your best yet</em>' : ` <small>best ${say(was)}</small>`);
  const seen = h.timesSeen, down = h.takedowns;
  return `<div>
    <h1>${h.level.dreamers ? 'He dreams on' : !seen && !down ? 'Not a soul woke' : 'The crown is yours'}</h1>
    <dl>
      <dt>Time</dt><dd>${clock(h.time)}${best(now.time, old?.time ?? 0, clock)}</dd>
      <dt>Times seen</dt><dd>${seen}${best(now.seen, old?.seen ?? 0)}</dd>
      ${h.level.dreamers ? `<dt>Golden apples</dt><dd>${now.loot.length} of ${now.lootOf}</dd>` : `<dt>Takedowns</dt><dd>${down}</dd>
      <dt>Arrows shot</dt><dd>${h.loosed}</dd>
      <dt>Treasures</dt><dd>${now.loot.length} of ${now.lootOf}</dd>
      <dt>Secret rooms</dt><dd>${h.map.secrets.filter((s) => s.open).length} of ${h.map.secrets.length}</dd>`}
    </dl>
    <p class="go">${ui.touch ? `Tap to go ${h.level.test ? 'again' : 'back to the gallery'}` : h.level.test ? 'Click to go again' : 'Click to go back to the gallery. <b>R</b>to go again'}</p>
  </div>`;
}
