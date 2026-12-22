import 'server-only';
import { randomInt, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import {
  getCurrentPublishedAssessment,
  getPublishedAssessmentVersion,
  type AssessmentLocale,
} from '../../content/index.ts';
import { getEnv, systemClock } from '../../../shared/index.ts';
import { createAssessmentService } from '../application/assessment-service';
import { createPostgresAssessmentSessionRepository } from './assessment-attempt-repository';
import { createPostgresCertificateFinalTestAttemptReader } from './certificate-attempt-reader';
import type { SqlQueryExecutor } from '../../../shared';

let assessmentService: ReturnType<typeof createAssessmentService> | undefined;
let poolInstance: Pool | undefined;
let certificateAttemptReader: ReturnType<typeof createPostgresCertificateFinalTestAttemptReader> | undefined;

function getService() {
  if (!assessmentService) {
    assessmentService = createAssessmentService({
      content: {
        getCurrentAssessment: (assessmentId, locale: AssessmentLocale) =>
          getCurrentPublishedAssessment(assessmentId, locale),
        getAssessmentVersion: (identity, locale: AssessmentLocale) => getPublishedAssessmentVersion(identity, locale),
      },
      repository: createPostgresAssessmentSessionRepository(getPool(), systemClock),
      clock: systemClock,
      createId: randomUUID,
      randomInt,
    });
  }
  return assessmentService;
}

export async function listCertificateFinalTestAttempts(
  input: {
    userId: string;
    bookId: string;
    contentVersionId: string;
  },
  transaction?: SqlQueryExecutor,
) {
  certificateAttemptReader ??= createPostgresCertificateFinalTestAttemptReader(getPool());
  return certificateAttemptReader.listFinalTestAttempts(input, transaction);
}

function getPool(): Pool {
  if (!poolInstance) {
    const { DATABASE_URL } = getEnv();
    poolInstance = new Pool({ connectionString: DATABASE_URL, connectionTimeoutMillis: 5_000 });
  }
  return poolInstance;
}

export function startAssessmentSession(input: { userId: string; assessmentId: string; locale: AssessmentLocale }) {
  return getService().startSession(input);
}

export function submitAssessmentSession(input: {
  userId: string;
  sessionId: string;
  locale: AssessmentLocale;
  idempotencyKey: string;
  answers: readonly { questionId: string; optionId: string }[];
}) {
  return getService().submit(input);
}

export function getAssessmentAttemptHistory(input: { userId: string; assessmentId: string; locale: AssessmentLocale }) {
  return getService().getHistory(input);
}
