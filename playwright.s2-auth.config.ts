import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: 's2-auth.spec.ts',
  timeout: 60_000,
  fullyParallel: false,
  retries: 0,
  reporter: [['list']],
  expect: { timeout: 30_000 },
  use: {
    baseURL: 'http://127.0.0.1:3210',
    browserName: 'chromium',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: `${process.execPath} scripts/run-s2-auth-fixture-app.mjs`,
    url: 'http://127.0.0.1:3215/ready',
    reuseExistingServer: false,
    timeout: 120_000,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 15_000 },
    stdout: 'pipe',
    stderr: 'pipe',
  },
});
