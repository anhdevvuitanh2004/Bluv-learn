import 'server-only';
import { randomBytes } from 'node:crypto';
import { Pool } from 'pg';
import { getAuthEnv, getEnv, systemClock } from '../../../shared';
import { cancellationProofDigest, createAccountDeletionService } from '../application/account-deletion';
import { buildIdentityEmail } from '../application/email-sender';
import { createPostgresAccountDeletionAdapter } from './account-deletion-repository';
import { unconfiguredEmailSender } from './email-sender';

let service: ReturnType<typeof createAccountDeletionService<import('pg').PoolClient>> | undefined;

export function requestAccountDeletion(userId: string) {
  return getService().requestDeletion({ userId });
}

export function getAccountDeletionConfirmation(proof: string) {
  return getService().getCancellationConfirmation({ proof });
}

export function cancelAccountDeletion(input: { proof: string; origin: string }) {
  return getService().cancelDeletion(input);
}

export function assertAccountCanSignIn(userId: string) {
  return getService().assertAccountCanSignIn(userId);
}

export { cancellationProofDigest };

function getService() {
  if (!service) {
    const { DATABASE_URL } = getEnv();
    const { BETTER_AUTH_URL } = getAuthEnv();
    const pool = new Pool({ connectionString: DATABASE_URL, connectionTimeoutMillis: 5_000 });
    const adapter = createPostgresAccountDeletionAdapter(pool);
    service = createAccountDeletionService({
      repository: adapter.repository,
      transactionRunner: adapter.transactionRunner,
      emailSender: unconfiguredEmailSender,
      buildDeletionEmail: (input) => buildIdentityEmail({ ...input, kind: 'accountDeletion' }),
      clock: systemClock,
      randomBytes,
      publicOrigin: new URL(BETTER_AUTH_URL).origin,
    });
  }
  return service;
}
