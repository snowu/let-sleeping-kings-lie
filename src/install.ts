import { ui } from './ui';

/**
 * Installing the game as an app, the way Hubward, Spritewright and Hex Lab do it:
 * - The browser's offer is kept here, and used once.
 * - A small banner makes it, over a menu and never over a heist. "Not now", there or in the
 *   browser's own window, quiets the banner for 30 days. The button on the menus stays.
 * - Nothing is offered inside the installed game.
 */
interface Offer extends Event { prompt(): Promise<unknown>; userChoice?: Promise<{ outcome: string }> }
let offer: Offer | null = null, waiting = false, banner: HTMLElement;

const KEY = `kings:installDismiss:${new URL('.', document.baseURI).pathname}`, WAIT = 1200;
const installed = () => matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || !!(navigator as { standalone?: boolean }).standalone;
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const menu = () => !!document.querySelector('#card.on .install');
const stored = (): number => { try { return Number(localStorage.getItem(KEY)); } catch { return 0; } };
const store = (at: number | null) => { try { if (at) localStorage.setItem(KEY, String(at)); else localStorage.removeItem(KEY); } catch { /* A private window. */ } };
/** Whether you said "Not now" in the last 30 days. A date in the future does not count. */
const quiet = (at = stored(), now = Date.now()) => at > 0 && at <= now && now - at < 30 * 24 * 3600 * 1000;

/** Fills the line on the title and pause cards, and shows or hides the banner over them. */
export function offerInstall(): void {
  const at = document.querySelector('#card .install'), may = !!offer && menu() && !installed();
  if (!may) banner.hidden = true;
  else if (banner.hidden && !quiet() && !waiting) {
    waiting = true;
    setTimeout(() => { waiting = false; banner.hidden = !offer || !menu() || installed() || quiet(); line(); }, WAIT);
  }
  if (at) line();
}
function line(): void {
  const at = document.querySelector('#card .install');
  // The banner says it already.
  if (at) at.innerHTML = installed() || !banner.hidden ? '' : offer ? '<button data-install>Install the game</button> It then opens full screen, and plays without a connection.'
    : apple && ui.touch ? 'To install: tap Share, then Add to Home Screen.' : '';
}

export async function install(): Promise<void> {
  const o = offer;
  offer = null;
  offerInstall();
  try {
    const choice = await o?.prompt() as { outcome?: string } | undefined, { outcome } = (await o?.userChoice) ?? choice ?? {};
    store(outcome === 'dismissed' ? Date.now() : null);
  } catch { store(null); }
}

export function listen(): void {
  banner = document.getElementById('install-banner')!;
  banner.querySelector('[data-dismiss]')!.addEventListener('click', () => { store(Date.now()); banner.hidden = true; line(); });
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e as Offer; offerInstall(); });
  window.addEventListener('appinstalled', () => { store(null); offer = null; offerInstall(); });
  if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => { /* It still plays, with a connection. */ });
}
