import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

describe('auth fixture isolation', () => {
  it('keeps capture routes and adapters out of the production source graph', async () => {
    const adapterPath = new URL('../../../src/modules/identity/infrastructure/email-sender.ts', import.meta.url);
    const fixtureRoutePath = new URL('../../../src/app/s2-test-fixtures/mail/route.ts', import.meta.url);
    const adapter = await readFile(adapterPath, 'utf8');

    expect(adapter).toContain('email_sender_not_configured');
    expect(adapter).not.toContain('capture');
    await expect(readFile(fixtureRoutePath, 'utf8')).rejects.toThrow();
  });

  it('clears both authentication and application rate-limit buckets between fixture tests', async () => {
    const fixtureRoutes = await readFile(
      new URL('../../../scripts/s2-auth-fixture-files.mjs', import.meta.url),
      'utf8',
    );

    expect(fixtureRoutes).toContain('await pool.query(\'delete from "rateLimit"\')');
    expect(fixtureRoutes).toContain("await pool.query('delete from identity_application_rate_limit_buckets')");
  });
});
