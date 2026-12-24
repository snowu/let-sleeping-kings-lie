import { expect, test } from 'vitest';
import manifest from '../public/manifest.webmanifest?raw';

test('the installed game is its own app, not one of the others at the same address', () => {
  const page = 'https://snowu.github.io/let-sleeping-kings-lie/', m = JSON.parse(manifest);
  // An id counts from the origin of the page, not from its folder.
  expect(new URL(m.id, new URL(page).origin).href).toBe(page);
  expect(new URL(m.start_url, page).href).toBe(page);
});
