import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  applicationSourceAllowlist,
  assertExactInventory,
  filterDrizzleMigrationJournal,
  copyAllowlistedFiles,
  databaseContentAllowlist,
  databaseEnglishOnlyApplicationAllowlist,
  databaseEnglishOnlyContentAllowlist,
  databasePerformanceApplicationAllowlist,
  databasePerformanceEnglishOnlyApplicationAllowlist,
  databasePerformanceSourceAllowlist,
  guestProgressFixtureRoute,
  databasePreviewApplicationAllowlist,
  messageAllowlist,
  publicAllowlist,
  readerFixtureContentAllowlist,
  rootAllowlist,
  s0EmptyApplicationAllowlist,
  s0SampleApplicationAllowlist,
  s2AuthApplicationAllowlist,
  s2AuthGeneratedDependencyAllowlist,
  s2AuthGeneratedFixtureAllowlist,
  s2AuthSourceAllowlist,
  s1FixtureApplicationAllowlist,
  s1FixtureContentAllowlist,
} from './s1-preview-inventory.mjs';

const performanceRunnerSource = await readFile(join(process.cwd(), 'scripts/run-s1-performance-fixtures.mjs'), 'utf8');
assert.match(
  performanceRunnerSource,
  /await writeGuestProgressFixtureRoute\(destination\)/,
  'The performance fixture must materialize the allowlisted guest progress route before inventory validation.',
);
assert.match(
  performanceRunnerSource,
  /export const contentAssessmentReader: AssessmentReader/,
  'The generated performance composition must satisfy the current content barrel without assessment data.',
);
assert.match(
  performanceRunnerSource,
  /export async function getPublishedBookVersionContext/,
  'The generated performance composition must expose the current version-context export.',
);
assert.match(
  performanceRunnerSource,
  /export async function getPublishedBookSlugsById/,
  'The generated performance composition must expose the current book-slug lookup export.',
);

for (const source of [
  'src/i18n/identity-email.ts',
  'src/components/reader/server-lesson-completion.tsx',
  'src/components/public-header.tsx',
  'src/components/policies/policy-footer.tsx',
  'src/components/policies/policy-navigation.tsx',
  'src/modules/learning/client.ts',
  'src/modules/content/application/content-revision-hash.ts',
]) {
  assert.ok(applicationSourceAllowlist.includes(source), `The isolated S0/S1 app must include ${source}.`);
}
assert.ok(
  s1FixtureApplicationAllowlist.includes(guestProgressFixtureRoute),
  'S0/S1 lesson fixtures need a guest progress route that models the authenticated API returning 401.',
);
assert.ok(
  databasePerformanceSourceAllowlist.includes('src/modules/content/application/assessment-reader.ts'),
  'The S1 performance app needs the shared assessment type contract for the content barrel.',
);
assert.ok(
  databasePerformanceSourceAllowlist.includes('src/modules/content/application/published-book-version.ts'),
  'The S1 performance app needs the shared published-book type contract for the content barrel.',
);
assert.ok(
  !databasePerformanceSourceAllowlist.includes('src/modules/learning/index.ts'),
  'The S1 performance app must not copy the unused S2 database-backed learning facade.',
);
assert.deepEqual(
  databasePerformanceApplicationAllowlist.filter((path) => path.startsWith('content/books/database/')).sort(),
  databaseContentAllowlist.map((path) => `content/books/database/${path}`).sort(),
  'The bilingual S1 performance app must keep the one-lesson Database content boundary.',
);
assert.deepEqual(
  databasePerformanceEnglishOnlyApplicationAllowlist
    .filter((path) => path.startsWith('content/books/database/'))
    .sort(),
  databaseEnglishOnlyContentAllowlist.map((path) => `content/books/database/${path}`).sort(),
  'The fallback S1 performance app must keep the one-lesson English-only Database boundary.',
);

const generatedRepository = 'src/modules/content/infrastructure/e2e-fixture-repository.generated.ts';
const lessonSectionsHelper = 'src/modules/content/domain/lesson-sections.ts';
const excludedDraftLesson = 'content/books/database/en/lessons/02-draft.mdx';
const expectedDifference = ['vi/lessons/01-relational-foundations.mdx'];
const s2IdentityModuleSources = [
  'src/modules/identity/application/account-deletion.ts',
  'src/modules/identity/application/application-rate-limiter.ts',
  'src/modules/identity/application/email-sender.ts',
  'src/modules/identity/application/profile-locale.ts',
  'src/modules/identity/application/session-context.ts',
  'src/modules/identity/index.ts',
  'src/modules/identity/infrastructure/account-deletion-postgres.d.mts',
  'src/modules/identity/infrastructure/account-deletion-postgres.mjs',
  'src/modules/identity/infrastructure/account-deletion-repository.ts',
  'src/modules/identity/infrastructure/account-deletion-service.ts',
  'src/modules/identity/infrastructure/application-rate-limit-repository.ts',
  'src/modules/identity/infrastructure/application-rate-limit-service.ts',
  'src/modules/identity/infrastructure/auth-env.ts',
  'src/modules/identity/infrastructure/auth-rate-rules.ts',
  'src/modules/identity/infrastructure/auth-security-policy.ts',
  'src/modules/identity/infrastructure/auth.ts',
  'src/modules/identity/infrastructure/email-sender.ts',
  'src/modules/identity/infrastructure/github-user-info.ts',
  'src/modules/identity/infrastructure/profile-repository.ts',
  'src/modules/identity/infrastructure/profile-service.ts',
  'src/modules/identity/infrastructure/schema.ts',
];
const s2GeneratedFixtureRoutes = [
  'src/app/s2-test-fixtures/accounts/route.ts',
  'src/app/s2-test-fixtures/certificate-admin/clear/route.ts',
  'src/app/s2-test-fixtures/certificate-admin/grant/route.ts',
  'src/app/s2-test-fixtures/mail/clear/route.ts',
  'src/app/s2-test-fixtures/mail/route.ts',
  'src/app/s2-test-fixtures/rate-limits/clear/route.ts',
  'src/app/[locale]/s2-test-fixtures/github-entry/page.tsx',
];
const s2GeneratedDependencyFiles = [
  'src/modules/content/infrastructure/assessment-repository.ts',
  'src/modules/learning/infrastructure/certificate-progress-reader.ts',
  'src/modules/learning/infrastructure/lesson-mastery-service.ts',
];
assert.deepEqual(
  s2AuthSourceAllowlist.filter((path) => path.startsWith('src/modules/identity/')).sort(),
  s2IdentityModuleSources,
);
for (const source of [
  'src/modules/identity/application/account-deletion.ts',
  'src/modules/identity/application/application-rate-limiter.ts',
  'src/modules/identity/infrastructure/account-deletion-postgres.d.mts',
  'src/modules/identity/infrastructure/account-deletion-postgres.mjs',
  'src/modules/identity/infrastructure/account-deletion-repository.ts',
  'src/modules/identity/infrastructure/account-deletion-service.ts',
  'src/modules/identity/infrastructure/application-rate-limit-repository.ts',
  'src/modules/identity/infrastructure/application-rate-limit-service.ts',
]) {
  assert.ok(s2AuthApplicationAllowlist.includes(source), `S2 inventory must include ${source}`);
}
assert.deepEqual(s2AuthGeneratedFixtureAllowlist, s2GeneratedFixtureRoutes);
assert.deepEqual(s2AuthGeneratedDependencyAllowlist, s2GeneratedDependencyFiles);
for (const source of s2AuthGeneratedDependencyAllowlist) {
  assert.ok(s2AuthApplicationAllowlist.includes(source), `The S2 fixture must include generated dependency ${source}`);
}
const s2Journal = filterDrizzleMigrationJournal(
  JSON.parse(await readFile(join(process.cwd(), 'drizzle/meta/_journal.json'), 'utf8')),
  s2AuthApplicationAllowlist,
);
assert.equal(s2Journal.entries.length, 10, 'S2 fixture migration journal must stop at its allowlisted migrations.');
assert.equal(s2Journal.entries.at(-1)?.tag, '0009_material_thanos');
assert.deepEqual(
  s2Journal.entries.map((entry) => entry.idx),
  Array.from({ length: s2Journal.entries.length }, (_, index) => index),
);
assert.deepEqual(
  s2AuthApplicationAllowlist.filter((path) => path.startsWith('content/books/')),
  s1FixtureContentAllowlist.map((file) => `content/books/s1-fixture-book/${file}`),
);
assert.equal(
  s2AuthApplicationAllowlist.some((path) => path === '.env' || path.startsWith('.env.')),
  false,
);
assert.equal(s2AuthApplicationAllowlist.includes('src/modules/identity/private.ts'), false);
assert.equal(
  s2AuthApplicationAllowlist.some((path) => path.startsWith('src/app/s2-test-fixtures/database/')),
  false,
);
assert.deepEqual(
  databaseContentAllowlist.filter((file) => !databaseEnglishOnlyContentAllowlist.includes(file)),
  expectedDifference,
);
assert.deepEqual(
  databaseEnglishOnlyContentAllowlist.filter((file) => !databaseContentAllowlist.includes(file)),
  [],
);

const temporaryDirectory = await mkdtemp(join(tmpdir(), 'bluv-s1-preview-inventory-'));
const shortSocketDirectory = await mkdtemp('/tmp/bsv-');

async function writeInventory(directory, files) {
  for (const file of files) {
    const path = join(directory, file);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, `allowlisted fixture: ${file}\n`, 'utf8');
  }
}

async function writeBaseSource(directory) {
  await writeInventory(directory, [
    ...new Set([
      ...rootAllowlist,
      ...applicationSourceAllowlist,
      ...databasePerformanceSourceAllowlist,
      ...messageAllowlist,
      ...publicAllowlist,
    ]),
  ]);
  await writeInventory(directory, [
    'src/modules/identity/private.ts',
    'src/modules/content/infrastructure/unlisted-production-adapter.ts',
    'messages/unlisted-locale.json',
    'public/unlisted-production-asset.bin',
    'content/books/database/en/lessons/02-draft.mdx',
  ]);
}

async function assembleCopy({
  sourceRoot,
  destination,
  inventory,
  contentSource,
  contentDirectory,
  contentFiles,
  applicationFiles = applicationSourceAllowlist,
}) {
  await mkdir(destination);
  await copyAllowlistedFiles(sourceRoot, destination, [
    ...rootAllowlist,
    ...applicationFiles,
    ...messageAllowlist,
    ...publicAllowlist,
  ]);
  if (contentSource) {
    await copyAllowlistedFiles(contentSource, join(destination, contentDirectory), contentFiles);
  }
  await writeFile(join(destination, generatedRepository), 'export {};\n', 'utf8');
  await mkdir(dirname(join(destination, guestProgressFixtureRoute)), { recursive: true });
  await writeFile(
    join(destination, guestProgressFixtureRoute),
    'export function GET() { return new Response(null, { status: 401 }); }\n',
    'utf8',
  );
  const dependencyDirectory = join(temporaryDirectory, 'node_modules');
  await mkdir(dependencyDirectory, { recursive: true });
  await symlink(dependencyDirectory, join(destination, 'node_modules'), 'dir');
  await assertExactInventory(destination, inventory, { nodeModulesTarget: dependencyDirectory });
}

try {
  const sourceRoot = join(temporaryDirectory, 'checkout');
  await mkdir(sourceRoot);
  await writeBaseSource(sourceRoot);

  const readerSource = join(temporaryDirectory, 'reader-fixture-source');
  const s1Source = join(temporaryDirectory, 's1-fixture-source');
  const databaseSource = join(temporaryDirectory, 'database-source');
  await writeInventory(readerSource, readerFixtureContentAllowlist);
  await writeInventory(s1Source, s1FixtureContentAllowlist);
  await writeInventory(databaseSource, databaseContentAllowlist);
  await writeInventory(databaseSource, ['en/lessons/02-unlisted-draft.mdx', 'vi/quizzes/unlisted.json']);

  await assembleCopy({
    sourceRoot,
    destination: join(temporaryDirectory, 'empty-app'),
    inventory: s0EmptyApplicationAllowlist,
  });
  await assembleCopy({
    sourceRoot,
    destination: join(temporaryDirectory, 'sample-app'),
    inventory: s0SampleApplicationAllowlist,
    contentSource: readerSource,
    contentDirectory: 'content/books/e2e-sample-book',
    contentFiles: readerFixtureContentAllowlist,
  });
  const s1App = join(temporaryDirectory, 's1-app');
  await assembleCopy({
    sourceRoot,
    destination: s1App,
    inventory: s1FixtureApplicationAllowlist,
    contentSource: s1Source,
    contentDirectory: 'content/books/s1-fixture-book',
    contentFiles: s1FixtureContentAllowlist,
  });
  assert.equal(
    await readFile(join(s1App, lessonSectionsHelper), 'utf8'),
    `allowlisted fixture: ${lessonSectionsHelper}\n`,
  );
  assert.equal(
    await readFile(join(s1App, guestProgressFixtureRoute), 'utf8'),
    'export function GET() { return new Response(null, { status: 401 }); }\n',
  );
  await assert.rejects(readFile(join(s1App, excludedDraftLesson)), { code: 'ENOENT' });
  const fullCopy = join(temporaryDirectory, 'database-app');
  await assembleCopy({
    sourceRoot,
    destination: fullCopy,
    inventory: databasePreviewApplicationAllowlist,
    contentSource: databaseSource,
    contentDirectory: 'content/books/database',
    contentFiles: databaseContentAllowlist,
  });
  const englishOnlyCopy = join(temporaryDirectory, 'database-english-only-app');
  await assembleCopy({
    sourceRoot,
    destination: englishOnlyCopy,
    inventory: databaseEnglishOnlyApplicationAllowlist,
    contentSource: databaseSource,
    contentDirectory: 'content/books/database',
    contentFiles: databaseEnglishOnlyContentAllowlist,
  });
  const performanceCopy = join(temporaryDirectory, 'database-performance-app');
  await assembleCopy({
    sourceRoot,
    destination: performanceCopy,
    inventory: databasePerformanceApplicationAllowlist,
    contentSource: databaseSource,
    contentDirectory: 'content/books/database',
    contentFiles: databaseContentAllowlist,
    applicationFiles: databasePerformanceSourceAllowlist,
  });
  assert.equal(
    await readFile(join(performanceCopy, guestProgressFixtureRoute), 'utf8'),
    'export function GET() { return new Response(null, { status: 401 }); }\n',
  );
  await assert.rejects(readFile(join(performanceCopy, 'src/modules/learning/index.ts')), { code: 'ENOENT' });
  const performanceEnglishOnlyCopy = join(temporaryDirectory, 'database-performance-english-only-app');
  await assembleCopy({
    sourceRoot,
    destination: performanceEnglishOnlyCopy,
    inventory: databasePerformanceEnglishOnlyApplicationAllowlist,
    contentSource: databaseSource,
    contentDirectory: 'content/books/database',
    contentFiles: databaseEnglishOnlyContentAllowlist,
    applicationFiles: databasePerformanceSourceAllowlist,
  });

  await assert.rejects(
    copyAllowlistedFiles(sourceRoot, join(temporaryDirectory, 'missing-source-copy'), ['src/not-present.ts']),
    /Required allowlisted source is missing/,
  );
  await writeFile(join(fullCopy, 'unexpected.txt'), 'must be rejected\n', 'utf8');
  const nodeModulesTarget = join(temporaryDirectory, 'node_modules');
  await assert.rejects(
    assertExactInventory(fullCopy, databasePreviewApplicationAllowlist, { nodeModulesTarget }),
    /unexpected: unexpected\.txt/,
  );
  await rm(join(fullCopy, 'unexpected.txt'));
  await rm(join(fullCopy, 'content/books/database/vi/lessons/01-relational-foundations.mdx'));
  await assert.rejects(
    assertExactInventory(fullCopy, databasePreviewApplicationAllowlist, { nodeModulesTarget }),
    /missing:/,
  );
  await assertExactInventory(englishOnlyCopy, databaseEnglishOnlyApplicationAllowlist, { nodeModulesTarget });
  await assertExactInventory(performanceCopy, databasePerformanceApplicationAllowlist, { nodeModulesTarget });
  await assertExactInventory(performanceEnglishOnlyCopy, databasePerformanceEnglishOnlyApplicationAllowlist, {
    nodeModulesTarget,
  });

  const symlinkSource = join(temporaryDirectory, 'symlink-source');
  const symlinkTarget = join(temporaryDirectory, 'symlink-target.ts');
  await writeFile(symlinkTarget, 'not allowed\n', 'utf8');
  await mkdir(symlinkSource);
  await symlink(symlinkTarget, join(symlinkSource, 'linked.ts'));
  await assert.rejects(
    copyAllowlistedFiles(symlinkSource, join(temporaryDirectory, 'symlink-copy'), ['linked.ts']),
    /Symlinks are forbidden/,
  );

  const unexpectedLink = join(englishOnlyCopy, 'src/unexpected-link.ts');
  await symlink(symlinkTarget, unexpectedLink);
  await assert.rejects(
    assertExactInventory(englishOnlyCopy, databaseEnglishOnlyApplicationAllowlist, { nodeModulesTarget }),
    /Unexpected symlink or special file/,
  );

  const badNodeModulesApp = join(temporaryDirectory, 'bad-node-modules-app');
  await mkdir(badNodeModulesApp);
  await symlink(symlinkTarget, join(badNodeModulesApp, 'node_modules'), 'dir');
  await assert.rejects(
    assertExactInventory(badNodeModulesApp, [], { nodeModulesTarget }),
    /node_modules link does not match/,
  );

  const specialFilePath = join(shortSocketDirectory, 'socket');
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(specialFilePath, resolve);
  });
  await assert.rejects(assertExactInventory(shortSocketDirectory, []), /Unexpected symlink or special file/);
  await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
} finally {
  await rm(shortSocketDirectory, { recursive: true, force: true });
  await rm(temporaryDirectory, { recursive: true, force: true });
}

process.stdout.write(
  'Isolated fixture inventory checks cover exact S0/S1/S2 and S1 performance app inventories, enforce the S2 identity and published-data allowlists, and reject missing, extra, and symlinked sources or destinations.\n',
);
