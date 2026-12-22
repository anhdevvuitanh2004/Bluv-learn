import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { createAccountDeletionService } from '../../src/modules/identity/application/account-deletion';
import { createPostgresAccountDeletionAdapter } from '../../src/modules/identity/infrastructure/account-deletion-repository';
import { assertLocalPurgeServerAddress, runPurgeExpiredAccounts } from '../../scripts/purge-expired-accounts.mjs';
import { getEnv } from '../../src/shared';
import { connectAndAssertLocalPostgresServer, createIntegrationDatabaseClient } from './database-safety';

const databaseURL = getEnv().DATABASE_URL;
const client = createIntegrationDatabaseClient(databaseURL);
const pool = new Pool({ connectionString: databaseURL, connectionTimeoutMillis: 1_000, max: 8 });
const fixedNow = new Date('2026-12-14T05:00:00.000Z');
const syntheticUserIds: string[] = [];
const syntheticEmails: string[] = [];
let connected = false;

function createService(
  adapter: ReturnType<typeof createPostgresAccountDeletionAdapter>,
  clock: { now(): Date },
  capturedEmails: Array<{ recipient: string; subject: string; text: string }>,
  waitBeforeEmailCommit?: () => Promise<void>,
) {
  return createAccountDeletionService({
    repository: adapter.repository,
    transactionRunner: adapter.transactionRunner,
    emailSender: {
      async send(message: { recipient: string; subject: string; text: string }) {
        capturedEmails.push(message);
        await waitBeforeEmailCommit?.();
      },
    },
    buildDeletionEmail: async ({ locale, recipient, url }) => ({
      recipient,
      subject: `synthetic deletion (${locale})`,
      text: `Cancel account deletion: ${url}`,
    }),
    clock,
    randomBytes,
    publicOrigin: 'https://bluv.example.test',
  });
}

function proofFromEmail(text: string): string {
  const link = /https:\/\/[^\s]+/.exec(text)?.[0];
  if (!link) throw new Error('synthetic cancellation email link was missing');
  const url = new URL(link);
  expect(url.searchParams.has('proof')).toBe(false);
  const proof = new URLSearchParams(url.hash.slice(1)).get('proof');
  if (!proof) throw new Error('synthetic cancellation proof was missing');
  return proof;
}

async function insertSyntheticUser(label: string): Promise<{ userId: string; email: string }> {
  const userId = `integration-deletion-${label}-${randomUUID()}`;
  const email = `${userId}@example.test`;
  syntheticUserIds.push(userId);
  syntheticEmails.push(email);
  await client.query(
    'insert into "user" (id, name, email, email_verified, preferred_locale) values ($1, $2, $3, true, $4)',
    [userId, `Synthetic deletion ${label}`, email, 'en'],
  );
  return { userId, email };
}

async function seedOwnedRows(userId: string, email: string): Promise<void> {
  const suffix = randomUUID();
  await client.query('insert into account (id, account_id, provider_id, user_id) values ($1, $2, $3, $4)', [
    `synthetic-auth-${suffix}`,
    `synthetic-provider-${suffix}`,
    'credential',
    userId,
  ]);
  await client.query('insert into session (id, expires_at, token, user_id) values ($1, $2, $3, $4)', [
    `synthetic-session-${suffix}`,
    new Date(fixedNow.getTime() + 60 * 60_000),
    `synthetic-token-${suffix}`,
    userId,
  ]);
  await client.query('insert into verification (id, identifier, value, expires_at) values ($1, $2, $3, $4)', [
    `synthetic-verification-${suffix}`,
    email,
    `synthetic-verification-value-${suffix}`,
    new Date(fixedNow.getTime() + 60 * 60_000),
  ]);
  await client.query(
    `insert into lesson_progress (user_id, lesson_id, content_revision_hash, completed_at, updated_at)
     values ($1, $2, $3, $4, $4)`,
    [userId, '01-synthetic-deletion', 'a'.repeat(64), fixedNow],
  );
  await client.query(
    `insert into progress_imports
       (user_id, idempotency_key, payload_digest, accepted_count, already_complete_count, rejected_count)
     values ($1, $2, $3, 1, 0, 0)`,
    [userId, `synthetic-deletion-${suffix}`, 'b'.repeat(64)],
  );
}

async function countOwnedRows(userId: string, email: string) {
  const user = await client.query('select count(*)::integer as count from "user" where id = $1', [userId]);
  const account = await client.query('select count(*)::integer as count from account where user_id = $1', [userId]);
  const session = await client.query('select count(*)::integer as count from session where user_id = $1', [userId]);
  const verification = await client.query('select count(*)::integer as count from verification where identifier = $1', [
    email,
  ]);
  const progress = await client.query('select count(*)::integer as count from lesson_progress where user_id = $1', [
    userId,
  ]);
  const imports = await client.query('select count(*)::integer as count from progress_imports where user_id = $1', [
    userId,
  ]);
  const proofs = await client.query(
    'select count(*)::integer as count from account_deletion_proofs where user_id = $1',
    [userId],
  );
  return {
    user: user.rows[0]?.count,
    account: account.rows[0]?.count,
    session: session.rows[0]?.count,
    verification: verification.rows[0]?.count,
    progress: progress.rows[0]?.count,
    imports: imports.rows[0]?.count,
    proofs: proofs.rows[0]?.count,
  };
}

async function waitForBlockedSessionInsert(marker: string): Promise<void> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < 5_000) {
    const result = await client.query<{ blocked: boolean }>(
      `select exists (
         select 1 from pg_stat_activity
         where wait_event_type = 'Lock' and query like $1
       ) as blocked`,
      [`%${marker}%`],
    );
    if (result.rows[0]?.blocked) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('session_insert_did_not_wait_for_account_lock');
}

beforeAll(async () => {
  await connectAndAssertLocalPostgresServer(client);
  connected = true;
  await migrate(drizzle(client), { migrationsFolder: './drizzle' });
});

afterAll(async () => {
  if (connected) {
    await client.query('delete from verification where identifier = any($1::text[])', [syntheticEmails]);
    await client.query('delete from "user" where id = any($1::text[])', [syntheticUserIds]);
  }
  await pool.end();
  if (connected) await client.end();
});

describe('account deletion PostgreSQL lifecycle and purge transactions', () => {
  it('keeps the original deadline and proof, revokes old sessions, and denies pending-account sign-in', async () => {
    const { userId, email } = await insertSyntheticUser('repeat');
    const adapter = createPostgresAccountDeletionAdapter(pool);
    const capturedEmails: Array<{ recipient: string; subject: string; text: string }> = [];
    let now = fixedNow;
    const service = createService(adapter, { now: () => new Date(now) }, capturedEmails);
    await seedOwnedRows(userId, email);

    const first = await service.requestDeletion({ userId });
    const firstProof = proofFromEmail(capturedEmails[0]?.text ?? '');
    const firstDigest = createHash('sha256').update(firstProof, 'utf8').digest('hex');
    now = new Date(fixedNow.getTime() + 8 * 24 * 60 * 60_000);
    const retry = await service.requestDeletion({ userId });

    expect(retry.purgeAt).toEqual(first.purgeAt);
    expect(capturedEmails).toHaveLength(1);
    expect(await countOwnedRows(userId, email)).toMatchObject({ session: 0, account: 1, verification: 1 });
    await expect(service.assertAccountCanSignIn(userId)).rejects.toThrow();
    const storedProofs = await client.query<Record<string, unknown>>(
      'select * from account_deletion_proofs where user_id = $1',
      [userId],
    );
    expect(storedProofs.rows).toHaveLength(1);
    expect(JSON.stringify(storedProofs.rows)).toContain(firstDigest);
    expect(JSON.stringify(storedProofs.rows)).not.toContain(firstProof);
    await client.query('delete from verification where identifier = $1', [email]);
    await client.query('delete from "user" where id = $1', [userId]);
  });

  it('serializes a session insert whose sign-in check passed while deletion holds the account lock', async () => {
    const { userId, email } = await insertSyntheticUser('session-deletion-race');
    const adapter = createPostgresAccountDeletionAdapter(pool);
    const capturedEmails: Array<{ recipient: string; subject: string; text: string }> = [];
    let signalEmailStep: (() => void) | undefined;
    let releaseEmailStep: (() => void) | undefined;
    const emailStepReached = new Promise<void>((resolve) => {
      signalEmailStep = resolve;
    });
    const emailStepRelease = new Promise<void>((resolve) => {
      releaseEmailStep = resolve;
    });
    const service = createService(adapter, { now: () => new Date(fixedNow) }, capturedEmails, async () => {
      signalEmailStep?.();
      await emailStepRelease;
    });
    await seedOwnedRows(userId, email);
    const sessionClient = await pool.connect();
    let deletion: Promise<{ status: 'scheduled'; purgeAt: Date }> | undefined;
    let sessionInsert: Promise<unknown> | undefined;
    let deletionCommitted = false;
    let cancelled = false;

    try {
      deletion = service.requestDeletion({ userId });
      await emailStepReached;
      await expect(service.assertAccountCanSignIn(userId)).resolves.toBeUndefined();

      const marker = `s2-deletion-race-${randomUUID()}`;
      sessionInsert = sessionClient.query(
        'insert into session (id, expires_at, token, user_id) values ($1, $2, $3, $4) /* s2-deletion-race */',
        [marker, new Date(fixedNow.getTime() + 60 * 60_000), `synthetic-racing-token-${randomUUID()}`, userId],
      );
      await waitForBlockedSessionInsert('s2-deletion-race');

      releaseEmailStep?.();
      await deletion;
      deletionCommitted = true;
      await expect(sessionInsert).rejects.toMatchObject({
        code: '23514',
        constraint: 'session_requires_active_account',
      });
      const sessions = await client.query<{ count: string }>(
        'select count(*)::text as count from session where user_id = $1',
        [userId],
      );
      expect(sessions.rows[0]?.count).toBe('0');

      const proof = proofFromEmail(capturedEmails[0]?.text ?? '');
      await service.cancelDeletion({ proof, origin: 'https://bluv.example.test' });
      cancelled = true;
    } finally {
      releaseEmailStep?.();
      if (deletion) {
        const settled = await Promise.allSettled([deletion]);
        deletionCommitted ||= settled[0]?.status === 'fulfilled';
      }
      if (sessionInsert) await Promise.allSettled([sessionInsert]);
      sessionClient.release();
      if (!cancelled && deletionCommitted && capturedEmails[0]) {
        const proof = proofFromEmail(capturedEmails[0].text);
        await service.cancelDeletion({ proof, origin: 'https://bluv.example.test' });
      }
    }
  });

  it('rejects changing an existing session to a different account owner', async () => {
    const originalOwner = await insertSyntheticUser('immutable-session-owner');
    const newOwner = await insertSyntheticUser('rejected-session-owner');
    const sessionId = `synthetic-immutable-session-${randomUUID()}`;
    await client.query('insert into session (id, expires_at, token, user_id) values ($1, $2, $3, $4)', [
      sessionId,
      new Date(fixedNow.getTime() + 60 * 60_000),
      `synthetic-immutable-token-${randomUUID()}`,
      originalOwner.userId,
    ]);

    await expect(
      client.query('update session set user_id = $1 where id = $2', [newOwner.userId, sessionId]),
    ).rejects.toMatchObject({ code: '23514', constraint: 'session_user_immutable' });
    const owner = await client.query<{ user_id: string }>('select user_id from session where id = $1', [sessionId]);
    expect(owner.rows[0]?.user_id).toBe(originalOwner.userId);
  });

  it('leaves GET confirmation read-only and permits exactly one concurrent same-origin cancellation with no new session', async () => {
    const { userId, email } = await insertSyntheticUser('cancel');
    const adapter = createPostgresAccountDeletionAdapter(pool);
    const capturedEmails: Array<{ recipient: string; subject: string; text: string }> = [];
    const service = createService(adapter, { now: () => new Date(fixedNow) }, capturedEmails);
    await seedOwnedRows(userId, email);
    await service.requestDeletion({ userId });
    const message = capturedEmails[0];
    if (!message) throw new Error('synthetic cancellation email was not captured');
    const proof = proofFromEmail(message.text);

    await expect(service.getCancellationConfirmation({ proof })).resolves.toMatchObject({ available: true });
    const beforePost = await client.query<{ deleted_at: Date | null }>('select deleted_at from "user" where id = $1', [
      userId,
    ]);
    expect(beforePost.rows[0]?.deleted_at).not.toBeNull();
    const outcomes = await Promise.allSettled([
      service.cancelDeletion({ proof, origin: 'https://attacker.example' }),
      service.cancelDeletion({ proof, origin: 'https://bluv.example.test' }),
      service.cancelDeletion({ proof, origin: 'https://bluv.example.test' }),
    ]);

    expect(outcomes.filter((outcome) => outcome.status === 'fulfilled')).toHaveLength(1);
    expect(outcomes.filter((outcome) => outcome.status === 'rejected')).toHaveLength(2);
    const afterPost = await client.query<{ deleted_at: Date | null }>('select deleted_at from "user" where id = $1', [
      userId,
    ]);
    expect(afterPost.rows[0]?.deleted_at).toBeNull();
    expect(await countOwnedRows(userId, email)).toMatchObject({ session: 0 });
    const proofRows = await client.query<{ consumed_at: Date | null }>(
      'select consumed_at from account_deletion_proofs where user_id = $1',
      [userId],
    );
    expect(proofRows.rows).toHaveLength(1);
    expect(proofRows.rows[0]?.consumed_at).not.toBeNull();
  });

  it('dry-runs without mutation, rolls back a partial purge, then resolves the expiry race as terminal purge', async () => {
    const { userId, email } = await insertSyntheticUser('purge');
    const adapter = createPostgresAccountDeletionAdapter(pool);
    const capturedEmails: Array<{ recipient: string; subject: string; text: string }> = [];
    let now = fixedNow;
    const clock = { now: () => new Date(now) };
    const service = createService(adapter, clock, capturedEmails);
    await seedOwnedRows(userId, email);
    const deletion = await service.requestDeletion({ userId });
    expect(deletion.purgeAt.getTime()).toBeGreaterThan(fixedNow.getTime());
    now = deletion.purgeAt;

    const targetVerifier = async () => {
      const connectedAddress = await pool.query<{ server_address: string | null }>(
        'select inet_server_addr()::text as server_address',
      );
      assertLocalPurgeServerAddress(connectedAddress.rows[0]?.server_address);
    };
    const dryRun = await runPurgeExpiredAccounts({
      runtimeMode: 'test',
      args: [],
      targetVerifier,
      purgeAdapter: adapter.purgeAdapter,
      clock,
    });
    expect(dryRun).toMatchObject({ mode: 'dry-run', eligibleCount: 1, purgedCount: 0 });
    expect(await countOwnedRows(userId, email)).toEqual({
      user: 1,
      account: 1,
      session: 0,
      verification: 1,
      progress: 1,
      imports: 1,
      proofs: 1,
    });

    await expect(
      adapter.transactionRunner.run(async (transaction) => {
        await adapter.repository.purgeExpiredAccount(transaction, { userId, now });
        throw new Error('synthetic_failure_after_account_purge');
      }),
    ).rejects.toThrow('synthetic_failure_after_account_purge');
    expect(await countOwnedRows(userId, email)).toEqual({
      user: 1,
      account: 1,
      session: 0,
      verification: 1,
      progress: 1,
      imports: 1,
      proofs: 1,
    });

    const message = capturedEmails[0];
    if (!message) throw new Error('synthetic cancellation email was not captured');
    const proof = proofFromEmail(message.text);
    const [cancelOutcome, purgeOutcome] = await Promise.allSettled([
      service.cancelDeletion({ proof, origin: 'https://bluv.example.test' }),
      runPurgeExpiredAccounts({
        runtimeMode: 'test',
        args: ['--confirm-local-purge'],
        targetVerifier,
        purgeAdapter: adapter.purgeAdapter,
        clock,
      }),
    ]);

    expect(cancelOutcome.status).toBe('rejected');
    expect(purgeOutcome.status).toBe('fulfilled');
    if (purgeOutcome.status === 'fulfilled') {
      expect(purgeOutcome.value).toMatchObject({ mode: 'applied', purgedCount: 1 });
    }
    expect(await countOwnedRows(userId, email)).toEqual({
      user: 0,
      account: 0,
      session: 0,
      verification: 0,
      progress: 0,
      imports: 0,
      proofs: 0,
    });
  });
});
