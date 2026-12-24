import { ui } from './ui';

/** The browser's offer to install, kept until you ask for it. */
interface Offer extends Event { prompt(): Promise<unknown> }
let offer: Offer | null = null;

const installed = () => matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || !!(navigator as { standalone?: boolean }).standalone;
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** Fills the line on the title and pause cards, if there is anything to say. */
export function offerInstall(): void {
  const at = document.querySelector('#card .install');
  if (!at) return;
  // A page in full screen on purpose looks installed too; then there is nothing to lose by keeping quiet.
  at.innerHTML = installed() ? '' : offer ? '<button data-install>Install the game</button> It then opens full screen, and plays without a connection.'
    : apple && ui.touch ? 'To install: tap Share, then Add to Home Screen.' : '';
}

export async function install(): Promise<void> {
  const o = offer;
  offer = null;
  await o?.prompt();
  offerInstall();
}

export function listen(): void {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e as Offer; offerInstall(); });
  window.addEventListener('appinstalled', () => { offer = null; offerInstall(); });
  if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => { /* It still plays, with a connection. */ });
}
