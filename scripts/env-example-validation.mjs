export const requiredEnvironmentKeys = [
  'DATABASE_URL',
  'REDIS_URL',
  'BETTER_AUTH_URL',
  'BETTER_AUTH_SECRET',
  'GITHUB_CLIENT_ID',
  'GITHUB_CLIENT_SECRET',
  'NODE_ENV',
  'NODE_IMAGE',
  'POSTGRES_IMAGE',
  'REDIS_IMAGE',
  'CADDY_IMAGE',
  'APP_IMAGE',
  'MIGRATION_IMAGE',
  'POSTGRES_DB',
  'POSTGRES_USER',
  'POSTGRES_PASSWORD',
  'SITE_ADDRESS',
  'LOCAL_SITE_ADDRESS',
];

export function validateEnvExample(source) {
  const lines = source.split(/\r?\n/);
  const entries = new Map();

  lines.forEach((line, index) => {
    if (line.trim() === '' || line.startsWith('#')) return;
    const match = /^([A-Z][A-Z0-9_]*)=(.*)$/.exec(line);
    if (!match) throw new Error(`Invalid environment example entry at line ${index + 1}.`);

    const [, key, value] = match;
    if (entries.has(key)) throw new Error(`${key} is duplicated.`);
    if (value !== '') throw new Error(`${key} must have an empty value.`);
    if (!lines[index - 1]?.startsWith('#')) {
      throw new Error(`${key} must have a comment immediately above it.`);
    }
    entries.set(key, true);
  });

  for (const key of requiredEnvironmentKeys) {
    if (!entries.has(key)) throw new Error(`Missing required environment variable ${key}.`);
  }
  for (const key of entries.keys()) {
    if (!requiredEnvironmentKeys.includes(key)) throw new Error(`Unexpected environment variable ${key}.`);
  }

  return entries.size;
}
