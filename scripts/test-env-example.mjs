import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateEnvExample } from './env-example-validation.mjs';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const example = await readFile(resolve(repositoryRoot, '.env.example'), 'utf8');

assert.doesNotThrow(() => validateEnvExample(example));
assert.throws(
  () =>
    validateEnvExample(example.replace('DATABASE_URL=\n', 'DATABASE_URL=postgresql://synthetic:secret@postgres/db\n')),
  /DATABASE_URL must have an empty value/,
);
assert.throws(
  () => validateEnvExample(example.replace(/# Synthetic, isolated PostgreSQL connection[^\n]*\n# Format:[^\n]*\n/, '')),
  /DATABASE_URL must have a comment immediately above it/,
);
assert.throws(() => validateEnvExample(`${example}\n# Duplicate\nNODE_ENV=\n`), /NODE_ENV is duplicated/);
assert.throws(
  () => validateEnvExample(example.replace(/# Runtime mode[\s\S]*?NODE_ENV=\n/, '')),
  /Missing required environment variable NODE_ENV/,
);

process.stdout.write(
  'Environment example fixtures passed: empty values required; missing comments and duplicate keys rejected.\n',
);
