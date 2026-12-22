import { resolve } from 'node:path';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { createContentRepository } from '../src/modules/content/infrastructure/repository';
import { hashCanonicalEnglishLesson } from '../src/modules/content/application/content-revision-hash';
import * as schema from '../src/modules/content/infrastructure/schema';

const databaseURL = process.env.DATABASE_URL;
if (!databaseURL) throw new Error('DATABASE_URL is required for the canonical fixture hash.');

const pool = new Pool({ connectionString: databaseURL, connectionTimeoutMillis: 1_000 });
try {
  const repository = createContentRepository(drizzle(pool, { schema }), resolve(process.cwd(), 'content/books'));
  const lesson = await repository.getLesson('en', 's1-fixture-book', '01-guest-progress');
  if (!lesson) throw new Error('The published fixture lesson could not be resolved from the allowlisted fixture.');
  process.stdout.write(`${hashCanonicalEnglishLesson(lesson)}\n`);
} finally {
  await pool.end();
}
