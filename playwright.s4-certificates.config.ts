import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: ['s4-certificates.spec.ts', 's4-policy-pages.spec.ts'],
  timeout: 150_000,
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
    command: `${process.execPath} scripts/run-s4-certificate-fixture-app.mjs`,
    url: 'http://127.0.0.1:3215/ready',
    reuseExistingServer: false,
    timeout: 360_000,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 15_000 },
    stdout: 'pipe',
    stderr: 'pipe',
  },
});
