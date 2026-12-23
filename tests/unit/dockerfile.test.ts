import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import {
  validateDockerBuildCommand,
  validateDockerfile,
  validateDockerignore,
} from '../../scripts/check-dockerfile.mjs';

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

  it('copies every schema loaded by Drizzle into the migration runtime stage', async () => {
    const source = await readFile('Dockerfile', 'utf8');
    const schemaPaths = [
      'src/modules/content/infrastructure/schema.ts',
      'src/modules/identity/infrastructure/schema.ts',
      'src/modules/learning/infrastructure/schema.ts',
      'src/modules/quiz/infrastructure/schema.ts',
      'src/modules/certificates/infrastructure/schema.ts',
    ];

    for (const schemaPath of schemaPaths) {
      expect(source).toContain(`COPY --chown=node:node ${schemaPath} ./${schemaPath}`);
    }
    expect(validateDockerfile(source)).toEqual([]);
    expect(
      validateDockerfile(source.replace(`COPY --chown=node:node ${schemaPaths[1]} ./${schemaPaths[1]}\n`, '')),
    ).toContain(`Migration stage must copy ${schemaPaths[1]} because Drizzle config loads it.`);
  });

  it('passes required Better Auth config and the optional GitHub credential pair to the Compose app', async () => {
    const source = await readFile('docker-compose.yml', 'utf8');
    const appService = source.split('\n  app:\n')[1]?.split('\n  caddy:\n')[0] ?? '';

    expect(appService).toContain(
      'BETTER_AUTH_URL: ${BETTER_AUTH_URL:?Set BETTER_AUTH_URL to the approved HTTPS site URL}',
    );
    expect(appService).toContain(
      'BETTER_AUTH_SECRET: ${BETTER_AUTH_SECRET:?Set BETTER_AUTH_SECRET through the approved secret gate}',
    );
    expect(appService).toContain('GITHUB_CLIENT_ID: ${GITHUB_CLIENT_ID:-}');
    expect(appService).toContain('GITHUB_CLIENT_SECRET: ${GITHUB_CLIENT_SECRET:-}');
  });

  it('requires an isolated published-content named context for build and runtime', async () => {
    const dockerfile = await readFile('Dockerfile', 'utf8');
    const dockerignore = await readFile('.dockerignore', 'utf8');

    expect(validateDockerignore(dockerignore)).toEqual([]);
    expect(dockerignore).toMatch(/^content\/?$/m);
    expect(dockerignore).toMatch(/^docker-content\/?$/m);
    expect(dockerignore).not.toMatch(/^!.*docker-content/m);
    expect(dockerfile).toContain('FROM scratch AS published-content');
    expect(dockerfile).toContain('COPY --from=published-content /books ./content/books');
    expect(dockerfile).toContain('RUN rm -rf /app/content/books');
    expect(dockerfile).toContain('COPY --from=published-content --chown=node:node /books ./content/books');
    expect(dockerfile).not.toMatch(/^\s*COPY\s+.*docker-content\//m);
    expect(dockerfile).not.toMatch(/^\s*COPY\s+content\/books\s/m);
  });

  it('rejects Docker changes that re-include generated content or remove the required named-context gate', async () => {
    const dockerfile = await readFile('Dockerfile', 'utf8');
    const dockerignore = await readFile('.dockerignore', 'utf8');

    expect(validateDockerignore(dockerignore.replace(/^content\s*$/m, ''))).toContain(
      'Docker ignore rules must include content.',
    );
    expect(validateDockerignore(`${dockerignore}\n!docker-content`)).toContain(
      'Docker ignore exception !docker-content is not allowed.',
    );
    expect(
      validateDockerfile(dockerfile.replace('COPY --from=published-content /books ./content/books', '')),
    ).toContain(
      'The build stage must copy books from the required published-content context to ./content/books after source and before pnpm build.',
    );
    expect(validateDockerfile(dockerfile.replace('RUN rm -rf /app/content/books', ''))).toContain(
      'The runner must discard standalone content copies, then copy only books from the required published-content context.',
    );
    expect(validateDockerfile(dockerfile.replace('FROM scratch AS published-content', ''))).toContain(
      'Dockerfile must define an empty published-content fallback stage so a missing named context fails closed.',
    );
  });

  it('runs the content preparation gate before package and CI Docker builds', async () => {
    const packageJson = JSON.parse(await readFile('package.json', 'utf8')) as {
      scripts: Record<string, string>;
    };
    const workflow = await readFile('.github/workflows/ci.yml', 'utf8');
    const preparationScript = await readFile('scripts/prepare-docker-content.mjs', 'utf8');

    expect(packageJson.scripts['docker:prepare-content']).toBe('node scripts/prepare-docker-content.mjs');
    expect(packageJson.scripts['docker:build']).toBe('node scripts/prepare-docker-content.mjs --build');
    expect(workflow).toMatch(/run: pnpm docker:build --build-arg NODE_IMAGE="\$NODE_IMAGE" --tag bluv-learn:ci$/m);
    expect(preparationScript).toContain(
      "['build', ...args, '--build-context', `published-content=${generatedRoot}`, '.']",
    );
    expect(preparationScript).toMatch(/finally\s*\{\s*await clearGeneratedContext\(trustedRoot\);/);
    expect(validateDockerBuildCommand(JSON.stringify(packageJson), workflow)).toEqual([]);
    expect(validateDockerBuildCommand('{"scripts":{"docker:build":"docker build"}}', 'run: docker build .')).toEqual([
      'docker:build must use the validation-and-build wrapper.',
      'CI must build the image through pnpm docker:build.',
      'CI must not call docker build outside the approved wrapper.',
    ]);
  });

  it('sets up the pinned pnpm and Node toolchain before the CI Docker build', async () => {
    const workflow = await readFile('.github/workflows/ci.yml', 'utf8');
    const dockerJob = workflow.split(/^  docker-image:\s*$/m)[1] ?? '';

    expect(dockerJob).toContain('uses: pnpm/action-setup@73e46992e05b19abd31f2f3c20e0e7370d762115');
    expect(dockerJob).toMatch(/version:\s*12\.28\.0/);
    expect(dockerJob).toContain('uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce');
    expect(dockerJob).toMatch(/node-version-file:\s*\.node-version/);
    expect(dockerJob.indexOf('Set up pnpm')).toBeLessThan(dockerJob.indexOf('Set up Node'));
    expect(dockerJob.indexOf('Set up Node')).toBeLessThan(dockerJob.indexOf('Build digest-pinned image'));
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
