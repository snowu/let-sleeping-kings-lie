/**
 * Does the screen tell the truth? Draws the light value itself, reads the pixels
 * back, and compares each spot of floor with the value the guards use there.
 *
 * Run `npm run dev` in one terminal, then:  node scripts/check-light.cjs [url]
 * Needs Playwright, which is not one of the project's own dependencies.
 */
const { chromium } = require('playwright');

const SPOTS = [ // tile x, tile y, degrees, extras
  ['dark corner of the hall', 6.4, 5.5, -60, {}],
  ['hall from the door', 6.4, 3.5, -90, {}],
  ['hall with a torch out', 6.4, 3.5, -90, { off: [0] }],
  ['hall by your own torch', 6.4, 3.5, -90, { torch: true }],
  ['hall with a fire arrow', 6.4, 3.5, -90, { off: [0], fire: [9.5, 3.5] }],
  ['drawing a fire arrow', 6.4, 3.5, -90, { nocked: true }],
  ['corridor', 9.6, 7.5, -90, {}],
  ['guardroom', 17.4, 7.4, -45, {}],
  ['vault', 17.3, 2.8, -70, {}],
  ['bridge over the hall', 8, 3.5, -90, { up: true }],
  ['loft, by your own torch', 18.2, 2, 0, { up: true, torch: true }],
  ['start room, door open', 1.5, 2.5, -90, { open: [5, 2] }],
  ['estate: court by moonlight', 24, 42.4, -60, { level: 'estate' }],
  ['estate: under the trees', 27, 14.5, 0, { level: 'estate' }],
  ['estate: by the gate', 36, 42, 180, { level: 'estate' }],
  ['estate: chapel, by lantern', 11, 10, -90, { level: 'estate' }],
  ['estate: chapel nave', 11, 10, -90, { level: 'estate' }],
  ['estate: chapel, outside', 21, 18, 40, { level: 'estate' }],
  ['estate: ruined hall', 35, 39.4, -80, { level: 'estate' }],
  ['estate: barracks roof', 14, 27, 45, { level: 'estate', up: true }],
  ['tower: churchyard', 14.5, 24, -60, { level: 'tower' }],
  ['tower: undercroft', 11, 13.5, -90, { level: 'tower' }],
  ['tower: nave', 11, 16, -60, { level: 'tower', up: 1 }],
  ['tower: gallery', 10, 17, -30, { level: 'tower', up: 2 }],
  ["tower: ringers' loft", 14, 16.5, -60, { level: 'tower', up: 3 }],
  ['tower: clock', 13.5, 17, 20, { level: 'tower', up: 4 }],
  ['tower: belfry', 11, 18, -30, { level: 'tower', up: 6 }],
  ['tower: leads', 9.5, 20, -80, { level: 'tower', up: 8 }],
  ['gallery: between two paintings', 4.5, 13, 0, { level: 'gallery' }],
  ['gallery: by the king', 4.5, 6, 0, { level: 'gallery' }],
  ['test room: the dark hall', 6, 6.4, -90, { level: 'test-dead' }],
  ['test room: by your torch', 10.5, 6.4, -90, { level: 'test-dead', torch: true }],
  ['crypt: churchyard', 5, 23.5, -40, { level: 'crypt', up: 2 }],
  ['crypt: gallery of kings', 9.5, 14.5, -60, { level: 'crypt', up: 1 }],
  ['crypt: bone house, your torch', 28.5, 18.5, -60, { level: 'crypt', up: 1, torch: true }],
  ['crypt: tomb', 26.5, 12.5, -90, { level: 'crypt' }],
  ['crypt: tomb, your torch', 26.5, 12.5, -90, { level: 'crypt', torch: true }],
  ['crypt: by the black water', 11, 9.5, -60, { level: 'crypt' }],
  ['noon: under a tree', 4.5, 22, 0, { level: 'noon' }],
  ['noon: in the round', 8.5, 9.5, 0, { level: 'noon' }],
  ['estate: keep roof', 34, 26, 0, { level: 'estate', up: 2 }],
];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1120, height: 630 } });
  await page.goto(process.argv[2] ?? 'http://localhost:5173/');
  await page.waitForFunction(() => window.game);
  let worst = 0, at = '';
  for (const [name, x, y, degrees, extra] of SPOTS) {
    const level = extra.level ?? 'vault-01';
    if (level !== at) await page.evaluate((id) => window.game.start(id), at = level);
    const r = await page.evaluate(([x, y, degrees, extra]) => {
      const { heist: h, view } = window.game, p = h.player, yaw = (degrees * Math.PI) / 180;
      Object.assign(p, { x: x * 2, px: x * 2, y: 3 * extra.up || 0, py: 3 * extra.up || 0, z: y * 2, pz: y * 2, yaw, torch: !!extra.torch, flare: 1, crown: true, arrow: 'fire', drawn: extra.nocked ? 1 : 0 });
      h.light.fire.lit = false;
      if (extra.fire) h.light.burn(extra.fire[0] * 2, extra.fire[1] * 2);
      [...h.guards, ...h.dead, ...(h.king ? [h.king] : [])].forEach((g) => { g.x = g.px = g.z = g.pz = 1; });
      h.light.torches.forEach((t, i) => { t.lit = !(extra.off ?? []).includes(i); });
      if (extra.open) { const d = h.map.doorAt(...extra.open); d.t = 1; h.light.changed(d); }
      view.shared.uShowLight.value = 1;
      // Blades of grass stand between you and the ground, as props do. The ground is what counts.
      view.scene.traverse((o) => { if (o.name === 'tufts') o.visible = false; });
      view.draw(1, 0, yaw, -0.35, 0);
      const floor = +extra.up || 0, blocked = (a, b, c, d) => h.map.blocked(a, b, c, d, true, floor);
      const leaves = view.brush.map((b) => b.mesh.position), diffs = [];
      for (let fx = 0.1; fx < h.map.width * 2; fx += 0.23) for (let fz = 0.1; fz < h.map.height * 2; fz += 0.23) {
        const d = Math.hypot(fx - p.x, fz - p.z);
        // Only clear floor, near enough that a pixel is smaller than a cell of the grid.
        if (d > 9 || h.map.ramp(Math.floor(fx / 2), Math.floor(fz / 2), floor) || blocked(p.x, p.z, fx, fz) || h.map.solidAt(fx, fz, floor)) continue;
        // Water lies lower than the floor does.
        if ([0.3, 0, -0.3].some((o) => h.map.isWater(fx + o, fz, floor * 3) || h.map.isWater(fx, fz + o, floor * 3))) continue;
        if (floor && [0.3, -0.3].some((o) => h.map.isOpen(Math.floor((fx + o) / 2), Math.floor(fz / 2), floor - 1) || h.map.isOpen(Math.floor(fx / 2), Math.floor((fz + o) / 2), floor - 1))) continue;
        if ([0.3, -0.3].some((o) => h.map.solidAt(fx + o, fz, floor) || h.map.solidAt(fx, fz + o, floor) || blocked(p.x, p.z, fx + o, fz + o))) continue;
        // Props, and the flames of a fire, stand between you and some of the floor behind them.
        const hidden = [...h.map.props.filter((q) => (q.y ?? 0) === floor * 3), ...(floor ? h.level.finds : [...h.map.trees, ...leaves]), ...(extra.fire ? [h.light.fire] : [])].some((q) => {
          const k = Math.max(0, Math.min(1, ((q.x - p.x) * (fx - p.x) + (q.z - p.z) * (fz - p.z)) / (d * d)));
          return Math.hypot(p.x + (fx - p.x) * k - q.x, p.z + (fz - p.z) * k - q.z) < (leaves.includes(q) ? 1.4 : Math.max(0.7, (q.half ?? 0) * 1.6));
        });
        if (hidden || h.light.sources.some((t) => t.y === floor * 3 && Math.hypot(t.x - fx, t.z - fz) < 0.6)) continue;
        const drawn = view.drawnLight(fx, fz, floor * 3);
        if (drawn !== null) diffs.push(Math.abs(drawn - h.lightAt(fx, fz, floor)));
      }
      view.shared.uShowLight.value = 0;
      if (extra.open) { const d = h.map.doorAt(...extra.open); d.t = 0; h.light.changed(d); }
      diffs.sort((a, b) => a - b);
      return { n: diffs.length, mean: diffs.reduce((a, b) => a + b, 0) / diffs.length, max: diffs.at(-1), here: h.lightAt(p.x, p.z, floor) };
    }, [x, y, degrees, extra]);
    worst = Math.max(worst, r.max);
    console.log(`${name.padEnd(26)} ${String(r.n).padStart(4)} spots   mean off by ${r.mean.toFixed(3)}   worst ${r.max.toFixed(3)}   you stand in ${r.here.toFixed(2)}`);
  }
  await browser.close();
  if (!(worst < 0.1)) { console.error('The screen lies.'); process.exit(1); }
  console.log('The screen tells the truth.');
})();
