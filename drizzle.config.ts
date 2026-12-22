import { defineConfig } from 'drizzle-kit';
import { getDatabaseUrlForTools } from './src/shared/env';

export default defineConfig({
  schema: [
    './src/modules/content/infrastructure/schema.ts',
    './src/modules/identity/infrastructure/schema.ts',
    './src/modules/learning/infrastructure/schema.ts',
    './src/modules/quiz/infrastructure/schema.ts',
    './src/modules/certificates/infrastructure/schema.ts',
  ],
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: { url: getDatabaseUrlForTools() },
});
