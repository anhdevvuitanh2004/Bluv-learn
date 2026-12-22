import type { Pool, PoolClient } from 'pg';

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

export type AccountDeletionTransactionRunner = {
  run<T>(operation: (transaction: PoolClient) => Promise<T>): Promise<T>;
};

export type AccountDeletionRepository = {
  findAccount(userId: string, transaction?: PoolClient): Promise<AccountDeletionAccount | null>;
  markPendingDeletion(
    transaction: PoolClient,
    input: { userId: string; deletedAt: Date; purgeAt: Date; proofDigest: string },
  ): Promise<void>;
  revokeSessions(transaction: PoolClient, userId: string): Promise<void>;
  findCancellationProof(digest: string): Promise<AccountDeletionProof | null>;
  cancelPendingDeletion(
    transaction: PoolClient,
    input: { proofDigest: string; now: Date },
  ): Promise<{ status: 'invalid' | 'consumed' | 'expired' | 'cancelled' }>;
  listExpiredAccounts(now: Date): Promise<readonly { userId: string }[]>;
  purgeExpiredAccount(transaction: PoolClient, input: { userId: string; now: Date }): Promise<boolean>;
};

export type PostgresAccountDeletionAdapter = {
  repository: AccountDeletionRepository;
  transactionRunner: AccountDeletionTransactionRunner;
  purgeAdapter: {
    listExpiredAccounts(now: Date): Promise<readonly { userId: string }[]>;
    purgeExpiredAccount(userId: string, now: Date): Promise<boolean>;
  };
};

export declare function createPostgresAccountDeletionAdapter(pool: Pool): PostgresAccountDeletionAdapter;
