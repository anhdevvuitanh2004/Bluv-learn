import { createHash } from 'node:crypto';
import { Buffer } from 'node:buffer';
import type { Clock } from '../../../shared';
import type { EmailSender, LocalizedEmail } from './email-sender';

const purgeGraceMilliseconds = 30 * 24 * 60 * 60 * 1_000;
const cancellationProofBytes = 32;
const cancellationProofPattern = /^[A-Za-z0-9_-]{43}$/;

export type AccountDeletionAccount = {
  id: string;
  email: string;
  emailVerified: boolean;
  preferredLocale: 'en' | 'vi';
  deletedAt: Date | null;
  purgeAt: Date | null;
};

export type AccountDeletionProof = {
  userId: string;
  digest: string;
  expiresAt: Date;
  consumedAt: Date | null;
};

export type AccountDeletionRepository<TTransaction> = {
  findAccount(userId: string, transaction?: TTransaction): Promise<AccountDeletionAccount | null>;
  markPendingDeletion(
    transaction: TTransaction,
    input: { userId: string; deletedAt: Date; purgeAt: Date; proofDigest: string },
  ): Promise<void>;
  revokeSessions(transaction: TTransaction, userId: string): Promise<void>;
  findCancellationProof(digest: string): Promise<AccountDeletionProof | null>;
  cancelPendingDeletion(
    transaction: TTransaction,
    input: { proofDigest: string; now: Date },
  ): Promise<{ status: 'invalid' | 'consumed' | 'expired' | 'cancelled' }>;
};

export type AccountDeletionTransactionRunner<TTransaction> = {
  run<T>(operation: (transaction: TTransaction) => Promise<T>): Promise<T>;
};

export function cancellationProofDigest(proof: string): string {
  assertCancellationProof(proof);
  return createHash('sha256').update(proof, 'utf8').digest('hex');
}

export function createAccountDeletionService<TTransaction extends object>(dependencies: {
  repository: AccountDeletionRepository<TTransaction>;
  transactionRunner: AccountDeletionTransactionRunner<TTransaction>;
  emailSender: EmailSender;
  buildDeletionEmail(input: { locale: 'en' | 'vi'; recipient: string; url: string }): Promise<LocalizedEmail>;
  clock: Clock;
  randomBytes(length: number): Uint8Array;
  publicOrigin: string;
}) {
  const { repository, transactionRunner, emailSender, buildDeletionEmail, clock, randomBytes, publicOrigin } =
    dependencies;
  const configuredOrigin = new URL(publicOrigin).origin;

  return {
    requestDeletion(input: { userId: string }): Promise<{ status: 'scheduled'; purgeAt: Date }> {
      const now = clock.now();
      return transactionRunner.run(async (transaction) => {
        const account = await repository.findAccount(input.userId, transaction);
        if (!account) throw new Error('account_deletion_account_unavailable');
        if (!account.emailVerified) throw new Error('account_deletion_requires_verified_email');

        if (account.deletedAt !== null) {
          if (account.purgeAt === null) throw new Error('account_deletion_pending_state_invalid');
          return { status: 'scheduled', purgeAt: account.purgeAt };
        }

        if (account.purgeAt !== null) throw new Error('account_deletion_active_state_invalid');
        const proofBytes = randomBytes(cancellationProofBytes);
        if (proofBytes.byteLength !== cancellationProofBytes) {
          throw new Error('account_deletion_random_proof_invalid');
        }
        const proof = Buffer.from(proofBytes).toString('base64url');
        const proofDigest = createHash('sha256').update(proof, 'utf8').digest('hex');
        const purgeAt = new Date(now.getTime() + purgeGraceMilliseconds);
        const cancellationURL = new URL(`/${account.preferredLocale}/account/deletion/cancel`, configuredOrigin);
        cancellationURL.hash = new URLSearchParams({ proof }).toString();

        await repository.markPendingDeletion(transaction, {
          userId: account.id,
          deletedAt: now,
          purgeAt,
          proofDigest,
        });
        await repository.revokeSessions(transaction, account.id);
        const email = await buildDeletionEmail({
          locale: account.preferredLocale,
          recipient: account.email,
          url: cancellationURL.toString(),
        });
        await emailSender.send(email);

        return { status: 'scheduled', purgeAt };
      });
    },

    async getCancellationConfirmation(input: { proof: string }): Promise<{ available: boolean }> {
      const proofDigest = cancellationProofDigest(input.proof);
      const proof = await repository.findCancellationProof(proofDigest);
      if (!isUsableProof(proof, clock.now())) return { available: false };
      const account = await repository.findAccount(proof.userId);
      return { available: account !== null && account.deletedAt !== null && account.purgeAt !== null };
    },

    async cancelDeletion(input: { proof: string; origin: string }): Promise<{ status: 'cancelled' }> {
      if (input.origin !== configuredOrigin) throw new Error('account_deletion_same_origin_required');
      const proofDigest = cancellationProofDigest(input.proof);
      const proof = await repository.findCancellationProof(proofDigest);
      if (!proof) throw new Error('account_deletion_cancellation_unavailable');

      return transactionRunner.run(async (transaction) => {
        const account = await repository.findAccount(proof.userId, transaction);
        if (!account || account.deletedAt === null || account.purgeAt === null) {
          throw new Error('account_deletion_cancellation_unavailable');
        }
        const result = await repository.cancelPendingDeletion(transaction, { proofDigest, now: clock.now() });
        if (result.status !== 'cancelled') throw new Error('account_deletion_cancellation_unavailable');
        return { status: 'cancelled' };
      });
    },

    async assertAccountCanSignIn(userId: string): Promise<void> {
      const account = await repository.findAccount(userId);
      if (!account || account.deletedAt !== null) throw new Error('account_deletion_account_not_active');
    },
  };
}

function assertCancellationProof(proof: string): void {
  if (!cancellationProofPattern.test(proof) || Buffer.from(proof, 'base64url').byteLength !== cancellationProofBytes) {
    throw new Error('account_deletion_cancellation_proof_invalid');
  }
}

function isUsableProof(proof: AccountDeletionProof | null, now: Date): proof is AccountDeletionProof {
  return proof !== null && proof.consumedAt === null && proof.expiresAt.getTime() > now.getTime();
}
