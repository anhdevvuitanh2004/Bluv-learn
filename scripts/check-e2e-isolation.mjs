import { readFile, readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';

const root = process.cwd();
export const forbiddenMarkers = [
  'e2e-fixture-repository.generated',
  'BLUV_E2E_FIXTURE_MODE',
  'BLUV_CONTENT_FIXTURE_MODE',
  'NEXT_PUBLIC_E2E_FIXTURE_MODE',
  'e2e-sample-book',
  '/books/e2e-sample-book',
  'S0_LESSON_QUIZ_CORRECT_SENTINEL',
  'S0_LESSON_QUIZ_EXPLANATION_SENTINEL',
  'S0_FINAL_TEST_CORRECT_SENTINEL',
  'S0_FINAL_TEST_EXPLANATION_SENTINEL',
  'S3_LESSON_QUIZ_CORRECT_SENTINEL',
  'S3_LESSON_QUIZ_EXPLANATION_SENTINEL',
  'S3_FINAL_TEST_CORRECT_SENTINEL',
  'S3_FINAL_TEST_EXPLANATION_SENTINEL',
  'This fixture-only paragraph proves that the isolated reader can render content through the public content facade.',
];

async function filesUnder(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await filesUnder(path)));
    else if (entry.isFile()) files.push(path);
  }
  return files;
}

export function findIsolationViolations(sourceEntries, artifactEntries = [], contentEntries = []) {
  const violations = [];
  for (const [path, content] of sourceEntries) {
    const envAccesses = content.matchAll(/\bprocess\.env(?:\.([A-Z][A-Z0-9_]*)|\[['"]([^'"]+)['"]\])/g);
    for (const match of envAccesses) {
      const variable = match[1] ?? match[2];
      if (/(?:E2E|FIXTURE|CONTENT_TEST)/i.test(variable))
        violations.push(`${path}: forbidden environment variable ${variable}`);
    }
    for (const match of content.matchAll(/\bprocess\.env\[([^\]]+)\]/g)) {
      if (!/^\s*['"][A-Z0-9_]+['"]\s*$/.test(match[1]))
        violations.push(`${path}: dynamic environment variable access is not auditable`);
    }
    for (const match of content.matchAll(/(?:from\s*|import\s*\(|require\s*\()\s*['"]([^'"]+)['"]/g)) {
      if (match[1].includes('run-e2e-fixture-app') || /(?:^|\/)tests\//.test(match[1])) {
        violations.push(`${path}: forbidden application import ${match[1]}`);
      }
    }
    for (const marker of forbiddenMarkers) {
      if (content.includes(marker)) violations.push(`${path}: forbidden source fixture marker ${marker}`);
    }
  }
  for (const [path, content] of artifactEntries) {
    const normalizedPath = path.replaceAll('\\', '/');
    if (
      normalizedPath.startsWith('.next/standalone/content/books/') ||
      normalizedPath.includes('/.next/standalone/content/books/')
    ) {
      violations.push(`${path}: raw book content path in standalone output`);
    }
    if (/(?:^|\/)content\/books\/(?![*?])[^/*?\s"'`]+(?:\/|$)/.test(content.replaceAll('\\', '/'))) {
      violations.push(`${path}: raw book content path in build artifacts`);
    }
    for (const marker of forbiddenMarkers) {
      if (content.includes(marker)) violations.push(`${path}: forbidden fixture marker ${marker}`);
    }
  }
  for (const [path, content] of contentEntries) {
    for (const marker of forbiddenMarkers) {
      if (content.includes(marker)) violations.push(`${path}: forbidden production content marker ${marker}`);
    }
  }
  return violations;
}

async function main() {
  const sourcePaths = await filesUnder(join(root, 'src'));
  const artifactPaths = await filesUnder(join(root, '.next'));
  const contentPaths = await filesUnder(join(root, 'content/books'));
  const sourceEntries = await Promise.all(
    sourcePaths.map(async (path) => [relative(root, path), await readFile(path, 'utf8')]),
  );
  const artifactEntries = await Promise.all(
    artifactPaths.map(async (path) => [relative(root, path), (await readFile(path)).toString('utf8')]),
  );
  const contentEntries = await Promise.all(
    contentPaths.map(async (path) => [relative(root, path), await readFile(path, 'utf8')]),
  );
  const violations = findIsolationViolations(sourceEntries, artifactEntries, contentEntries);
  if (violations.length) {
    process.stderr.write(`${violations.join('\n')}\n`);
    process.exitCode = 1;
    return;
  }
  process.stdout.write(
    `E2E isolation passed: ${sourcePaths.length} source files, ${contentPaths.length} production content inputs, and ${artifactPaths.length} build artifacts scanned; zero forbidden matches.\n`,
  );
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
