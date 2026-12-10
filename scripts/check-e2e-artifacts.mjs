import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const requiredAxeReports = [
  'en-shelf',
  'vi-shelf',
  'en-lesson',
  'vi-fallback-lesson',
  'vi-fallback-lesson-dark',
].flatMap((route) => [390, 1440].map((width) => `axe-${route}-${width}.json`));

export function findMissingAxeReports(report) {
  const attachments = new Set();
  function visit(value) {
    if (Array.isArray(value)) {
      for (const item of value) visit(item);
      return;
    }
    if (!value || typeof value !== 'object') return;
    const record = value;
    if (
      typeof record.name === 'string' &&
      record.name.startsWith('axe-') &&
      record.name.endsWith('.json') &&
      record.contentType === 'application/json'
    ) {
      attachments.add(record.name);
    }
    for (const child of Object.values(record)) visit(child);
  }
  visit(report);
  return requiredAxeReports.filter((name) => !attachments.has(name));
}

async function main() {
  const htmlReportPath = join('playwright-report', 'index.html');
  const jsonReportPath = join('test-results', 'e2e-results.json');
  const [html, json] = await Promise.all([readFile(htmlReportPath, 'utf8'), readFile(jsonReportPath, 'utf8')]);
  if (!html.trim()) throw new Error('Playwright HTML report is empty.');
  const missing = findMissingAxeReports(JSON.parse(json));
  if (missing.length) throw new Error(`Required axe reports are missing: ${missing.join(', ')}`);
  const retainedReportPath = join('playwright-report', 'e2e-results.json');
  await mkdir(dirname(retainedReportPath), { recursive: true });
  await copyFile(jsonReportPath, retainedReportPath);
  process.stdout.write(`Playwright and axe artifacts verified: ${requiredAxeReports.length} axe reports retained.\n`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : 'E2E artifact validation failed.'}\n`);
    process.exitCode = 1;
  });
}
