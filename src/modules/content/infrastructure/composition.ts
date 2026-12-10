import { resolve } from 'node:path';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { getEnv } from '../../../shared/env';
import * as schema from './schema';
import { createContentRepository } from './repository';
import type { ContentReader } from '../application/content-reader';

let contentRepositoryInstance: ContentReader | undefined;

function getRepository(): ContentReader {
  if (!contentRepositoryInstance) {
    const { DATABASE_URL } = getEnv();
    const pool = new Pool({ connectionString: DATABASE_URL, connectionTimeoutMillis: 1_000 });
    contentRepositoryInstance = createContentRepository(
      drizzle(pool, { schema }),
      resolve(process.cwd(), 'content/books'),
    );
  }
  return contentRepositoryInstance;
}

export const contentRepository: ContentReader = {
  listPublished(locale) {
    return getRepository().listPublished(locale);
  },
  getLesson(locale, slug, lessonId) {
    return getRepository().getLesson(locale, slug, lessonId);
  },
};
