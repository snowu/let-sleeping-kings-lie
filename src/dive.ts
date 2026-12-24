import { paintingUrl } from './render/art';

/**
 * The picture itself, laid over the whole view while you pass through it. Going in,
 * the colour runs out of it and you are left in the dark. Coming out, it simply fades.
 * It moves slowly and only once: nothing flashes.
 */
const el = document.createElement('div');
el.id = 'dive';
document.body.append(el);

const run = (id: string, frames: Keyframe[], ms: number, easing = 'ease-in-out'): Promise<unknown> => {
  el.style.backgroundImage = `url(${paintingUrl(id)})`;
  for (const a of el.getAnimations()) a.cancel();
  return el.animate(frames, { duration: ms, easing, fill: 'forwards' }).finished.catch(() => {});
};
const FULL = 'saturate(1) brightness(1)', NIGHT = 'saturate(0.1) brightness(0.16)';
export const veil = (id: string) => run(id, [{ opacity: 0, filter: FULL }, { opacity: 1, filter: FULL }], 450);
/** `day`: the dream keeps its light. */
export const drain = (id: string, day = false) => run(id, day ? [{ opacity: 1, filter: FULL }, { opacity: 0, filter: FULL }] : [{ opacity: 1, filter: FULL }, { opacity: 1, filter: NIGHT, offset: 0.62 }, { opacity: 0, filter: NIGHT }], 1900);
export const surface = (id: string, day = false) => run(id, day ? [{ opacity: 1, filter: FULL }, { opacity: 0, filter: FULL }] : [{ opacity: 1, filter: NIGHT }, { opacity: 1, filter: FULL, offset: 0.5 }, { opacity: 0, filter: FULL }], 1300);
export const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;
