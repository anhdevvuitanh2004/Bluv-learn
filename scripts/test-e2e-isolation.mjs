import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { findIsolationViolations, forbiddenMarkers } from './check-e2e-isolation.mjs';

const valid = findIsolationViolations([
  ['src/shared/env.ts', 'const db = process.env.DATABASE_URL;'],
  ['src/app/page.tsx', "import { listPublishedBooks } from '../modules/content';"],
]);
assert.deepEqual(valid, []);

const forbiddenEnvironment = findIsolationViolations([
  ['src/shared/env.ts', 'const flag = process.env.NEXT_PUBLIC_E2E_FIXTURE_MODE;'],
]);
assert.match(forbiddenEnvironment[0], /NEXT_PUBLIC_E2E_FIXTURE_MODE/);

const forbiddenImport = findIsolationViolations([
  ['src/app/page.tsx', "import fixture from '../../tests/fixtures/content/reader';"],
]);
assert.match(forbiddenImport[0], /forbidden application import/);

const forbiddenRequireSource = await readFile('tests/fixtures/e2e-isolation/forbidden-require.ts', 'utf8');
const forbiddenRequire = findIsolationViolations([
  ['src/modules/content/infrastructure/leaked-require.ts', forbiddenRequireSource],
]);
assert.match(forbiddenRequire.join('\n'), /forbidden application import/);

const forbiddenSourceMarker = findIsolationViolations([['src/app/page.tsx', "const slug = 'e2e-sample-book';"]]);
assert.match(forbiddenSourceMarker.join('\n'), /forbidden source fixture marker/);

const forbiddenArtifact = findIsolationViolations(
  [],
  [['.next/server/app/page.js', 'S0_FINAL_TEST_EXPLANATION_SENTINEL']],
);
assert.match(forbiddenArtifact[0], /S0_FINAL_TEST_EXPLANATION_SENTINEL/);

const standaloneDraftFile = findIsolationViolations(
  [],
  [['.next/standalone/content/books/database/en/lessons/01-relational-foundations.mdx', '# draft source']],
);
assert.match(standaloneDraftFile.join('\n'), /raw book content path in standalone output/);

const draftBuildTrace = findIsolationViolations(
  [],
  [
    [
      '.next/server/app/[locale]/books/[slug]/page.js.nft.json',
      '{"files":["../../../../../../content/books/database/en/lessons/01-relational-foundations.mdx"]}',
    ],
  ],
);
assert.match(draftBuildTrace.join('\n'), /raw book content path in build artifacts/);

const safeTracingExclusion = findIsolationViolations(
  [],
  [['.next/required-server-files.json', '{"outputFileTracingExcludes":{"/*":["./content/books/**/*"]}}']],
);
assert.deepEqual(safeTracingExclusion, []);

const answerSentinels = forbiddenMarkers.filter((marker) => marker.startsWith('S0_'));
assert.equal(answerSentinels.length, 4);
for (const sentinel of answerSentinels) {
  const source = findIsolationViolations([['src/components/page.tsx', sentinel]]);
  assert.match(source.join('\n'), new RegExp(sentinel));
  const artifact = findIsolationViolations([], [['.next/server/app/page.js', sentinel]]);
  assert.match(artifact.join('\n'), new RegExp(sentinel));
}

const s3AnswerCanaries = [
  'S3_LESSON_QUIZ_CORRECT_SENTINEL',
  'S3_LESSON_QUIZ_EXPLANATION_SENTINEL',
  'S3_FINAL_TEST_CORRECT_SENTINEL',
  'S3_FINAL_TEST_EXPLANATION_SENTINEL',
];
for (const canary of s3AnswerCanaries) {
  for (const artifactPath of [
    '.next/server/app/[locale]/books/[slug]/lessons/[lesson]/quiz/page.js',
    '.next/static/chunks/app/[locale]/books/[slug]/lessons/[lesson]/quiz/page.js',
    '.next/static/chunks/app/[locale]/books/[slug]/lessons/[lesson]/quiz/page.js.map',
  ]) {
    const artifact = findIsolationViolations([], [[artifactPath, `generated artifact ${canary}`]]);
    assert.match(artifact.join('\n'), new RegExp(canary), `${canary} should be rejected in ${artifactPath}`);
  }
}

for (const sentinel of [...answerSentinels, ...s3AnswerCanaries]) {
  const forbiddenProductionInput = findIsolationViolations(
    [],
    [],
    [[`content/books/book/en/lessons/01-introduction.mdx`, sentinel]],
  );
  assert.match(forbiddenProductionInput.join('\n'), new RegExp(`forbidden production content marker.*${sentinel}`));
}

process.stdout.write(
  'E2E isolation negative fixtures passed: environment flag, forbidden imports, all eight S0/S3 answer sentinels, draft build files/traces, and production content input rejected.\n',
);
