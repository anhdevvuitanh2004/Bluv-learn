import { defineConfig } from 'drizzle-kit';
import { getDatabaseUrlForTools } from './src/shared/env';

export default defineConfig({
  schema: './src/modules/content/infrastructure/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: { url: getDatabaseUrlForTools() },
});
