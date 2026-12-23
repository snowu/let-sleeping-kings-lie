import './style.css';
import { audio } from './audio/sfx';
import { voice } from './audio/play';
import { CAUGHT, Hud, PAUSED, TITLE, card, result } from './hud';
import { Art } from './render/art';
import { Renderer } from './render/renderer';
import { CONFIG } from './sim/config';
import { Heist } from './sim/heist';
import { clamp, wrap } from './sim/math';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const SENSITIVITY = 0.0022;

async function main(): Promise<void> {
  const hud = new Hud();
  const view = new Renderer(canvas, await Art.load());
  const held = new Set<string>();
  const tapped = { use: false, torch: false, toss: false };
  let heist: Heist, yaw = 0, pitch = 0, crouch = false, playing = false, begun = false, left = 0, endedAt = 0;

  /** A fresh attempt, with no loading and no questions. */
  const restart = () => {
    heist = new Heist();
    yaw = heist.player.yaw;
    pitch = 0;
    crouch = false;
    left = 0;
    tapped.use = tapped.torch = tapped.toss = false;
    view.show(heist);
    hud.hush();
    if (playing) card('');
  };

  const begin = () => {
    audio.unlock();
    if (!begun) audio.startAmbient(48, 0.1);
    begun = playing = true;
    hud.show(true);
    if (heist.phase === 'playing') card('');
  };
  const pause = () => {
    held.clear();
    if (!playing) return;
    playing = false;
    if (heist.phase === 'playing') card(PAUSED);
  };

  document.addEventListener('mousedown', (e) => {
    if (document.pointerLockElement !== canvas) {
      // Refused if you come back within a second of pressing Esc; the next click works.
      Promise.resolve(canvas.requestPointerLock() as unknown).catch(() => {});
      if (heist.phase !== 'playing') restart();
    } else if (e.button === 0) tapped.toss = true;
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
    if (e.code === 'KeyT') tapped.torch = true;
    if (e.code === 'KeyC') crouch = !crouch;
    if (e.code === 'KeyR') restart();
    if (e.code === 'KeyM') audio.toggleMute();
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));

  const axis = (minus: string[], plus: string[]) => +plus.some((k) => held.has(k)) - +minus.some((k) => held.has(k));
  const step = () => {
    heist.step({
      right: axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']),
      ahead: axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']),
      lean: axis(['KeyQ'], ['KeyE']),
      run: held.has('ShiftLeft') || held.has('ShiftRight'),
      yaw, pitch, crouch, ...tapped,
    });
    tapped.use = tapped.torch = tapped.toss = false;
    voice(heist, hud);
    if (heist.phase === 'playing') return;
    endedAt = performance.now();
    card(heist.phase === 'won' ? result(heist) : CAUGHT, heist.phase === 'won' ? 'light' : 'light bad');
  };

  restart();
  card(TITLE);
  if (import.meta.env.DEV) Object.assign(window, { game: { get heist() { return heist; }, view, look: (y: number, p = 0) => { yaw = y; pitch = p; } } });

  let last = performance.now();
  const frame = (now: number) => {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (playing && heist.phase === 'playing') {
      left += dt;
      while (left >= CONFIG.step && heist.phase === 'playing') { step(); left -= CONFIG.step; }
    } else if (playing && heist.phase === 'caught' && now - endedAt > 2500) restart();
    hud.update(heist);
    view.draw(heist.phase === 'playing' ? left / CONFIG.step : 1, dt, yaw, pitch, now / 1000);
  };
  requestAnimationFrame(frame);
}

main().catch((error) => {
  console.error(error);
  card('<div><h1>It would not start</h1><p>The game needs WebGL and its art files. The browser console says what went wrong.</p></div>', 'bad');
});
