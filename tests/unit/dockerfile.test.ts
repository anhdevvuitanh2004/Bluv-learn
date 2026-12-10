import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { validateDockerfile } from '../../scripts/check-dockerfile.mjs';

describe('Docker runtime user static check', () => {
  it('accepts a final runner stage that switches to a non-root user', async () => {
    const source = await readFile('Dockerfile', 'utf8');
    expect(validateDockerfile(source)).toEqual([]);
  });

  it('prepares a shared readable Corepack cache for the non-root migration user', async () => {
    const source = await readFile('Dockerfile', 'utf8');
    expect(source).toMatch(/^ENV COREPACK_HOME=\/opt\/corepack$/m);
    expect(source).toMatch(/corepack prepare pnpm@12\.28\.0 --activate \\\s*&& chmod -R a\+rX \/opt\/corepack/);
    expect(source).toContain('&& chown -R node:node /opt/corepack');
  });

  it('rejects a migration runtime stage that runs as root or leaves the user implicit', () => {
    const rootMigration = [
      'FROM node:24.24.0 AS dependencies',
      'FROM dependencies AS migration',
      'USER root',
      'FROM dependencies AS runner',
      'USER node',
    ].join('\n');
    const implicitMigration = [
      'FROM node:24.24.0 AS dependencies',
      'FROM dependencies AS migration',
      'FROM dependencies AS runner',
      'USER node',
    ].join('\n');

    expect(validateDockerfile(rootMigration).join('\n')).toMatch(/migration runtime stage.*non-root/i);
    expect(validateDockerfile(implicitMigration).join('\n')).toMatch(/migration runtime stage.*explicit USER/i);
  });

  it('rejects a final runtime stage that runs as root or leaves the user implicit', () => {
    const rootRunner = [
      'FROM node:24.24.0 AS dependencies',
      'FROM dependencies AS migration',
      'USER node',
      'FROM dependencies AS runner',
      'USER root',
      'CMD ["node", "server.js"]',
    ].join('\n');
    const implicitRunner = [
      'FROM node:24.24.0 AS dependencies',
      'FROM dependencies AS migration',
      'USER node',
      'FROM dependencies AS runner',
      'CMD ["node", "server.js"]',
    ].join('\n');

    expect(validateDockerfile(rootRunner).join('\n')).toMatch(/non-root runtime user/i);
    expect(validateDockerfile(implicitRunner).join('\n')).toMatch(/explicit USER/i);
  });
});
