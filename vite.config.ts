import { readFileSync } from 'node:fs';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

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
