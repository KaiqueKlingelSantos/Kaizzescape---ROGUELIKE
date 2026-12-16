import { defineConfig } from 'vitest/config';

/** `npm run world:baseline`: the world measurement (tests/world-baseline.measure.ts), kept out of `npm test`. */
export default defineConfig({
  test: { include: ['tests/world-baseline.measure.ts'], environment: 'node' },
});
