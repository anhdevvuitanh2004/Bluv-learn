import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { getEnv } from '../../src/shared';
import { connectAndAssertLocalPostgresServer, createIntegrationDatabaseClient } from './database-safety';
import { createPostgresProgressTransferAdapter } from '../../src/modules/learning/infrastructure/progress-transfer-repository';

const databaseURL = getEnv().DATABASE_URL;
const client = createIntegrationDatabaseClient(databaseURL);
const pool = new Pool({ connectionString: databaseURL, connectionTimeoutMillis: 1_000, max: 8 });
const syntheticUserIds = [`integration-transfer-a-${randomUUID()}`, `integration-transfer-b-${randomUUID()}`];
const revisionHash = 'd'.repeat(64);
const fixedTime = new Date('2026-12-14T06:00:00.000Z');
let connected = false;

function createTransferStore() {
  const adapter = createPostgresProgressTransferAdapter(pool);
  return {
    ...adapter,
    applyImport(input: Parameters<typeof adapter.repository.applyImport>[1]) {
      return adapter.transactionRunner.run((transaction) => adapter.repository.applyImport(transaction, input));
    },
  };
}

beforeAll(async () => {
  await connectAndAssertLocalPostgresServer(client);
  connected = true;
  await migrate(drizzle(client), { migrationsFolder: './drizzle' });
  await client.query('insert into "user" (id, name, email) values ($1, $2, $3), ($4, $5, $6)', [
    syntheticUserIds[0],
    'Synthetic Transfer A',
    `${syntheticUserIds[0]}@example.test`,
    syntheticUserIds[1],
    'Synthetic Transfer B',
    `${syntheticUserIds[1]}@example.test`,
  ]);
});

afterAll(async () => {
  if (connected) await client.query('delete from "user" where id = any($1::text[])', [syntheticUserIds]);
  await pool.end();
  if (connected) await client.end();
});

describe('learning progress transfer PostgreSQL transactions and ownership', () => {
  it('creates the additive marker table with a cascading identity foreign key and no raw payload column', async () => {
    const columns = await client.query<{ column_name: string }>(
      "select column_name from information_schema.columns where table_schema = 'public' and table_name = 'progress_imports' order by ordinal_position",
    );
    expect(columns.rows.map(({ column_name }) => column_name)).toEqual([
      'user_id',
      'idempotency_key',
      'payload_digest',
      'accepted_count',
      'already_complete_count',
      'rejected_count',
      'created_at',
    ]);
    const foreignKey = await client.query<{ delete_rule: string }>(
      `select rc.delete_rule from information_schema.referential_constraints rc
       join information_schema.table_constraints tc on tc.constraint_name = rc.constraint_name
       where tc.table_schema = 'public' and tc.table_name = 'progress_imports'`,
    );
    expect(foreignKey.rows).toEqual([{ delete_rule: 'CASCADE' }]);
  });

  it('atomically replays concurrent identical imports and conflicts on a changed digest', async () => {
    const transfer = createTransferStore();
    const input = {
      userId: syntheticUserIds[0] as string,
      idempotencyKey: `concurrent-${randomUUID()}`,
      payloadDigest: 'a'.repeat(64),
      completedLessons: [
        {
          lessonId: '01-transfer-concurrency',
          contentRevisionHash: revisionHash,
          completedAt: fixedTime,
          updatedAt: fixedTime,
        },
      ],
      rejectedCount: 2,
    };

    const outcomes = await Promise.all([transfer.applyImport(input), transfer.applyImport(input)]);
    expect(outcomes.map(({ status }) => status).sort()).toEqual(['imported', 'replayed']);
    expect(outcomes[0]?.summary ?? outcomes[1]?.summary).toEqual({
      acceptedCount: 1,
      alreadyCompleteCount: 0,
      rejectedCount: 2,
    });
    await expect(transfer.applyImport({ ...input, payloadDigest: 'b'.repeat(64), rejectedCount: 0 })).resolves.toEqual({
      status: 'conflict',
    });
    const stored = await transfer.repository.findImport(input.userId, input.idempotencyKey);
    expect(stored).toEqual({
      payloadDigest: 'a'.repeat(64),
      summary: { acceptedCount: 1, alreadyCompleteCount: 0, rejectedCount: 2 },
    });
  });

  it('keeps the existing completion timestamps and records additive current-revision counts', async () => {
    const transfer = createTransferStore();
    const userId = syntheticUserIds[0] as string;
    const completion = {
      lessonId: '02-transfer-additive',
      contentRevisionHash: revisionHash,
      completedAt: fixedTime,
      updatedAt: fixedTime,
    };
    await transfer.applyImport({
      userId,
      idempotencyKey: `first-${randomUUID()}`,
      payloadDigest: 'c'.repeat(64),
      completedLessons: [completion],
      rejectedCount: 0,
    });
    const repeat = await transfer.applyImport({
      userId,
      idempotencyKey: `second-${randomUUID()}`,
      payloadDigest: 'e'.repeat(64),
      completedLessons: [{ ...completion, completedAt: new Date(fixedTime.getTime() + 60_000) }],
      rejectedCount: 1,
    });
    expect(repeat).toEqual({
      status: 'imported',
      summary: { acceptedCount: 0, alreadyCompleteCount: 1, rejectedCount: 1 },
    });
    await expect(transfer.repository.listCompletions(userId)).resolves.toContainEqual(completion);
  });

  it('rolls back the import marker and earlier progress rows when a later row violates a database constraint', async () => {
    const transfer = createTransferStore();
    const userId = syntheticUserIds[0] as string;
    const idempotencyKey = `rollback-${randomUUID()}`;
    const validCompletion = {
      lessonId: '03-transfer-rollback',
      contentRevisionHash: 'f'.repeat(64),
      completedAt: fixedTime,
      updatedAt: fixedTime,
    };

    await expect(
      transfer.applyImport({
        userId,
        idempotencyKey,
        payloadDigest: '9'.repeat(64),
        completedLessons: [validCompletion, { ...validCompletion, lessonId: 'not-a-lesson' }],
        rejectedCount: 0,
      }),
    ).rejects.toMatchObject({ code: '23514' });
    await expect(transfer.repository.findImport(userId, idempotencyKey)).resolves.toBeNull();
    const rolledBack = await client.query<{ count: string }>(
      'select count(*)::text as count from lesson_progress where user_id = $1 and lesson_id = $2',
      [userId, validCompletion.lessonId],
    );
    expect(rolledBack.rows[0]?.count).toBe('0');
  });

  it('exports completion rows only for the requested user and cascades import markers on deletion', async () => {
    const transfer = createTransferStore();
    const userA = `integration-transfer-export-${randomUUID()}`;
    const userB = syntheticUserIds[1] as string;
    await client.query('insert into "user" (id, name, email) values ($1, $2, $3)', [
      userA,
      'Synthetic Transfer Export',
      `${userA}@example.test`,
    ]);
    await transfer.applyImport({
      userId: userA,
      idempotencyKey: `export-a-${randomUUID()}`,
      payloadDigest: '1'.repeat(64),
      completedLessons: [
        {
          lessonId: '04-transfer-export',
          contentRevisionHash: revisionHash,
          completedAt: fixedTime,
          updatedAt: fixedTime,
        },
      ],
      rejectedCount: 0,
    });
    await transfer.applyImport({
      userId: userB,
      idempotencyKey: `export-b-${randomUUID()}`,
      payloadDigest: '2'.repeat(64),
      completedLessons: [
        {
          lessonId: '04-transfer-export',
          contentRevisionHash: revisionHash,
          completedAt: fixedTime,
          updatedAt: fixedTime,
        },
      ],
      rejectedCount: 0,
    });
    await expect(transfer.repository.listCompletions(userA)).resolves.toEqual([
      {
        lessonId: '04-transfer-export',
        contentRevisionHash: revisionHash,
        completedAt: fixedTime,
        updatedAt: fixedTime,
      },
    ]);
    await client.query('delete from "user" where id = $1', [userA]);
    const remainingMarkers = await client.query<{ count: string }>(
      'select count(*)::text as count from progress_imports where user_id = $1',
      [userA],
    );
    expect(remainingMarkers.rows[0]?.count).toBe('0');
  });
});
