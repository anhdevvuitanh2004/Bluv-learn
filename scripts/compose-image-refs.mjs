import { readFile } from 'node:fs/promises';

const imageVariables = ['POSTGRES_IMAGE', 'REDIS_IMAGE', 'MIGRATION_IMAGE', 'APP_IMAGE', 'CADDY_IMAGE'];
const pinnedReference =
  /^[a-z0-9]+(?:[._-][a-z0-9]+)*(?::[0-9]+)?(?:\/[a-z0-9]+(?:[._-][a-z0-9]+)*)*:[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}@sha256:[a-f0-9]{64}$/;

function parseEnvironmentFile(source) {
  const values = new Map();
  for (const [index, line] of source.split(/\r?\n/).entries()) {
    const trimmed = line.trim();
    if (trimmed === '' || trimmed.startsWith('#')) continue;
    const assignment = /^([A-Z][A-Z0-9_]*)=(.*)$/.exec(trimmed);
    if (!assignment) throw new Error(`Invalid environment-file assignment on line ${index + 1}`);
    const [, key, rawValue] = assignment;
    if (values.has(key)) throw new Error(`Duplicate environment-file key ${key}`);
    const value =
      rawValue.length >= 2 && rawValue[0] === rawValue.at(-1) && ['"', "'"].includes(rawValue[0])
        ? rawValue.slice(1, -1)
        : rawValue;
    values.set(key, value);
  }
  return values;
}

async function readImageValues(envFile) {
  const fromFile = envFile ? parseEnvironmentFile(await readFile(envFile, 'utf8')) : new Map();
  return new Map(imageVariables.map((key) => [key, process.env[key] ?? fromFile.get(key)]));
}

export async function validateComposeImageReferences(envFile) {
  const values = await readImageValues(envFile);
  const errors = [];
  for (const key of imageVariables) {
    const value = values.get(key);
    if (!value) errors.push(`${key} is missing`);
    else if (!pinnedReference.test(value))
      errors.push(`${key} must be a lowercase image:tag@sha256:<64-hex-digest> reference`);
  }
  return errors;
}
