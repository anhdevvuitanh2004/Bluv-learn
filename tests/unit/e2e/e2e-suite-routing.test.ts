import { describe, expect, it } from 'vitest';
import playwrightConfig from '../../../playwright.config';
import s4PlaywrightConfig from '../../../playwright.s4-certificates.config';

function webServerCommand(webServer: typeof playwrightConfig.webServer): string | undefined {
  const server = Array.isArray(webServer) ? webServer[0] : webServer;
  return server?.command;
}

describe('Playwright suite routing', () => {
  it('runs S4 against its dedicated isolated fixture app', async () => {
    expect(playwrightConfig.testIgnore).toContain('tests/e2e/s4-certificates.spec.ts');
    expect(playwrightConfig.testIgnore).toContain('tests/e2e/s4-policy-pages.spec.ts');
    expect(webServerCommand(playwrightConfig.webServer)).toBe('node scripts/run-e2e-fixture-app.mjs');
    expect(s4PlaywrightConfig.testMatch).toContain('s4-certificates.spec.ts');
    expect(s4PlaywrightConfig.testMatch).toContain('s4-policy-pages.spec.ts');
    expect(webServerCommand(s4PlaywrightConfig.webServer)).toContain('scripts/run-s4-certificate-fixture-app.mjs');
  });
});
