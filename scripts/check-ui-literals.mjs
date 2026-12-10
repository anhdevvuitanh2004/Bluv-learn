import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { findUiLiteralViolations } from './i18n-validation.mjs';

async function collect(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await collect(path)));
    else if (/\.(?:tsx|ts)$/.test(entry.name)) files.push(path);
  }
  return files;
}

const paths = [...(await collect('src/app')), ...(await collect('src/components'))];
const entries = await Promise.all(paths.map(async (path) => [path, await readFile(path, 'utf8')]));
const errors = findUiLiteralViolations(entries);
for (const error of errors) process.stderr.write(`error: ${error}\n`);
if (errors.length) process.exitCode = 1;
else process.stdout.write(`UI literal validation passed: ${entries.length} app/component source files checked.\n`);
