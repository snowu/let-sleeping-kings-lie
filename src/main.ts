import '@fontsource/grenze-gotisch/latin-400.css';
import '@fontsource/spectral/latin-400.css';
import '@fontsource/spectral/latin-500.css';
import './style.css';
import { ambience, murmurs, voice } from './audio/play';
import { sound } from './audio/sound';
import { curtainOpen, keep, openCurtain, records } from './records';
import { calm, drain, surface, veil } from './dive';
import { Hud, card as show, caught, paused, result, testing, title } from './hud';
import { install, listen, offerInstall } from './install';
import { Art } from './render/art';
import { Renderer } from './render/renderer';
import { ARROWS, ArrowKind } from './sim/arrows';
import { CONFIG } from './sim/config';
import { Frame, PICTURE, before, gallery } from './sim/gallery';
import { Heist } from './sim/heist';
import type { Level } from './sim/vault-01';
import { LEVELS } from './sim/levels';
import { TEST_DEAD } from './sim/test-dead';
import { NOON } from './sim/noon';
import { clamp, lerp, wrap, yawTo } from './sim/math';
import { Touch } from './touch';
import { ui } from './ui';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const SENSITIVITY = 0.0022;
/** Turning by finger, per pixel of a screen 400 pixels high. */
const FINGER = 0.0062;
const card = (html: string, kind?: string) => { show(html, kind); offerInstall(); };
/** Behind the title: the hall, and a whole picture clear of the words. */
const TITLE_VIEW = { x: 6, z: 28.4, px: 6, pz: 28.4 };
const GALLERY = { id: 'gallery', make: () => gallery(records(), curtainOpen()) };

async function main(): Promise<void> {
  sound.recall();
  sound.fetch();
  listen();
  const hud = new Hud();
  const view = new Renderer(canvas, await Art.load());
  const held = new Set<string>();
  const tapped = { use: false, torch: false, ease: false, hook: false, drop: false, roll: false };
  let level: { id: string; make: () => Level } = GALLERY;
  /** On your way into a picture: from where, and for how long so far. */
  let dive: { frame: Frame; x: number; z: number; eye: number; yaw: number; pitch: number; time: number; veiled: boolean } | null = null;
  /** The heist whose crown you have stolen for the first time, and not yet set down. */
  let brought = '';
  let titled = true, mapped = false, ran = false;
  let draw = false, arrow: ArrowKind | null = null;
  let heist: Heist, yaw = 0, pitch = 0, crouch = false, playing = false, left = 0, endedAt = 0;

  /** The arrows you know of. Sleep must be found first. */
  const known = () => ARROWS.filter((k) => k !== 'sleep' || heist.level.finds.some((f) => f.arrow === 'sleep' && f.taken));

  /** A fresh attempt, with no loading and no questions. */
  const restart = (fresh?: string) => {
    heist = new Heist(level.make());
    yaw = heist.player.yaw;
    pitch = 0;
    crouch = false;
    left = 0;
    tapped.use = tapped.torch = tapped.hook = tapped.drop = tapped.roll = tapped.ease = draw = false;
    arrow = null;
    view.show(heist, fresh);
    hud.hush();
    if (playing) card('');
  };

  const choose = (id: string) => {
    if (id === GALLERY.id) { home(); return; }
    dive = null;
    level = [...LEVELS, NOON, TEST_DEAD].find((l) => l.id === id)!;
    restart();
  };

  /** Back into the gallery, out of the picture you went into. */
  const home = () => {
    if (heist.level.test) { restart(); return; }
    const from = level.id, fresh = brought === from ? from : undefined;
    brought = '';
    dive = null;
    level = GALLERY;
    restart(fresh);
    const frame = heist.level.frames!.find((f) => f.id === from);
    if (!frame) return;
    const at = before(frame);
    Object.assign(heist.player, { ...at, px: at.x, pz: at.z });
    yaw = yawTo(-frame.nx, -frame.nz);
    void surface(from, from === NOON.id);
  };

  const enter = (frame: Frame) => {
    const p = heist.player;
    dive = { frame, x: p.x, z: p.z, eye: p.eye, yaw, pitch, time: 0, veiled: false };
  };
  /** You are drawn up to the picture until it is all you see. Then it is another place. */
  const sink = (dt: number) => {
    const d = dive!, { frame, veiled } = d, p = heist.player, long = calm() ? 0.45 : 1.3, id = frame.id!;
    d.time += dt;
    if (!calm()) {
      const u = Math.min(1, d.time / long), k = u * u * (3 - 2 * u), out = view.fills(PICTURE.wide) + 0.13, to = yawTo(-frame.nx, -frame.nz);
      p.x = p.px = lerp(d.x, frame.x + frame.nx * out, k);
      p.z = p.pz = lerp(d.z, frame.z + frame.nz * out, k);
      p.eye = p.peye = lerp(d.eye, PICTURE.middle, k);
      yaw = d.yaw + wrap(to - d.yaw) * k;
      pitch = lerp(d.pitch, 0, k);
    }
    if (!veiled && d.time > long - 0.45) { d.veiled = true; void veil(id); }
    if (d.time < long + 0.1) return;
    choose(id);
    void drain(id, id === NOON.id);
  };

  const turn = (dx: number, dy: number) => { if (dive) return; yaw = wrap(yaw - dx); pitch = clamp(pitch - dy, -1.4, 1.4); };
  const map = (on: boolean) => { mapped = on && !heist.level.frames; hud.plan(mapped ? heist : null); };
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
    else if (titled) restart();
    else if (heist.phase === 'won') home();
    else if (heist.phase === 'caught') restart();
    titled = false;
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
    card(paused(!!heist.level.frames));
  };

  document.addEventListener('pointerdown', (e) => {
    const touch = e.pointerType === 'touch';
    if (ui.touch === touch) return;
    ui.touch = touch;
    if (playing) fingers.show(touch);
  }, true);
  document.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('[data-install]')) { install(); return; }
    if ((e.target as HTMLElement).closest('.volume, .more a')) return;
    if (!ui.touch || (e.target as HTMLElement).closest('#touch button, #install-banner')) return;
    if (playing && (heist.phase === 'playing' || performance.now() - endedAt < 700)) return;
    // Full screen and sideways, where the phone allows it.
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })
        .then(() => (screen.orientation as unknown as { lock?(o: string): Promise<void> }).lock?.('landscape')).catch(() => {});
    }
    press(e.target);
    begin();
  });
  // The slider: hear it as you move it, and once more when you let go.
  document.addEventListener('input', (e) => { const t = e.target as HTMLInputElement; if (t.closest('.volume')) sound.setVolume(Number(t.value) / 100); });
  document.addEventListener('change', (e) => { if ((e.target as HTMLElement).closest('.volume')) { sound.unlock(); void sound.ready.then(() => sound.play('stone', { gain: 0.5 })); } });
  document.addEventListener('mousedown', (e) => {
    // A tap also makes a mouse event. It has been dealt with as a tap.
    if (ui.touch || (e.target as HTMLElement).closest('[data-install], #install-banner, .volume, .more a')) return;
    if (document.pointerLockElement !== canvas) {
      // Refused if you come back within a second of pressing Esc; the next click works.
      Promise.resolve(canvas.requestPointerLock() as unknown).catch(() => {});
      press(e.target);
    } else if (heist.phase === 'won') { if (performance.now() - endedAt > 700) { home(); card(''); } }
    else if (e.button === 0) draw = true;
    // With the bow drawn, the right button eases it. Otherwise it throws the hook.
    else if (e.button === 2) tapped[draw ? 'ease' : 'hook'] = true;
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
    if (e.code === 'KeyR' && !heist.level.frames) restart();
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
    for (const e of heist.events) if (e.type === 'enter') enter(e.frame); else if (e.type === 'curtain') openCurtain();
    if (heist.phase === 'playing') return;
    endedAt = performance.now();
    const won = heist.phase === 'won', old = won && !heist.level.test ? keep(heist) : undefined;
    if (won && !old && !heist.level.test) brought = heist.level.id;
    card(won ? result(heist, old) : caught(!!heist.level.dreamers, heist.events.some((e) => e.type === 'taken')), heist.phase === 'won' ? 'light' : 'light bad');
  };

  // Not in any menu: a room for trying something out, for whoever has the link.
  if (new URLSearchParams(location.search).has('dead')) {
    level = TEST_DEAD;
    restart();
    card(testing(), 'title');
  } else {
    restart();
    Object.assign(heist!.player, TITLE_VIEW);
    yaw = -0.62;
    pitch = 0.1;
    card(title(), 'title');
  }
  if (import.meta.env.DEV) Object.assign(window, { game: { get heist() { return heist; }, start: choose, home, view, look: (y: number, p = 0) => { yaw = y; pitch = p; } } });

  let last = performance.now();
  const frame = (now: number) => {
    requestAnimationFrame(frame);
    // The first frame can be stamped before the clock was read: time must never run backwards.
    const dt = Math.min(0.1, Math.max(0, now - last) / 1000);
    last = now;
    if (dive) sink(dt);
    else if (playing && heist.phase === 'playing') {
      left += dt;
      while (left >= CONFIG.step && heist.phase === 'playing' && !dive) { step(); left -= CONFIG.step; }
    } else if (playing && heist.phase === 'caught' && now - endedAt > 2500) restart();
    if (playing) { ambience(heist, dt, yaw, pitch); murmurs(heist, hud, dt); }
    sound.settle(dt);
    const hook = heist.phase === 'playing' && !dive ? heist.hookAim(yaw, pitch) : null;
    hud.update(heist, hook, playing ? dt : 0);
    if (playing && ui.touch) fingers.update(heist, !!hook, crouch);
    view.draw(heist.phase === 'playing' ? left / CONFIG.step : 1, dt, yaw, pitch, now / 1000);
  };
  requestAnimationFrame(frame);
}

main().catch((error) => {
  console.error(error);
  card('<div><h1>It would not start</h1><p>The game needs WebGL and its art files. The browser console says what went wrong.</p></div>', 'bad');
});
