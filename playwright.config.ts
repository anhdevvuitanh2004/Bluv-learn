import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  testIgnore: [
    'tests/e2e/s2-auth.spec.ts',
    'tests/e2e/s3-quiz.spec.ts',
    'tests/e2e/s4-certificates.spec.ts',
    'tests/e2e/s4-policy-pages.spec.ts',
  ],
  fullyParallel: false,
  retries: 0,
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    ['json', { outputFile: 'test-results/e2e-results.json' }],
  ],
  use: {
    baseURL: 'http://127.0.0.1:3100',
    browserName: 'chromium',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node scripts/run-e2e-fixture-app.mjs',
    url: 'http://127.0.0.1:3102/ready',
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
});
