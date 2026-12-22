import 'server-only';
import { Pool } from 'pg';
import { getEnv, systemClock } from '../../../shared/index.ts';
import { getLesson, listPublishedBooks, listPublishedLessonPairs } from '../../content/index.ts';
import { createProgressTransferService } from '../application/progress-transfer';
import { createPostgresProgressTransferAdapter } from './progress-transfer-repository';

let service: ReturnType<typeof createProgressTransferService> | undefined;

export function importGuestProgress(input: { userId: string; idempotencyKey: string; payload: unknown }) {
  return getService().importGuestProgress(input);
}

export function exportAccountProgress(input: {
  userId: string;
  profile: { name: string; email: string; preferredLocale: 'en' | 'vi' } | null;
}) {
  return getService().exportAccountProgress(input);
}

function getService() {
  if (!service) {
    const { DATABASE_URL } = getEnv();
    const pool = new Pool({ connectionString: DATABASE_URL, connectionTimeoutMillis: 5_000 });
    const { repository, transactionRunner } = createPostgresProgressTransferAdapter(pool);
    service = createProgressTransferService({
      content: { getLesson, listPublishedBooks, listPublishedLessonPairs },
      repository,
      transactionRunner,
      clock: systemClock,
    });
  }
  return service;
}
