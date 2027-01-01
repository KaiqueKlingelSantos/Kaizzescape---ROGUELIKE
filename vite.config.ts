import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import { withPagePolicy } from './src/platform/pagePolicy.ts';

/** Nobody can agree to hand data to a person who is not named: a playtest build without an organizer would record nothing. */
function requireOrganizer(): void {
  const env = loadEnv('playtest', process.cwd());
  const missing = ['VITE_PLAYTEST_NAME', 'VITE_PLAYTEST_CONTACT'].filter((k) => !env[k]?.trim());
  if (missing.length) throw new Error(`Playtest build: write ${missing.join(' and ')} in .env.playtest.local (docs/playtest/PROTOCOLO.md §2).`);
}

export default defineConfig(({ mode }) => {
  if (mode === 'playtest') requireOrganizer();
  return {
    base: './',
    // The built page carries its own content policy (docs/specs/PROGRESS_COPY_AND_PAGE_SAFETY.md); the development server needs more.
    plugins: [{
      name: 'page-policy', apply: 'build' as const,
      transformIndexHtml: { order: 'post' as const, handler: (html: string) => withPagePolicy(html, (text) => createHash('sha256').update(text).digest('base64')) },
    }],
    // One version for the menu, the packages and the build information.
    define: { __APP_VERSION__: JSON.stringify((JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version) },
    build: {
      target: 'es2022', chunkSizeWarningLimit: 1500, sourcemap: false,
      // The organizer's dashboard goes out with the playtest build only.
      ...(mode === 'playtest' ? { rolldownOptions: { input: ['index.html', 'playtest.html'] } } : {}),
    },
    test: { include: ['tests/**/*.test.ts'], environment: 'node' },
  };
});
