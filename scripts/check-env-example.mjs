import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateEnvExample } from './env-example-validation.mjs';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = await readFile(resolve(repositoryRoot, '.env.example'), 'utf8');
const count = validateEnvExample(source);
process.stdout.write(`Environment example validation passed: ${count} documented variables; all values are empty.\n`);
