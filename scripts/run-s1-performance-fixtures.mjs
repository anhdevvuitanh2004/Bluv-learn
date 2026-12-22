import { spawn, spawnSync } from 'node:child_process';
import { createServer as createHttpServer } from 'node:http';
import { createServer as createNetServer } from 'node:net';
import { mkdir, mkdtemp, readFile, readdir, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import {
  assertExactInventory,
  copyAllowlistedFiles,
  databaseContentAllowlist,
  databaseEnglishOnlyContentAllowlist,
  databasePerformanceApplicationAllowlist,
  databasePerformanceEnglishOnlyApplicationAllowlist,
  databasePerformanceSourceAllowlist,
  guestProgressFixtureRoute,
  messageAllowlist,
  publicAllowlist,
  rootAllowlist,
} from './s1-preview-inventory.mjs';

const sourceRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const appHost = '127.0.0.1';
const readinessPort = 3112;
const applicationPorts = [3110, 3111];
const lighthouseVersion = '13.8.0';
const playwrightVersion = '1.65.2';
const nodeVersion = '24.24.0';
const pnpmVersion = '12.28.0';
const chromeVersion = 'Google Chrome for Testing 159.0.8154.6';
const chromiumRevision = 'v1255';
const performanceThreshold = 90;
const runsPerRouteProfile = 3;
const manifestRelativePath = 'content/books/database/book.json';
const generatedRepository = 'src/modules/content/infrastructure/e2e-fixture-repository.generated.ts';
const compositionFile = 'src/modules/content/infrastructure/composition.ts';

const profileDefinitions = {
  desktop: {
    formFactor: 'desktop',
    screenEmulation: {
      mobile: false,
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      disabled: false,
    },
    throttling: {
      rttMs: 40,
      throughputKbps: 10240,
      requestLatencyMs: 0,
      downloadThroughputKbps: 0,
      uploadThroughputKbps: 0,
      cpuSlowdownMultiplier: 1,
    },
  },
  mobile: {
    formFactor: 'mobile',
    screenEmulation: {
      mobile: true,
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      disabled: false,
    },
    throttling: {
      rttMs: 150,
      throughputKbps: 1638.4,
      requestLatencyMs: 562.5,
      downloadThroughputKbps: 1474.56,
      uploadThroughputKbps: 675,
      cpuSlowdownMultiplier: 4,
    },
  },
};

const routeInventory = [
  {
    id: 'overview-en',
    port: 3110,
    pathname: '/en/books/database',
    label: 'bilingual-database',
  },
  {
    id: 'overview-vi',
    port: 3110,
    pathname: '/vi/books/database',
    label: 'bilingual-database',
  },
  {
    id: 'lesson-en',
    port: 3110,
    pathname: '/en/books/database/lessons/01-relational-foundations',
    label: 'bilingual-database',
  },
  {
    id: 'lesson-vi',
    port: 3110,
    pathname: '/vi/books/database/lessons/01-relational-foundations',
    label: 'bilingual-database',
  },
  {
    id: 'lesson-vi-en-fallback',
    port: 3111,
    pathname: '/vi/books/database/lessons/01-relational-foundations',
    label: 'english-only-fallback',
  },
];

const childProcesses = new Set();
const processGroupCleanups = new Set();
let temporaryRoot;
let evidenceDirectory;
let readinessServer;
let readinessPayload;
let cancelled = false;
let cleaning = false;
let playwrightExecutable;
let browserVersionOutput;
let resolvedPnpm;
let pnpmVersionOutput;
let lighthouseVersionOutput;
let sterileBaseEnvironment;
const reportResults = [];
const commandHistory = [];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function sameJson(actual, expected) {
  const normalize = (value) => {
    if (Array.isArray(value)) return value.map(normalize);
    if (value && typeof value === 'object') {
      return Object.fromEntries(
        Object.keys(value)
          .sort()
          .map((key) => [key, normalize(value[key])]),
      );
    }
    return value;
  };
  return JSON.stringify(normalize(actual)) === JSON.stringify(normalize(expected));
}

function shellQuote(value) {
  return `'${String(value).replaceAll("'", "'\\''")}'`;
}

function checkCancellation() {
  if (cancelled) throw new Error('Performance harness cancelled.');
}

function scrubbedEnvironment({ home, temporaryFiles, port, nodeEnv = 'production' }) {
  const environment = {
    PATH: [dirname(process.execPath), '/usr/bin', '/bin', '/usr/sbin', '/sbin'].join(':'),
    HOME: home,
    TMPDIR: temporaryFiles,
    LANG: 'C.UTF-8',
    LC_ALL: 'C.UTF-8',
    TZ: 'UTC',
    NODE_ENV: nodeEnv,
    CI: '1',
    NEXT_TELEMETRY_DISABLED: '1',
    HOSTNAME: appHost,
    PORT: port === undefined ? '0' : String(port),
    DATABASE_URL: 'postgresql://fixture:fixture@127.0.0.1:1/fixture',
    REDIS_URL: 'redis://fixture:fixture@127.0.0.1:1/1',
    COREPACK_HOME: sterileBaseEnvironment.COREPACK_HOME,
  };
  const allowedKeys = [
    'PATH',
    'HOME',
    'TMPDIR',
    'LANG',
    'LC_ALL',
    'TZ',
    'NODE_ENV',
    'CI',
    'NEXT_TELEMETRY_DISABLED',
    'HOSTNAME',
    'PORT',
    'DATABASE_URL',
    'REDIS_URL',
    'COREPACK_HOME',
  ];
  assert(
    sameJson(Object.keys(environment).sort(), allowedKeys.sort()),
    'Child environment contains an unreviewed variable.',
  );
  const tempPrefix = `${resolve(temporaryRoot)}/`;
  assert(resolve(home).startsWith(tempPrefix), 'Child HOME must stay inside this invocation temporary directory.');
  assert(
    resolve(temporaryFiles).startsWith(tempPrefix),
    'Child TMPDIR must stay inside this invocation temporary directory.',
  );
  assert(environment.HOSTNAME === appHost, 'Child host must be the loopback address.');
  assert(
    environment.DATABASE_URL.endsWith('@127.0.0.1:1/fixture'),
    'Child database endpoint must be unreachable fixture data.',
  );
  assert(environment.REDIS_URL.endsWith('@127.0.0.1:1/1'), 'Child Redis endpoint must be unreachable fixture data.');
  return environment;
}

function commandDisplay(executable, args) {
  return [executable, ...args].map(shellQuote).join(' ');
}

function spawnTracked(executable, args, options) {
  const child = spawn(executable, args, {
    ...options,
    detached: process.platform !== 'win32',
    stdio: options.stdio ?? ['ignore', 'pipe', 'pipe'],
  });
  childProcesses.add(child);
  child.once('exit', () => {
    const cleanupPromise = terminateExitedGroup(child).finally(() => processGroupCleanups.delete(cleanupPromise));
    processGroupCleanups.add(cleanupPromise);
    childProcesses.delete(child);
  });
  return child;
}

async function terminateExitedGroup(child) {
  if (process.platform === 'win32' || !child.pid) return;
  const signalGroup = (signal) => {
    try {
      process.kill(-child.pid, signal);
      return true;
    } catch (error) {
      if (error?.code === 'ESRCH') return false;
      throw error;
    }
  };
  if (!signalGroup(0)) return;
  signalGroup('SIGTERM');
  await new Promise((resolveDelay) => setTimeout(resolveDelay, 150));
  signalGroup('SIGKILL');
}

async function terminateChild(child, signal = 'SIGTERM') {
  if (!child.pid) return;
  const send = (name) => {
    try {
      if (process.platform !== 'win32' && child.pid) process.kill(-child.pid, name);
      else child.kill(name);
    } catch (error) {
      if (error?.code !== 'ESRCH') throw error;
    }
  };
  send(signal);
  if (child.exitCode === null && child.signalCode === null) {
    await new Promise((resolveExit) => {
      const killTimer = setTimeout(() => send('SIGKILL'), 5_000);
      child.once('exit', () => {
        clearTimeout(killTimer);
        resolveExit();
      });
    });
  } else {
    // The direct child can exit while a process it started is still in its group.
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 150));
    send('SIGKILL');
  }
}

async function cleanup() {
  if (cleaning) return;
  cleaning = true;
  if (readinessServer) {
    await new Promise((resolveClose) => readinessServer.close(() => resolveClose()));
    readinessServer = undefined;
  }
  await Promise.all([...childProcesses].map((child) => terminateChild(child)));
  await Promise.all([...processGroupCleanups]);
  if (temporaryRoot) {
    const allowedTempRoot = resolve(tmpdir());
    const resolvedTemporaryRoot = resolve(temporaryRoot);
    assert(
      resolvedTemporaryRoot.startsWith(`${allowedTempRoot}/`) &&
        resolvedTemporaryRoot.includes('/bluv-s1-performance-'),
      'Refusing to remove a temporary directory outside this invocation scope.',
    );
    await rm(resolvedTemporaryRoot, { recursive: true, force: true });
    temporaryRoot = undefined;
  }
}

async function assertPortsFree() {
  for (const port of [...applicationPorts, readinessPort]) {
    checkCancellation();
    await new Promise((resolveListen, rejectListen) => {
      const probe = createNetServer();
      probe.once('error', () => rejectListen(new Error(`Required loopback port ${port} is occupied.`)));
      probe.listen(port, appHost, () => probe.close((error) => (error ? rejectListen(error) : resolveListen())));
    });
  }
}

async function assertVersionsAndBrowser(home, temporaryFiles) {
  assert(process.versions.node === nodeVersion, `Requires Node.js ${nodeVersion}; got ${process.versions.node}.`);
  const packageJson = JSON.parse(await readFile(join(sourceRoot, 'package.json'), 'utf8'));
  assert(packageJson.packageManager === `pnpm@${pnpmVersion}`, `Project must pin pnpm ${pnpmVersion}.`);
  assert(
    packageJson.devDependencies?.['@playwright/test'] === playwrightVersion,
    `Project must pin Playwright ${playwrightVersion}.`,
  );
  assert(
    packageJson.dependencies?.next === '16.5.1',
    'Project Next.js version differs from the reviewed fixture toolchain.',
  );

  const pnpmPath = spawnSync('which', ['pnpm'], { encoding: 'utf8' });
  assert(pnpmPath.status === 0 && pnpmPath.stdout.trim(), 'Could not resolve pnpm from PATH.');
  resolvedPnpm = pnpmPath.stdout.trim();
  const toolchainRoot = process.env.BLUV_TOOLCHAIN_ROOT ?? '/tmp/bluv-s0-toolchain';
  const corepackHome = process.env.COREPACK_HOME ?? join(toolchainRoot, 'corepack');
  sterileBaseEnvironment = { COREPACK_HOME: corepackHome };
  const versionEnvironment = scrubbedEnvironment({ home, temporaryFiles, port: 0 });
  const pnpmCheck = spawnSync(resolvedPnpm, ['--version'], {
    cwd: sourceRoot,
    env: versionEnvironment,
    encoding: 'utf8',
  });
  pnpmVersionOutput = pnpmCheck.stdout.trim();
  assert(
    pnpmCheck.status === 0 && pnpmVersionOutput === pnpmVersion,
    `Requires pnpm ${pnpmVersion}; got ${pnpmVersionOutput || pnpmCheck.stderr.trim()}.`,
  );
  const lighthouseCheck = spawnSync(resolvedPnpm, ['dlx', `lighthouse@${lighthouseVersion}`, '--version'], {
    cwd: sourceRoot,
    env: versionEnvironment,
    encoding: 'utf8',
  });
  lighthouseVersionOutput = lighthouseCheck.stdout.trim();
  assert(
    lighthouseCheck.status === 0 && lighthouseVersionOutput === lighthouseVersion,
    `Requires Lighthouse ${lighthouseVersion}; got ${lighthouseVersionOutput || lighthouseCheck.stderr.trim()}.`,
  );

  const { chromium } = await import('@playwright/test');
  const playwrightPackage = JSON.parse(
    await readFile(join(sourceRoot, 'node_modules/@playwright/test/package.json'), 'utf8'),
  );
  assert(
    playwrightPackage.version === playwrightVersion,
    `Requires Playwright ${playwrightVersion}; got ${playwrightPackage.version}.`,
  );
  playwrightExecutable = chromium.executablePath();
  assert(playwrightExecutable.length > 0, 'Playwright did not resolve its Chromium executable.');
  const browserCheck = spawnSync(playwrightExecutable, ['--version'], {
    cwd: sourceRoot,
    env: versionEnvironment,
    encoding: 'utf8',
  });
  browserVersionOutput = browserCheck.stdout.trim();
  assert(
    browserCheck.status === 0 && browserVersionOutput === chromeVersion,
    `Requires Chromium ${chromiumRevision} (${chromeVersion}); got ${browserVersionOutput || browserCheck.stderr.trim()}.`,
  );
}

async function copyBaseApplication(destination) {
  await mkdir(destination, { recursive: true });
  await copyAllowlistedFiles(sourceRoot, destination, [
    ...rootAllowlist,
    ...databasePerformanceSourceAllowlist,
    ...messageAllowlist,
    ...publicAllowlist,
  ]);
  await writeGuestProgressFixtureRoute(destination);
}

async function writeGuestProgressFixtureRoute(destination) {
  const progressRoutePath = join(destination, guestProgressFixtureRoute);
  await mkdir(dirname(progressRoutePath), { recursive: true });
  await writeFile(progressRoutePath, 'export function GET() { return new Response(null, { status: 401 }); }\n', 'utf8');
}

async function installDatabasePerformanceRepository(destination, englishOnly) {
  const repositoryFile = join(destination, generatedRepository);
  const hasVietnameseLesson = !englishOnly;
  const source = `
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ContentReader } from '../application/content-reader';
import { readRepositoryLesson } from './content-files';

const book = { id: 'database', slug: 'database', firstLessonId: '01-relational-foundations' };
const contentRoot = join(process.cwd(), 'content/books');
const hasVietnameseLesson = ${hasVietnameseLesson};
async function metadata(locale: 'en' | 'vi'): Promise<{ title: string; description: string }> {
  const selectedLocale = locale === 'vi' && hasVietnameseLesson ? 'vi' : 'en';
  return JSON.parse(await readFile(join(contentRoot, book.slug, selectedLocale, 'book.meta.json'), 'utf8'));
}
const contentBook = { ...book, title: 'Database', description: 'Database' };
async function lesson(locale: 'en' | 'vi', lessonId = book.firstLessonId) {
  return readRepositoryLesson(contentRoot, contentBook, locale, lessonId);
}

export const repository: ContentReader = {
  async listPublished(locale) {
    const localized = await metadata(locale);
    return [{ ...book, ...localized, contentLocale: locale === 'vi' && hasVietnameseLesson ? 'vi' : 'en', availableLocales: hasVietnameseLesson ? ['en', 'vi'] : ['en'] }];
  },
  async listPublishedLessonPairs() {
    return [{ bookId: book.id, lessonId: book.firstLessonId }];
  },
  async getPublishedBook(locale, slug) {
    if (slug !== book.slug) return null;
    const localized = await metadata(locale);
    const record = await lesson(locale);
    if (!record) return null;
    const selectedLocale = record.contentLocale;
    const roadmap = await readFile(join(contentRoot, book.slug, selectedLocale, 'roadmap.mdx'), 'utf8');
    return {
      ...book,
      ...localized,
      contentLocale: selectedLocale,
      availableLocales: hasVietnameseLesson ? ['en', 'vi'] : ['en'],
      level: 'beginner',
      prerequisites: [],
      roadmap,
      lessons: [{ id: record.lessonId, title: record.lessonTitle, summary: record.summary, content: record.content, estimatedMinutes: record.estimatedMinutes, tags: record.tags, contentLocale: record.contentLocale, availableLocales: record.availableLocales }],
    };
  },
  async getLesson(locale, slug, lessonId) {
    if (slug !== book.slug || lessonId !== book.firstLessonId) return null;
    const localized = await metadata(locale);
    const record = await lesson(locale, lessonId);
    if (!record) return null;
    return { ...book, ...localized, ...record };
  },
};
`;
  await writeFile(repositoryFile, source, 'utf8');
  const compositionSource = `import type { AssessmentReader } from '../application/assessment-reader';
import type { PublishedBookVersionContext } from '../application/published-book-version';
import { repository } from './e2e-fixture-repository.generated';

export const contentRepository = repository;

// The S1 performance fixture intentionally contains no assessment or version records.
export const contentAssessmentReader: AssessmentReader = {
  async getCurrentPublishedAssessment() {
    return null;
  },
  async getCurrentPublishedLessonQuizId() {
    return null;
  },
  async getCurrentPublishedFinalTestId() {
    return null;
  },
  async getPublishedAssessmentVersion() {
    return null;
  },
};

export async function getPublishedBookVersionContext(
  _bookId: string,
  _transaction?: unknown,
): Promise<PublishedBookVersionContext | null> {
  return null;
}

export async function getPublishedBookSlugsById(bookIds: readonly string[]): Promise<Record<string, string>> {
  return Object.fromEntries(bookIds.filter((bookId) => bookId === 'database').map((bookId) => [bookId, 'database']));
}
`;
  await writeFile(join(destination, compositionFile), compositionSource, 'utf8');
}

async function copyDatabaseApplication(destination, englishOnly) {
  await copyBaseApplication(destination);
  const contentAllowlist = englishOnly ? databaseEnglishOnlyContentAllowlist : databaseContentAllowlist;
  const contentSource = join(sourceRoot, 'content/books/database');
  const contentDirectory = join(destination, 'content/books/database');
  await copyAllowlistedFiles(contentSource, contentDirectory, contentAllowlist);
  const manifestPath = join(contentDirectory, 'book.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  assert(
    manifest.status === 'draft' && manifest.id === 'database' && manifest.slug === 'database',
    'The fixture source must be the Database draft manifest with its declared identity.',
  );
  await writeFile(manifestPath, `${JSON.stringify({ ...manifest, status: 'published' }, null, 2)}\n`, 'utf8');
  await symlink(join(sourceRoot, 'node_modules'), join(destination, 'node_modules'), 'dir');
  await installDatabasePerformanceRepository(destination, englishOnly);
  await assertExactInventory(join(destination, 'content/books/database'), contentAllowlist);
  await assertExactInventory(
    destination,
    englishOnly ? databasePerformanceEnglishOnlyApplicationAllowlist : databasePerformanceApplicationAllowlist,
    { nodeModulesTarget: join(sourceRoot, 'node_modules') },
  );
  const copiedManifest = JSON.parse(await readFile(join(destination, manifestRelativePath), 'utf8'));
  assert(copiedManifest.status === 'published', 'Only the temporary Database fixture manifest may be published.');
}

async function ensureEvidenceDirectory() {
  const evidenceRoot = join(sourceRoot, 'docs/evidence/s1/lighthouse');
  await mkdir(evidenceRoot, { recursive: true });
  const timestamp = new Date().toISOString().replaceAll(':', '-').replaceAll('.', '-');
  evidenceDirectory = join(evidenceRoot, `run-${timestamp}`);
  await mkdir(evidenceDirectory, { recursive: false });
}

function profileConfig(profileName) {
  const profile = profileDefinitions[profileName];
  return {
    extends: 'lighthouse:default',
    settings: {
      onlyCategories: ['performance'],
      throttlingMethod: 'simulate',
      formFactor: profile.formFactor,
      screenEmulation: profile.screenEmulation,
      throttling: profile.throttling,
    },
  };
}

function expectedRouteUrl(route) {
  return `http://${appHost}:${route.port}${route.pathname}`;
}

async function spawnAndCollect(executable, args, options, commandName) {
  checkCancellation();
  const child = spawnTracked(executable, args, options);
  let stdout = '';
  let stderr = '';
  child.stdout?.setEncoding('utf8');
  child.stderr?.setEncoding('utf8');
  child.stdout?.on('data', (chunk) => {
    stdout += chunk;
  });
  child.stderr?.on('data', (chunk) => {
    stderr += chunk;
  });
  const exit = await new Promise((resolveExit, rejectExit) => {
    child.once('error', rejectExit);
    child.once('exit', (code, signal) => resolveExit({ code, signal }));
  });
  checkCancellation();
  if (exit.code !== 0) {
    const failure = new Error(
      `${commandName} failed with exit ${String(exit.code)}${exit.signal ? ` (${exit.signal})` : ''}.`,
    );
    failure.stdout = stdout;
    failure.stderr = stderr;
    throw failure;
  }
  return { stdout, stderr, exitCode: exit.code };
}

async function writeCommandLog(directory, name, command, resultOrError) {
  const content = {
    command,
    stdout: resultOrError.stdout ?? '',
    stderr: resultOrError.stderr ?? '',
    exitCode: resultOrError.exitCode ?? null,
    error: resultOrError.message ?? null,
  };
  await writeFile(join(directory, `${name}.log.json`), `${JSON.stringify(content, null, 2)}\n`, 'utf8');
}

async function runNextBuild(directory, home, temporaryFiles, label) {
  const executable = process.execPath;
  const nextCli = join(directory, 'node_modules/next/dist/bin/next');
  const args = [nextCli, 'build', '--webpack'];
  const env = scrubbedEnvironment({ home, temporaryFiles });
  const command = commandDisplay(executable, args);
  commandHistory.push({ phase: `${label}-build`, command, cwd: directory });
  try {
    const result = await spawnAndCollect(executable, args, { cwd: directory, env }, `${label} production build`);
    await writeCommandLog(evidenceDirectory, `${label}-build`, command, result);
  } catch (error) {
    await writeCommandLog(evidenceDirectory, `${label}-build`, command, error);
    throw error;
  }
}

async function startNext(directory, port, home, temporaryFiles, label) {
  const executable = process.execPath;
  const nextCli = join(directory, 'node_modules/next/dist/bin/next');
  const args = [nextCli, 'start', '--hostname', appHost, '--port', String(port)];
  const child = spawnTracked(executable, args, {
    cwd: directory,
    env: scrubbedEnvironment({ home, temporaryFiles, port }),
  });
  child.stdout?.setEncoding('utf8');
  child.stderr?.setEncoding('utf8');
  child.stdout?.on('data', (chunk) => process.stdout.write(`[${label}] ${chunk}`));
  child.stderr?.on('data', (chunk) => process.stderr.write(`[${label}] ${chunk}`));
  child.once('error', () => {
    cancelled = true;
  });
  child.once('exit', (code, signal) => {
    if (!cleaning && !cancelled) {
      cancelled = true;
      process.stderr.write(`[${label}] production server exited unexpectedly (${String(code)}, ${String(signal)}).\n`);
    }
  });
  return child;
}

async function waitForExpectedStatuses(port, routes, label) {
  const expectedPaths = routes.filter((route) => route.port === port);
  assert(expectedPaths.length > 0, `No route inventory entry is declared for port ${port}.`);
  let lastError;
  for (let attempt = 0; attempt < 120; attempt += 1) {
    checkCancellation();
    try {
      const responses = await Promise.all(
        expectedPaths.map((route) => fetch(expectedRouteUrl(route), { redirect: 'manual' })),
      );
      const mismatches = responses
        .map((response, index) => `${expectedPaths[index].pathname} expected 200, got ${response.status}`)
        .filter((_, index) => responses[index].status !== 200);
      if (mismatches.length === 0) {
        return Object.fromEntries(expectedPaths.map((route) => [route.pathname, 200]));
      }
      lastError = new Error(mismatches.join('; '));
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 250));
  }
  throw new Error(`${label} on port ${port} did not become ready: ${lastError?.message ?? 'unknown error'}`);
}

async function listenReadinessServer() {
  readinessServer = createHttpServer((request, response) => {
    if (request.url === '/ready' && readinessPayload) {
      response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify(readinessPayload));
      return;
    }
    response.writeHead(404);
    response.end();
  });
  await new Promise((resolveListen, rejectListen) => {
    readinessServer.once('error', rejectListen);
    readinessServer.listen(readinessPort, appHost, resolveListen);
  });
}

async function assertLighthouseReadiness() {
  let lastError;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    checkCancellation();
    try {
      const response = await fetch(`http://${appHost}:${readinessPort}/ready`, { redirect: 'manual' });
      if (response.status !== 200) throw new Error(`Readiness expected 200, got ${response.status}.`);
      const body = await response.json();
      assert(sameJson(body, readinessPayload), 'Readiness payload differs from the verified route status inventory.');
      return;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 100));
  }
  throw new Error(
    `Readiness server did not respond on port ${readinessPort}: ${lastError?.message ?? 'unknown error'}`,
  );
}

async function runLighthouse(route, profileName, runNumber, configPath) {
  const url = expectedRouteUrl(route);
  const outputDirectory = join(evidenceDirectory, 'reports', route.id, profileName, `run-${runNumber}`);
  await mkdir(outputDirectory, { recursive: true });
  const outputBase = join(outputDirectory, 'lighthouse');
  const args = [
    'dlx',
    `lighthouse@${lighthouseVersion}`,
    url,
    `--chrome-path=${playwrightExecutable}`,
    `--config-path=${configPath}`,
    '--only-categories=performance',
    '--output=json',
    '--output=html',
    `--output-path=${outputBase}`,
  ];
  const env = scrubbedEnvironment({
    home: join(temporaryRoot, 'home-lighthouse'),
    temporaryFiles: join(temporaryRoot, 'tmp-lighthouse'),
  });
  const command = commandDisplay(resolvedPnpm, args);
  commandHistory.push({
    phase: 'lighthouse',
    route: route.id,
    profile: profileName,
    run: runNumber,
    command,
    outputDirectory: resolve(outputDirectory),
    cwd: sourceRoot,
  });
  try {
    const result = await spawnAndCollect(resolvedPnpm, args, { cwd: sourceRoot, env }, 'Lighthouse');
    await writeCommandLog(outputDirectory, 'lighthouse', command, result);
  } catch (error) {
    await writeCommandLog(outputDirectory, 'lighthouse', command, error);
    throw error;
  }

  const files = await readdir(outputDirectory);
  const jsonFiles = files.filter((file) => file.endsWith('.json') && file !== 'lighthouse.log.json');
  const htmlFiles = files.filter((file) => file.endsWith('.html'));
  assert(
    jsonFiles.length === 1 && htmlFiles.length === 1,
    `Lighthouse must create exactly one JSON and one HTML report for ${route.id}/${profileName}/run-${runNumber}.`,
  );
  const rawJsonPath = join(outputDirectory, jsonFiles[0]);
  const rawHtmlPath = join(outputDirectory, htmlFiles[0]);
  const report = JSON.parse(await readFile(rawJsonPath, 'utf8'));
  validateReport(report, route, profileName, url);
  const stableJsonPath = join(outputDirectory, `${route.id}-${profileName}-run-${runNumber}.json`);
  const stableHtmlPath = join(outputDirectory, `${route.id}-${profileName}-run-${runNumber}.html`);
  if (rawJsonPath !== stableJsonPath) await rename(rawJsonPath, stableJsonPath);
  if (rawHtmlPath !== stableHtmlPath) await rename(rawHtmlPath, stableHtmlPath);
  const score = report.categories.performance.score * 100;
  const record = {
    routeId: route.id,
    url,
    profile: profileName,
    run: runNumber,
    score,
    requestedUrl: report.requestedUrl,
    finalUrl: report.finalUrl,
    lighthouseVersion: report.lighthouseVersion,
    configSettings: report.configSettings,
    jsonReport: resolve(stableJsonPath),
    htmlReport: resolve(stableHtmlPath),
  };
  reportResults.push(record);
  await writeManifest('running');
}

function validateReport(report, route, profileName, expectedUrl) {
  assert(
    report.lighthouseVersion === lighthouseVersion,
    `Expected Lighthouse ${lighthouseVersion}; got ${report.lighthouseVersion}.`,
  );
  assert(report.requestedUrl === expectedUrl, `Report URL mismatch for ${route.id}: ${report.requestedUrl}.`);
  assert(report.finalUrl === expectedUrl, `Lighthouse redirected ${route.id} to ${report.finalUrl}.`);
  assert(
    sameJson(Object.keys(report.categories ?? {}).sort(), ['performance']),
    'Lighthouse report must contain only the Performance category.',
  );
  const expected = profileConfig(profileName).settings;
  const actual = report.configSettings;
  assert(
    actual && sameJson(actual.onlyCategories, expected.onlyCategories),
    'Lighthouse resolved categories differ from the approved performance-only setting.',
  );
  assert(
    actual.throttlingMethod === expected.throttlingMethod,
    'Lighthouse resolved throttling method differs from the approved profile.',
  );
  assert(
    actual.formFactor === expected.formFactor,
    'Lighthouse resolved form factor differs from the approved profile.',
  );
  assert(
    sameJson(actual.screenEmulation, expected.screenEmulation),
    'Lighthouse resolved screen emulation differs from the approved profile.',
  );
  assert(
    sameJson(actual.throttling, expected.throttling),
    'Lighthouse resolved throttling differs from the approved profile.',
  );
  const score = report.categories?.performance?.score;
  assert(
    typeof score === 'number' && Number.isFinite(score) && score >= 0 && score <= 1,
    'Lighthouse Performance score must be a number from 0 to 1.',
  );
}

function summarizeScores() {
  const summaries = [];
  for (const route of routeInventory) {
    for (const profile of Object.keys(profileDefinitions)) {
      const scores = reportResults
        .filter((result) => result.routeId === route.id && result.profile === profile)
        .map((result) => result.score)
        .sort((left, right) => left - right);
      if (scores.length !== runsPerRouteProfile) continue;
      const median = scores[1];
      summaries.push({
        routeId: route.id,
        profile,
        scores,
        median,
        threshold: performanceThreshold,
        passed: median >= performanceThreshold,
      });
    }
  }
  return summaries;
}

async function writeManifest(status, error = null) {
  if (!evidenceDirectory) return;
  const manifest = {
    status,
    error,
    routeInventory,
    profiles: profileDefinitions,
    expectedReportCount: routeInventory.length * Object.keys(profileDefinitions).length * runsPerRouteProfile,
    runsPerRouteProfile,
    performanceThreshold,
    summary: summarizeScores(),
    versions: {
      node: process.version,
      nodeExecutable: process.execPath,
      pnpm: pnpmVersion,
      pnpmVersionOutput,
      pnpmExecutable: resolvedPnpm,
      lighthouse: lighthouseVersion,
      lighthouseVersionOutput,
      next: '16.5.1',
      playwright: playwrightVersion,
      chromiumRevision,
      chromiumExecutable: playwrightExecutable,
      chromiumVersion: browserVersionOutput,
    },
    commands: commandHistory,
    reports: reportResults,
  };
  await writeFile(join(evidenceDirectory, 'run-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
}

async function main() {
  await assertPortsFree();
  temporaryRoot = await mkdtemp(join(tmpdir(), 'bluv-s1-performance-'));
  const bilingualDirectory = join(temporaryRoot, 'database-app');
  const englishOnlyDirectory = join(temporaryRoot, 'database-english-only-app');
  const temporaryPaths = [
    join(temporaryRoot, 'home-bilingual'),
    join(temporaryRoot, 'tmp-bilingual'),
    join(temporaryRoot, 'home-english-only'),
    join(temporaryRoot, 'tmp-english-only'),
    join(temporaryRoot, 'home-lighthouse'),
    join(temporaryRoot, 'tmp-lighthouse'),
  ];
  await Promise.all(temporaryPaths.map((path) => mkdir(path)));
  await assertVersionsAndBrowser(join(temporaryRoot, 'home-lighthouse'), join(temporaryRoot, 'tmp-lighthouse'));
  await ensureEvidenceDirectory();
  await copyDatabaseApplication(bilingualDirectory, false);
  await copyDatabaseApplication(englishOnlyDirectory, true);
  await writeFile(
    join(evidenceDirectory, 'config-desktop.json'),
    `${JSON.stringify(profileConfig('desktop'), null, 2)}\n`,
    'utf8',
  );
  await writeFile(
    join(evidenceDirectory, 'config-mobile.json'),
    `${JSON.stringify(profileConfig('mobile'), null, 2)}\n`,
    'utf8',
  );
  await writeManifest('prepared');

  const buildStarted = new Date().toISOString();
  await runNextBuild(
    bilingualDirectory,
    join(temporaryRoot, 'home-bilingual'),
    join(temporaryRoot, 'tmp-bilingual'),
    'bilingual',
  );
  await runNextBuild(
    englishOnlyDirectory,
    join(temporaryRoot, 'home-english-only'),
    join(temporaryRoot, 'tmp-english-only'),
    'english-only',
  );
  const buildFinished = new Date().toISOString();
  await writeFile(
    join(evidenceDirectory, 'build-window.json'),
    `${JSON.stringify({ buildStarted, buildFinished, mode: 'NODE_ENV=production, next build then next start' }, null, 2)}\n`,
    'utf8',
  );
  checkCancellation();

  const bilingualChild = await startNext(
    bilingualDirectory,
    3110,
    join(temporaryRoot, 'home-bilingual'),
    join(temporaryRoot, 'tmp-bilingual'),
    'database-app',
  );
  const englishOnlyChild = await startNext(
    englishOnlyDirectory,
    3111,
    join(temporaryRoot, 'home-english-only'),
    join(temporaryRoot, 'tmp-english-only'),
    'database-english-only-app',
  );
  const [bilingualStatuses, fallbackStatuses] = await Promise.all([
    waitForExpectedStatuses(3110, routeInventory, 'Bilingual production fixture'),
    waitForExpectedStatuses(3111, routeInventory, 'English-only production fixture'),
  ]);
  assert(
    bilingualChild.exitCode === null && bilingualChild.signalCode === null,
    'Bilingual production server exited before readiness.',
  );
  assert(
    englishOnlyChild.exitCode === null && englishOnlyChild.signalCode === null,
    'English-only production server exited before readiness.',
  );
  readinessPayload = {
    ready: true,
    expectedStatuses: {
      3110: Object.fromEntries(
        routeInventory.filter((route) => route.port === 3110).map((route) => [route.pathname, 200]),
      ),
      3111: Object.fromEntries(
        routeInventory.filter((route) => route.port === 3111).map((route) => [route.pathname, 200]),
      ),
    },
    actualStatuses: { 3110: bilingualStatuses, 3111: fallbackStatuses },
  };
  await listenReadinessServer();
  await assertLighthouseReadiness();

  for (const route of routeInventory) {
    for (const profileName of Object.keys(profileDefinitions)) {
      for (let runNumber = 1; runNumber <= runsPerRouteProfile; runNumber += 1) {
        checkCancellation();
        const configPath = join(evidenceDirectory, `config-${profileName}.json`);
        await runLighthouse(route, profileName, runNumber, configPath);
      }
    }
  }
  const summaries = summarizeScores();
  assert(
    summaries.length === routeInventory.length * Object.keys(profileDefinitions).length,
    'Expected exactly ten complete route/profile triplets.',
  );
  assert(reportResults.length === 30, `Expected 30 valid Lighthouse reports; collected ${reportResults.length}.`);
  const failedGates = summaries.filter((summary) => !summary.passed);
  await writeManifest(failedGates.length ? 'performance-threshold-failed' : 'complete');
  if (failedGates.length) {
    throw new Error(
      `Performance median threshold ${performanceThreshold} failed for: ${failedGates.map((item) => `${item.routeId}/${item.profile}=${item.median.toFixed(1)}`).join(', ')}.`,
    );
  }
}

process.once('SIGINT', () => {
  cancelled = true;
  void Promise.all([...childProcesses].map((child) => terminateChild(child)));
});
process.once('SIGTERM', () => {
  cancelled = true;
  void Promise.all([...childProcesses].map((child) => terminateChild(child)));
});

try {
  await main();
} catch (error) {
  process.stderr.write(`S1 Performance harness failed: ${error instanceof Error ? error.message : String(error)}\n`);
  if (evidenceDirectory)
    await writeManifest(cancelled ? 'cancelled' : 'failed', error instanceof Error ? error.message : String(error));
  process.exitCode = cancelled ? 130 : 1;
} finally {
  await cleanup();
}
