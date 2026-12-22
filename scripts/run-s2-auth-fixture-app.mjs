import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { createServer as createHttpServer } from 'node:http';
import { access, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomBytes } from 'node:crypto';
import { Pool } from 'pg';
import {
  assertExactInventory,
  copyAllowlistedFiles,
  filterDrizzleMigrationJournal,
  s1FixtureContentAllowlist,
  s2AuthApplicationAllowlist,
  s2AuthGeneratedDependencyAllowlist,
  s2AuthGeneratedFixtureAllowlist,
  s3QuizGeneratedDependencyAllowlist,
  s4CertificateApplicationAllowlist,
  s3QuizApplicationAllowlist,
} from './s1-preview-inventory.mjs';
import { writeS2AuthFixtureFiles } from './s2-auth-fixture-files.mjs';
import { pipeRedactedOutput } from './s2-auth-log-redaction.mjs';
import { s3QuizFixture, seedS3QuizFixture } from './s3-quiz-fixture-data.mjs';

const sourceRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const host = '127.0.0.1';
const appPort = 3210;
const readinessPort = 3215;
const postgresBinDirectory = '/Library/PostgreSQL/17/bin';
const fixtureBookId = 's1-fixture-book-id';
const fixtureBookSlug = 's1-fixture-book';
const fixtureContentVersionId = '20000000-0000-4000-8000-000000000001';
const fixtureLessonVersionId = '20000000-0000-4000-8000-000000000002';
const s4CertificateMode = process.env.BLUV_FIXTURE_MODE === 's4-certificate';
const s3QuizMode = process.env.BLUV_FIXTURE_MODE === 's3-quiz' || s4CertificateMode;
const fixtureName = s4CertificateMode ? 'S4 certificate' : s3QuizMode ? 'S3 quiz' : 'S2 auth';
const appStartupTimeoutMs = s3QuizMode ? 300_000 : 120_000;
const appStartupRequestTimeoutMs = s3QuizMode ? 180_000 : 60_000;
let temporaryRoot;
let postgresDataDirectory;
let postgresSocketDirectory;
let postgresEnvironment;
let postgresInitialized = false;
let nextProcess;
let nextProcessFailure;
let readinessServer;
let appReady = false;
let shuttingDown = false;
let resolveShutdown;
const startupAbortController = new AbortController();
const shutdownSignal = new Promise((resolve) => {
  resolveShutdown = resolve;
});

function requestShutdown() {
  shuttingDown = true;
  startupAbortController.abort();
  resolveShutdown();
}

function assertNotShuttingDown() {
  if (shuttingDown) throw new Error(`${fixtureName} fixture shutdown was requested during startup.`);
}

process.once('SIGTERM', requestShutdown);
process.once('SIGINT', requestShutdown);

function runCommand(command, args, { cwd = sourceRoot, env = process.env, capture = false } = {}) {
  const result = spawnSync(command, args, {
    cwd,
    env,
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const detail = capture ? `${result.stdout ?? ''}${result.stderr ?? ''}`.trim() : '';
    const signal = result.signal ? ` after ${result.signal}` : '';
    const spawnError = result.error instanceof Error ? `: ${result.error.message}` : '';
    throw new Error(
      `${command} exited with status ${result.status ?? 'unknown'}${signal}${detail ? `: ${detail}` : spawnError}`,
    );
  }
  return capture ? (result.stdout ?? '').trim() : '';
}

async function assertPortFree(port) {
  await new Promise((resolveListen, rejectListen) => {
    const probe = createServer();
    probe.once('error', () => rejectListen(new Error(`Required ${fixtureName} fixture port ${port} is occupied.`)));
    probe.listen(port, host, () => probe.close((error) => (error ? rejectListen(error) : resolveListen())));
  });
}

function sleep(milliseconds) {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, milliseconds));
}

function fixtureEnvironment(databaseURL) {
  return {
    PATH: [dirname(process.execPath), process.env.PATH ?? '/usr/bin:/bin'].join(':'),
    HOME: temporaryRoot,
    TMPDIR: temporaryRoot,
    LANG: 'C.UTF-8',
    LC_ALL: 'C.UTF-8',
    TZ: 'UTC',
    NODE_ENV: 'development',
    CI: '1',
    NEXT_TELEMETRY_DISABLED: '1',
    HOSTNAME: host,
    PORT: String(appPort),
    DATABASE_URL: databaseURL,
    REDIS_URL: 'redis://127.0.0.1:1/1',
    BETTER_AUTH_URL: `http://${host}:${appPort}`,
    BETTER_AUTH_SECRET: randomBytes(32).toString('base64url'),
  };
}

async function verifyProductionGraphHasNoCaptureFixture() {
  const adapter = await readFile(join(sourceRoot, 'src/modules/identity/infrastructure/email-sender.ts'), 'utf8');
  if (!adapter.includes('email_sender_not_configured') || /appendFile|captured|s2-test-fixtures/.test(adapter)) {
    throw new Error('The production email adapter must remain unconfigured and capture-free.');
  }
  const generatedRoute = join(sourceRoot, 'src/app/s2-test-fixtures/mail/route.ts');
  try {
    await access(generatedRoute);
    throw new Error('The test-only mail route must not exist in the production source graph.');
  } catch (error) {
    if (error instanceof Error && error.message.includes('must not exist')) throw error;
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT') return;
    throw error;
  }
}

async function createIsolatedApplication() {
  const applicationAllowlist = s4CertificateMode
    ? s4CertificateApplicationAllowlist
    : s3QuizMode
      ? s3QuizApplicationAllowlist
      : s2AuthApplicationAllowlist;
  const generated = new Set([
    ...s2AuthGeneratedFixtureAllowlist,
    ...(!s3QuizMode ? s2AuthGeneratedDependencyAllowlist : []),
    ...(s3QuizMode && !s4CertificateMode ? s3QuizGeneratedDependencyAllowlist : []),
  ]);
  const fixtureFiles = new Set(s1FixtureContentAllowlist.map((file) => `content/books/${fixtureBookSlug}/${file}`));
  const productionFiles = applicationAllowlist.filter((file) => !generated.has(file) && !fixtureFiles.has(file));
  await mkdir(temporaryRoot, { recursive: true });
  await copyAllowlistedFiles(sourceRoot, temporaryRoot, productionFiles);
  const migrationJournalPath = join(temporaryRoot, 'drizzle/meta/_journal.json');
  const migrationJournal = JSON.parse(await readFile(migrationJournalPath, 'utf8'));
  await writeFile(
    migrationJournalPath,
    `${JSON.stringify(filterDrizzleMigrationJournal(migrationJournal, applicationAllowlist), null, 2)}\n`,
    'utf8',
  );

  const fixtureRoot = join(sourceRoot, 'tests/fixtures/e2e-s1');
  const fixtureDirectory = join(temporaryRoot, 'content/books', fixtureBookSlug);
  await copyAllowlistedFiles(fixtureRoot, fixtureDirectory, s1FixtureContentAllowlist);
  await symlink(join(sourceRoot, 'node_modules'), join(temporaryRoot, 'node_modules'), 'dir');
  await writeS2AuthFixtureFiles(temporaryRoot, {
    includeS2DependencyStubs: !s3QuizMode,
    includeS3DependencyStub: s3QuizMode && !s4CertificateMode,
    includeS3QuizDependencyStub: s3QuizMode && !s4CertificateMode,
  });
  await bypassLocaleMiddlewareForFixtureRoutes();
  assertNotShuttingDown();

  const manifest = JSON.parse(await readFile(join(fixtureDirectory, 'book.json'), 'utf8'));
  if (manifest.status !== 'published' || manifest.id !== fixtureBookId || manifest.slug !== fixtureBookSlug) {
    throw new Error(`The ${fixtureName} navigation fixture must preserve the existing published S1 fixture manifest.`);
  }
  await assertExactInventory(temporaryRoot, applicationAllowlist, {
    nodeModulesTarget: join(sourceRoot, 'node_modules'),
  });
  const captureDirectory = join(temporaryRoot, '.s2-capture');
  await mkdir(captureDirectory, { mode: 0o700 });
  await writeFile(join(captureDirectory, 'emails.jsonl'), '', 'utf8');
}

async function bypassLocaleMiddlewareForFixtureRoutes() {
  const proxyPath = join(temporaryRoot, 'src/proxy.ts');
  const proxySource = await readFile(proxyPath, 'utf8');
  const currentExpression = "path === '/api' || path.startsWith('/api/')";
  const fixtureExpression = `${currentExpression} || path === '/s2-test-fixtures' || path.startsWith('/s2-test-fixtures/')`;
  if (!proxySource.includes(currentExpression))
    throw new Error('Could not isolate the test-only fixture routes from locale rewriting.');
  await writeFile(proxyPath, proxySource.replace(currentExpression, fixtureExpression), 'utf8');
}

async function startPostgres() {
  const initdb = join(postgresBinDirectory, 'initdb');
  const pgCtl = join(postgresBinDirectory, 'pg_ctl');
  const postgres = join(postgresBinDirectory, 'postgres');
  postgresDataDirectory = join(temporaryRoot, 'postgres-data');
  postgresSocketDirectory = join(temporaryRoot, 'postgres-socket');
  postgresEnvironment = {
    PATH: [postgresBinDirectory, dirname(process.execPath), '/usr/bin', '/bin', '/usr/sbin', '/sbin'].join(':'),
    HOME: temporaryRoot,
    TMPDIR: temporaryRoot,
    LANG: 'C',
    LC_ALL: 'C',
    TZ: 'UTC',
  };
  const version = runCommand(postgres, ['--version'], { env: postgresEnvironment, capture: true });
  if (!version.includes('17.4')) throw new Error(`Expected PostgreSQL 17.4 binaries, received ${version}.`);
  runCommand(
    initdb,
    [
      '--no-instructions',
      '--username=fixture',
      '--auth-local=trust',
      '--auth-host=reject',
      '--encoding=UTF8',
      '--locale=C',
      '-D',
      postgresDataDirectory,
    ],
    { env: postgresEnvironment, capture: true },
  );
  postgresInitialized = true;
  await mkdir(postgresSocketDirectory, { mode: 0o700 });
  const startOutput = runCommand(
    pgCtl,
    [
      '-D',
      postgresDataDirectory,
      '-l',
      join(temporaryRoot, 'postgres.log'),
      '-o',
      `-c listen_addresses='' -c unix_socket_directories='${postgresSocketDirectory}' -c unix_socket_permissions=0700`,
      '-w',
      '-t',
      '10',
      'start',
    ],
    { env: postgresEnvironment, capture: true },
  );
  if (startOutput) process.stdout.write(`${startOutput}\n`);
  process.stdout.write(`Started isolated PostgreSQL ${version} with TCP listening disabled.\n`);
}

async function verifyPostgresSocket(databaseURL) {
  const pool = new Pool({ connectionString: databaseURL, connectionTimeoutMillis: 1_000 });
  try {
    const result = await pool.query('select inet_server_addr()::text as address');
    if (result.rows[0]?.address !== null) {
      throw new Error('The S2 test database accepted a TCP connection instead of the private Unix socket.');
    }
  } finally {
    await pool.end();
  }
}

async function applyMigrationsAndSeed(databaseURL, env) {
  const migrationOutput = runCommand(
    process.execPath,
    [join(sourceRoot, 'node_modules/drizzle-kit/bin.cjs'), 'migrate'],
    { cwd: temporaryRoot, env, capture: true },
  );
  if (migrationOutput) process.stdout.write(`${migrationOutput}\n`);
  const pool = new Pool({ connectionString: databaseURL, connectionTimeoutMillis: 1_000 });
  try {
    await pool.query(
      'insert into books (id, slug, sort_order, level, status, prerequisites) values ($1, $2, $3, $4, $5, $6::jsonb)',
      [fixtureBookId, fixtureBookSlug, 1, 'beginner', 'published', '[]'],
    );
    await pool.query(
      'insert into book_translations (book_id, locale, title, description, roadmap, is_fallback) values ($1, $2, $3, $4, $5, $6), ($1, $7, $8, $9, $10, $11)',
      [
        fixtureBookId,
        'en',
        'Synthetic fixture book',
        'A published fixture for the account navigation test.',
        'Fixture roadmap',
        false,
        'vi',
        'Sách kiểm thử',
        'Nội dung kiểm thử điều hướng tài khoản.',
        'Lộ trình kiểm thử',
        false,
      ],
    );
    if (!s3QuizMode) {
      const lessonRevisionHash = runCommand(
        process.execPath,
        [
          join(sourceRoot, 'node_modules/.pnpm/tsx@4.23.15/node_modules/tsx/dist/cli.mjs'),
          join(sourceRoot, 'scripts/canonical-fixture-revision.ts'),
        ],
        { cwd: temporaryRoot, env, capture: true },
      );
      if (!/^[a-f0-9]{64}$/.test(lessonRevisionHash)) {
        throw new Error('The S2 fixture produced an invalid canonical lesson revision hash.');
      }
      const sha256 = (value) => createHash('sha256').update(value, 'utf8').digest('hex');
      await pool.query(
        `insert into content_versions (id, book_id, version, content_hash, source_revision, snapshot)
         values ($1, $2, 1, $3, 's2-e2e-fixture', $4::jsonb)`,
        [fixtureContentVersionId, fixtureBookId, sha256('s2-fixture-content-v1'), JSON.stringify({ fixture: true })],
      );
      await pool.query(
        `insert into lesson_versions
           (id, content_version_id, lesson_id, lesson_order, source_hash, content_revision_hash)
         values ($1, $2, '01-guest-progress', 1, $3, $4)`,
        [fixtureLessonVersionId, fixtureContentVersionId, sha256('s2-fixture-source'), lessonRevisionHash],
      );
    }
    if (s3QuizMode) {
      const lessonRevisionHash = runCommand(
        process.execPath,
        [
          join(sourceRoot, 'node_modules/.pnpm/tsx@4.23.15/node_modules/tsx/dist/cli.mjs'),
          join(temporaryRoot, 'scripts/canonical-fixture-revision.ts'),
        ],
        { cwd: temporaryRoot, env, capture: true },
      );
      if (!/^[a-f0-9]{64}$/.test(lessonRevisionHash)) {
        throw new Error('The quiz fixture produced an invalid canonical lesson revision hash.');
      }
      await seedS3QuizFixture(pool, { lessonRevisionHash });
    }
  } finally {
    await pool.end();
  }
}

async function waitForApp() {
  const deadline = Date.now() + appStartupTimeoutMs;
  const warmedScripts = new Set();
  const origin = `http://${host}:${appPort}`;

  function startupSignal() {
    return AbortSignal.any([
      startupAbortController.signal,
      AbortSignal.timeout(Math.max(1, Math.min(appStartupRequestTimeoutMs, deadline - Date.now()))),
    ]);
  }

  function startupRequests() {
    const requests = [];
    for (const locale of ['en', 'vi']) {
      requests.push(
        { path: `/${locale}/account/sign-up` },
        { path: `/${locale}/account/sign-in` },
        { path: `/${locale}/account/verification?email_verified=true` },
      );
      if (!s3QuizMode) continue;

      const lessonId = '01-guest-progress';
      requests.push(
        { path: `/${locale}/books/${s3QuizFixture.bookSlug}/lessons/${lessonId}` },
        { path: `/${locale}/books/${s3QuizFixture.bookSlug}/lessons/${lessonId}/quiz` },
        { path: `/${locale}/books/${s3QuizFixture.bookSlug}/final-test` },
        { path: `/${locale}/theme-bootstrap.js` },
        {
          path: `/${locale}/api/auth/sign-up`,
          method: 'POST',
          headers: { origin, 'content-type': 'application/json' },
          body: '{}',
        },
        {
          path: `/${locale}/api/auth/sign-in`,
          method: 'POST',
          headers: { origin, 'content-type': 'application/json' },
          body: '{}',
        },
        {
          path: `/${locale}/api/assessments/${s3QuizFixture.assessmentId}/sessions`,
          method: 'POST',
          headers: { origin, 'content-type': 'application/json' },
          body: '{}',
        },
        { path: `/${locale}/api/assessments/${s3QuizFixture.assessmentId}/history` },
        {
          path: `/${locale}/api/assessments/${s3QuizFixture.finalAssessmentId}/sessions`,
          method: 'POST',
          headers: { origin, 'content-type': 'application/json' },
          body: '{}',
        },
        { path: `/${locale}/api/assessments/${s3QuizFixture.finalAssessmentId}/history` },
        {
          path: `/${locale}/api/assessment-sessions/00000000-0000-4000-8000-000000000000/submit`,
          method: 'POST',
          headers: { origin, 'content-type': 'application/json' },
          body: '{"answers":[]}',
        },
      );
      if (s4CertificateMode) {
        const certificateId = '00000000-0000-4000-8000-000000000000';
        requests.push(
          { path: '/s2-test-fixtures/certificate-admin/clear', method: 'POST' },
          { path: '/s2-test-fixtures/certificate-admin/grant', method: 'POST' },
          { path: `/${locale}/account/certificates` },
          { path: `/${locale}/api/certificates` },
          {
            path: `/${locale}/api/certificates/${fixtureBookId}`,
            method: 'POST',
            headers: { origin, 'content-type': 'application/json' },
            body: '{}',
          },
          { path: `/${locale}/api/certificates/${certificateId}/download` },
          {
            path: `/${locale}/api/certificates/${certificateId}/share`,
            method: 'POST',
            headers: { origin, 'content-type': 'application/json' },
            body: '{}',
          },
          {
            path: `/${locale}/api/certificates/${certificateId}/revoke`,
            method: 'POST',
            headers: { origin, 'content-type': 'application/json' },
            body: '{"reason":"Synthetic test reason"}',
          },
        );
      }
    }
    if (s3QuizMode) {
      requests.push(
        { path: `/s2-test-fixtures/mail` },
        { path: `/s2-test-fixtures/mail/clear`, method: 'POST' },
        { path: `/s2-test-fixtures/rate-limits/clear`, method: 'POST' },
        {
          path: `/api/progress?bookId=${encodeURIComponent(s3QuizFixture.bookId)}&lessonId=01-guest-progress`,
        },
        {
          path: '/api/progress/01-guest-progress',
          method: 'PUT',
          headers: { origin, 'content-type': 'application/json' },
          body: '{}',
        },
      );
    }
    return requests;
  }

  async function warmRoute(request) {
    const response = await fetch(`${origin}${request.path}`, {
      method: request.method ?? 'GET',
      headers: request.headers,
      body: request.body,
      signal: startupSignal(),
    });
    const responseUrl = new URL(response.url);
    if (response.status === 404 || response.status >= 500) {
      await response.arrayBuffer();
      return false;
    }

    if (response.headers.get('content-type')?.includes('text/html')) {
      const html = await response.text();
      const scriptPaths = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)]
        .map((match) => match[1])
        .filter((src) => src?.startsWith('/_next/static/chunks/'));
      for (const scriptPath of scriptPaths) {
        if (warmedScripts.has(scriptPath)) continue;
        const scriptResponse = await fetch(`${origin}${scriptPath}`, { signal: startupSignal() });
        if (!scriptResponse.ok) {
          await scriptResponse.arrayBuffer();
          return false;
        }
        await scriptResponse.arrayBuffer();
        warmedScripts.add(scriptPath);
      }
    } else {
      await response.arrayBuffer();
    }
    process.stdout.write(`Warmed ${request.method ?? 'GET'} ${responseUrl.pathname}: ${response.status}\n`);
    return true;
  }

  while (Date.now() < deadline) {
    assertNotShuttingDown();
    if (nextProcessFailure) throw nextProcessFailure;
    if (nextProcess?.exitCode !== null && nextProcess?.exitCode !== undefined) {
      throw new Error(`The isolated Next app exited early with status ${nextProcess.exitCode}.`);
    }
    let routesReady = true;
    for (const request of startupRequests()) {
      try {
        routesReady = await warmRoute(request);
        if (!routesReady) break;
      } catch {
        routesReady = false;
        break;
      }
    }
    if (routesReady) return;
    await sleep(300);
  }
  throw new Error('The isolated Next app did not become ready on port 3210.');
}

async function startReadinessServer() {
  readinessServer = createHttpServer((request, response) => {
    if (request.url === '/ready' && appReady) {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end('{"ready":true}');
      return;
    }
    response.writeHead(503);
    response.end();
  });
  await new Promise((resolveListen, rejectListen) => {
    readinessServer.once('error', rejectListen);
    readinessServer.listen(readinessPort, host, resolveListen);
  });
}

function signalProcessGroup(child, signal) {
  if (!child?.pid) return;
  try {
    process.kill(-child.pid, signal);
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ESRCH') return;
    throw error;
  }
}

async function stopChild(child) {
  if (!child?.pid) return;
  signalProcessGroup(child, 'SIGTERM');
  await Promise.race([
    child.exitCode !== null || child.signalCode !== null
      ? Promise.resolve()
      : new Promise((resolveExit) => child.once('exit', resolveExit)),
    sleep(5_000),
  ]);
  signalProcessGroup(child, 'SIGKILL');
}

async function cleanup() {
  appReady = false;
  if (readinessServer) {
    readinessServer.closeAllConnections();
    await new Promise((resolveClose) => readinessServer.close(resolveClose));
  }
  await stopChild(nextProcess);
  await assertPortFree(appPort);
  await assertPortFree(readinessPort);
  if (postgresDataDirectory && postgresInitialized) {
    const pgCtl = join(postgresBinDirectory, 'pg_ctl');
    const status = spawnSync(pgCtl, ['-D', postgresDataDirectory, 'status'], {
      encoding: 'utf8',
      env: postgresEnvironment,
    });
    if (status.error) throw status.error;
    if (status.status !== 0 && status.status !== 3) {
      throw new Error(`Could not determine isolated PostgreSQL status: ${(status.stderr ?? '').trim()}`);
    }
    if (status.status === 0) {
      const stopOutput = runCommand(pgCtl, ['-D', postgresDataDirectory, '-m', 'fast', '-w', 'stop'], {
        env: postgresEnvironment,
        capture: true,
      });
      if (stopOutput) process.stdout.write(`${stopOutput}\n`);
    }
    const afterStop = spawnSync(pgCtl, ['-D', postgresDataDirectory, 'status'], {
      encoding: 'utf8',
      env: postgresEnvironment,
    });
    if (afterStop.error) throw afterStop.error;
    if (afterStop.status !== 3) {
      throw new Error(
        `The isolated ${fixtureName} PostgreSQL cluster did not stop: ${(afterStop.stderr ?? '').trim()}`,
      );
    }
    process.stdout.write(
      `Stopped isolated PostgreSQL for ${fixtureName} and confirmed its temporary cluster is offline.\n`,
    );
  }
  if (temporaryRoot) await rm(temporaryRoot, { recursive: true, force: true });
}

async function main() {
  if (process.versions.node !== '24.24.0') throw new Error(`The ${fixtureName} fixture requires Node 24.24.0.`);
  await verifyProductionGraphHasNoCaptureFixture();
  assertNotShuttingDown();
  await assertPortFree(appPort);
  await assertPortFree(readinessPort);
  assertNotShuttingDown();
  temporaryRoot = await mkdtemp(
    join(
      await realpath('/tmp'),
      s4CertificateMode ? 'bluv-s4-certificate-' : s3QuizMode ? 'bluv-s3-quiz-' : 'bluv-s2-auth-',
    ),
  );
  process.stdout.write(`${fixtureName} fixture root: ${temporaryRoot}\n`);
  assertNotShuttingDown();
  await createIsolatedApplication();

  assertNotShuttingDown();
  await startPostgres();

  assertNotShuttingDown();
  if (!postgresSocketDirectory) throw new Error('The isolated PostgreSQL socket directory was not initialized.');
  runCommand(
    join(postgresBinDirectory, 'createdb'),
    ['--host', postgresSocketDirectory, '--username', 'fixture', 'fixture'],
    {
      env: postgresEnvironment,
      capture: true,
    },
  );
  const database = new URL('postgresql://fixture@localhost/fixture');
  database.searchParams.set('host', postgresSocketDirectory);
  const env = fixtureEnvironment(database.toString());
  assertNotShuttingDown();
  await verifyPostgresSocket(database.toString());
  assertNotShuttingDown();
  await applyMigrationsAndSeed(database.toString(), env);
  assertNotShuttingDown();
  await startReadinessServer();
  assertNotShuttingDown();
  nextProcess = spawn(
    process.execPath,
    [
      join(sourceRoot, 'node_modules/next/dist/bin/next'),
      'dev',
      '--webpack',
      '--hostname',
      host,
      '--port',
      String(appPort),
    ],
    { cwd: temporaryRoot, detached: true, env, stdio: ['inherit', 'pipe', 'pipe'] },
  );
  pipeRedactedOutput(nextProcess.stdout, process.stdout);
  pipeRedactedOutput(nextProcess.stderr, process.stderr);
  nextProcess.once('error', (error) => {
    nextProcessFailure = error;
    if (appReady) process.kill(process.pid, 'SIGTERM');
  });
  nextProcess.once('exit', (code) => {
    if (appReady && code !== null) process.kill(process.pid, 'SIGTERM');
  });
  process.stdout.write(`S2 Next process group: ${nextProcess.pid}\n`);
  await waitForApp();
  appReady = true;
  if (shuttingDown) return;
  await shutdownSignal;
}

try {
  await main();
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
} finally {
  await cleanup();
}
