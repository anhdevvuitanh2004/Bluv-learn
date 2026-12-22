import type { Pool } from 'pg';
import { createPostgresAccountDeletionAdapter as createAdapter } from './account-deletion-postgres.mjs';

export function createPostgresAccountDeletionAdapter(pool: Pool) {
  return createAdapter(pool);
}
