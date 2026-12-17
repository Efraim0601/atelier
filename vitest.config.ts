process.env.TZ = 'Africa/Douala'; // heure locale des ateliers (rappels à 8 h)
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts', 'apps/web/src/**/*.test.ts', 'tools/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['packages/core/src/**/*.ts', 'packages/messages/src/**/*.ts'],
      exclude: ['packages/core/src/types.ts', 'packages/core/src/index.ts'],
      thresholds: { lines: 100, functions: 100, statements: 100, branches: 100 },
    },
  },
});
