import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { getEnv } from '../src/shared/env.ts';
import { createContentSyncUseCase } from '../src/modules/content/application/content-sync.ts';
import { createPostgresContentSyncRepository } from '../src/modules/content/infrastructure/content-sync-repository.ts';
import { backfillLessonProgressVersions } from './content-version-backfill.ts';
import { loadPublishedContentSyncBooks } from './content-sync-input.mjs';
import { connectAndAssertLocalPostgresServer, createLocalPostgresClient } from './local-postgres-target.ts';

const env = getEnv();
if (env.NODE_ENV === 'production') throw new Error('content_sync_is_local_only');

const databaseURL = env.DATABASE_URL;
const client = createLocalPostgresClient(databaseURL);
const pool = new Pool({ connectionString: databaseURL, connectionTimeoutMillis: 1_000, max: 4 });
let connected = false;

try {
  await connectAndAssertLocalPostgresServer(client);
  connected = true;
  await migrate(drizzle(client), { migrationsFolder: './drizzle' });

  const books = await loadPublishedContentSyncBooks('content/books', { trustedRoot: process.cwd() });
  const sourceRevision = process.env.GIT_COMMIT?.trim() || 'local';
  const sync = createContentSyncUseCase(createPostgresContentSyncRepository(pool, sourceRevision));
  const results = await sync.sync(books);
  const backfilled = await backfillLessonProgressVersions(pool);

  if (results.length === 0) {
    process.stdout.write(
      `No published books to sync; draft books were excluded. Backfilled ${backfilled} legacy progress row(s).\n`,
    );
  } else {
    for (const result of results) {
      process.stdout.write(
        `${result.outcome} ${result.bookId} version ${result.version} content-version ${result.contentVersionId}\n`,
      );
    }
    process.stdout.write(`Backfilled ${backfilled} exact unique legacy progress row(s).\n`);
  }
} finally {
  await pool.end();
  if (connected) await client.end();
}
