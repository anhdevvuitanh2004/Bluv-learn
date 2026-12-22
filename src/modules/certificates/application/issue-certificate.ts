import { createHash } from 'node:crypto';
import type { SqlQueryExecutor } from '../../../shared';
import { evaluateCertificateEligibility } from '../domain/eligibility';

type CertificateLocale = 'en' | 'vi';
type CertificateStatus = 'valid' | 'revoked';

type CertificateRecord = {
  certificateId: string;
  userId: string;
  bookId: string;
  contentVersionId: string;
  finalTestAttemptId: string;
  issueLocale: CertificateLocale;
  displayNameSnapshot: string;
  publicNameConsentAt: Date | null;
  verificationCodeDigest: string;
  issuedAt: Date;
  status: CertificateStatus;
  revokedAt: Date | null;
  revokedBy: string | null;
  revocationReason: string | null;
};

type CertificateSummary = Pick<
  CertificateRecord,
  | 'certificateId'
  | 'bookId'
  | 'contentVersionId'
  | 'finalTestAttemptId'
  | 'issueLocale'
  | 'displayNameSnapshot'
  | 'publicNameConsentAt'
  | 'issuedAt'
  | 'status'
>;

type IssuableCertificate = Omit<CertificateRecord, 'status' | 'revokedAt' | 'revokedBy' | 'revocationReason'>;

type CertificateRepository = {
  withIssuanceTransaction<T>(work: (transaction: SqlQueryExecutor) => Promise<T>): Promise<T>;
  issue(
    input: IssuableCertificate,
    transaction: SqlQueryExecutor,
  ): Promise<{ certificate: CertificateRecord; created: boolean }>;
  refreshShareLink(input: {
    userId: string;
    certificateId: string;
    verificationCodeDigest: string;
  }): Promise<CertificateRecord>;
};

type PublishedBookCertificateContext = {
  bookId: string;
  contentVersionId: string;
  lessons: readonly { lessonId: string; contentRevisionHash: string }[];
};

type CertificateProgressReader = {
  listCertificateCompletions(
    input: {
      userId: string;
      contentVersionId: string;
      lessonIds: readonly string[];
    },
    transaction: SqlQueryExecutor,
  ): Promise<Array<{ lessonId: string; contentVersionId: string | null; contentRevisionHash: string }>>;
};

type CertificateAttemptReader = {
  listFinalTestAttempts(
    input: { userId: string; bookId: string; contentVersionId: string },
    transaction: SqlQueryExecutor,
  ): Promise<
    Array<{
      attemptId: string;
      bookId: string;
      contentVersionId: string;
      kind: 'lesson_quiz' | 'book_final';
      scoreNumerator: number;
      scoreDenominator: number;
      submittedAt: Date;
    }>
  >;
};

export class CertificateIssueError extends Error {
  constructor(
    readonly code:
      'session_required' | 'input_invalid' | 'book_unavailable' | 'certificate_unavailable' | 'random_source_invalid',
  ) {
    super(code);
    this.name = 'CertificateIssueError';
  }
}

export type CertificateIssueInput = {
  userId: string;
  bookId: string;
  issueLocale: CertificateLocale;
  displayName: string;
  publicNameConsent: boolean;
};

export function createCertificateIssuanceService(dependencies: {
  repository: CertificateRepository;
  content: {
    getPublishedBookVersionContext(
      bookId: string,
      transaction: SqlQueryExecutor,
    ): Promise<PublishedBookCertificateContext | null>;
  };
  progress: CertificateProgressReader;
  attempts: CertificateAttemptReader;
  clock: { now(): Date };
  createId(): string;
  randomBytes(size: number): Uint8Array;
}) {
  const { repository, content, progress, attempts, clock, createId, randomBytes } = dependencies;

  return {
    async issue(input: CertificateIssueInput) {
      if (typeof input.userId !== 'string' || input.userId.length === 0) {
        throw new CertificateIssueError('session_required');
      }
      const displayName = normalizeDisplayName(input.displayName);
      if (
        !isBookId(input.bookId) ||
        (input.issueLocale !== 'en' && input.issueLocale !== 'vi') ||
        displayName === null ||
        typeof input.publicNameConsent !== 'boolean'
      ) {
        throw new CertificateIssueError('input_invalid');
      }

      return repository.withIssuanceTransaction(async (transaction) => {
        const context = await content.getPublishedBookVersionContext(input.bookId, transaction);
        if (!context || context.bookId !== input.bookId || !isUuid(context.contentVersionId)) {
          throw new CertificateIssueError('book_unavailable');
        }
        const lessonIds = context.lessons.map(({ lessonId }) => lessonId);

        const completions = await progress.listCertificateCompletions(
          {
            userId: input.userId,
            contentVersionId: context.contentVersionId,
            lessonIds,
          },
          transaction,
        );
        const finalTestAttempts = await attempts.listFinalTestAttempts(
          {
            userId: input.userId,
            bookId: input.bookId,
            contentVersionId: context.contentVersionId,
          },
          transaction,
        );
        const currentRevisionByLessonId = new Map(
          context.lessons.map(({ lessonId, contentRevisionHash }) => [lessonId, contentRevisionHash]),
        );
        const eligibility = evaluateCertificateEligibility({
          bookId: input.bookId,
          contentVersionId: context.contentVersionId,
          lessonIds,
          completions: completions.map((completion) => ({
            lessonId: completion.lessonId,
            contentVersionId:
              currentRevisionByLessonId.get(completion.lessonId) === completion.contentRevisionHash
                ? completion.contentVersionId
                : null,
          })),
          finalTestAttempts,
        });
        if (!eligibility.eligible || !eligibility.qualifyingAttempt) {
          return {
            eligible: false as const,
            reason: eligibility.reason,
            requiredLessonCount: eligibility.requiredLessonCount,
            completedLessonCount: eligibility.completedLessonCount,
          };
        }

        const now = clock.now();
        const code = createVerificationCode(randomBytes);
        const persisted = await repository.issue(
          {
            certificateId: createId(),
            userId: input.userId,
            bookId: input.bookId,
            contentVersionId: context.contentVersionId,
            finalTestAttemptId: eligibility.qualifyingAttempt.attemptId,
            issueLocale: input.issueLocale,
            displayNameSnapshot: displayName,
            publicNameConsentAt: input.publicNameConsent ? now : null,
            verificationCodeDigest: sha256(code),
            issuedAt: now,
          },
          transaction,
        );

        assertCertificateIdentity(persisted.certificate, {
          userId: input.userId,
          bookId: input.bookId,
          contentVersionId: context.contentVersionId,
        });
        if (persisted.created && persisted.certificate.finalTestAttemptId !== eligibility.qualifyingAttempt.attemptId) {
          throw new CertificateIssueError('certificate_unavailable');
        }
        if (persisted.certificate.status !== 'valid') throw new CertificateIssueError('certificate_unavailable');

        return {
          eligible: true as const,
          alreadyIssued: !persisted.created,
          certificate: summarizeCertificate(persisted.certificate),
          verificationCode: persisted.created ? code : null,
        };
      });
    },

    async refreshShareLink(input: { userId: string; certificateId: string }) {
      if (typeof input.userId !== 'string' || input.userId.length === 0) {
        throw new CertificateIssueError('session_required');
      }
      if (!isUuid(input.certificateId)) throw new CertificateIssueError('input_invalid');

      const code = createVerificationCode(randomBytes);
      const certificate = await repository.refreshShareLink({
        userId: input.userId,
        certificateId: input.certificateId,
        verificationCodeDigest: sha256(code),
      });
      if (
        certificate.certificateId !== input.certificateId ||
        certificate.userId !== input.userId ||
        certificate.status !== 'valid'
      ) {
        throw new CertificateIssueError('certificate_unavailable');
      }
      return { certificateId: certificate.certificateId, verificationCode: code };
    },
  };
}

function normalizeDisplayName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const normalized = value.normalize('NFC').trim();
  if (/\p{Cc}/u.test(normalized) || Array.from(normalized).length < 1 || Array.from(normalized).length > 120) {
    return null;
  }
  return normalized;
}

function isBookId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

function isUuid(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  );
}

function createVerificationCode(randomBytes: (size: number) => Uint8Array): string {
  const bytes = randomBytes(32);
  if (!(bytes instanceof Uint8Array) || bytes.byteLength !== 32) {
    throw new CertificateIssueError('random_source_invalid');
  }
  return Buffer.from(bytes).toString('base64url');
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function summarizeCertificate(certificate: CertificateRecord): CertificateSummary {
  return {
    certificateId: certificate.certificateId,
    bookId: certificate.bookId,
    contentVersionId: certificate.contentVersionId,
    finalTestAttemptId: certificate.finalTestAttemptId,
    issueLocale: certificate.issueLocale,
    displayNameSnapshot: certificate.displayNameSnapshot,
    publicNameConsentAt: certificate.publicNameConsentAt,
    issuedAt: certificate.issuedAt,
    status: certificate.status,
  };
}

function assertCertificateIdentity(
  certificate: CertificateRecord,
  expected: { userId: string; bookId: string; contentVersionId: string },
): void {
  if (
    certificate.userId !== expected.userId ||
    certificate.bookId !== expected.bookId ||
    certificate.contentVersionId !== expected.contentVersionId
  ) {
    throw new CertificateIssueError('certificate_unavailable');
  }
}
