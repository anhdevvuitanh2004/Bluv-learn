import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { createServer as createHttpServer } from 'node:http';
import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const sourceRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const appHost = '127.0.0.1';
const ports = [3100, 3101, 3102];
const fixtureLessonId = '01-introduction';
const readerFixtureFiles = ['book.json', 'en/book.meta.json', 'en/lessons/01-introduction.mdx'];
const rootAllowlist = [
  'package.json',
  'pnpm-lock.yaml',
  '.npmrc',
  'tsconfig.json',
  'next.config.ts',
  'postcss.config.mjs',
];
let temporaryRoot;
let childProcesses = [];
let readinessServer;
let stopping = false;

function minimalEnvironment(port, home, temporaryFiles) {
  return {
    PATH: [dirname(process.execPath), '/usr/bin', '/bin', '/usr/sbin', '/sbin'].join(':'),
    HOME: home,
    TMPDIR: temporaryFiles,
    LANG: 'C.UTF-8',
    LC_ALL: 'C.UTF-8',
    TZ: 'UTC',
    NODE_ENV: 'development',
    CI: '1',
    NEXT_TELEMETRY_DISABLED: '1',
    HOSTNAME: appHost,
    PORT: String(port),
    DATABASE_URL: 'postgresql://fixture:fixture@127.0.0.1:1/fixture',
    REDIS_URL: 'redis://fixture:fixture@127.0.0.1:1/1',
  };
}

async function assertPortsFree() {
  for (const port of ports) {
    await new Promise((resolve, reject) => {
      const probe = createServer();
      probe.once('error', () => reject(new Error(`Required loopback port ${port} is occupied.`)));
      probe.listen(port, appHost, () => probe.close((error) => (error ? reject(error) : resolve())));
    });
  }
}

async function copyTree(source, destination) {
  await mkdir(destination, { recursive: true });
  for (const entry of await readdir(source, { withFileTypes: true })) {
    const from = join(source, entry.name);
    const to = join(destination, entry.name);
    if (entry.isDirectory()) await copyTree(from, to);
    else if (entry.isFile()) {
      await mkdir(dirname(to), { recursive: true });
      await (await import('node:fs/promises')).copyFile(from, to);
    }
  }
}

async function copyApplication(destination, includeFixture) {
  await mkdir(destination, { recursive: true });
  for (const file of rootAllowlist) {
    const source = join(sourceRoot, file);
    await mkdir(dirname(join(destination, file)), { recursive: true });
    await (await import('node:fs/promises')).copyFile(source, join(destination, file));
  }
  for (const tree of ['src', 'messages', 'public']) await copyTree(join(sourceRoot, tree), join(destination, tree));
  await symlink(join(sourceRoot, 'node_modules'), join(destination, 'node_modules'), 'dir');
  await installTemporaryRepository(destination, includeFixture);
}

async function installTemporaryRepository(destination, includeFixture) {
  const book = includeFixture ? await copyReaderFixture(destination) : null;
  const repositoryFile = join(destination, 'src/modules/content/infrastructure/e2e-fixture-repository.generated.ts');
  const generatedRepository = includeFixture
    ? `
import type { ContentReader } from '../application/content-reader';
import { readRepositoryLesson } from './content-files';
import { join } from 'node:path';
const book = ${JSON.stringify(book)} as const;
const contentRoot = join(process.cwd(), 'content/books');
export const repository: ContentReader = {
  async listPublished() {
    return [{ ...book, contentLocale: 'en', availableLocales: ['en'] }];
  },
  async getLesson(locale, slug, lessonId) {
    if (slug !== book.slug || lessonId !== book.firstLessonId) return null;
    const lesson = await readRepositoryLesson(contentRoot, book, locale, lessonId);
    return lesson ? { ...book, ...lesson } : null;
  },
};
`
    : `
import type { ContentReader } from '../application/content-reader';
export const repository: ContentReader = {
  async listPublished() { return []; },
  async getLesson() { return null; },
};
`;
  await writeFile(repositoryFile, generatedRepository, 'utf8');
  const compositionPath = join(destination, 'src/modules/content/infrastructure/composition.ts');
  await writeFile(
    compositionPath,
    "import { repository } from './e2e-fixture-repository.generated';\n\nexport const contentRepository = repository;\n",
    'utf8',
  );
}

async function copyReaderFixture(destination) {
  const fixtureRoot = join(sourceRoot, 'tests/fixtures/content/reader');
  const bookRoot = join(destination, 'content/books/e2e-sample-book');
  for (const file of readerFixtureFiles) {
    const source = join(fixtureRoot, file);
    const target = join(bookRoot, file);
    await mkdir(dirname(target), { recursive: true });
    await (await import('node:fs/promises')).copyFile(source, target);
  }
  const manifestPath = join(bookRoot, 'book.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  await writeFile(manifestPath, JSON.stringify({ ...manifest, status: 'published' }), 'utf8');
  const metadata = JSON.parse(await readFile(join(bookRoot, 'en/book.meta.json'), 'utf8'));
  return {
    id: manifest.id,
    slug: manifest.slug,
    firstLessonId: fixtureLessonId,
    title: metadata.title,
    description: metadata.description,
  };
}

async function waitForServer(port) {
  const url = `http://${appHost}:${port}/en`;
  let lastError;
  for (let attempt = 0; attempt < 120; attempt += 1) {
    try {
      const response = await fetch(url, { redirect: 'manual' });
      if (response.status < 500) return;
      lastError = new Error(`HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(
    `Fixture app on port ${port} did not become ready: ${lastError instanceof Error ? lastError.message : 'unknown error'}`,
  );
}

function startNext(directory, port, home, temporaryFiles) {
  const executable = join(directory, 'node_modules/next/dist/bin/next');
  // Turbopack rejects the approved node_modules symlink because its target is outside the temporary workspace.
  const child = spawn(
    process.execPath,
    [executable, 'dev', '--webpack', '--hostname', appHost, '--port', String(port)],
    {
      cwd: directory,
      env: minimalEnvironment(port, home, temporaryFiles),
      stdio: 'inherit',
    },
  );
  childProcesses.push(child);
  child.once('error', () => {
    void stop(1);
  });
  child.once('exit', (code) => {
    if (!stopping) {
      process.stderr.write(`Isolated Next server exited unexpectedly with code ${String(code)}.\n`);
      void stop(code ?? 1);
    }
  });
  return child;
}

async function listenReadyServer() {
  readinessServer = createHttpServer((request, response) => {
    if (request.url === '/ready') {
      response.writeHead(204);
      response.end();
      return;
    }
    response.writeHead(404);
    response.end();
  });
  await new Promise((resolve, reject) => {
    readinessServer.once('error', reject);
    readinessServer.listen(3102, appHost, resolve);
  });
}

async function terminateChild(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  await new Promise((resolve) => {
    const timeout = setTimeout(() => child.kill('SIGKILL'), 3_000);
    child.once('exit', () => {
      clearTimeout(timeout);
      resolve();
    });
    child.kill('SIGTERM');
  });
}

async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  if (readinessServer) await new Promise((resolve) => readinessServer.close(() => resolve()));
  await Promise.all(childProcesses.map(terminateChild));
  if (temporaryRoot) await rm(temporaryRoot, { recursive: true, force: true });
  process.exitCode = code;
}

async function main() {
  if (process.versions.node !== '24.24.0') throw new Error('E2E requires the pinned Node 24.24.0 runtime.');
  await assertPortsFree();
  temporaryRoot = await mkdtemp(join(tmpdir(), 'bluv-s0-isolated-e2e-'));
  const emptyDirectory = join(temporaryRoot, 'empty-app');
  const fixtureDirectory = join(temporaryRoot, 'fixture-app');
  const emptyHome = join(temporaryRoot, 'home-empty');
  const fixtureHome = join(temporaryRoot, 'home-fixture');
  const emptyTemp = join(temporaryRoot, 'tmp-empty');
  const fixtureTemp = join(temporaryRoot, 'tmp-fixture');
  await Promise.all([emptyHome, fixtureHome, emptyTemp, fixtureTemp].map((path) => mkdir(path)));
  await copyApplication(emptyDirectory, false);
  await copyApplication(fixtureDirectory, true);
  startNext(emptyDirectory, 3100, emptyHome, emptyTemp);
  startNext(fixtureDirectory, 3101, fixtureHome, fixtureTemp);
  await Promise.all([waitForServer(3100), waitForServer(3101)]);
  await listenReadyServer();
}

process.once('SIGINT', () => {
  void stop(0);
});
process.once('SIGTERM', () => {
  void stop(0);
});
main().catch(() => {
  process.stderr.write('E2E fixture supervisor failed; temporary servers and copies are being cleaned up.\n');
  void stop(1);
});
