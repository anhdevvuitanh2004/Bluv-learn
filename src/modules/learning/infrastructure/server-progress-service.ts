import 'server-only';
import { Pool } from 'pg';
import { getEnv, systemClock } from '../../../shared/index.ts';
import {
  getLesson,
  getPublishedBookVersionContext,
  listPublishedBooks,
  listPublishedLessonPairs,
} from '../../content/index.ts';
import { createServerProgressService } from '../application/server-progress';
import { createPostgresCertificateProgressReader } from './certificate-progress-reader';
import { createPostgresProgressRepository } from './progress-repository';
import type { SqlQueryExecutor } from '../../../shared';

let service: ReturnType<typeof createServerProgressService> | undefined;
let poolInstance: Pool | undefined;
let certificateProgressReader: ReturnType<typeof createPostgresCertificateProgressReader> | undefined;

export function getServerLessonProgress(input: { userId: string; bookId: string; lessonId: string }) {
  return getService().getStatus(input);
}

export function completeServerLesson(input: { userId: string; bookId: string; lessonId: string }) {
  return getService().complete(input);
}

export function listCertificateCompletions(
  input: {
    userId: string;
    contentVersionId: string;
    lessonIds: readonly string[];
  },
  transaction?: SqlQueryExecutor,
) {
  if (!certificateProgressReader) {
    certificateProgressReader = createPostgresCertificateProgressReader(getPool());
  }
  return certificateProgressReader.listCertificateCompletions(input, transaction);
}

function getService() {
  if (!service) {
    service = createServerProgressService({
      content: { getLesson, getPublishedBookVersionContext, listPublishedBooks, listPublishedLessonPairs },
      repository: createPostgresProgressRepository(getPool()),
      clock: systemClock,
    });
  }
  return service;
}

function getPool(): Pool {
  if (!poolInstance) {
    const { DATABASE_URL } = getEnv();
    poolInstance = new Pool({ connectionString: DATABASE_URL, connectionTimeoutMillis: 5_000 });
  }
  return poolInstance;
}
