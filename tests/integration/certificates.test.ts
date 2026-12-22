import { createHash, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { getEnv } from '../../src/shared';
import { createPostgresCertificateRepository } from '../../src/modules/certificates/infrastructure/certificate-repository';
import { createCertificateIssuanceService } from '../../src/modules/certificates/application/issue-certificate';
import { createPostgresCertificateProgressReader } from '../../src/modules/learning/infrastructure/certificate-progress-reader';
import { createPostgresCertificateFinalTestAttemptReader } from '../../src/modules/quiz/infrastructure/certificate-attempt-reader';
import type { SqlQueryExecutor } from '../../src/shared/ports';
import { connectAndAssertLocalPostgresServer, createIntegrationDatabaseClient } from './database-safety';

const databaseURL = getEnv().DATABASE_URL;
const client = createIntegrationDatabaseClient(databaseURL);
const pool = new Pool({ connectionString: databaseURL, connectionTimeoutMillis: 1_000, max: 6 });
const suffix = randomUUID().replaceAll('-', '');
const bookId = `integration-certificate-${suffix}`;
const bookSlug = bookId;
const contentVersionId = randomUUID();
const secondContentVersionId = randomUUID();
const userIds = [
  `integration-certificate-a-${suffix}`,
  `integration-certificate-b-${suffix}`,
  `integration-certificate-admin-${suffix}`,
  `integration-certificate-consent-${suffix}`,
  `integration-certificate-revocation-owner-${suffix}`,
  `integration-certificate-transaction-${suffix}`,
];
const attemptIds = [randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID()];
const sessionIds = [randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID()];
const idempotencyKeys = [randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID()];
const fixedTime = new Date('2026-12-17T04:00:00.000Z');
let connected = false;

function certificateInput(input: {
  userId?: string;
  bookId?: string;
  attemptId?: string;
  contentVersionId?: string;
  certificateId?: string;
  digest?: string;
  name?: string;
  locale?: 'en' | 'vi';
  publicNameConsentAt?: Date | null;
}) {
  return {
    certificateId: input.certificateId ?? randomUUID(),
    userId: input.userId ?? userIds[0]!,
    bookId: input.bookId ?? bookId,
    contentVersionId: input.contentVersionId ?? contentVersionId,
    finalTestAttemptId: input.attemptId ?? attemptIds[0]!,
    issueLocale: input.locale ?? 'en',
    displayNameSnapshot: input.name ?? 'Synthetic Learner',
    publicNameConsentAt: input.publicNameConsentAt ?? null,
    verificationCodeDigest: input.digest ?? createHash('sha256').update(randomUUID()).digest('hex'),
    issuedAt: fixedTime,
  };
}

async function seedSyntheticRows(): Promise<void> {
  await client.query(
    `insert into books (id, slug, sort_order, level, status)
     values ($1, $2, 9995, 'beginner', 'published')`,
    [bookId, bookSlug],
  );
  await client.query(
    `insert into content_versions (id, book_id, version, content_hash, source_revision, snapshot)
     values ($1, $2, 1, $3, 'synthetic-certificate-integration', '{}'::jsonb),
            ($4, $2, 2, $5, 'synthetic-certificate-integration', '{}'::jsonb)`,
    [contentVersionId, bookId, 'c'.repeat(64), secondContentVersionId, 'e'.repeat(64)],
  );
  await client.query(
    `insert into "user" (id, name, email)
     values ($1, 'Synthetic Certificate A', $2),
            ($3, 'Synthetic Certificate B', $4),
            ($5, 'Synthetic Certificate Admin', $6),
            ($7, 'Synthetic Certificate Consent', $8),
            ($9, 'Synthetic Certificate Revocation Owner', $10),
            ($11, 'Synthetic Certificate Transaction Learner', $12)`,
    [
      userIds[0],
      `${userIds[0]}@example.test`,
      userIds[1],
      `${userIds[1]}@example.test`,
      userIds[2],
      `${userIds[2]}@example.test`,
      userIds[3],
      `${userIds[3]}@example.test`,
      userIds[4],
      `${userIds[4]}@example.test`,
      userIds[5],
      `${userIds[5]}@example.test`,
    ],
  );

  for (const [index, userId] of userIds.entries()) {
    await client.query(
      `insert into quiz_attempt_sessions
         (session_id, user_id, content_version_id, assessment_kind, assessment_id, book_id,
          question_order, option_order, state, expires_at, consumed_at)
       values ($1, $2, $3, 'book_final', $4, $5, '[]'::jsonb, '{}'::jsonb, 'consumed', $6, $6)`,
      [sessionIds[index], userId, contentVersionId, `final-${suffix}`, bookId, fixedTime],
    );
    await client.query(
      `insert into quiz_attempts
         (attempt_id, session_id, user_id, content_version_id, assessment_kind, assessment_id,
          book_id, idempotency_key, answer_digest, submitted_at, score_numerator, score_denominator, passed)
       values ($1, $2, $3, $4, 'book_final', $5, $6, $7, $8, $9, 16, 20, true)`,
      [
        attemptIds[index],
        sessionIds[index],
        userId,
        contentVersionId,
        `final-${suffix}`,
        bookId,
        idempotencyKeys[index],
        'd'.repeat(64),
        fixedTime,
      ],
    );
  }
}

async function cleanSyntheticRows(): Promise<void> {
  await client.query('delete from "user" where id = any($1::text[])', [userIds]);
  await client.query('delete from content_versions where id = any($1::uuid[])', [
    [contentVersionId, secondContentVersionId],
  ]);
  await client.query('delete from books where id = $1', [bookId]);
}

beforeAll(async () => {
  await connectAndAssertLocalPostgresServer(client);
  connected = true;
  await migrate(drizzle(client), { migrationsFolder: './drizzle' });
  await seedSyntheticRows();
});

afterAll(async () => {
  if (connected) await cleanSyntheticRows();
  await pool.end();
  if (connected) await client.end();
});

describe('certificates PostgreSQL ownership and idempotency', () => {
  it('creates certificate-owned tables with explicit public and private fields', async () => {
    const result = await client.query<{
      relation_name: string | null;
      grant_relation: string | null;
      audit_relation: string | null;
    }>(
      `select to_regclass('public.certificates')::text as relation_name,
              to_regclass('public.certificate_admin_grants')::text as grant_relation,
              to_regclass('public.certificate_audit_events')::text as audit_relation`,
    );
    expect(result.rows[0]).toEqual({
      relation_name: 'certificates',
      grant_relation: 'certificate_admin_grants',
      audit_relation: 'certificate_audit_events',
    });

    const columns = await client.query<{ column_name: string }>(
      `select column_name from information_schema.columns
       where table_schema = 'public' and table_name = 'certificates' order by ordinal_position`,
    );
    expect(columns.rows.map(({ column_name }) => column_name)).toEqual([
      'certificate_id',
      'user_id',
      'book_id',
      'content_version_id',
      'final_test_attempt_id',
      'issue_locale',
      'display_name_snapshot',
      'public_name_consent_at',
      'verification_code_digest',
      'issued_at',
      'status',
      'revoked_at',
      'revoked_by',
      'revocation_reason',
    ]);
  });

  it('enforces every cross-module foreign key declared by the certificate migrations', async () => {
    const constraints = await client.query<{
      constraint_name: string;
      source_relation: string;
      source_columns: string[];
      target_relation: string;
      target_columns: string[];
    }>(
      `select constraint_row.conname as constraint_name,
              constraint_row.conrelid::regclass::text as source_relation,
              constraint_row.confrelid::regclass::text as target_relation,
              array(
                select source_attribute.attname::text
                from unnest(constraint_row.conkey) with ordinality as source_key(attnum, ordinal)
                join pg_attribute as source_attribute
                  on source_attribute.attrelid = constraint_row.conrelid
                 and source_attribute.attnum = source_key.attnum
                order by source_key.ordinal
              ) as source_columns,
              array(
                select target_attribute.attname::text
                from unnest(constraint_row.confkey) with ordinality as target_key(attnum, ordinal)
                join pg_attribute as target_attribute
                  on target_attribute.attrelid = constraint_row.confrelid
                 and target_attribute.attnum = target_key.attnum
                order by target_key.ordinal
              ) as target_columns
       from pg_constraint as constraint_row
       where constraint_row.contype = 'f'
         and constraint_row.conrelid in (
           'public.certificate_admin_grants'::regclass,
           'public.certificates'::regclass,
           'public.certificate_audit_events'::regclass
         )
       order by constraint_row.conname`,
    );
    expect(constraints.rows).toEqual([
      {
        constraint_name: 'certificate_admin_grants_user_id_user_id_fk',
        source_relation: 'certificate_admin_grants',
        source_columns: ['user_id'],
        target_relation: '"user"',
        target_columns: ['id'],
      },
      {
        constraint_name: 'certificate_audit_events_actor_user_id_user_id_fk',
        source_relation: 'certificate_audit_events',
        source_columns: ['actor_user_id'],
        target_relation: '"user"',
        target_columns: ['id'],
      },
      {
        constraint_name: 'certificate_audit_events_certificate_id_certificates_certificat',
        source_relation: 'certificate_audit_events',
        source_columns: ['certificate_id'],
        target_relation: 'certificates',
        target_columns: ['certificate_id'],
      },
      {
        constraint_name: 'certificates_book_id_books_id_fk',
        source_relation: 'certificates',
        source_columns: ['book_id'],
        target_relation: 'books',
        target_columns: ['id'],
      },
      {
        constraint_name: 'certificates_content_version_id_content_versions_id_fk',
        source_relation: 'certificates',
        source_columns: ['content_version_id'],
        target_relation: 'content_versions',
        target_columns: ['id'],
      },
      {
        constraint_name: 'certificates_final_test_attempt_owner_version_fk',
        source_relation: 'certificates',
        source_columns: ['final_test_attempt_id', 'user_id', 'content_version_id'],
        target_relation: 'quiz_attempts',
        target_columns: ['attempt_id', 'user_id', 'content_version_id'],
      },
      {
        constraint_name: 'certificates_revoked_by_user_id_fk',
        source_relation: 'certificates',
        source_columns: ['revoked_by'],
        target_relation: '"user"',
        target_columns: ['id'],
      },
      {
        constraint_name: 'certificates_user_id_user_id_fk',
        source_relation: 'certificates',
        source_columns: ['user_id'],
        target_relation: '"user"',
        target_columns: ['id'],
      },
    ]);
  });

  it('rejects invalid references to identity, content, attempt, grant, and audit records', async () => {
    const repository = createPostgresCertificateRepository(pool);
    const missingUser = `missing-certificate-user-${suffix}`;
    const missingBook = `missing-certificate-book-${suffix}`;

    await expect(repository.issue(certificateInput({ userId: missingUser }))).rejects.toMatchObject({ code: '23503' });
    await expect(repository.issue(certificateInput({ bookId: missingBook }))).rejects.toMatchObject({ code: '23503' });
    await expect(repository.issue(certificateInput({ contentVersionId: randomUUID() }))).rejects.toMatchObject({
      code: '23503',
    });
    await expect(repository.issue(certificateInput({ attemptId: randomUUID() }))).rejects.toMatchObject({
      code: '23503',
    });

    const certificate = await repository.issue(
      certificateInput({
        userId: userIds[5],
        attemptId: attemptIds[5],
        digest: createHash('sha256').update(randomUUID()).digest('hex'),
      }),
    );
    await expect(
      client.query('insert into certificate_admin_grants (slot, user_id) values (1, $1)', [missingUser]),
    ).rejects.toMatchObject({ code: '23503' });
    await expect(
      client.query(
        `insert into certificate_audit_events (certificate_id, actor_user_id, event_type)
         values ($1, $2, 'public_name_consent_withdrawn')`,
        [certificate.certificate.certificateId, missingUser],
      ),
    ).rejects.toMatchObject({ code: '23503' });
    await expect(
      client.query(
        `insert into certificate_audit_events (certificate_id, actor_user_id, event_type)
         values ($1, $2, 'public_name_consent_withdrawn')`,
        [randomUUID(), userIds[0]],
      ),
    ).rejects.toMatchObject({ code: '23503' });
    await client.query('delete from certificates where certificate_id = $1', [certificate.certificate.certificateId]);
    await expect(
      client.query(
        `insert into certificates
           (user_id, book_id, content_version_id, final_test_attempt_id, issue_locale,
            display_name_snapshot, public_name_consent_at, verification_code_digest, issued_at,
            status, revoked_at, revoked_by, revocation_reason)
         values ($1, $2, $3, $4, 'en', 'Synthetic Learner', null, $5, $6,
                 'revoked', $6, $7, 'synthetic test')`,
        [
          userIds[5],
          bookId,
          contentVersionId,
          attemptIds[5],
          createHash('sha256').update(randomUUID()).digest('hex'),
          fixedTime,
          missingUser,
        ],
      ),
    ).rejects.toMatchObject({ code: '23503' });
  });

  it('locks eligibility rows until transactional certificate issuance commits', async () => {
    const transactionUserId = userIds[5]!;
    const transactionAttemptId = attemptIds[5]!;
    const revisionHash = 'f'.repeat(64);
    const transactionLessonIds = ['01-foundations', '02-unit-tests'] as const;
    await client.query(
      `insert into lesson_progress
         (user_id, lesson_id, content_revision_hash, content_version_id, completed_at, updated_at)
       values ($1, $2, $3, $4, $5, $5), ($1, $6, $3, $4, $5, $5)`,
      [transactionUserId, transactionLessonIds[0], revisionHash, contentVersionId, fixedTime, transactionLessonIds[1]],
    );

    let signalRowsLocked!: () => void;
    let releaseIssuance!: () => void;
    const rowsLocked = new Promise<void>((resolve) => {
      signalRowsLocked = resolve;
    });
    const issuanceGate = new Promise<void>((resolve) => {
      releaseIssuance = resolve;
    });
    const progressReader = createPostgresCertificateProgressReader(pool);
    const attemptReader = createPostgresCertificateFinalTestAttemptReader(pool);
    const service = createCertificateIssuanceService({
      repository: createPostgresCertificateRepository(pool),
      content: {
        async getPublishedBookVersionContext(requestedBookId: string, transaction: SqlQueryExecutor) {
          expect(transaction).toBeDefined();
          return {
            bookId: requestedBookId,
            slug: bookSlug,
            contentVersionId,
            lessons: transactionLessonIds.map((lessonId) => ({ lessonId, contentRevisionHash: revisionHash })),
          };
        },
      },
      progress: {
        listCertificateCompletions: (input, transaction) =>
          progressReader.listCertificateCompletions(input, transaction),
      },
      attempts: {
        async listFinalTestAttempts(input, transaction) {
          const rows = await attemptReader.listFinalTestAttempts(input, transaction);
          signalRowsLocked();
          await issuanceGate;
          return rows;
        },
      },
      clock: { now: () => new Date(fixedTime) },
      createId: randomUUID,
      randomBytes: (size) => Buffer.alloc(size, 74),
    });

    const issuance = service.issue({
      userId: transactionUserId,
      bookId,
      issueLocale: 'en',
      displayName: 'Transaction Learner',
      publicNameConsent: false,
    });
    try {
      await rowsLocked;
      const blockedOperations: Array<{ query: string; values: unknown[] }> = [
        {
          query: 'delete from lesson_progress where user_id = $1 and lesson_id = $2 and content_version_id = $3',
          values: [transactionUserId, transactionLessonIds[0], contentVersionId],
        },
        {
          query: 'update quiz_attempts set score_numerator = 15 where attempt_id = $1',
          values: [transactionAttemptId],
        },
      ];
      for (const { query, values } of blockedOperations) {
        const contender = await pool.connect();
        try {
          await contender.query('begin');
          await contender.query("set local lock_timeout = '150ms'");
          await expect(contender.query(query, values)).rejects.toMatchObject({ code: '55P03' });
        } finally {
          await contender.query('rollback').catch(() => undefined);
          contender.release();
        }
      }
    } finally {
      releaseIssuance();
    }

    const result = await issuance;
    expect(result).toMatchObject({ eligible: true, alreadyIssued: false });
    const persisted = await client.query<{ count: string }>(
      'select count(*)::text as count from certificates where user_id = $1 and book_id = $2',
      [transactionUserId, bookId],
    );
    expect(persisted.rows[0]?.count).toBe('1');
  });

  it('lists records only for the requested certificate owner', async () => {
    const repository = createPostgresCertificateRepository(pool);
    const own = await repository.issue(
      certificateInput({ userId: userIds[2], attemptId: attemptIds[2], digest: '1'.repeat(64) }),
    );

    const owner = await repository.listByUser(userIds[2]!);
    const otherOwner = await repository.listByUser(userIds[0]!);
    const publicLookup = await repository.findByVerificationCodeDigest('1'.repeat(64));
    const ownDownload = await repository.getForOwner(own.certificate.certificateId, userIds[2]!);
    const otherDownload = await repository.getForOwner(own.certificate.certificateId, userIds[0]!);
    expect(owner.map(({ certificateId }) => certificateId)).toContain(own.certificate.certificateId);
    expect(owner.every(({ userId }) => userId === userIds[2])).toBe(true);
    expect(otherOwner.map(({ certificateId }) => certificateId)).not.toContain(own.certificate.certificateId);
    expect(publicLookup).toMatchObject({ certificateId: own.certificate.certificateId, bookId });
    expect(ownDownload).toMatchObject({ certificateId: own.certificate.certificateId, userId: userIds[2] });
    expect(otherDownload).toBeNull();
    await expect(repository.findByVerificationCodeDigest('f'.repeat(64))).resolves.toBeNull();
  });

  it('returns one immutable record for concurrent duplicate issuance and a later replay', async () => {
    const repository = createPostgresCertificateRepository(pool);
    const firstInput = certificateInput({ digest: 'a'.repeat(64), name: 'First Snapshot', locale: 'en' });
    const [firstResult, concurrentResult] = await Promise.all([
      repository.issue(firstInput),
      repository.issue(firstInput),
    ]);
    const first = firstResult.certificate;
    const concurrent = concurrentResult.certificate;

    expect(first).toEqual(concurrent);
    expect([firstResult.created, concurrentResult.created].filter(Boolean)).toHaveLength(1);
    expect(first).toMatchObject({
      certificateId: firstInput.certificateId,
      userId: firstInput.userId,
      bookId,
      contentVersionId,
      finalTestAttemptId: attemptIds[0],
      issueLocale: 'en',
      displayNameSnapshot: 'First Snapshot',
      publicNameConsentAt: null,
      verificationCodeDigest: 'a'.repeat(64),
      issuedAt: fixedTime,
      status: 'valid',
    });

    const replay = await repository.issue(
      certificateInput({ digest: 'b'.repeat(64), name: 'Changed Retry Payload', locale: 'vi' }),
    );
    expect(replay).toEqual({ certificate: first, created: false });
    const count = await client.query<{ count: string }>(
      `select count(*)::text as count from certificates where user_id = $1 and book_id = $2 and content_version_id = $3`,
      [firstInput.userId, bookId, contentVersionId],
    );
    expect(count.rows[0]?.count).toBe('1');

    const refreshed = await repository.refreshShareLink({
      certificateId: first.certificateId,
      userId: first.userId,
      verificationCodeDigest: 'c'.repeat(64),
    });
    expect(refreshed).toMatchObject({
      certificateId: first.certificateId,
      userId: first.userId,
      verificationCodeDigest: 'c'.repeat(64),
      status: 'valid',
    });
    const digestCounts = await client.query<{ old_digest: string; active_digest: string }>(
      `select (select count(*)::text from certificates where verification_code_digest = $1) as old_digest,
              (select count(*)::text from certificates where verification_code_digest = $2) as active_digest`,
      ['a'.repeat(64), 'c'.repeat(64)],
    );
    expect(digestCounts.rows[0]).toEqual({ old_digest: '0', active_digest: '1' });
    await expect(
      repository.refreshShareLink({
        certificateId: first.certificateId,
        userId: userIds[1]!,
        verificationCodeDigest: 'd'.repeat(64),
      }),
    ).rejects.toMatchObject({ code: 'certificate_not_found' });
  });

  it('rejects a certificate linked to another user’s final-test attempt', async () => {
    const repository = createPostgresCertificateRepository(pool);
    await expect(
      repository.issue(certificateInput({ userId: userIds[1], attemptId: attemptIds[0], digest: 'e'.repeat(64) })),
    ).rejects.toMatchObject({ code: '23503' });
  });

  it('rejects a final-test attempt from a different content version', async () => {
    const repository = createPostgresCertificateRepository(pool);
    await expect(
      repository.issue(
        certificateInput({
          contentVersionId: secondContentVersionId,
          attemptId: attemptIds[0],
          digest: '9'.repeat(64),
        }),
      ),
    ).rejects.toMatchObject({ code: '23503' });
  });

  it('rejects verification digest reuse and never reactivates a revoked certificate', async () => {
    const repository = createPostgresCertificateRepository(pool);
    await expect(
      repository.issue(certificateInput({ userId: userIds[1], attemptId: attemptIds[1], digest: 'c'.repeat(64) })),
    ).rejects.toMatchObject({ code: 'certificate_conflict' });

    const created = (
      await repository.issue(certificateInput({ userId: userIds[1], attemptId: attemptIds[1], digest: 'b'.repeat(64) }))
    ).certificate;
    await client.query(
      `update certificates set status = 'revoked', revoked_at = $2, revoked_by = $3, revocation_reason = $4
       where certificate_id = $1`,
      [created.certificateId, fixedTime, userIds[2], 'Synthetic test revocation'],
    );

    await expect(
      repository.issue(certificateInput({ userId: userIds[1], attemptId: attemptIds[1], digest: '8'.repeat(64) })),
    ).rejects.toMatchObject({ code: 'certificate_revoked' });
    await expect(
      repository.refreshShareLink({
        certificateId: created.certificateId,
        userId: userIds[1]!,
        verificationCodeDigest: '7'.repeat(64),
      }),
    ).rejects.toMatchObject({ code: 'certificate_revoked' });
    const revoked = await client.query<{ status: string; verification_code_digest: string }>(
      'select status, verification_code_digest from certificates where certificate_id = $1',
      [created.certificateId],
    );
    expect(revoked.rows[0]).toEqual({ status: 'revoked', verification_code_digest: 'b'.repeat(64) });
  });

  it('withdraws public-name consent once without revoking the certificate or duplicating its audit event', async () => {
    const repository = createPostgresCertificateRepository(pool);
    const input = certificateInput({
      userId: userIds[3],
      attemptId: attemptIds[3],
      name: 'Sam Example',
      digest: '2'.repeat(64),
      publicNameConsentAt: fixedTime,
    });
    const issued = await repository.issue(input);

    const withdrawn = await repository.withdrawPublicNameConsent({
      certificateId: input.certificateId,
      userId: input.userId,
      withdrawnAt: new Date(fixedTime.getTime() + 1_000),
    });
    const retried = await repository.withdrawPublicNameConsent({
      certificateId: input.certificateId,
      userId: input.userId,
      withdrawnAt: new Date(fixedTime.getTime() + 2_000),
    });

    expect(withdrawn).toEqual({ certificateId: input.certificateId, status: 'valid', changed: true });
    expect(retried).toEqual({ certificateId: input.certificateId, status: 'valid', changed: false });
    await expect(
      repository.withdrawPublicNameConsent({
        certificateId: input.certificateId,
        userId: userIds[1]!,
        withdrawnAt: fixedTime,
      }),
    ).rejects.toMatchObject({ code: 'certificate_not_found' });

    const current = await repository.findByVerificationCodeDigest(input.verificationCodeDigest);
    expect(current).toMatchObject({
      certificateId: input.certificateId,
      publicNameConsentAt: null,
      status: 'valid',
      revokedAt: null,
      revokedBy: null,
      revocationReason: null,
    });
    expect(current?.displayNameSnapshot).toBe('Sam Example');
    expect(issued.certificate.status).toBe('valid');
    await expect(repository.getCurrentDownloadPolicy(input.certificateId, input.userId)).resolves.toEqual({
      publicNameConsentAt: null,
      status: 'valid',
    });
    await expect(repository.getCurrentDownloadPolicy(input.certificateId, userIds[1]!)).resolves.toBeNull();

    const audit = await client.query<{
      actor_user_id: string;
      event_type: string;
      reason: string | null;
      occurred_at: Date;
    }>(
      `select actor_user_id, event_type, reason, occurred_at from certificate_audit_events
       where certificate_id = $1 order by occurred_at, event_id`,
      [input.certificateId],
    );
    expect(audit.rows).toEqual([
      {
        actor_user_id: input.userId,
        event_type: 'public_name_consent_withdrawn',
        reason: null,
        occurred_at: new Date(fixedTime.getTime() + 1_000),
      },
    ]);
  });

  it('revokes once for a granted admin, preserves the first audit reason, and keeps private metadata out of the public projection', async () => {
    const repository = createPostgresCertificateRepository(pool);
    const input = certificateInput({
      userId: userIds[4],
      attemptId: attemptIds[4],
      name: 'Consented Learner',
      digest: '6'.repeat(64),
      publicNameConsentAt: fixedTime,
    });
    await repository.issue(input);
    await client.query(`insert into certificate_admin_grants (slot, user_id, granted_at) values (1, $1, $2)`, [
      userIds[2],
      fixedTime,
    ]);

    try {
      await expect(repository.getRevocationAccess(input.certificateId, userIds[2])).resolves.toEqual({
        ownerUserId: input.userId,
        certificateAdmin: true,
      });
      await expect(repository.getRevocationAccess(input.certificateId, userIds[1])).resolves.toEqual({
        ownerUserId: input.userId,
        certificateAdmin: false,
      });

      const revokedAt = new Date(fixedTime.getTime() + 3_000);
      const first = await repository.revokeCertificate({
        certificateId: input.certificateId,
        actorUserId: userIds[2]!,
        reason: 'Confirmed policy violation',
        revokedAt,
      });
      const [retryOne, retryTwo] = await Promise.all([
        repository.revokeCertificate({
          certificateId: input.certificateId,
          actorUserId: userIds[2]!,
          reason: 'Changed retry reason one',
          revokedAt: new Date(revokedAt.getTime() + 1_000),
        }),
        repository.revokeCertificate({
          certificateId: input.certificateId,
          actorUserId: userIds[2]!,
          reason: 'Changed retry reason two',
          revokedAt: new Date(revokedAt.getTime() + 2_000),
        }),
      ]);

      expect(first).toEqual({ certificateId: input.certificateId, status: 'revoked', changed: true });
      expect(retryOne).toEqual({ certificateId: input.certificateId, status: 'revoked', changed: false });
      expect(retryTwo).toEqual({ certificateId: input.certificateId, status: 'revoked', changed: false });

      const current = await repository.findByVerificationCodeDigest(input.verificationCodeDigest);
      expect(current).toMatchObject({
        certificateId: input.certificateId,
        status: 'revoked',
        revokedAt,
        revokedBy: userIds[2],
        revocationReason: 'Confirmed policy violation',
        publicNameConsentAt: fixedTime,
      });
      const publicProjection = await repository.getPublicVerificationById(input.certificateId);
      expect(publicProjection).toMatchObject({ certificateId: input.certificateId, status: 'revoked' });
      expect(Object.keys(publicProjection ?? {}).sort()).toEqual([
        'bookId',
        'certificateId',
        'displayNameSnapshot',
        'issueLocale',
        'issuedAt',
        'publicNameConsentAt',
        'status',
      ]);
      expect(publicProjection).not.toHaveProperty('revokedBy');
      expect(publicProjection).not.toHaveProperty('revocationReason');

      const audit = await client.query<{
        actor_user_id: string;
        event_type: string;
        reason: string | null;
        occurred_at: Date;
      }>(
        `select actor_user_id, event_type, reason, occurred_at from certificate_audit_events
         where certificate_id = $1 order by occurred_at, event_id`,
        [input.certificateId],
      );
      expect(audit.rows).toEqual([
        {
          actor_user_id: userIds[2],
          event_type: 'certificate_revoked',
          reason: 'Confirmed policy violation',
          occurred_at: revokedAt,
        },
      ]);
    } finally {
      await client.query('delete from certificate_admin_grants where slot = 1 and user_id = $1', [userIds[2]]);
    }
  });

  it('limits grants to two unique user slots and cascades certificate state on account purge', async () => {
    const repository = createPostgresCertificateRepository(pool);
    const certificate = (await repository.issue(certificateInput({ digest: 'f'.repeat(64) }))).certificate;
    await client.query(
      `insert into certificate_admin_grants (slot, user_id, granted_at)
       values (1, $1, $2), (2, $3, $2)`,
      [userIds[2], fixedTime, userIds[1]],
    );
    await expect(
      client.query('insert into certificate_admin_grants (slot, user_id, granted_at) values (3, $1, $2)', [
        userIds[0],
        fixedTime,
      ]),
    ).rejects.toMatchObject({ code: '23514' });
    await client.query(
      `insert into certificate_audit_events (certificate_id, actor_user_id, event_type, occurred_at)
       values ($1, $2, 'public_name_consent_withdrawn', $3)`,
      [certificate.certificateId, userIds[0], fixedTime],
    );

    await client.query('delete from "user" where id = $1', [userIds[0]]);
    const purged = await client.query<{ certificates: string; audit: string }>(
      `select (select count(*)::text from certificates where user_id = $1) as certificates,
              (select count(*)::text from certificate_audit_events where certificate_id = $2) as audit`,
      [userIds[0], certificate.certificateId],
    );
    expect(purged.rows[0]).toEqual({ certificates: '0', audit: '0' });
  });
});
