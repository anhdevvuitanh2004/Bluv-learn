import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { createServer as createHttpServer } from 'node:http';
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import {
  applicationSourceAllowlist,
  assertExactInventory,
  copyAllowlistedFiles,
  databaseContentAllowlist,
  databaseEnglishOnlyApplicationAllowlist,
  databaseEnglishOnlyContentAllowlist,
  databasePreviewApplicationAllowlist,
  guestProgressFixtureRoute,
  messageAllowlist,
  publicAllowlist,
  readerFixtureContentAllowlist,
  rootAllowlist,
  s0EmptyApplicationAllowlist,
  s0SampleApplicationAllowlist,
  s1FixtureApplicationAllowlist,
  s1FixtureContentAllowlist,
} from './s1-preview-inventory.mjs';

const sourceRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const appHost = '127.0.0.1';
const ports = [3100, 3101, 3102, 3103, 3104, 3105];
const fixtureLessonId = '01-introduction';
let temporaryRoot;
let childProcesses = [];
let readinessServer;
let readinessPayload;
let cancellationRequested = false;
let cancellationCode = 0;

async function installFixtureComposition(destination) {
  await writeFile(
    join(destination, 'src/modules/content/infrastructure/composition.ts'),
    `import { repository } from './e2e-fixture-repository.generated';

export const contentRepository = repository;
export const contentAssessmentReader = {
  async getCurrentPublishedAssessment() { return null; },
  async getCurrentPublishedLessonQuizId() { return null; },
  async getCurrentPublishedFinalTestId() { return null; },
  async getPublishedAssessmentVersion() { return null; },
};
export async function getPublishedBookVersionContext() { return null; }
export async function getPublishedBookSlugsById() { return {}; }
`,
    'utf8',
  );
}
let resolveCancellation;
const cancellationSignal = new Promise((resolve) => {
  resolveCancellation = resolve;
});

class CancellationError extends Error {}

function assertNotCancelled() {
  if (cancellationRequested) throw new CancellationError('Fixture supervisor cancellation requested.');
}

function requestStop(code = 0) {
  if (!cancellationRequested) {
    cancellationRequested = true;
    cancellationCode = code;
    resolveCancellation();
  } else if (code !== 0) {
    cancellationCode = code;
  }
}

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

async function copyBaseApplication(destination) {
  await mkdir(destination, { recursive: true });
  await copyAllowlistedFiles(sourceRoot, destination, [
    ...rootAllowlist,
    ...applicationSourceAllowlist,
    ...messageAllowlist,
    ...publicAllowlist,
  ]);
  const progressRoutePath = join(destination, guestProgressFixtureRoute);
  await mkdir(dirname(progressRoutePath), { recursive: true });
  await writeFile(progressRoutePath, 'export function GET() { return new Response(null, { status: 401 }); }\n', 'utf8');
}

async function copyApplication(destination, includeFixture) {
  await copyBaseApplication(destination);
  await installTemporaryRepository(destination, includeFixture);
  await symlink(join(sourceRoot, 'node_modules'), join(destination, 'node_modules'), 'dir');
  await assertExactInventory(destination, includeFixture ? s0SampleApplicationAllowlist : s0EmptyApplicationAllowlist, {
    nodeModulesTarget: join(sourceRoot, 'node_modules'),
  });
}

async function copyS1Application(destination) {
  await copyBaseApplication(destination);

  const fixtureRoot = join(sourceRoot, 'tests/fixtures/e2e-s1');
  const fixtureDirectory = join(destination, 'content/books/s1-fixture-book');
  await copyAllowlistedFiles(fixtureRoot, fixtureDirectory, s1FixtureContentAllowlist);
  const manifest = JSON.parse(await readFile(join(fixtureDirectory, 'book.json'), 'utf8'));
  if (manifest.status !== 'published' || manifest.id !== 's1-fixture-book-id' || manifest.slug !== 's1-fixture-book') {
    throw new Error('The synthetic S1 fixture must remain a published fixture with its declared identity.');
  }

  await symlink(join(sourceRoot, 'node_modules'), join(destination, 'node_modules'), 'dir');
  await installS1Repository(destination);
  await assertExactInventory(join(destination, 'content/books/s1-fixture-book'), s1FixtureContentAllowlist);
  await assertExactInventory(destination, s1FixtureApplicationAllowlist, {
    nodeModulesTarget: join(sourceRoot, 'node_modules'),
  });
}

async function copyDatabasePreviewApplication(destination, englishOnly) {
  await copyBaseApplication(destination);

  const contentAllowlist = englishOnly ? databaseEnglishOnlyContentAllowlist : databaseContentAllowlist;
  const contentSource = join(sourceRoot, 'content/books/database');
  const contentDirectory = join(destination, 'content/books/database');
  await copyAllowlistedFiles(contentSource, contentDirectory, contentAllowlist);
  const manifestPath = join(contentDirectory, 'book.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  if (manifest.status !== 'draft' || manifest.id !== 'database' || manifest.slug !== 'database') {
    throw new Error('The Database preview source must be the real draft manifest with its declared identity.');
  }
  await writeFile(manifestPath, JSON.stringify({ ...manifest, status: 'published' }, null, 2) + '\n', 'utf8');

  await symlink(join(sourceRoot, 'node_modules'), join(destination, 'node_modules'), 'dir');
  await installDatabasePreviewRepository(destination);
  await assertExactInventory(contentDirectory, contentAllowlist);
  await assertExactInventory(
    destination,
    englishOnly ? databaseEnglishOnlyApplicationAllowlist : databasePreviewApplicationAllowlist,
    { nodeModulesTarget: join(sourceRoot, 'node_modules') },
  );
}

async function installDatabasePreviewRepository(destination) {
  const repositoryFile = join(destination, 'src/modules/content/infrastructure/e2e-fixture-repository.generated.ts');
  await writeFile(
    repositoryFile,
    `
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ContentReader } from '../application/content-reader';
import { readRepositoryLesson } from './content-files';

const book = {
  id: 'database',
  slug: 'database',
  firstLessonId: '01-relational-foundations',
};
const contentRoot = join(process.cwd(), 'content/books');
async function metadata(locale: 'en' | 'vi'): Promise<{ title: string; description: string }> {
  const selectedLocale = locale;
  return JSON.parse(await readFile(join(contentRoot, book.slug, selectedLocale, 'book.meta.json'), 'utf8'));
}
const contentBook = { ...book, title: 'Database', description: 'Database' };
async function lesson(locale: 'en' | 'vi', lessonId = book.firstLessonId) {
  return readRepositoryLesson(contentRoot, contentBook, locale, lessonId);
}

export const repository: ContentReader = {
  async listPublished(locale) {
    const localized = await metadata(locale);
    return [{ ...book, ...localized, contentLocale: locale, availableLocales: ['en', 'vi'] }];
  },
  async listPublishedLessonPairs() {
    return [{ bookId: book.id, lessonId: book.firstLessonId }];
  },
  async getPublishedBook(locale, slug) {
    if (slug !== book.slug) return null;
    const localized = await metadata(locale);
    const record = await lesson(locale);
    if (!record) return null;
    const roadmap = await readFile(join(contentRoot, book.slug, locale, 'roadmap.mdx'), 'utf8');
    return {
      ...book,
      ...localized,
      contentLocale: locale,
      availableLocales: ['en', 'vi'],
      level: 'beginner',
      prerequisites: [],
      roadmap,
      lessons: [{ id: record.lessonId, title: record.lessonTitle, summary: record.summary, content: record.content, estimatedMinutes: record.estimatedMinutes, contentLocale: record.contentLocale, availableLocales: record.availableLocales }],
    };
  },
  async getLesson(locale, slug, lessonId) {
    if (slug !== book.slug || lessonId !== book.firstLessonId) return null;
    const localized = await metadata(locale);
    const record = await lesson(locale, lessonId);
    if (!record) return null;
    return { ...book, ...localized, contentLocale: record.contentLocale, availableLocales: record.availableLocales, ...record };
  },
};
`,
    'utf8',
  );
  await installFixtureComposition(destination);
}

async function installS1Repository(destination) {
  const repositoryFile = join(destination, 'src/modules/content/infrastructure/e2e-fixture-repository.generated.ts');
  await writeFile(
    repositoryFile,
    `
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ContentReader } from '../application/content-reader';
import { readRepositoryLesson } from './content-files';

const book = {
  id: 's1-fixture-book-id',
  slug: 's1-fixture-book',
  firstLessonId: '01-guest-progress',
};
const contentRoot = join(process.cwd(), 'content/books');
const contentBook = { ...book, title: 'Synthetic fixture', description: 'Synthetic fixture' };
async function metadata(locale: 'en' | 'vi'): Promise<{ title: string; description: string }> {
  return JSON.parse(await readFile(join(contentRoot, book.slug, locale, 'book.meta.json'), 'utf8'));
}

export const repository: ContentReader = {
  async listPublished(locale) {
    const localized = await metadata(locale);
    return [{ ...book, ...localized, contentLocale: locale, availableLocales: ['en', 'vi'] }];
  },
  async listPublishedLessonPairs() {
    return [{ bookId: book.id, lessonId: book.firstLessonId }];
  },
  async getPublishedBook(locale, slug) {
    if (slug !== book.slug) return null;
    const localized = await metadata(locale);
    const lesson = await readRepositoryLesson(contentRoot, contentBook, locale, book.firstLessonId);
    if (!lesson) return null;
    const roadmap = await readFile(join(contentRoot, book.slug, locale, 'roadmap.mdx'), 'utf8');
    return {
      id: book.id,
      slug: book.slug,
      firstLessonId: book.firstLessonId,
      ...localized,
      contentLocale: locale,
      availableLocales: ['en', 'vi'],
      level: 'beginner',
      prerequisites: [],
      roadmap,
      lessons: [{ id: lesson.lessonId, title: lesson.lessonTitle, summary: lesson.summary, estimatedMinutes: lesson.estimatedMinutes, contentLocale: lesson.contentLocale, availableLocales: lesson.availableLocales }],
    };
  },
  async getLesson(locale, slug, lessonId) {
    if (slug !== book.slug || lessonId !== book.firstLessonId) return null;
    const localized = await metadata(locale);
    const lesson = await readRepositoryLesson(contentRoot, contentBook, locale, lessonId);
    return lesson ? { ...book, ...localized, contentLocale: locale, availableLocales: ['en', 'vi'], ...lesson } : null;
  },
};
`,
    'utf8',
  );
  await installFixtureComposition(destination);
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
  async listPublished(locale) {
    const lesson = await readRepositoryLesson(contentRoot, book, locale, book.firstLessonId);
    return lesson ? [{ ...book, contentLocale: lesson.contentLocale, availableLocales: lesson.availableLocales }] : [];
  },
  async listPublishedLessonPairs() {
    return [{ bookId: book.id, lessonId: book.firstLessonId }];
  },
  async getPublishedBook(locale, slug) {
    if (slug !== book.slug) return null;
    const lesson = await readRepositoryLesson(contentRoot, book, locale, book.firstLessonId);
    if (!lesson) return null;
    return {
      ...book,
      contentLocale: lesson.contentLocale,
      availableLocales: lesson.availableLocales,
      level: lesson.level,
      prerequisites: lesson.prerequisites,
      roadmap: '# Temporary reader fixture roadmap\\n\\nA short overview for the isolated reader fixture.',
      lessons: [{
        id: lesson.lessonId,
        title: lesson.lessonTitle,
        summary: lesson.summary,
        content: lesson.content,
        estimatedMinutes: lesson.estimatedMinutes,
        tags: lesson.tags,
        contentLocale: lesson.contentLocale,
        availableLocales: lesson.availableLocales,
      }],
    };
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
  async listPublishedLessonPairs() { return []; },
  async getPublishedBook() { return null; },
  async getLesson() { return null; },
};
`;
  await writeFile(repositoryFile, generatedRepository, 'utf8');
  await installFixtureComposition(destination);
}

async function copyReaderFixture(destination) {
  const fixtureRoot = join(sourceRoot, 'tests/fixtures/content/reader');
  const bookRoot = join(destination, 'content/books/e2e-sample-book');
  await copyAllowlistedFiles(fixtureRoot, bookRoot, readerFixtureContentAllowlist);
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
    assertNotCancelled();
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
    requestStop(1);
  });
  child.once('exit', (code) => {
    if (!cancellationRequested) {
      process.stderr.write(`Isolated Next server exited unexpectedly with code ${String(code)}.\n`);
      requestStop(code ?? 1);
    }
  });
  return child;
}

async function listenReadyServer() {
  readinessServer = createHttpServer((request, response) => {
    if (request.url === '/ready') {
      response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify(readinessPayload));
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

async function finalize() {
  if (readinessServer) await new Promise((resolve) => readinessServer.close(() => resolve()));
  await Promise.all(childProcesses.map(terminateChild));
  if (temporaryRoot) await rm(temporaryRoot, { recursive: true, force: true });
  process.exitCode = cancellationCode;
}

async function main() {
  try {
    if (process.versions.node !== '24.24.0') throw new Error('E2E requires the pinned Node 24.24.0 runtime.');
    await assertPortsFree();
    assertNotCancelled();
    temporaryRoot = await mkdtemp(join(tmpdir(), 'bluv-s0-isolated-e2e-'));
    assertNotCancelled();
    const emptyDirectory = join(temporaryRoot, 'empty-app');
    const fixtureDirectory = join(temporaryRoot, 'fixture-app');
    const s1Directory = join(temporaryRoot, 's1-app');
    const databasePreviewDirectory = join(temporaryRoot, 'database-preview-app');
    const databaseEnglishOnlyDirectory = join(temporaryRoot, 'database-english-only-app');
    const emptyHome = join(temporaryRoot, 'home-empty');
    const fixtureHome = join(temporaryRoot, 'home-fixture');
    const emptyTemp = join(temporaryRoot, 'tmp-empty');
    const fixtureTemp = join(temporaryRoot, 'tmp-fixture');
    const s1Home = join(temporaryRoot, 'home-s1');
    const s1Temp = join(temporaryRoot, 'tmp-s1');
    const databasePreviewHome = join(temporaryRoot, 'home-database-preview');
    const databasePreviewTemp = join(temporaryRoot, 'tmp-database-preview');
    const databaseEnglishOnlyHome = join(temporaryRoot, 'home-database-english-only');
    const databaseEnglishOnlyTemp = join(temporaryRoot, 'tmp-database-english-only');
    await Promise.all(
      [
        emptyHome,
        fixtureHome,
        emptyTemp,
        fixtureTemp,
        s1Home,
        s1Temp,
        databasePreviewHome,
        databasePreviewTemp,
        databaseEnglishOnlyHome,
        databaseEnglishOnlyTemp,
      ].map((path) => mkdir(path)),
    );
    assertNotCancelled();
    await copyApplication(emptyDirectory, false);
    assertNotCancelled();
    await copyApplication(fixtureDirectory, true);
    assertNotCancelled();
    await copyS1Application(s1Directory);
    assertNotCancelled();
    await copyDatabasePreviewApplication(databasePreviewDirectory, false);
    assertNotCancelled();
    await copyDatabasePreviewApplication(databaseEnglishOnlyDirectory, true);
    assertNotCancelled();
    assertNotCancelled();
    startNext(emptyDirectory, 3100, emptyHome, emptyTemp);
    assertNotCancelled();
    startNext(fixtureDirectory, 3101, fixtureHome, fixtureTemp);
    assertNotCancelled();
    startNext(s1Directory, 3103, s1Home, s1Temp);
    assertNotCancelled();
    startNext(databasePreviewDirectory, 3104, databasePreviewHome, databasePreviewTemp);
    assertNotCancelled();
    startNext(databaseEnglishOnlyDirectory, 3105, databaseEnglishOnlyHome, databaseEnglishOnlyTemp);
    const [s1Statuses, databasePreviewStatuses, databaseEnglishOnlyStatuses] = await Promise.all([
      waitForS1Server(3103),
      waitForDatabasePreviewServer(3104, false),
      waitForDatabasePreviewServer(3105, true),
    ]);
    assertNotCancelled();
    await Promise.all([waitForServer(3100), waitForServer(3101)]);
    assertNotCancelled();
    readinessPayload = {
      expectedStatuses: {
        3103: {
          '/en/books/s1-fixture-book': 200,
          '/en/books/s1-fixture-book/lessons/01-guest-progress': 200,
          '/en/books/database': 404,
        },
        3104: {
          '/en/books/database/lessons/01-relational-foundations': 200,
          '/vi/books/database/lessons/01-relational-foundations': 200,
        },
        3105: {
          '/en/books/database/lessons/01-relational-foundations': 200,
          '/vi/books/database/lessons/01-relational-foundations': 200,
        },
      },
      actualStatuses: { 3103: s1Statuses, 3104: databasePreviewStatuses, 3105: databaseEnglishOnlyStatuses },
    };
    assertNotCancelled();
    await listenReadyServer();
    assertNotCancelled();
    await cancellationSignal;
  } catch (error) {
    if (!(error instanceof CancellationError)) {
      process.stderr.write('E2E fixture supervisor failed; temporary servers and copies are being cleaned up.\n');
      requestStop(1);
    }
  } finally {
    await finalize();
  }
}

async function waitForExpectedStatuses(port, expectedStatuses, label) {
  const probes = Object.entries(expectedStatuses).map(([path, status]) => [path, status]);
  let lastError;
  for (let attempt = 0; attempt < 120; attempt += 1) {
    assertNotCancelled();
    try {
      const responses = await Promise.all(
        probes.map(([path]) => fetch(`http://${appHost}:${port}${path}`, { redirect: 'manual' })),
      );
      const mismatches = responses
        .map((response, index) => `${probes[index][0]} expected ${probes[index][1]}, got ${response.status}`)
        .filter((_, index) => responses[index].status !== probes[index][1]);
      if (mismatches.length === 0) {
        return Object.fromEntries(probes.map(([path], index) => [path, responses[index].status]));
      }
      lastError = new Error(mismatches.join('; '));
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(
    `${label} on port ${port} did not become ready: ${lastError instanceof Error ? lastError.message : 'unknown error'}`,
  );
}

function waitForS1Server(port) {
  return waitForExpectedStatuses(
    port,
    {
      '/en/books/s1-fixture-book': 200,
      '/en/books/s1-fixture-book/lessons/01-guest-progress': 200,
      '/en/books/database': 404,
    },
    'S1 fixture app',
  );
}

function waitForDatabasePreviewServer(port, englishOnly) {
  return waitForExpectedStatuses(
    port,
    {
      '/en/books/database/lessons/01-relational-foundations': 200,
      '/vi/books/database/lessons/01-relational-foundations': 200,
    },
    englishOnly ? 'EN-only Database preview app' : 'Bilingual Database preview app',
  );
}

process.once('SIGINT', () => {
  requestStop(0);
});
process.once('SIGTERM', () => {
  requestStop(0);
});
main().catch(() => {
  process.stderr.write('E2E fixture supervisor cleanup failed.\n');
  process.exitCode = 1;
});
