import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { getEnv } from '../../src/shared';
import { connectAndAssertLocalPostgresServer, createIntegrationDatabaseClient } from './database-safety';
import { createPostgresProgressRepository } from '../../src/modules/learning/infrastructure/progress-repository';
import { createPostgresCertificateProgressReader } from '../../src/modules/learning/infrastructure/certificate-progress-reader';

const databaseURL = getEnv().DATABASE_URL;
const client = createIntegrationDatabaseClient(databaseURL);
const pool = new Pool({ connectionString: databaseURL, connectionTimeoutMillis: 1_000, max: 8 });
const syntheticUserIds = [`integration-progress-a-${randomUUID()}`, `integration-progress-b-${randomUUID()}`];
const revisionHash = 'a'.repeat(64);
const otherRevisionHash = 'b'.repeat(64);
const contentVersionA = '00000000-0000-4000-8000-000000000021';
const contentVersionB = '00000000-0000-4000-8000-000000000022';
const progressBookId = `integration-progress-book-${randomUUID()}`;
const fixedTime = new Date('2026-12-14T04:00:00.000Z');
let connected = false;

beforeAll(async () => {
  await connectAndAssertLocalPostgresServer(client);
  connected = true;
  await migrate(drizzle(client), { migrationsFolder: './drizzle' });
  await client.query(
    `insert into books (id, slug, sort_order, level, status)
     values ($1, $2, 9996, 'beginner', 'published')`,
    [progressBookId, progressBookId],
  );
  await client.query(
    `insert into content_versions (id, book_id, version, content_hash, source_revision, snapshot)
     values ($1, $3, 1, $4, 'synthetic-progress-test', '{}'::jsonb),
            ($2, $3, 2, $5, 'synthetic-progress-test', '{}'::jsonb)`,
    [contentVersionA, contentVersionB, progressBookId, 'c'.repeat(64), 'd'.repeat(64)],
  );
  await client.query(
    `insert into lesson_versions
       (content_version_id, lesson_id, lesson_order, source_hash, content_revision_hash)
     values ($1, '01-synthetic-progress', 1, $2, $3),
            ($4, '01-synthetic-progress', 1, $2, $3)`,
    [contentVersionA, 'e'.repeat(64), revisionHash, contentVersionB],
  );
});

afterAll(async () => {
  if (connected) {
    await client.query('delete from "user" where id = any($1::text[])', [syntheticUserIds]);
    await client.query('delete from lesson_versions where content_version_id = any($1::uuid[])', [
      [contentVersionA, contentVersionB],
    ]);
    await client.query('delete from content_versions where id = any($1::uuid[])', [[contentVersionA, contentVersionB]]);
    await client.query('delete from books where id = $1', [progressBookId]);
  }
  await pool.end();
  if (connected) await client.end();
});

describe('learning server progress PostgreSQL migration and ownership', () => {
  it('applies the additive progress migration while retaining existing module tables', async () => {
    const result = await client.query<{
      relation_name: string | null;
      user_relation: boolean;
      books_relation: string | null;
      limiter_relation: string | null;
    }>(
      `select to_regclass('public.lesson_progress')::text as relation_name,
              to_regclass('public."user"') is not null as user_relation,
              to_regclass('public.books')::text as books_relation,
              to_regclass('public.identity_application_rate_limit_buckets')::text as limiter_relation`,
    );

    expect(result.rows[0]).toEqual({
      relation_name: 'lesson_progress',
      user_relation: true,
      books_relation: 'books',
      limiter_relation: 'identity_application_rate_limit_buckets',
    });
    const progressColumns = await client.query<{ column_name: string }>(
      "select column_name from information_schema.columns where table_schema = 'public' and table_name = 'lesson_progress' order by ordinal_position",
    );
    expect(progressColumns.rows.map(({ column_name }) => column_name)).toEqual([
      'user_id',
      'lesson_id',
      'content_revision_hash',
      'completed_at',
      'updated_at',
      'content_version_id',
      'id',
    ]);
  });

  it('keeps repeated completion idempotent and isolates identical lesson revisions by user', async () => {
    await client.query('insert into "user" (id, name, email) values ($1, $2, $3), ($4, $5, $6)', [
      syntheticUserIds[0],
      'Synthetic Progress A',
      `${syntheticUserIds[0]}@example.test`,
      syntheticUserIds[1],
      'Synthetic Progress B',
      `${syntheticUserIds[1]}@example.test`,
    ]);
    const repository = createPostgresProgressRepository(pool);
    const first = await repository.complete({
      userId: syntheticUserIds[0],
      lessonId: '01-synthetic-progress',
      contentVersionId: contentVersionA,
      contentRevisionHash: revisionHash,
      completedAt: fixedTime,
      updatedAt: fixedTime,
    });
    const repeated = await repository.complete({
      userId: syntheticUserIds[0],
      lessonId: '01-synthetic-progress',
      contentVersionId: contentVersionA,
      contentRevisionHash: revisionHash,
      completedAt: new Date(fixedTime.getTime() + 60_000),
      updatedAt: new Date(fixedTime.getTime() + 60_000),
    });

    expect(repeated).toEqual(first);
    await expect(
      repository.complete({
        userId: syntheticUserIds[0],
        lessonId: '01-synthetic-progress',
        contentVersionId: contentVersionA,
        contentRevisionHash: otherRevisionHash,
        completedAt: fixedTime,
        updatedAt: fixedTime,
      }),
    ).rejects.toThrow('lesson_progress_version_conflict');
    await repository.complete({
      userId: syntheticUserIds[1],
      lessonId: '01-synthetic-progress',
      contentVersionId: contentVersionA,
      contentRevisionHash: revisionHash,
      completedAt: fixedTime,
      updatedAt: fixedTime,
    });

    const certificateProgress = createPostgresCertificateProgressReader(pool);
    await expect(
      certificateProgress.listCertificateCompletions({
        userId: syntheticUserIds[0]!,
        contentVersionId: contentVersionB,
        lessonIds: ['01-synthetic-progress'],
      }),
    ).resolves.toEqual([]);

    const sameLessonInNewBookVersion = await repository.complete({
      userId: syntheticUserIds[0],
      lessonId: '01-synthetic-progress',
      contentVersionId: contentVersionB,
      contentRevisionHash: revisionHash,
      completedAt: new Date(fixedTime.getTime() + 120_000),
      updatedAt: new Date(fixedTime.getTime() + 120_000),
    });
    expect(sameLessonInNewBookVersion.completedAt).toEqual(new Date(fixedTime.getTime() + 120_000));
    await expect(
      repository.findCompletion(syntheticUserIds[0], '01-synthetic-progress', contentVersionB, revisionHash),
    ).resolves.toMatchObject({ completedAt: new Date(fixedTime.getTime() + 120_000) });
    await expect(
      certificateProgress.listCertificateCompletions({
        userId: syntheticUserIds[0]!,
        contentVersionId: contentVersionB,
        lessonIds: ['01-synthetic-progress'],
      }),
    ).resolves.toEqual([
      {
        lessonId: '01-synthetic-progress',
        contentVersionId: contentVersionB,
        contentRevisionHash: revisionHash,
      },
    ]);

    const rows = await client.query<{
      user_id: string;
      content_revision_hash: string;
      content_version_id: string;
      completed_at: Date;
      updated_at: Date;
    }>(
      `select user_id, content_revision_hash, content_version_id, completed_at, updated_at from lesson_progress
       where lesson_id = $1 order by user_id, content_version_id, content_revision_hash`,
      ['01-synthetic-progress'],
    );
    expect(rows.rows).toHaveLength(3);
    expect(
      rows.rows.find((row) => row.user_id === syntheticUserIds[0] && row.content_revision_hash === revisionHash),
    ).toMatchObject({
      completed_at: fixedTime,
      updated_at: fixedTime,
    });
    await expect(
      repository.findCompletion(syntheticUserIds[1], '01-synthetic-progress', contentVersionA, revisionHash),
    ).resolves.toMatchObject({ completedAt: fixedTime, updatedAt: fixedTime });
    await expect(
      repository.findCompletion(syntheticUserIds[1], '01-synthetic-progress', contentVersionA, otherRevisionHash),
    ).resolves.toBeNull();
  });

  it('enforces the identity foreign key and cascades progress on synthetic user deletion', async () => {
    const repository = createPostgresProgressRepository(pool);
    const unknownUserId = `integration-progress-unknown-${randomUUID()}`;
    await expect(
      repository.complete({
        userId: unknownUserId,
        lessonId: '02-synthetic-progress',
        contentVersionId: contentVersionA,
        contentRevisionHash: revisionHash,
        completedAt: fixedTime,
        updatedAt: fixedTime,
      }),
    ).rejects.toMatchObject({ code: '23503' });

    const beforeDelete = await client.query<{ count: string }>(
      'select count(*)::text as count from lesson_progress where user_id = $1',
      [syntheticUserIds[0]],
    );
    expect(Number(beforeDelete.rows[0].count)).toBe(2);
    await client.query('delete from "user" where id = $1', [syntheticUserIds[0]]);
    const afterDelete = await client.query<{ count: string }>(
      'select count(*)::text as count from lesson_progress where user_id = $1',
      [syntheticUserIds[0]],
    );
    expect(afterDelete.rows[0].count).toBe('0');
  });
});
