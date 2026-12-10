import assert from 'node:assert/strict';
import { findArchitectureViolations } from './architecture-boundaries.mjs';

const allowed = findArchitectureViolations([
  [
    'src/app/page.tsx',
    "import { listBooks } from '../modules/content'; import { logger } from '../shared'; import { routing } from '../i18n';",
  ],
  ['src/app/page.tsx', "import { LessonBody } from '../components/lesson-body';"],
  ['src/modules/content/domain/rule.ts', "import { helper } from './helper';"],
]);
assert.deepEqual(allowed, []);

const cases = [
  ['src/app/page.tsx', "import { rule } from '../modules/content/domain/rule';", /module internal/],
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
    'src/modules/content/index.ts',
    'import type { ReactNode } from "react"; export type Lesson = { body: ReactNode };',
    /public facade.*command\/query DTOs/,
  ],
  [
    'src/components/lesson-body.tsx',
    "import { repository } from '../modules/content/infrastructure/repository';",
    /presentation import edge .* reaches a module internal/,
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
];
for (const [source, content, expected] of cases) {
  const findings = findArchitectureViolations([[source, content]]);
  assert(
    findings.some((finding) => expected.test(finding)),
    `${source} should fail with a useful import/query diagnostic.`,
  );
}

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
