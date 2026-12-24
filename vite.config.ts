import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/** Writes sw.js, which keeps every file of this build in the browser so the app opens offline. */
function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const loose = readdirSync('public', { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`.replace(/^public\//, ''));
      // The page is stored as "./" alone. Some hosts redirect index.html, and a redirected copy cannot be opened offline.
      const built = Object.keys(bundle).filter((f) => f !== 'index.html' && !f.endsWith('.map'));
      const files = [...built, ...loose].sort();
      const hash = createHash('sha256');
      for (const f of files) hash.update(f);
      for (const f of loose) hash.update(readFileSync(`public/${f}`));
      const page = bundle['index.html'];
      if (page?.type === 'asset') hash.update(page.source);
      const source = readFileSync('scripts/sw.js', 'utf8').replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('[/* files */]', JSON.stringify(['./', ...files]));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

// Relative paths, so dist/ works from any folder on any static host.
export default defineConfig({ base: './', plugins: [offline()] });
