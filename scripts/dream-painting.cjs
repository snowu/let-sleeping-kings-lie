/**
 * Takes the picture of Noon that hangs in the gallery, from the dream itself.
 * Run `npm run dev` in one terminal, then:  node scripts/dream-painting.cjs [url]
 * It writes noon.png. scripts/dream-painting.py works it over in oils and saves it to public/art/paintings.
 */
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 900, height: 1200 } });
  await page.goto(process.argv[2] ?? 'http://localhost:5173/');
  await page.waitForFunction(() => window.game);
  await page.addStyleTag({ content: '#hud, #card, #touch, #install-banner { display: none !important; }' });
  await page.evaluate(() => {
    window.game.start('noon');
    const { heist: h, look } = window.game, p = h.player;
    const put = (i, x, z, yaw) => { const d = h.dreamers[i]; d.step = () => {}; Object.assign(d, { x, z, px: x, pz: z, yaw, pyaw: yaw, bow: 0, pbow: 0 }); };
    h.dreamers.forEach((_, i) => put(i, -50, -50, 0));
    // One has seen you. The others have not.
    put(0, 15.1, 24.2, 3.02); put(2, 20.3, 19.6, -0.5); put(5, 12.6, 18.4, 1.0); put(6, 19.2, 13.6, 0.2);
    Object.assign(p, { x: 17.2, px: 17.2, z: 31, pz: 31 });
    p.eye = p.peye = 1.75;
    look(0, 0.12);
  });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'noon.png' });
  await browser.close();
})();
