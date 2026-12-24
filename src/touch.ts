import type { Heist } from './sim/heist';
import { ARROWS } from './sim/arrows';

export type Tap = 'use' | 'hook' | 'roll' | 'crouch' | 'torch' | 'arrow' | 'map' | 'pause' | 'ease';

const icon = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const BUTTONS: [Tap | 'bow' | 'leanL' | 'leanR', string, string][] = [
  ['pause', 'Pause', icon('M8 5v14M16 5v14')],
  ['map', 'Map', icon('M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2zM9 4v14M15 6v14')],
  ['torch', 'Torch', icon('M10 21l1-9h2l1 9M12 12c-4-2-3-5 0-10 3 5 4 8 0 10')],
  ['leanL', 'Lean left', icon('M15 5l-7 7 7 7')],
  ['leanR', 'Lean right', icon('M9 5l7 7-7 7')],
  ['arrow', 'Change arrow', ''],
  ['ease', 'Put the bow down', icon('M6 6l12 12M18 6L6 18')],
  ['bow', 'Bow: hold, aim, let go', icon('M7 3c9 3 9 15 0 18M7 3v18M3 12h17M16 8l4 4-4 4')],
  ['hook', 'Hook', icon('M12 22v-9M12 13C6 13 5 8 6 4M12 13c6 0 7-5 6-9M12 13V3M4 6l2-2 2 2M16 6l2-2 2 2')],
  ['roll', 'Roll', icon('M19 12a7 7 0 1 1-3-5.7M20 3l-3.5 3.5 4 1.5')],
  ['crouch', 'Creep', icon('M12 4v11M7 11l5 5 5-5M5 20h14')],
  ['use', 'Use', icon('M8 12V6a1.5 1.5 0 0 1 3 0v5M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V6a1.5 1.5 0 0 1 3 0v8c0 4-2 7-5 7-4 0-5-3-8-8 1-2 3-1 4 1')],
];

/** How far the thumb travels to full speed, in pixels, and how far past that to run. */
const REACH = 46, RUN = 74;

/** Two thumbs: the left moves, wherever it lands; the right looks, and presses what it needs. */
export class Touch {
  right = 0; ahead = 0; run = false; lean = 0; draw = false;
  private readonly root = document.createElement('div');
  private readonly stick = document.createElement('div');
  private readonly made = new Map<string, HTMLElement>();
  private thumb: { id: number; x: number; y: number } | null = null;
  private looks = new Map<number, { x: number; y: number }>();
  private last = '';

  constructor(look: (dx: number, dy: number) => void, tap: (what: Tap) => void) {
    this.root.id = 'touch';
    this.root.hidden = true;
    this.stick.className = 'stick';
    this.stick.innerHTML = '<i></i>';
    this.stick.hidden = true;
    this.root.append(this.stick);
    // Any finger that is not on a button either moves you or turns your head.
    this.root.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (e.target !== this.root) return;
      if (e.clientX < innerWidth * 0.42 && !this.thumb) {
        this.thumb = { id: e.pointerId, x: e.clientX, y: e.clientY };
        this.stick.hidden = false;
        this.stick.style.left = `${e.clientX}px`;
        this.stick.style.top = `${e.clientY}px`;
        this.push(0, 0);
      } else this.looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.root.setPointerCapture(e.pointerId);
    });
    this.root.addEventListener('pointermove', (e) => {
      if (this.thumb?.id === e.pointerId) { this.push(e.clientX - this.thumb.x, e.clientY - this.thumb.y); return; }
      const was = this.looks.get(e.pointerId);
      if (!was) return;
      look(e.clientX - was.x, e.clientY - was.y);
      this.looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    const up = (e: PointerEvent) => {
      if (this.thumb?.id === e.pointerId) this.letGo();
      this.looks.delete(e.pointerId);
    };
    this.root.addEventListener('pointerup', up);
    this.root.addEventListener('pointercancel', up);
    for (const [what, name, art] of BUTTONS) {
      const b = document.createElement('button');
      b.className = `t-${what}`;
      b.setAttribute('aria-label', name);
      b.innerHTML = art;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        b.classList.add('down');
        b.setPointerCapture(e.pointerId);
        // A finger on the bow still aims.
        if (what === 'bow') { this.draw = true; this.looks.set(e.pointerId, { x: e.clientX, y: e.clientY }); }
        else if (what === 'leanL') this.lean = -1;
        else if (what === 'leanR') this.lean = 1;
        else if (what !== 'pause') tap(what);
      });
      const off = (e: PointerEvent) => {
        b.classList.remove('down');
        if (what === 'leanL' || what === 'leanR') this.lean = 0;
        if (what !== 'bow') return;
        // Only a finger lifted on purpose shoots.
        if (e.type === 'pointercancel') tap('ease');
        this.draw = false;
      };
      // On the way up, or the same tap would land on the card that appears.
      if (what === 'pause') b.addEventListener('click', () => tap('pause'));
      b.addEventListener('pointerup', off);
      b.addEventListener('pointercancel', off);
      this.made.set(what, b);
      this.root.append(b);
    }
    document.body.append(this.root);
  }

  private push(dx: number, dy: number): void {
    const d = Math.hypot(dx, dy), k = d < 7 ? 0 : Math.min(1, d / REACH) / d;
    this.right = dx * k;
    this.ahead = -dy * k;
    // Once running, you may ease back a little without stopping.
    this.run = d > (this.run ? REACH + 6 : RUN);
    const show = Math.min(1, RUN / (d || 1));
    (this.stick.firstElementChild as HTMLElement).style.transform = `translate(${dx * show}px, ${dy * show}px)`;
    this.stick.classList.toggle('run', this.run);
  }

  private letGo(): void {
    this.thumb = null;
    this.stick.hidden = true;
    this.right = this.ahead = 0;
    this.run = false;
  }

  /** Forget every finger: the game has stopped. */
  drop(): void { this.letGo(); this.looks.clear(); this.lean = 0; this.draw = false; for (const b of this.made.values()) b.classList.remove('down'); }
  show(on: boolean): void { this.root.hidden = !on; if (!on) this.drop(); }

  /** Lights the buttons that would do something now. */
  update(h: Heist, hook: boolean, crouch: boolean): void {
    const p = h.player, up = !!(p.climb || p.hang), a = h.action(), on: Record<string, boolean> = { use: !!a && a.kind !== 'crown stand' && (a.kind !== 'enter' || !!a.frame.id), hook, crouch: crouch || p.crouched, torch: p.torch, bow: p.quiver[p.arrow] > 0 };
    const state = JSON.stringify([on, up, p.drawn > 0, p.arrow, p.quiver[p.arrow], h.phase]);
    if (state === this.last) return;
    this.last = state;
    for (const [what, lit] of Object.entries(on)) this.made.get(what)!.classList.toggle('on', lit);
    this.made.get('ease')!.hidden = !(p.drawn > 0);
    this.made.get('roll')!.classList.toggle('on', up);
    this.made.get('arrow')!.textContent = `${ARROWS.find((k) => k === p.arrow)} ${p.quiver[p.arrow]}`;
    this.root.classList.toggle('over', h.phase !== 'playing');
  }
}
