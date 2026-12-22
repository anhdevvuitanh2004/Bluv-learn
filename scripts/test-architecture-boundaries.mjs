import assert from 'node:assert/strict';
import { findArchitectureViolations } from './architecture-boundaries.mjs';

const allowed = findArchitectureViolations([
  [
    'src/app/page.tsx',
    "import { listBooks } from '../modules/content'; import { logger } from '../shared'; import { routing } from '../i18n';",
  ],
  ['src/app/page.tsx', "import { LessonBody } from '../components/lesson-body';"],
  [
    'src/components/reader/search.ts',
    "import { BOOK_MAX_LESSONS } from '../../modules/content/client'; import type { LessonIndexItem } from '../../modules/content/client';",
  ],
  ['src/modules/content/domain/rule.ts', "import { helper } from './helper';"],
  [
    'src/modules/content/client.ts',
    "import { BOOK_MAX_LESSONS } from './domain/constants'; export { BOOK_MAX_LESSONS };",
  ],
  ['src/modules/content/client.ts', "import type { Key } from './domain/rule'; export type Contract = Key;"],
  ['src/app/api/progress/route.ts', "import { consumeApplicationRateLimit } from '@/modules/identity';"],
  ['src/app/api/progress/route.ts', "import { getServerLessonProgress } from '@/modules/learning';"],
  [
    'src/components/identity/account-profile.tsx',
    "import type { PublicIdentityProfile } from '../../modules/identity';",
  ],
  [
    'src/components/reader/lesson-completion.tsx',
    "import { createBrowserGuestProgressStore } from '../../modules/learning/client';",
  ],
  [
    'src/modules/identity/infrastructure/application-rate-limit-repository.ts',
    "await client.query('delete from identity_application_rate_limit_buckets where expires_at <= $1');",
  ],
  [
    'src/modules/learning/infrastructure/progress-transfer-repository.ts',
    "await client.query('insert into progress_imports (user_id, idempotency_key) values ($1, $2)'); await client.query('select * from lesson_progress where user_id = $1');",
  ],
  [
    'src/modules/learning/infrastructure/lesson-mastery-service.ts',
    "await client.query('insert into lesson_mastery (user_id, lesson_id) values ($1, $2)');",
  ],
  [
    'src/modules/content/infrastructure/assessment-repository.ts',
    "await client.query('select * from quiz_question_versions');",
  ],
  [
    'src/modules/quiz/infrastructure/assessment-attempt-repository.ts',
    "await client.query('insert into quiz_attempt_sessions (session_id) values ($1)');",
  ],
]);
assert.deepEqual(allowed, []);

const cases = [
  ['src/app/page.tsx', "import { rule } from '../modules/content/domain/rule';", /module internal/],
  [
    'src/app/api/progress/route.ts',
    "import { getServerLessonProgress } from '@/modules/learning/infrastructure/server-progress-service';",
    /module internal/,
  ],
  [
    'src/components/reader/server-lesson-completion.tsx',
    "import { getServerLessonProgress } from '../../modules/learning/application/server-progress';",
    /presentation import edge .* must use learning's public facade/,
  ],
  [
    'src/modules/learning/client.ts',
    "import { getServerLessonProgress } from './infrastructure/server-progress-service';",
    /client-safe contract may import only its own domain types and no runtime modules/,
  ],
  ['src/app/page.tsx', "import { logger } from '../shared/logger';", /shared internal/],
  ['src/app/page.tsx', "import { routing } from '../i18n/routing';", /i18n internal/],
  [
    'src/modules/learning/application/use.ts',
    "import { score } from '../../quiz/domain/score';",
    /another module internal/,
  ],
  [
    'src/modules/content/application/use.ts',
    "import { repository } from '../infrastructure/repository';",
    /application import edge .* reaches infrastructure/,
  ],
  [
    'src/modules/identity/application/application-rate-limiter.ts',
    "import { createPostgresApplicationRateLimitRepository } from '../infrastructure/application-rate-limit-repository';",
    /application import edge .* reaches infrastructure/,
  ],
  [
    'src/modules/content/index.ts',
    'import type { ReactNode } from "react"; export type Lesson = { body: ReactNode };',
    /public facade.*command\/query DTOs/,
  ],
  [
    'src/components/lesson-body.tsx',
    "import { repository } from '../modules/content/infrastructure/repository';",
    /import edge .* reaches a module internal/,
  ],
  [
    'src/components/reader/search.ts',
    "import { BOOK_MAX_LESSONS } from '../../modules/content';",
    /must use content's client-safe public contract/,
  ],
  [
    'src/modules/content/client.ts',
    "import { readFile } from 'node:fs/promises'; export const read = readFile;",
    /client-safe contract may import only its own domain types and no runtime modules/,
  ],
  [
    'src/modules/content/client.ts',
    "import { books } from './infrastructure/schema'; export const tables = books;",
    /client-safe contract may import only its own domain types and no runtime modules/,
  ],
  ['src/modules/content/domain/rule.ts', "import { books } from '../infrastructure/schema';", /domain import edge/],
  [
    'src/modules/content/domain/rule.ts',
    "import { probePostgres } from '../../../platform/health-probes';",
    /domain project import .*src\/platform/,
  ],
  [
    'src/modules/content/domain/rule.ts',
    "import { getEnv } from '../../../shared/env';",
    /domain project import .*src\/shared/,
  ],
  [
    'src/modules/content/domain/rule.ts',
    "import { listPublishedBooks } from '@/modules/content';",
    /domain project import .*same-domain relative import/,
  ],
  [
    'src/modules/content/domain/rule.ts',
    "import { getEnv } from '@/shared/index';",
    /domain project import .*same-domain relative import/,
  ],
  [
    'src/modules/content/domain/rule.ts',
    "import { getEnv } from '../../../shared/index';",
    /domain project import .*outside its own domain directory/,
  ],
  ['src/modules/content/domain/rule.ts', "import { getLesson } from '../index';", /domain project import/],
  [
    'src/modules/content/domain/rule.ts',
    "import { GET } from '../../../app/api/health/route';",
    /domain project import/,
  ],
  [
    'src/modules/content/domain/rule.ts',
    "import { readFile } from 'node:fs/promises'; export const read = () => readFile('x');",
    /domain filesystem access/,
  ],
  ['src/modules/content/domain/rule.ts', "export const read = () => Deno.readFile('x');", /domain filesystem access/],
  [
    'src/modules/content/domain/rule.ts',
    'export const secret = process.env.SECRET;',
    /domain direct environment access/,
  ],
  [
    'src/modules/content/domain/rule.ts',
    "export async function load() { return fetch('https://example.test'); }",
    /domain network access/,
  ],
  [
    'src/modules/content/domain/rule.ts',
    "import https from 'node:https'; export const request = https.request;",
    /domain network access via import/,
  ],
  [
    'src/shared/health.ts',
    'export function serialize(body: unknown) { return Response.json(body); }',
    /shared code must not serialize HTTP responses/,
  ],
  [
    'src/modules/learning/infrastructure/repo.ts',
    "const rows = await db.select().from('books');",
    /table access edge|query edge/,
  ],
  [
    'src/modules/learning/infrastructure/rate-limit-repository.ts',
    "await client.query('select count from identity_application_rate_limit_buckets where route_key = $1');",
    /query edge .* accesses identity-owned table/,
  ],
  [
    'src/modules/identity/infrastructure/progress-transfer-repository.ts',
    "await client.query('select * from progress_imports where user_id = $1');",
    /query edge .* accesses learning-owned table progress_imports/,
  ],
  [
    'src/modules/quiz/infrastructure/assessment-attempt-repository.ts',
    "await client.query('select * from lesson_mastery where user_id = $1');",
    /query edge .* accesses learning-owned table lesson_mastery/,
  ],
  [
    'src/modules/learning/infrastructure/lesson-mastery-service.ts',
    "await client.query('select * from quiz_attempts where user_id = $1');",
    /query edge .* accesses quiz-owned table quiz_attempts/,
  ],
  [
    'src/modules/quiz/infrastructure/assessment-attempt-repository.ts',
    "await client.query('select * from quiz_question_versions where assessment_id = $1');",
    /query edge .* accesses content-owned table quiz_question_versions/,
  ],
  [
    'src/modules/learning/infrastructure/certificate-reader.ts',
    "await client.query('select * from certificates where user_id = $1');",
    /query edge .* accesses certificates-owned table certificates/,
  ],
];
for (const [source, content, expected] of cases) {
  const findings = findArchitectureViolations([[source, content]]);
  assert(
    findings.some((finding) => expected.test(finding)),
    `${source} should fail with a useful import/query diagnostic.`,
  );
}

const certificateOwnerFindings = findArchitectureViolations([
  [
    'src/modules/certificates/infrastructure/certificate-repository.ts',
    "await client.query('select * from certificates where user_id = $1'); await client.query('insert into certificate_audit_events (event_type) values ($1)');",
  ],
]);
assert(
  !certificateOwnerFindings.some((finding) => finding.includes('certificates-owned table')),
  'certificate infrastructure should own its certificate tables.',
);

const indirectDomainIoFindings = findArchitectureViolations([
  ['src/modules/content/domain/rule.ts', "import { readConfig } from './helper';"],
  ['src/modules/content/domain/helper.ts', "import { getEnv } from '../../../shared/env';"],
]);
assert(
  indirectDomainIoFindings.some(
    (finding) =>
      finding.startsWith('src/modules/content/domain/helper.ts:') &&
      /domain project import .*src\/shared/.test(finding),
  ),
  'A same-domain helper that reaches a shared I/O wrapper must fail the domain boundary fixture.',
);

process.stdout.write(
  'Architecture boundary fixtures passed: public facade and same-domain relative imports allowed; escaped domain imports, domain I/O, HTTP serialization, and table-owner violations rejected.\n',
);
