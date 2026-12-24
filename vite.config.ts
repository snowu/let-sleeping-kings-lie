import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** Lists every built file in the service worker, so that the installed game plays without a connection. */
const offline = (): Plugin => ({
  name: 'offline',
  apply: 'build',
  closeBundle() {
    const files: string[] = [], hash = createHash('sha256');
    const walk = (dir: string) => readdirSync(dir, { withFileTypes: true }).forEach((f) => (f.isDirectory() ? walk(join(dir, f.name)) : files.push(relative('dist', join(dir, f.name)).replaceAll('\\', '/'))));
    walk('dist');
    const kept = files.filter((f) => f !== 'sw.js').sort();
    for (const f of kept) hash.update(f).update(readFileSync(join('dist', f)));
    const sw = readFileSync('src/sw.js', 'utf8');
    writeFileSync('dist/sw.js', sw.replace("'BUILD'", `'${hash.digest('hex').slice(0, 12)}'`).replace("['FILES']", JSON.stringify(['./', ...kept.filter((f) => f !== 'index.html')])));
  },
});

export default defineConfig({ base: './', build: { chunkSizeWarningLimit: 800 }, plugins: [offline()] });
