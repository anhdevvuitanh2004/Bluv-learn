import { copyFile, mkdir, readFile, readdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const requiredS0AxeReports = [
  'en-shelf',
  'vi-shelf',
  'en-lesson',
  'vi-fallback-lesson',
  'vi-fallback-lesson-dark',
].flatMap((route) => [390, 1440].map((width) => `axe-${route}-${width}.json`));

const s1Surfaces = [
  {
    id: 'overview-en',
    surface: 'overview',
    locale: 'en',
    contentLocale: 'en',
    route: '/en/books/database',
  },
  {
    id: 'overview-vi',
    surface: 'overview',
    locale: 'vi',
    contentLocale: 'vi',
    route: '/vi/books/database',
  },
  {
    id: 'reader-en',
    surface: 'reader',
    locale: 'en',
    contentLocale: 'en',
    route: '/en/books/database/lessons/01-relational-foundations',
  },
  {
    id: 'reader-vi',
    surface: 'reader',
    locale: 'vi',
    contentLocale: 'vi',
    route: '/vi/books/database/lessons/01-relational-foundations',
  },
  {
    id: 'reader-vi-en-fallback',
    surface: 'reader',
    locale: 'vi',
    contentLocale: 'en',
    route: '/vi/books/database/lessons/01-relational-foundations',
  },
];

const s1Reports = s1Surfaces.flatMap((surface) =>
  [
    { profile: 'desktop', width: 1440, height: 900 },
    { profile: 'mobile', width: 390, height: 844 },
  ].map((viewport) => ({
    ...surface,
    ...viewport,
    name: `axe-s1-${surface.id}-${viewport.profile}-${viewport.width}x${viewport.height}.json`,
  })),
);
const requiredAxeReports = [...requiredS0AxeReports, ...s1Reports.map(({ name }) => name)];

function collectS1Attachments(report) {
  const attachments = [];
  function visit(value) {
    if (Array.isArray(value)) {
      for (const item of value) visit(item);
      return;
    }
    if (!value || typeof value !== 'object') return;
    const record = value;
    if (typeof record.name === 'string' && record.name.startsWith('axe-s1-')) attachments.push(record);
    for (const child of Object.values(record)) visit(child);
  }
  visit(report);
  return attachments;
}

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

async function verifyS1AxeReports(report) {
  const issues = [];
  const attachments = collectS1Attachments(report);
  const counts = new Map();
  for (const attachment of attachments) {
    counts.set(attachment.name, (counts.get(attachment.name) ?? 0) + 1);
  }

  const expectedNames = new Set(s1Reports.map(({ name }) => name));
  for (const name of expectedNames) {
    const count = counts.get(name) ?? 0;
    if (count === 0) issues.push(`${name} is missing`);
    if (count > 1) issues.push(`${name} appears ${count} times`);
  }
  for (const name of counts.keys()) {
    if (!expectedNames.has(name)) issues.push(`${name} is not a required S1 report`);
  }
  if (attachments.length !== s1Reports.length) {
    issues.push(`expected exactly ${s1Reports.length} S1 axe attachments, found ${attachments.length}`);
  }
  const testResultsDirectory = resolve('test-results');
  const s1ReportFiles = (await readdir(testResultsDirectory)).filter((name) => name.startsWith('axe-s1-'));
  const expectedFileNames = new Set(s1Reports.map(({ name }) => name));
  for (const expected of expectedFileNames) {
    if (!s1ReportFiles.includes(expected)) issues.push(`${expected} is missing from test-results`);
  }
  for (const name of s1ReportFiles) {
    if (!expectedFileNames.has(name)) issues.push(`${name} is an unexpected S1 report in test-results`);
  }
  if (s1ReportFiles.length !== s1Reports.length) {
    issues.push(`expected exactly ${s1Reports.length} S1 report files in test-results, found ${s1ReportFiles.length}`);
  }

  for (const expected of s1Reports) {
    const matching = attachments.filter((attachment) => attachment.name === expected.name);
    if (matching.length !== 1) continue;
    const [attachment] = matching;
    if (attachment.contentType !== 'application/json') {
      issues.push(`${expected.name} has content type ${String(attachment.contentType)} instead of application/json`);
      continue;
    }
    let axeReport;
    try {
      axeReport = JSON.parse(await readFile(join(testResultsDirectory, expected.name), 'utf8'));
    } catch {
      issues.push(`${expected.name} cannot be read as JSON from test-results`);
      continue;
    }

    const metadata = axeReport?.metadata;
    const viewportMatches =
      metadata?.viewport?.width === expected.width && metadata?.viewport?.height === expected.height;
    if (
      metadata?.surface !== expected.surface ||
      metadata?.locale !== expected.locale ||
      metadata?.contentLocale !== expected.contentLocale ||
      metadata?.route !== expected.route ||
      !viewportMatches
    ) {
      issues.push(`${expected.name} metadata does not match ${expected.route} at ${expected.width}x${expected.height}`);
    }
    if (!Array.isArray(axeReport?.violations)) {
      issues.push(`${expected.name} has no axe violations array`);
      continue;
    }
    const blockingViolations = axeReport.violations.filter((violation) =>
      ['critical', 'serious'].includes(violation.impact ?? ''),
    );
    if (blockingViolations.length > 0) {
      issues.push(`${expected.name} contains ${blockingViolations.length} critical/serious axe violations`);
    }
  }

  return issues;
}

async function main() {
  const htmlReportPath = join('playwright-report', 'index.html');
  const jsonReportPath = join('test-results', 'e2e-results.json');
  const [html, json] = await Promise.all([readFile(htmlReportPath, 'utf8'), readFile(jsonReportPath, 'utf8')]);
  if (!html.trim()) throw new Error('Playwright HTML report is empty.');
  const missing = findMissingAxeReports(JSON.parse(json));
  if (missing.length) throw new Error(`Required axe reports are missing: ${missing.join(', ')}`);
  const s1Issues = await verifyS1AxeReports(JSON.parse(json));
  if (s1Issues.length) throw new Error(`S1 axe artifact validation failed: ${s1Issues.join('; ')}`);
  const retainedReportPath = join('playwright-report', 'e2e-results.json');
  await mkdir(dirname(retainedReportPath), { recursive: true });
  await copyFile(jsonReportPath, retainedReportPath);
  process.stdout.write(
    `Playwright and axe artifacts verified: ${requiredS0AxeReports.length} S0 and ${s1Reports.length} S1 reports retained.\n`,
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : 'E2E artifact validation failed.'}\n`);
    process.exitCode = 1;
  });
}
