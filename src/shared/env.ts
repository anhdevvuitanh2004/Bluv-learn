import { z } from 'zod';

const betterAuthDefaultSecret = 'better-auth-secret-12345678901234567890';

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
});
const runtimeModeSchema = z.enum(['development', 'test', 'production']).default('development');
const configuredRuntimeModeSchema = z.enum(['development', 'test', 'production']);
const optionalCredentialSchema = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().trim().min(1).optional(),
);
const authEnvSchema = z
  .object({
    BETTER_AUTH_URL: z
      .string()
      .trim()
      .url()
      .refine((value) => ['http:', 'https:'].includes(new URL(value).protocol), {
        message: 'BETTER_AUTH_URL must use HTTP or HTTPS',
      }),
    BETTER_AUTH_SECRET: z
      .string()
      .min(32)
      .refine((value) => value !== betterAuthDefaultSecret, {
        message: 'BETTER_AUTH_SECRET must not use Better Auth’s default secret',
      }),
    GITHUB_CLIENT_ID: optionalCredentialSchema,
    GITHUB_CLIENT_SECRET: optionalCredentialSchema,
  })
  .superRefine((values, context) => {
    if (Boolean(values.GITHUB_CLIENT_ID) !== Boolean(values.GITHUB_CLIENT_SECRET)) {
      context.addIssue({
        code: 'custom',
        message: 'GitHub client ID and secret must be set together',
        path: ['GITHUB_CLIENT_ID'],
      });
    }
  });

export type AuthEnv = z.infer<typeof authEnvSchema>;

export function parseAuthEnv(input: Record<string, string | undefined>): AuthEnv {
  return authEnvSchema.parse(input);
}

export function getAuthEnv(): AuthEnv {
  return parseAuthEnv({
    BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
    GITHUB_CLIENT_ID: process.env.GITHUB_CLIENT_ID,
    GITHUB_CLIENT_SECRET: process.env.GITHUB_CLIENT_SECRET,
  });
}

export function isGitHubOAuthAvailable(input: { clientId?: string; clientSecret?: string }): boolean {
  return Boolean(input.clientId?.trim() && input.clientSecret?.trim());
}

export function getGitHubOAuthAvailability(): boolean {
  const parsed = authEnvSchema.safeParse({
    BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
    GITHUB_CLIENT_ID: process.env.GITHUB_CLIENT_ID,
    GITHUB_CLIENT_SECRET: process.env.GITHUB_CLIENT_SECRET,
  });
  return (
    parsed.success &&
    isGitHubOAuthAvailable({
      clientId: parsed.data.GITHUB_CLIENT_ID,
      clientSecret: parsed.data.GITHUB_CLIENT_SECRET,
    })
  );
}

export function getEnv() {
  return envSchema.parse({
    DATABASE_URL: process.env.DATABASE_URL,
    REDIS_URL: process.env.REDIS_URL,
    NODE_ENV: process.env.NODE_ENV,
  });
}

export function getRuntimeMode() {
  return runtimeModeSchema.parse(process.env.NODE_ENV);
}

export function getConfiguredRuntimeMode() {
  if (process.env.NODE_ENV === undefined) throw new Error('purge_runtime_mode_required');
  const result = configuredRuntimeModeSchema.safeParse(process.env.NODE_ENV);
  if (!result.success) throw new Error('purge_runtime_mode_invalid');
  return result.data;
}

export function getRequiredDatabaseUrl() {
  const result = z.string().url().safeParse(process.env.DATABASE_URL);
  if (!result.success) throw new Error('purge_database_url_required');
  return result.data;
}

export function getDatabaseUrlForTools() {
  return z
    .string()
    .url()
    .parse(process.env.DATABASE_URL ?? 'postgresql://localhost:5432/bluv_learn');
}
