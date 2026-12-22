import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const s2DependencyStubs = new Set([
  'src/modules/content/infrastructure/assessment-repository.ts',
  'src/modules/learning/infrastructure/certificate-progress-reader.ts',
  'src/modules/learning/infrastructure/lesson-mastery-service.ts',
]);
const s3DependencyStub = 'src/components/certificates/certificate-issue-form.tsx';
const s3QuizDependencyStub = 'src/modules/learning/infrastructure/certificate-progress-reader.ts';

const fixtureSources = new Map([
  [
    'src/modules/content/infrastructure/assessment-repository.ts',
    `// S2 has no quiz fixtures. Keep the public content reader's optional assessment lookups empty.
export function createPostgresAssessmentReader() {
  return {
    async getCurrentPublishedAssessment(_assessmentId: string, _locale: 'en' | 'vi') { return null; },
    async getCurrentPublishedLessonQuizId(_bookSlug: string, _lessonId: string) { return null; },
    async getCurrentPublishedFinalTestId(_bookSlug: string) { return null; },
    async getPublishedAssessmentVersion(
      _input: { assessmentId: string; kind: 'lesson_quiz' | 'book_final'; contentVersionId: string },
      _locale: 'en' | 'vi',
    ) { return null; },
  };
}
`,
  ],
  [
    'src/modules/learning/infrastructure/certificate-progress-reader.ts',
    `// S2 has no certificate grants. Keep the optional certificate progress read empty.
export function createPostgresCertificateProgressReader() {
  return {
    async listCertificateCompletions() { return []; },
  };
}
`,
  ],
  [
    'src/modules/learning/infrastructure/lesson-mastery-service.ts',
    `// S2 has no quiz attempts. No quiz-derived mastery can be recorded in this fixture.
export async function recordLessonQuizMasteryInTransaction() {
  return false;
}
`,
  ],
  [
    s3DependencyStub,
    `// S3 quiz E2E verifies assessments before certificate issuance becomes part of S4.
export function CertificateIssueForm(_props: {
  locale: 'en' | 'vi';
  bookId: string;
  initialName: string;
  preferredLocale: 'en' | 'vi';
}) {
  return null;
}
`,
  ],
  [
    'src/modules/identity/infrastructure/email-sender.ts',
    `import { appendFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { EmailSender } from '../application/email-sender';

const captureFile = join(process.cwd(), '.s2-capture', 'emails.jsonl');
export const unconfiguredEmailSender: EmailSender = {
  async send(email) {
    await appendFile(captureFile, JSON.stringify(email) + '\\n', 'utf8');
  },
};
`,
  ],
  [
    'src/app/s2-test-fixtures/mail/route.ts',
    `import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const captureFile = join(process.cwd(), '.s2-capture', 'emails.jsonl');
export async function GET() {
  const source = await readFile(captureFile, 'utf8');
  const messages = source.split('\\n').filter(Boolean).map((line) => JSON.parse(line));
  return Response.json(messages);
}
`,
  ],
  [
    'src/app/s2-test-fixtures/mail/clear/route.ts',
    `import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const captureFile = join(process.cwd(), '.s2-capture', 'emails.jsonl');
export async function POST() {
  await writeFile(captureFile, '', 'utf8');
  return Response.json({ cleared: true });
}
`,
  ],
  [
    'src/app/s2-test-fixtures/accounts/route.ts',
    `import { Pool } from 'pg';
import { getEnv } from '@/shared/env';

export async function GET(request: Request) {
  const email = new URL(request.url).searchParams.get('email');
  if (!email) return Response.json({ message: 'email_required' }, { status: 400 });
  const pool = new Pool({ connectionString: getEnv().DATABASE_URL, connectionTimeoutMillis: 1_000 });
  try {
    const result = await pool.query<{ preferredLocale: string }>(
      'select preferred_locale as "preferredLocale" from "user" where email = $1',
      [email],
    );
    const user = result.rows[0];
    return Response.json(user ? { exists: true, preferredLocale: user.preferredLocale } : { exists: false });
  } catch {
    return Response.json({ message: 'fixture_database_query_failed' }, { status: 500 });
  } finally {
    await pool.end();
  }
}
`,
  ],
  [
    'src/app/s2-test-fixtures/rate-limits/clear/route.ts',
    `import { Pool } from 'pg';
import { getEnv } from '@/shared/env';

export async function POST() {
  const pool = new Pool({ connectionString: getEnv().DATABASE_URL, connectionTimeoutMillis: 1_000 });
  try {
    await pool.query('delete from "rateLimit"');
    await pool.query('delete from identity_application_rate_limit_buckets');
    return Response.json({ cleared: true });
  } catch {
    return Response.json({ message: 'fixture_rate_limit_clear_failed' }, { status: 500 });
  } finally {
    await pool.end();
  }
}
`,
  ],
  [
    'src/app/[locale]/s2-test-fixtures/github-entry/page.tsx',
    `import { notFound } from 'next/navigation';
import { AccountForm } from '@/components/identity/account-form';

export default async function GitHubEntryPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (locale !== 'en' && locale !== 'vi') notFound();
  return <AccountForm flow="sign-in" locale={locale} githubAvailable />;
}
`,
  ],
  [
    'src/app/s2-test-fixtures/certificate-admin/grant/route.ts',
    `import { Pool } from 'pg';
import { getValidatedRequestSession } from '@/modules/identity';
import { getEnv } from '@/shared/env';

export async function POST(request: Request) {
  const session = await getValidatedRequestSession(request.headers);
  if (!session) return Response.json({ error: 'unauthenticated' }, { status: 401 });
  const pool = new Pool({ connectionString: getEnv().DATABASE_URL, connectionTimeoutMillis: 1_000 });
  try {
    const existing = await pool.query<{ slot: number }>(
      'select slot from certificate_admin_grants where user_id = $1 limit 1',
      [session.userId],
    );
    if (existing.rows[0]) return Response.json({ granted: true, slot: existing.rows[0].slot });
    const granted = await pool.query<{ slot: number }>(
      'insert into certificate_admin_grants (slot, user_id) select candidate.slot, $1 from generate_series(1, 2) as candidate(slot) where not exists (select 1 from certificate_admin_grants where slot = candidate.slot) order by candidate.slot limit 1 on conflict do nothing returning slot',
      [session.userId],
    );
    const row = granted.rows[0];
    return row
      ? Response.json({ granted: true, slot: row.slot })
      : Response.json({ error: 'fixture_admin_slots_full' }, { status: 409 });
  } catch {
    return Response.json({ error: 'fixture_admin_grant_failed' }, { status: 500 });
  } finally {
    await pool.end();
  }
}
`,
  ],
  [
    'src/app/s2-test-fixtures/certificate-admin/clear/route.ts',
    `import { Pool } from 'pg';
import { getEnv } from '@/shared/env';

export async function POST() {
  const pool = new Pool({ connectionString: getEnv().DATABASE_URL, connectionTimeoutMillis: 1_000 });
  try {
    await pool.query('delete from certificate_admin_grants');
    return Response.json({ cleared: true });
  } catch {
    return Response.json({ error: 'fixture_admin_clear_failed' }, { status: 500 });
  } finally {
    await pool.end();
  }
}
`,
  ],
]);

export async function writeS2AuthFixtureFiles(
  destination,
  { includeS2DependencyStubs = true, includeS3DependencyStub = false, includeS3QuizDependencyStub = false } = {},
) {
  for (const [relativePath, source] of fixtureSources) {
    if (
      !includeS2DependencyStubs &&
      s2DependencyStubs.has(relativePath) &&
      !(includeS3QuizDependencyStub && relativePath === s3QuizDependencyStub)
    ) {
      continue;
    }
    if (!includeS3DependencyStub && relativePath === s3DependencyStub) continue;
    const path = join(destination, relativePath);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, source, 'utf8');
  }
}
