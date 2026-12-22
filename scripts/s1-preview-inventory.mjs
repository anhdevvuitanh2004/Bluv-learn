import { copyFile, lstat, mkdir, readdir, readlink } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

export const rootAllowlist = [
  'package.json',
  'pnpm-lock.yaml',
  '.npmrc',
  'tsconfig.json',
  'next.config.ts',
  'postcss.config.mjs',
];

// Shared by every isolated S0/S1 app. Keep this list literal and review changes as source exposure.
export const applicationSourceAllowlist = [
  'src/app/[locale]/books/[slug]/lessons/[lesson]/page.tsx',
  'src/app/[locale]/books/[slug]/page.tsx',
  'src/app/[locale]/error.tsx',
  'src/app/[locale]/layout.tsx',
  'src/app/[locale]/not-found.tsx',
  'src/app/[locale]/page.tsx',
  'src/app/[locale]/theme-bootstrap.js/route.ts',
  'src/app/api/health/route.ts',
  'src/app/globals.css',
  'src/app/layout.tsx',
  'src/app/page.tsx',
  'src/components/lesson-body.tsx',
  'src/components/locale-document-attributes.tsx',
  'src/components/policies/policy-footer.tsx',
  'src/components/policies/policy-navigation.tsx',
  'src/components/reader/book-search.tsx',
  'src/components/reader/code-copy-button.tsx',
  'src/components/reader/code-overflow-hint.tsx',
  'src/components/reader/completion-state.ts',
  'src/components/reader/guest-progress-panel.tsx',
  'src/components/reader/lesson-completion.tsx',
  'src/components/reader/lesson-content.tsx',
  'src/components/reader/overview-locale-switch.tsx',
  'src/components/reader/overview-search-context.tsx',
  'src/components/reader/progress-status-message.tsx',
  'src/components/reader/reader.module.css',
  'src/components/reader/roadmap-content.tsx',
  'src/components/reader/search.ts',
  'src/components/reader/server-lesson-completion.tsx',
  'src/components/public-header.tsx',
  'src/components/route-focus.tsx',
  'src/components/theme-bootstrap.tsx',
  'src/components/theme-preference.ts',
  'src/components/theme-toggle.tsx',
  'src/i18n/index.ts',
  'src/i18n/identity-email.ts',
  'src/i18n/request.ts',
  'src/i18n/routing.ts',
  'src/modules/content/application/content-queries.ts',
  'src/modules/content/application/content-reader.ts',
  'src/modules/content/application/content-revision-hash.ts',
  'src/modules/content/application/get-lesson.ts',
  'src/modules/content/application/list-published-books.ts',
  'src/modules/content/client.ts',
  'src/modules/content/domain/constants.ts',
  'src/modules/content/domain/prerequisites.ts',
  'src/modules/content/domain/lesson-sections.ts',
  'src/modules/content/index.ts',
  'src/modules/content/infrastructure/composition.ts',
  'src/modules/content/infrastructure/content-files.tsx',
  'src/modules/content/infrastructure/repository.ts',
  'src/modules/content/infrastructure/schema.ts',
  'src/modules/content/schemas.ts',
  'src/modules/learning/application/guest-progress-store.ts',
  'src/modules/learning/client.ts',
  'src/modules/learning/domain/guest-progress.ts',
  'src/modules/learning/index.ts',
  'src/modules/learning/infrastructure/browser-progress-storage.ts',
  'src/platform/health-probes.ts',
  'src/proxy.ts',
  'src/shared/app-error.ts',
  'src/shared/clock.ts',
  'src/shared/env.ts',
  'src/shared/health-service.ts',
  'src/shared/health.ts',
  'src/shared/index.ts',
  'src/shared/logger.ts',
  'src/shared/ports.ts',
  'src/shared/security-policy.ts',
];

export const messageAllowlist = ['messages/en.json', 'messages/vi.json'];
export const publicAllowlist = ['public/favicon.ico'];
export const readerFixtureContentAllowlist = ['book.json', 'en/book.meta.json', 'en/lessons/01-introduction.mdx'];
export const s1FixtureContentAllowlist = [
  'book.json',
  'en/book.meta.json',
  'en/roadmap.mdx',
  'en/lessons/01-guest-progress.mdx',
  'vi/book.meta.json',
  'vi/roadmap.mdx',
  'vi/lessons/01-guest-progress.mdx',
];

export const databaseContentAllowlist = [
  'book.json',
  'en/book.meta.json',
  'en/roadmap.mdx',
  'en/lessons/01-relational-foundations.mdx',
  'resources.json',
  'vi/book.meta.json',
  'vi/roadmap.mdx',
  'vi/lessons/01-relational-foundations.mdx',
];

export const databaseEnglishOnlyContentAllowlist = databaseContentAllowlist.filter(
  (file) => file !== 'vi/lessons/01-relational-foundations.mdx',
);

// The S2 auth fixture extends the real public app with identity routes. These lists do not alter S0/S1 copies.
export const s2AuthRootAllowlist = [...rootAllowlist, 'drizzle.config.ts'];
export const s2AuthSourceAllowlist = [
  ...applicationSourceAllowlist,
  'src/app/[locale]/account/[flow]/page.tsx',
  'src/app/[locale]/account/deletion/cancel/page.tsx',
  'src/app/[locale]/account/profile/page.tsx',
  'src/app/api/account/deletion/cancel/route.ts',
  'src/app/api/account/deletion/route.ts',
  'src/app/api/account/profile/route.ts',
  'src/app/api/account/export/route.ts',
  'src/app/[locale]/api/auth/[action]/route.ts',
  'src/app/api/auth/[...all]/route.ts',
  'src/app/api/progress/[lessonId]/route.ts',
  'src/app/api/progress/route.ts',
  'src/app/api/progress/import/route.ts',
  'src/app/api/route-utils.ts',
  'src/components/identity/account-form.tsx',
  'src/components/identity/account-deletion.tsx',
  'src/components/identity/account-profile.tsx',
  'src/components/identity/account-progress-transfer.tsx',
  'src/components/identity/profile.module.css',
  'src/modules/identity/application/application-rate-limiter.ts',
  'src/modules/identity/application/account-deletion.ts',
  'src/modules/identity/application/profile-locale.ts',
  'src/modules/identity/application/session-context.ts',
  'src/modules/identity/application/email-sender.ts',
  'src/modules/identity/index.ts',
  'src/modules/identity/infrastructure/auth-env.ts',
  'src/modules/identity/infrastructure/auth-rate-rules.ts',
  'src/modules/identity/infrastructure/auth-security-policy.ts',
  'src/modules/identity/infrastructure/application-rate-limit-repository.ts',
  'src/modules/identity/infrastructure/application-rate-limit-service.ts',
  'src/modules/identity/infrastructure/account-deletion-postgres.d.mts',
  'src/modules/identity/infrastructure/account-deletion-postgres.mjs',
  'src/modules/identity/infrastructure/account-deletion-repository.ts',
  'src/modules/identity/infrastructure/account-deletion-service.ts',
  'src/modules/identity/infrastructure/auth.ts',
  'src/modules/identity/infrastructure/profile-repository.ts',
  'src/modules/identity/infrastructure/profile-service.ts',
  'src/modules/identity/infrastructure/email-sender.ts',
  'src/modules/identity/infrastructure/github-user-info.ts',
  'src/modules/identity/infrastructure/schema.ts',
  'src/modules/learning/application/server-progress.ts',
  'src/modules/learning/application/progress-transfer.ts',
  'src/modules/learning/infrastructure/progress-repository.ts',
  'src/modules/learning/infrastructure/progress-transfer-repository.ts',
  'src/modules/learning/infrastructure/progress-transfer-service.ts',
  'src/modules/learning/infrastructure/schema.ts',
  'src/modules/learning/infrastructure/server-progress-service.ts',
];
export const s2AuthMigrationAllowlist = [
  'drizzle/0000_boring_agent_zero.sql',
  'drizzle/0001_busy_giant_girl.sql',
  'drizzle/0002_round_hex.sql',
  'drizzle/0003_married_robbie_robertson.sql',
  'drizzle/0004_brown_wilson_fisk.sql',
  'drizzle/0005_long_kinsey_walden.sql',
  'drizzle/0006_young_vivisector.sql',
  'drizzle/0007_solid_session_guard.sql',
  'drizzle/0008_gentle_session_owner.sql',
  'drizzle/0009_material_thanos.sql',
  'drizzle/meta/0000_snapshot.json',
  'drizzle/meta/0001_snapshot.json',
  'drizzle/meta/0002_snapshot.json',
  'drizzle/meta/0003_snapshot.json',
  'drizzle/meta/0004_snapshot.json',
  'drizzle/meta/0005_snapshot.json',
  'drizzle/meta/0006_snapshot.json',
  'drizzle/meta/0007_snapshot.json',
  'drizzle/meta/0008_snapshot.json',
  'drizzle/meta/0009_snapshot.json',
  'drizzle/meta/_journal.json',
];
export const s2AuthGeneratedFixtureAllowlist = [
  'src/app/s2-test-fixtures/accounts/route.ts',
  'src/app/s2-test-fixtures/certificate-admin/clear/route.ts',
  'src/app/s2-test-fixtures/certificate-admin/grant/route.ts',
  'src/app/s2-test-fixtures/mail/clear/route.ts',
  'src/app/s2-test-fixtures/mail/route.ts',
  'src/app/s2-test-fixtures/rate-limits/clear/route.ts',
  'src/app/[locale]/s2-test-fixtures/github-entry/page.tsx',
];
export const s2AuthGeneratedDependencyAllowlist = [
  'src/modules/content/infrastructure/assessment-repository.ts',
  'src/modules/learning/infrastructure/certificate-progress-reader.ts',
  'src/modules/learning/infrastructure/lesson-mastery-service.ts',
];
export const s2AuthApplicationAllowlist = [
  ...s2AuthRootAllowlist,
  ...s2AuthSourceAllowlist,
  ...messageAllowlist,
  ...publicAllowlist,
  ...s1FixtureContentAllowlist.map((file) => `content/books/s1-fixture-book/${file}`),
  ...s2AuthMigrationAllowlist,
  ...s2AuthGeneratedFixtureAllowlist,
  ...s2AuthGeneratedDependencyAllowlist,
];

export const s3QuizSourceAllowlist = [
  'scripts/canonical-fixture-revision.ts',
  'src/app/[locale]/api/assessment-sessions/[sessionId]/submit/route.ts',
  'src/app/[locale]/api/assessments/[assessmentId]/history/route.ts',
  'src/app/[locale]/api/assessments/[assessmentId]/sessions/route.ts',
  'src/app/[locale]/books/[slug]/final-test/page.tsx',
  'src/app/[locale]/books/[slug]/lessons/[lesson]/quiz/page.tsx',
  'src/components/quiz/assessment-player.module.css',
  'src/components/quiz/assessment-player.tsx',
  'src/modules/content/application/assessment-reader.ts',
  'src/modules/content/infrastructure/assessment-repository.ts',
  'src/modules/learning/application/lesson-mastery.ts',
  'src/modules/learning/infrastructure/lesson-mastery-service.ts',
  'src/modules/quiz/application/assessment-attempt-policy.ts',
  'src/modules/quiz/application/assessment-engine.ts',
  'src/modules/quiz/application/assessment-service.ts',
  'src/modules/quiz/infrastructure/certificate-attempt-reader.ts',
  'src/modules/quiz/index.ts',
  'src/modules/quiz/infrastructure/assessment-attempt-repository.ts',
  'src/modules/quiz/infrastructure/composition.ts',
  'src/modules/quiz/infrastructure/schema.ts',
];

export const s3QuizMigrationAllowlist = [
  'drizzle/0009_material_thanos.sql',
  'drizzle/0010_messy_hedge_knight.sql',
  'drizzle/0011_overjoyed_boom_boom.sql',
  'drizzle/0012_low_juggernaut.sql',
  'drizzle/meta/0009_snapshot.json',
  'drizzle/meta/0010_snapshot.json',
  'drizzle/meta/0011_snapshot.json',
  'drizzle/meta/0012_snapshot.json',
];
export const s3QuizGeneratedDependencyAllowlist = [
  'src/components/certificates/certificate-issue-form.tsx',
  'src/modules/learning/infrastructure/certificate-progress-reader.ts',
];

const s2MigrationJournal = 'drizzle/meta/_journal.json';
export const s3QuizApplicationAllowlist = [
  ...s2AuthApplicationAllowlist.filter(
    (path) => path !== s2MigrationJournal && !s2AuthGeneratedDependencyAllowlist.includes(path),
  ),
  ...s3QuizSourceAllowlist,
  ...s3QuizMigrationAllowlist.filter((path) => !s2AuthMigrationAllowlist.includes(path)),
  ...s3QuizGeneratedDependencyAllowlist,
  s2MigrationJournal,
];

export const s4CertificateSourceAllowlist = [
  'scripts/canonical-fixture-revision.ts',
  'src/app/[locale]/about/page.tsx',
  'src/app/[locale]/account/certificates/page.tsx',
  'src/app/[locale]/api/certificates/[resourceId]/route.ts',
  'src/app/[locale]/api/certificates/[resourceId]/download/route.ts',
  'src/app/[locale]/api/certificates/[resourceId]/consent/withdraw/route.ts',
  'src/app/[locale]/api/certificates/[resourceId]/revoke/route.ts',
  'src/app/[locale]/api/certificates/[resourceId]/share/route.ts',
  'src/app/[locale]/api/certificates/route.ts',
  'src/app/[locale]/api/certificates/verify/[code]/route.ts',
  'src/app/[locale]/privacy/page.tsx',
  'src/app/[locale]/terms/page.tsx',
  'src/app/[locale]/verify/[code]/page.tsx',
  'src/components/certificates/certificate-issue-form.tsx',
  'src/components/certificates/certificate-list.tsx',
  'src/components/certificates/certificate.module.css',
  'src/components/policies/policy-navigation.tsx',
  'src/components/policies/policy-footer.tsx',
  'src/components/policies/policy-page.tsx',
  'src/components/policies/policy.module.css',
  'src/modules/certificates/application/download-certificate.ts',
  'src/modules/certificates/application/cache-tags.ts',
  'src/modules/certificates/application/issue-certificate.ts',
  'src/modules/certificates/application/list-certificates.ts',
  'src/modules/certificates/application/policy.ts',
  'src/modules/certificates/application/render-certificate-svg.ts',
  'src/modules/certificates/application/revoke-certificate.ts',
  'src/modules/certificates/application/verify-certificate.ts',
  'src/modules/certificates/application/withdraw-public-name-consent.ts',
  'src/modules/certificates/domain/eligibility.ts',
  'src/modules/certificates/index.ts',
  'src/modules/certificates/infrastructure/certificate-repository.ts',
  'src/modules/certificates/infrastructure/composition.ts',
  'src/modules/certificates/infrastructure/public-verification-reader.ts',
  'src/modules/certificates/infrastructure/schema.ts',
  'src/modules/content/application/published-book-version.ts',
  'src/modules/learning/infrastructure/certificate-progress-reader.ts',
];

export const s4CertificateMigrationAllowlist = [
  'drizzle/0013_curvy_robbie_robertson.sql',
  'drizzle/0014_calm_chamber.sql',
  'drizzle/0015_windy_thunderball.sql',
  'drizzle/0016_first_lester.sql',
  'drizzle/0017_mature_thunderbolt.sql',
  'drizzle/0018_s4_certificate_revocation.sql',
  'drizzle/meta/0013_snapshot.json',
  'drizzle/meta/0014_snapshot.json',
  'drizzle/meta/0015_snapshot.json',
  'drizzle/meta/0016_snapshot.json',
  'drizzle/meta/0017_snapshot.json',
  'drizzle/meta/0018_snapshot.json',
];

export const s4CertificateApplicationAllowlist = [
  ...new Set([
    ...s3QuizApplicationAllowlist.filter(
      (path) => path !== s2MigrationJournal && !s3QuizGeneratedDependencyAllowlist.includes(path),
    ),
    ...s4CertificateSourceAllowlist,
    ...s4CertificateMigrationAllowlist,
    s2MigrationJournal,
  ]),
];

const generatedRepository = 'src/modules/content/infrastructure/e2e-fixture-repository.generated.ts';
export const guestProgressFixtureRoute = 'src/app/api/progress/route.ts';

export function applicationAllowlist({ contentDirectory, contentFiles = [], generatedFiles = [] } = {}) {
  const content = contentDirectory ? contentFiles.map((file) => `${contentDirectory}/${file}`) : [];
  return [
    ...rootAllowlist,
    ...applicationSourceAllowlist,
    ...messageAllowlist,
    ...publicAllowlist,
    ...content,
    ...generatedFiles,
  ];
}

export function filterDrizzleMigrationJournal(journal, inventory) {
  const migrationPaths = new Set(inventory.filter((path) => /^drizzle\/\d{4}_.+\.sql$/.test(path)));
  const entries = journal.entries
    .filter((entry) => migrationPaths.has(`drizzle/${entry.tag}.sql`))
    .map((entry, idx) => ({ ...entry, idx }));
  const selectedPaths = new Set(entries.map((entry) => `drizzle/${entry.tag}.sql`));
  if (selectedPaths.size !== migrationPaths.size || entries.length !== migrationPaths.size) {
    throw new Error('Fixture migration journal must match every allowlisted migration exactly once.');
  }
  return { ...journal, entries };
}

export const s0EmptyApplicationAllowlist = applicationAllowlist({
  generatedFiles: [generatedRepository, guestProgressFixtureRoute],
});
export const s0SampleApplicationAllowlist = applicationAllowlist({
  contentDirectory: 'content/books/e2e-sample-book',
  contentFiles: readerFixtureContentAllowlist,
  generatedFiles: [generatedRepository, guestProgressFixtureRoute],
});
export const s1FixtureApplicationAllowlist = applicationAllowlist({
  contentDirectory: 'content/books/s1-fixture-book',
  contentFiles: s1FixtureContentAllowlist,
  generatedFiles: [generatedRepository, guestProgressFixtureRoute],
});
export const databasePreviewApplicationAllowlist = applicationAllowlist({
  contentDirectory: 'content/books/database',
  contentFiles: databaseContentAllowlist,
  generatedFiles: [generatedRepository, guestProgressFixtureRoute],
});
export const databaseEnglishOnlyApplicationAllowlist = applicationAllowlist({
  contentDirectory: 'content/books/database',
  contentFiles: databaseEnglishOnlyContentAllowlist,
  generatedFiles: [generatedRepository, guestProgressFixtureRoute],
});

// The performance fixture keeps the one-lesson Database content boundary. It includes
// only the type contracts needed by the current content barrel and omits the unused
// S2 server learning facade, whose dependency tree is backed by account/progress data.
export const databasePerformanceSourceAllowlist = [
  ...applicationSourceAllowlist.filter((path) => path !== 'src/modules/learning/index.ts'),
  'src/modules/content/application/assessment-reader.ts',
  'src/modules/content/application/published-book-version.ts',
];

export const databasePerformanceApplicationAllowlist = [
  ...rootAllowlist,
  ...databasePerformanceSourceAllowlist,
  ...messageAllowlist,
  ...publicAllowlist,
  ...databaseContentAllowlist.map((file) => `content/books/database/${file}`),
  generatedRepository,
  guestProgressFixtureRoute,
];

export const databasePerformanceEnglishOnlyApplicationAllowlist = [
  ...rootAllowlist,
  ...databasePerformanceSourceAllowlist,
  ...messageAllowlist,
  ...publicAllowlist,
  ...databaseEnglishOnlyContentAllowlist.map((file) => `content/books/database/${file}`),
  generatedRepository,
  guestProgressFixtureRoute,
];

function validatePaths(paths) {
  const seen = new Set();
  for (const path of paths) {
    if (
      typeof path !== 'string' ||
      path.length === 0 ||
      path.includes('\\') ||
      path.startsWith('/') ||
      path.split('/').some((part) => part === '' || part === '.' || part === '..')
    ) {
      throw new Error(`Invalid isolated-app allowlist path: ${String(path)}.`);
    }
    if (seen.has(path)) throw new Error(`Duplicate isolated-app allowlist path: ${path}.`);
    seen.add(path);
  }
}

async function assertRegularPath(root, relativePath) {
  const parts = relativePath.split('/');
  let current = root;
  for (const [index, part] of parts.entries()) {
    current = join(current, part);
    let stats;
    try {
      stats = await lstat(current);
    } catch {
      throw new Error(`Required allowlisted source is missing: ${relativePath}.`);
    }
    const isFinal = index === parts.length - 1;
    if (stats.isSymbolicLink()) throw new Error(`Symlinks are forbidden in allowlisted sources: ${relativePath}.`);
    if (isFinal ? !stats.isFile() : !stats.isDirectory()) {
      throw new Error(`Allowlisted source has an unexpected file type: ${relativePath}.`);
    }
  }
}

export async function copyAllowlistedFiles(sourceRoot, destinationRoot, files) {
  validatePaths(files);
  for (const file of files) {
    await assertRegularPath(sourceRoot, file);
    const source = join(sourceRoot, file);
    const target = join(destinationRoot, file);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(source, target);
  }
}

async function listFiles(directory, prefix = '', nodeModulesTarget) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
    const absolutePath = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listFiles(absolutePath, relativePath)));
    } else if (entry.isFile()) {
      files.push(relativePath);
    } else if (!prefix && entry.name === 'node_modules' && entry.isSymbolicLink() && nodeModulesTarget) {
      const actualTarget = resolve(directory, await readlink(absolutePath));
      const expectedTarget = resolve(nodeModulesTarget);
      const targetStats = await lstat(expectedTarget);
      if (actualTarget !== expectedTarget || !targetStats.isDirectory()) {
        throw new Error('The isolated app node_modules link does not match its explicit dependency target.');
      }
    } else {
      throw new Error(`Unexpected symlink or special file in isolated app: ${relativePath}.`);
    }
  }
  return files.sort();
}

export async function assertExactInventory(directory, allowlist, options = {}) {
  validatePaths(allowlist);
  const actual = await listFiles(directory, '', options.nodeModulesTarget);
  const expected = [...allowlist].sort();
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    const missing = expected.filter((path) => !actual.includes(path));
    const unexpected = actual.filter((path) => !expected.includes(path));
    throw new Error(
      `Isolated app inventory mismatch at ${directory}; missing: ${missing.join(', ') || '(none)'}; unexpected: ${unexpected.join(', ') || '(none)'}.`,
    );
  }
}
