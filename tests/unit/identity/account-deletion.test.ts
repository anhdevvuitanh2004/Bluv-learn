import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { createAccountDeletionService } from '../../../src/modules/identity/application/account-deletion';

const DAY_MS = 24 * 60 * 60 * 1_000;
const publicOrigin = 'https://bluv.example.test';
const fixedNow = new Date('2026-12-14T05:00:00.000Z');
const accountId = 'synthetic-account-a';
const email = 'synthetic-account-a@example.test';

type PendingAccount = {
  id: string;
  email: string;
  emailVerified: boolean;
  preferredLocale: 'en' | 'vi';
  deletedAt: Date | null;
  purgeAt: Date | null;
};

type Proof = {
  userId: string;
  digest: string;
  expiresAt: Date;
  consumedAt: Date | null;
};

function createHarness(options: { now?: Date; users?: PendingAccount[]; failEmail?: boolean } = {}) {
  const state = {
    accounts: new Map<string, PendingAccount>(
      (
        options.users ?? [
          {
            id: accountId,
            email,
            emailVerified: true,
            preferredLocale: 'vi',
            deletedAt: null,
            purgeAt: null,
          },
        ]
      ).map((user) => [user.id, structuredClone(user)]),
    ),
    sessions: new Set([accountId]),
    proofs: new Map<string, Proof>(),
  };
  const sentEmails: Array<{ recipient: string; subject: string; text: string }> = [];
  let now = new Date(options.now ?? fixedNow);
  const transaction = Object.freeze({ kind: 'account-deletion' as const });
  let previousTransaction = Promise.resolve();

  const repository = {
    async findAccount(userId: string) {
      const user = state.accounts.get(userId);
      return user ? structuredClone(user) : null;
    },
    async markPendingDeletion(
      tx: typeof transaction,
      input: { userId: string; deletedAt: Date; purgeAt: Date; proofDigest: string },
    ) {
      expect(tx).toBe(transaction);
      const user = state.accounts.get(input.userId);
      if (!user) throw new Error('account_not_found');
      user.deletedAt = new Date(input.deletedAt);
      user.purgeAt = new Date(input.purgeAt);
      state.proofs.set(input.proofDigest, {
        userId: input.userId,
        digest: input.proofDigest,
        expiresAt: new Date(input.purgeAt),
        consumedAt: null,
      });
    },
    async revokeSessions(tx: typeof transaction, userId: string) {
      expect(tx).toBe(transaction);
      state.sessions.delete(userId);
    },
    async findCancellationProof(digest: string) {
      const proof = state.proofs.get(digest);
      return proof ? structuredClone(proof) : null;
    },
    async cancelPendingDeletion(tx: typeof transaction, input: { proofDigest: string; now: Date }) {
      expect(tx).toBe(transaction);
      const proof = state.proofs.get(input.proofDigest);
      if (!proof) return { status: 'invalid' as const };
      if (proof.consumedAt) return { status: 'consumed' as const };
      if (input.now.getTime() >= proof.expiresAt.getTime()) return { status: 'expired' as const };
      const user = state.accounts.get(proof.userId);
      if (!user) return { status: 'invalid' as const };
      proof.consumedAt = new Date(input.now);
      user.deletedAt = null;
      user.purgeAt = null;
      return { status: 'cancelled' as const };
    },
  };

  const transactionRunner = {
    async run<T>(operation: (tx: typeof transaction) => Promise<T>): Promise<T> {
      let release: (() => void) | undefined;
      const previous = previousTransaction;
      previousTransaction = new Promise<void>((resolve) => {
        release = resolve;
      });
      await previous;
      const snapshot = structuredClone(state);
      try {
        return await operation(transaction);
      } catch (error) {
        state.accounts = snapshot.accounts;
        state.sessions = snapshot.sessions;
        state.proofs = snapshot.proofs;
        throw error;
      } finally {
        release?.();
      }
    },
  };

  const randomBytes = vi.fn((length: number) => Buffer.alloc(length, 0x2a));
  const emailSender = {
    async send(message: { recipient: string; subject: string; text: string }) {
      sentEmails.push(message);
      if (options.failEmail) throw new Error('synthetic_email_delivery_failed');
    },
  };
  const service = createAccountDeletionService({
    repository,
    transactionRunner,
    emailSender,
    buildDeletionEmail: async ({ locale, recipient, url }) => ({
      recipient,
      subject: locale === 'vi' ? 'Yêu cầu xóa tài khoản' : 'Account deletion requested',
      text: `Cancellation link: ${url}`,
    }),
    clock: { now: () => new Date(now) },
    randomBytes,
    publicOrigin,
  });

  return {
    service,
    repository,
    state,
    sentEmails,
    randomBytes,
    setNow(value: Date) {
      now = new Date(value);
    },
  };
}

function cancellationProofFromEmail(message: { text: string }): string {
  const link = /https:\/\/[^\s]+/.exec(message.text)?.[0];
  if (!link) throw new Error('synthetic cancellation email link was missing');
  const url = new URL(link);
  expect(url.searchParams.has('proof')).toBe(false);
  const proof = new URLSearchParams(url.hash.slice(1)).get('proof');
  if (!proof) throw new Error('synthetic cancellation proof was missing');
  return proof;
}

describe('account deletion application service', () => {
  it('moves a verified account to pending deletion, revokes old sessions, and blocks new sign-in', async () => {
    const harness = createHarness();

    const result = await harness.service.requestDeletion({ userId: accountId });

    expect(result).toMatchObject({ purgeAt: new Date(fixedNow.getTime() + 30 * DAY_MS) });
    expect(harness.state.accounts.get(accountId)).toMatchObject({
      deletedAt: fixedNow,
      purgeAt: new Date(fixedNow.getTime() + 30 * DAY_MS),
    });
    expect(harness.state.sessions.has(accountId)).toBe(false);
    await expect(harness.service.assertAccountCanSignIn(accountId)).rejects.toThrow();
    expect(harness.randomBytes).toHaveBeenCalledExactlyOnceWith(32);
    expect(harness.sentEmails).toHaveLength(1);
    expect(harness.sentEmails[0]?.recipient).toBe(email);
    expect(harness.sentEmails[0]?.subject).toBe('Yêu cầu xóa tài khoản');
    expect(harness.sentEmails[0]?.text).toContain('https://bluv.example.test');

    const rawProof = cancellationProofFromEmail(harness.sentEmails[0] ?? { text: '' });
    const digest = createHash('sha256').update(rawProof, 'utf8').digest('hex');
    expect(harness.state.proofs.get(digest)).toMatchObject({ digest, userId: accountId, consumedAt: null });
    expect(JSON.stringify([...harness.state.proofs.values()])).not.toContain(rawProof);
    expect(JSON.stringify(result)).not.toContain(rawProof);
  });

  it('keeps the first purge deadline and sends only one cancellation message on repeated requests', async () => {
    const harness = createHarness();
    const first = await harness.service.requestDeletion({ userId: accountId });
    const firstProof = cancellationProofFromEmail(harness.sentEmails[0] ?? { text: '' });
    harness.setNow(new Date(fixedNow.getTime() + 8 * DAY_MS));
    const retry = await harness.service.requestDeletion({ userId: accountId });

    expect(retry).toEqual(first);
    expect(harness.state.accounts.get(accountId)?.purgeAt).toEqual(first.purgeAt);
    expect(harness.sentEmails).toHaveLength(1);
    expect(harness.randomBytes).toHaveBeenCalledExactlyOnceWith(32);
    expect([...harness.state.proofs.values()]).toHaveLength(1);
    expect(JSON.stringify([...harness.state.proofs.values()])).not.toContain(firstProof);
  });

  it('rolls back pending deletion and session revocation when the cancellation email fails', async () => {
    const harness = createHarness({ failEmail: true });

    await expect(harness.service.requestDeletion({ userId: accountId })).rejects.toThrow(
      'synthetic_email_delivery_failed',
    );

    expect(harness.state.accounts.get(accountId)).toMatchObject({ deletedAt: null, purgeAt: null });
    expect(harness.state.sessions.has(accountId)).toBe(true);
    expect(harness.state.proofs.size).toBe(0);
    await expect(harness.service.assertAccountCanSignIn(accountId)).resolves.toBeUndefined();
  });

  it('keeps cancellation GET read-only and consumes a valid same-origin proof once without creating a session', async () => {
    const harness = createHarness();
    await harness.service.requestDeletion({ userId: accountId });
    const emailMessage = harness.sentEmails[0];
    if (!emailMessage) throw new Error('synthetic cancellation email was not captured');
    const proof = cancellationProofFromEmail(emailMessage);
    const digest = createHash('sha256').update(proof, 'utf8').digest('hex');
    const proofBeforeGet = structuredClone(harness.state.proofs.get(digest));

    await expect(harness.service.getCancellationConfirmation({ proof })).resolves.toMatchObject({ available: true });
    expect(harness.state.accounts.get(accountId)?.deletedAt).toEqual(fixedNow);
    expect(harness.state.proofs.get(digest)).toEqual(proofBeforeGet);
    await expect(harness.service.cancelDeletion({ proof, origin: 'https://attacker.example' })).rejects.toThrow();
    expect(harness.state.accounts.get(accountId)?.deletedAt).toEqual(fixedNow);

    const result = await harness.service.cancelDeletion({ proof, origin: publicOrigin });
    expect(result).toMatchObject({ status: 'cancelled' });
    expect(harness.state.accounts.get(accountId)).toMatchObject({ deletedAt: null, purgeAt: null });
    expect(harness.state.proofs.get(digest)?.consumedAt).toEqual(fixedNow);
    expect(harness.state.sessions.has(accountId)).toBe(false);
    expect(result).not.toHaveProperty('session');
    await expect(harness.service.cancelDeletion({ proof, origin: publicOrigin })).rejects.toThrow();
    expect(harness.state.proofs.get(digest)?.consumedAt).toEqual(fixedNow);
    expect(harness.state.sessions.has(accountId)).toBe(false);
  });

  it('rejects cancellation at the exact purge deadline and preserves pending state', async () => {
    const harness = createHarness();
    const deletion = await harness.service.requestDeletion({ userId: accountId });
    const emailMessage = harness.sentEmails[0];
    if (!emailMessage) throw new Error('synthetic cancellation email was not captured');
    const proof = cancellationProofFromEmail(emailMessage);
    const digest = createHash('sha256').update(proof, 'utf8').digest('hex');
    harness.setNow(deletion.purgeAt);

    await expect(harness.service.cancelDeletion({ proof, origin: publicOrigin })).rejects.toThrow();
    expect(harness.state.accounts.get(accountId)?.deletedAt).toEqual(fixedNow);
    expect(harness.state.accounts.get(accountId)?.purgeAt).toEqual(deletion.purgeAt);
    expect(harness.state.proofs.get(digest)?.consumedAt).toBeNull();
  });

  it('rejects deletion requests for an account whose email is not verified', async () => {
    const unverified = {
      id: 'synthetic-unverified-account',
      email: 'synthetic-unverified@example.test',
      emailVerified: false,
      preferredLocale: 'en' as const,
      deletedAt: null,
      purgeAt: null,
    };
    const harness = createHarness({ users: [unverified] });

    await expect(harness.service.requestDeletion({ userId: unverified.id })).rejects.toThrow();

    expect(harness.state.accounts.get(unverified.id)).toMatchObject({ deletedAt: null, purgeAt: null });
    expect(harness.state.sessions.has(unverified.id)).toBe(false);
    expect(harness.sentEmails).toHaveLength(0);
  });

  it('allows only one concurrent cancellation to consume the same proof', async () => {
    const harness = createHarness();
    await harness.service.requestDeletion({ userId: accountId });
    const emailMessage = harness.sentEmails[0];
    if (!emailMessage) throw new Error('synthetic cancellation email was not captured');
    const proof = cancellationProofFromEmail(emailMessage);

    const outcomes = await Promise.allSettled([
      harness.service.cancelDeletion({ proof, origin: publicOrigin }),
      harness.service.cancelDeletion({ proof, origin: publicOrigin }),
    ]);

    expect(outcomes.filter((outcome) => outcome.status === 'fulfilled')).toHaveLength(1);
    expect(outcomes.filter((outcome) => outcome.status === 'rejected')).toHaveLength(1);
    expect(harness.state.accounts.get(accountId)).toMatchObject({ deletedAt: null, purgeAt: null });
    expect(harness.state.sessions.has(accountId)).toBe(false);
  });
});
