import '@fontsource/grenze-gotisch/latin-400.css';
import '@fontsource/spectral/latin-400.css';
import '@fontsource/spectral/latin-500.css';
import './style.css';
import { audio } from './audio/sfx';
import { voice } from './audio/play';
import { CAUGHT, Hud, PAUSED, TITLE, card, result } from './hud';
import { Art } from './render/art';
import { Renderer } from './render/renderer';
import type { Style } from './render/style';
import { ARROWS, ArrowKind } from './sim/arrows';
import { CONFIG } from './sim/config';
import { Heist } from './sim/heist';
import { LEVELS } from './sim/levels';
import { clamp, wrap } from './sim/math';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const SENSITIVITY = 0.0022;
/** Behind the title: the lane by the keep, and someone standing in it. */
const TITLE_VIEW = { x: 43, z: 66, px: 43, pz: 66 };

async function main(): Promise<void> {
  const hud = new Hud();
  const view = new Renderer(canvas, await Art.load());
  const held = new Set<string>();
  const tapped = { use: false, torch: false, ease: false, hook: false, drop: false, roll: false };
  let level = LEVELS[0];
  /** `B` still shows the old look, until the owner lets it go. */
  let style: Style = 'mist', begun = false;
  let draw = false, arrow: ArrowKind | null = null;
  let heist: Heist, yaw = 0, pitch = 0, crouch = false, playing = false, left = 0, endedAt = 0;

  /** The arrows you know of. Sleep must be found first. */
  const known = () => ARROWS.filter((k) => k !== 'sleep' || heist.level.finds.some((f) => f.arrow === 'sleep' && f.taken));

  /** A fresh attempt, with no loading and no questions. */
  const restart = () => {
    heist = new Heist(level.make());
    yaw = heist.player.yaw;
    pitch = 0;
    crouch = false;
    left = 0;
    tapped.use = tapped.torch = tapped.hook = tapped.drop = tapped.roll = tapped.ease = draw = false;
    arrow = null;
    view.show(heist, style);
    hud.hush();
    if (playing) card('');
  };

  const choose = (id: string) => {
    begun = true;
    level = LEVELS.find((l) => l.id === id)!;
    restart();
  };

  const begin = () => {
    audio.unlock();
    audio.startAmbient(48, heist.map.sky ? 0.7 : 0.1);
    playing = true;
    hud.show(true);
    if (heist.phase === 'playing') card('');
  };
  const pause = () => {
    held.clear();
    hud.plan(null);
    // Pausing must never shoot.
    draw = false;
    tapped.ease = true;
    if (!playing) return;
    playing = false;
    card(PAUSED);
  };

  document.addEventListener('mousedown', (e) => {
    if (document.pointerLockElement !== canvas) {
      // Refused if you come back within a second of pressing Esc; the next click works.
      Promise.resolve(canvas.requestPointerLock() as unknown).catch(() => {});
      const chosen = (e.target as HTMLElement).closest<HTMLElement>('[data-level]')?.dataset.level;
      if (chosen) choose(chosen);
      else if (!begun) choose(LEVELS[0].id);
      else if (heist.phase !== 'playing') restart();
    } else if (e.button === 0) draw = true;
    else if (e.button === 2) tapped.ease = true;
  });
  document.addEventListener('mouseup', (e) => { if (e.button === 0) draw = false; });
  document.addEventListener('wheel', (e) => {
    if (!playing || !e.deltaY) return;
    const all = known(), i = all.indexOf(arrow ?? heist.player.arrow);
    arrow = all[(i + Math.sign(e.deltaY) + all.length) % all.length];
  });
  document.addEventListener('pointerlockchange', () => (document.pointerLockElement === canvas ? begin() : pause()));
  window.addEventListener('blur', pause);
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('mousemove', (e) => {
    if (!playing || document.pointerLockElement !== canvas) return;
    // Browsers now and then report one wild jump while the pointer is locked.
    if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
    yaw = wrap(yaw - e.movementX * SENSITIVITY);
    pitch = clamp(pitch - e.movementY * SENSITIVITY, -1.4, 1.4);
  });
  window.addEventListener('keydown', (e) => {
    if (!playing || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    if (e.repeat) return;
    held.add(e.code);
    if (e.code === 'KeyF') tapped.use = true;
    if (e.code === 'KeyG') tapped.hook = true;
    if (e.code === 'Space') tapped.drop = tapped.roll = true;
    if (e.code === 'Tab') hud.plan(heist);
    if (e.code === 'KeyT') tapped.torch = true;
    if (/^Digit[1-5]$/.test(e.code)) arrow = known()[+e.code[5] - 1] ?? arrow;
    if (e.code === 'KeyC') crouch = !crouch;
    if (e.code === 'KeyR') restart();
    if (e.code === 'KeyB') view.show(heist, style = style === 'mist' ? 'old' : 'mist');
    if (e.code === 'KeyM') audio.toggleMute();
  });
  window.addEventListener('keyup', (e) => {
    held.delete(e.code);
    if (e.code === 'Tab') hud.plan(null);
  });

  const axis = (minus: string[], plus: string[]) => +plus.some((k) => held.has(k)) - +minus.some((k) => held.has(k));
  const step = () => {
    heist.step({
      right: axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']),
      ahead: axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']),
      lean: axis(['KeyQ'], ['KeyE']),
      run: held.has('ShiftLeft') || held.has('ShiftRight'),
      yaw, pitch, crouch, draw, arrow, ...tapped,
    });
    tapped.use = tapped.torch = tapped.hook = tapped.drop = tapped.roll = tapped.ease = false;
    arrow = null;
    voice(heist, hud);
    if (heist.phase === 'playing') return;
    endedAt = performance.now();
    card(heist.phase === 'won' ? result(heist) : CAUGHT, heist.phase === 'won' ? 'light' : 'light bad');
  };

  level = LEVELS.find((l) => l.id === 'estate')!;
  restart();
  Object.assign(heist!.player, TITLE_VIEW);
  Object.assign(heist!.guards.find((g) => g.name === 'lane')!, { x: 41.7, px: 41.7, z: 59, pz: 59, yaw: 2.9, pyaw: 2.9 });
  yaw = 0.32;
  pitch = 0.13;
  card(TITLE, 'title');
  if (import.meta.env.DEV) Object.assign(window, { game: { get heist() { return heist; }, start: choose, view, look: (y: number, p = 0) => { yaw = y; pitch = p; } } });

  let last = performance.now();
  const frame = (now: number) => {
    requestAnimationFrame(frame);
    // The first frame can be stamped before the clock was read: time must never run backwards.
    const dt = Math.min(0.1, Math.max(0, now - last) / 1000);
    last = now;
    if (playing && heist.phase === 'playing') {
      left += dt;
      while (left >= CONFIG.step && heist.phase === 'playing') { step(); left -= CONFIG.step; }
    } else if (playing && heist.phase === 'caught' && now - endedAt > 2500) restart();
    hud.update(heist, heist.phase === 'playing' ? heist.hookAim(yaw, pitch) : null);
    view.draw(heist.phase === 'playing' ? left / CONFIG.step : 1, dt, yaw, pitch, now / 1000);
  };
  requestAnimationFrame(frame);
}

main().catch((error) => {
  console.error(error);
  card('<div><h1>It would not start</h1><p>The game needs WebGL and its art files. The browser console says what went wrong.</p></div>', 'bad');
});
