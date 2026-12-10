import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
});
const runtimeModeSchema = z.enum(['development', 'test', 'production']).default('development');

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

export function getDatabaseUrlForTools() {
  return z
    .string()
    .url()
    .parse(process.env.DATABASE_URL ?? 'postgresql://localhost:5432/bluv_learn');
}
