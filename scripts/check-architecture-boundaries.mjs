import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { findArchitectureViolations } from './architecture-boundaries.mjs';

async function collect(directory) {
  const paths = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) paths.push(...(await collect(path)));
    else if (/\.(?:ts|tsx|js|jsx|mjs)$/.test(entry.name)) paths.push(path);
  }
  return paths;
}

const paths = await collect('src');
const entries = await Promise.all(
  paths.map(async (path) => [path.replaceAll('\\', '/'), await readFile(path, 'utf8')]),
);
const violations = findArchitectureViolations(entries);
for (const violation of violations) process.stderr.write(`error: ${violation}\n`);
if (violations.length) process.exitCode = 1;
else process.stdout.write(`Architecture boundary check passed: ${entries.length} source files scanned.\n`);
