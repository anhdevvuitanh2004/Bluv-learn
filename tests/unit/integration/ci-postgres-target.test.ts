import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

describe('CI PostgreSQL integration target', () => {
  it('runs the pinned PostgreSQL service on loopback for the local-target guard', async () => {
    const workflow = await readFile(new URL('../../../.github/workflows/ci.yml', import.meta.url), 'utf8');
    const integrationJob = workflow.split(/^  integration:\s*$/m)[1]?.split(/^  docker-image:/m)[0];

    expect(integrationJob).toBeDefined();
    expect(integrationJob).toMatch(/docker run --detach \\\n\s+--name bluv-ci-postgres \\\n\s+--network host/s);
    expect(integrationJob).toContain('-c listen_addresses=127.0.0.1 -c port=55432');
    expect(integrationJob).toContain(
      'postgres:18.7@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328',
    );
    expect(integrationJob).toMatch(
      /DATABASE_URL:\s*postgresql:\/\/postgres:postgres@127\.0\.0\.1:55432\/bluv_learn_test/,
    );
  });
});
