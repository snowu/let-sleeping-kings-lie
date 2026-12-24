import '@fontsource/grenze-gotisch/latin-400.css';
import '@fontsource/spectral/latin-400.css';
import '@fontsource/spectral/latin-500.css';
import './style.css';
import { ambience, voice } from './audio/play';
import { sound } from './audio/sound';
import { Hud, card as show, caught, paused, result, title } from './hud';
import { install, listen, offerInstall } from './install';
import { Art } from './render/art';
import { Renderer } from './render/renderer';
import { ARROWS, ArrowKind } from './sim/arrows';
import { CONFIG } from './sim/config';
import { Heist } from './sim/heist';
import { LEVELS } from './sim/levels';
import { clamp, wrap } from './sim/math';
import { Touch } from './touch';
import { ui } from './ui';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const SENSITIVITY = 0.0022;
/** Turning by finger, per pixel of a screen 400 pixels high. */
const FINGER = 0.0062;
const card = (html: string, kind?: string) => { show(html, kind); offerInstall(); };
/** Behind the title: the lane by the keep, and someone standing in it. */
const TITLE_VIEW = { x: 43, z: 66, px: 43, pz: 66 };

async function main(): Promise<void> {
  sound.fetch();
  listen();
  const hud = new Hud();
  const view = new Renderer(canvas, await Art.load());
  const held = new Set<string>();
  const tapped = { use: false, torch: false, ease: false, hook: false, drop: false, roll: false };
  let level = LEVELS[0];
  let begun = false, mapped = false, ran = false;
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
    view.show(heist);
    hud.hush();
    if (playing) card('');
  };

  const choose = (id: string) => {
    begun = true;
    level = LEVELS.find((l) => l.id === id)!;
    restart();
  };

  const turn = (dx: number, dy: number) => { yaw = wrap(yaw - dx); pitch = clamp(pitch - dy, -1.4, 1.4); };
  const map = (on: boolean) => { mapped = on; hud.plan(on ? heist : null); };
  const fingers = new Touch(
    (dx, dy) => { const k = (FINGER * 400) / Math.max(320, Math.min(innerWidth, innerHeight)); turn(dx * k, dy * k); },
    (what) => {
      if (what === 'pause') pause();
      else if (what === 'map') map(!mapped);
      else if (what === 'crouch') crouch = !crouch;
      else if (what === 'roll') tapped.drop = tapped.roll = true;
      else if (what === 'arrow') { const all = known(); arrow = all[(all.indexOf(arrow ?? heist.player.arrow) + 1) % all.length]; }
      else tapped[what] = true;
    },
  );

  /** What a press on a card means: a heist, another go, or going on. */
  const press = (target: EventTarget | null) => {
    const chosen = (target as HTMLElement | null)?.closest?.<HTMLElement>('[data-level]')?.dataset.level;
    if (chosen) choose(chosen);
    else if (!begun) choose(LEVELS[0].id);
    else if (heist.phase !== 'playing') restart();
  };

  const begin = () => {
    sound.unlock();
    playing = true;
    hud.show(true);
    fingers.show(ui.touch);
    if (heist.phase === 'playing') card('');
  };
  const pause = () => {
    held.clear();
    map(false);
    fingers.show(false);
    // Pausing must never shoot.
    draw = false;
    tapped.ease = true;
    if (!playing) return;
    playing = false;
    card(paused());
  };

  document.addEventListener('pointerdown', (e) => {
    const touch = e.pointerType === 'touch';
    if (ui.touch === touch) return;
    ui.touch = touch;
    if (playing) fingers.show(touch);
  }, true);
  document.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('[data-install]')) { install(); return; }
    if (!ui.touch || (e.target as HTMLElement).closest('#touch button')) return;
    if (playing && (heist.phase === 'playing' || performance.now() - endedAt < 700)) return;
    // Full screen and sideways, where the phone allows it.
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })
        .then(() => (screen.orientation as unknown as { lock?(o: string): Promise<void> }).lock?.('landscape')).catch(() => {});
    }
    press(e.target);
    begin();
  });
  document.addEventListener('mousedown', (e) => {
    // A tap also makes a mouse event. It has been dealt with as a tap.
    if (ui.touch || (e.target as HTMLElement).closest('[data-install]')) return;
    if (document.pointerLockElement !== canvas) {
      // Refused if you come back within a second of pressing Esc; the next click works.
      Promise.resolve(canvas.requestPointerLock() as unknown).catch(() => {});
      press(e.target);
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
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('mousemove', (e) => {
    if (!playing || document.pointerLockElement !== canvas) return;
    // Browsers now and then report one wild jump while the pointer is locked.
    if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
    turn(e.movementX * SENSITIVITY, e.movementY * SENSITIVITY);
  });
  window.addEventListener('keydown', (e) => {
    if (!playing || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    if (e.repeat) return;
    held.add(e.code);
    // Running means getting up.
    if (e.code.startsWith('Shift')) crouch = false;
    if (e.code === 'KeyF') tapped.use = true;
    if (e.code === 'KeyG') tapped.hook = true;
    if (e.code === 'Space') tapped.drop = tapped.roll = true;
    if (e.code === 'Tab') map(true);
    if (e.code === 'KeyT') tapped.torch = true;
    if (/^Digit[1-5]$/.test(e.code)) arrow = known()[+e.code[5] - 1] ?? arrow;
    if (e.code === 'KeyC') crouch = !crouch;
    if (e.code === 'KeyR') restart();
    if (e.code === 'KeyM') sound.toggleMute();
  });
  window.addEventListener('keyup', (e) => {
    held.delete(e.code);
    if (e.code === 'Tab') map(false);
  });

  const axis = (minus: string[], plus: string[]) => +plus.some((k) => held.has(k)) - +minus.some((k) => held.has(k));
  const step = () => {
    if (fingers.run && !ran) crouch = false;
    ran = fingers.run;
    heist.step({
      right: axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) || fingers.right,
      ahead: axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) || fingers.ahead,
      lean: axis(['KeyQ'], ['KeyE']) || fingers.lean,
      run: held.has('ShiftLeft') || held.has('ShiftRight') || fingers.run,
      yaw, pitch, crouch, draw: draw || fingers.draw, arrow, ...tapped,
    });
    tapped.use = tapped.torch = tapped.hook = tapped.drop = tapped.roll = tapped.ease = false;
    arrow = null;
    voice(heist, hud);
    if (heist.phase === 'playing') return;
    endedAt = performance.now();
    card(heist.phase === 'won' ? result(heist) : caught(), heist.phase === 'won' ? 'light' : 'light bad');
  };

  level = LEVELS.find((l) => l.id === 'estate')!;
  restart();
  Object.assign(heist!.player, TITLE_VIEW);
  Object.assign(heist!.guards.find((g) => g.name === 'lane')!, { x: 41.7, px: 41.7, z: 59, pz: 59, yaw: 2.9, pyaw: 2.9 });
  yaw = 0.32;
  pitch = 0.13;
  card(title(), 'title');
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
    if (playing) ambience(heist, dt);
    const hook = heist.phase === 'playing' ? heist.hookAim(yaw, pitch) : null;
    hud.update(heist, hook, playing ? dt : 0);
    if (playing && ui.touch) fingers.update(heist, !!hook, crouch);
    if (playing) view.pace(dt);
    view.draw(heist.phase === 'playing' ? left / CONFIG.step : 1, dt, yaw, pitch, now / 1000);
  };
  requestAnimationFrame(frame);
}

main().catch((error) => {
  console.error(error);
  card('<div><h1>It would not start</h1><p>The game needs WebGL and its art files. The browser console says what went wrong.</p></div>', 'bad');
});
