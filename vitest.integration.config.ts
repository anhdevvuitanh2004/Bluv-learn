import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: {
    // Next replaces this compile-time marker in its server/client builds; Node integration tests run only server code.
    alias: { 'server-only': fileURLToPath(new URL('./tests/integration/server-only.ts', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['tests/integration/**/*.test.ts'],
    fileParallelism: false,
    testTimeout: 15_000,
    hookTimeout: 15_000,
  },
});
