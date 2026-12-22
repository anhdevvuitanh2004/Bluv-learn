import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { createCertificateIssuanceService } from '../../../src/modules/certificates/application/issue-certificate';
import type { SqlQueryExecutor } from '../../../src/shared/ports';

const bookId = 'testing';
const contentVersionId = '00000000-0000-4000-8000-000000000002';
const userId = 'user-a';
const firstPassingAttemptId = '00000000-0000-4000-8000-000000000003';
const lessonIds = ['01-foundations', '02-unit-tests'];
const fixedTime = new Date('2026-12-17T05:00:00.000Z');
const completions = lessonIds.map((lessonId) => ({ lessonId, contentVersionId, contentRevisionHash: 'a'.repeat(64) }));
const finalTestAttempts = [
  {
    attemptId: firstPassingAttemptId,
    bookId,
    contentVersionId,
    kind: 'book_final' as const,
    scoreNumerator: 16,
    scoreDenominator: 20,
    submittedAt: new Date('2026-12-17T04:00:00.000Z'),
  },
];

const certificate = {
  certificateId: '00000000-0000-4000-8000-000000000001',
  userId,
  bookId,
  contentVersionId,
  finalTestAttemptId: firstPassingAttemptId,
  issueLocale: 'vi' as const,
  displayNameSnapshot: 'Nguyễn An',
  publicNameConsentAt: fixedTime,
  verificationCodeDigest: 'a'.repeat(64),
  issuedAt: fixedTime,
  status: 'valid' as const,
  revokedAt: null,
  revokedBy: null,
  revocationReason: null,
};

function createTestTransaction(): SqlQueryExecutor {
  return {
    async query<Row extends Record<string, unknown>>() {
      return { rows: [] as Row[] };
    },
  };
}

function createHarness(options: { created?: boolean; incomplete?: boolean; replayedAttemptId?: string } = {}) {
  const transaction = createTestTransaction();
  const repository = {
    async withIssuanceTransaction<T>(work: (transaction: SqlQueryExecutor) => Promise<T>) {
      return work(transaction);
    },
    issue: vi.fn(async (input: unknown, tx: SqlQueryExecutor) => {
      expect(input).toBeDefined();
      expect(tx).toBe(transaction);
      return {
        certificate:
          options.created === false && options.replayedAttemptId
            ? { ...certificate, finalTestAttemptId: options.replayedAttemptId }
            : certificate,
        created: options.created ?? true,
      };
    }),
    refreshShareLink: vi.fn(async () => certificate),
  };
  const content = {
    getPublishedBookVersionContext: vi.fn(async (requestedBookId: string, tx: SqlQueryExecutor) => {
      expect(requestedBookId).toBe(bookId);
      expect(tx).toBe(transaction);
      return {
        bookId,
        slug: bookId,
        contentVersionId,
        lessons: lessonIds.map((lessonId) => ({ lessonId, contentRevisionHash: 'a'.repeat(64) })),
      };
    }),
  };
  const progress = {
    listCertificateCompletions: vi.fn(async (input: unknown, tx: SqlQueryExecutor) => {
      expect(input).toMatchObject({ userId, contentVersionId, lessonIds });
      expect(tx).toBe(transaction);
      return options.incomplete ? completions.slice(0, 1) : completions;
    }),
  };
  const attempts = {
    listFinalTestAttempts: vi.fn(async (input: unknown, tx: SqlQueryExecutor) => {
      expect(input).toEqual({ userId, bookId, contentVersionId });
      expect(tx).toBe(transaction);
      return finalTestAttempts;
    }),
  };
  const randomBytes = vi.fn((size: number) => Buffer.alloc(size, 42));
  const service = createCertificateIssuanceService({
    repository,
    content,
    progress,
    attempts,
    clock: { now: () => new Date(fixedTime) },
    createId: () => '00000000-0000-4000-8000-000000000004',
    randomBytes,
  });

  return { service, repository, content, progress, attempts, randomBytes };
}

describe('certificate issuance application service', () => {
  it('runs content, completion, attempt, and persistence reads through one issuance transaction', async () => {
    const transaction = createTestTransaction();
    let transactionCalls = 0;
    const repository = {
      async withIssuanceTransaction<T>(work: (tx: SqlQueryExecutor) => Promise<T>) {
        transactionCalls += 1;
        return work(transaction);
      },
      issue: vi.fn(async (_input: unknown, tx: SqlQueryExecutor) => {
        if (tx !== transaction) throw new Error('transaction_missing');
        return { certificate, created: true };
      }),
      refreshShareLink: vi.fn(async () => certificate),
    };
    const content = {
      getPublishedBookVersionContext: vi.fn(async (_bookId: string, tx: SqlQueryExecutor) => {
        if (tx !== transaction) throw new Error('transaction_missing');
        return {
          bookId,
          slug: bookId,
          contentVersionId,
          lessons: lessonIds.map((lessonId) => ({ lessonId, contentRevisionHash: 'a'.repeat(64) })),
        };
      }),
    };
    const progress = {
      listCertificateCompletions: vi.fn(async (_input: unknown, tx: SqlQueryExecutor) => {
        if (tx !== transaction) throw new Error('transaction_missing');
        return completions;
      }),
    };
    const attempts = {
      listFinalTestAttempts: vi.fn(async (_input: unknown, tx: SqlQueryExecutor) => {
        if (tx !== transaction) throw new Error('transaction_missing');
        return finalTestAttempts;
      }),
    };
    const service = createCertificateIssuanceService({
      repository,
      content,
      progress,
      attempts,
      clock: { now: () => new Date(fixedTime) },
      createId: () => '00000000-0000-4000-8000-000000000004',
      randomBytes: () => Buffer.alloc(32, 42),
    });

    await service.issue({ userId, bookId, issueLocale: 'en', displayName: 'Sam Example', publicNameConsent: false });

    expect(transactionCalls).toBe(1);
    expect(content.getPublishedBookVersionContext.mock.calls[0]?.[1]).toBe(transaction);
    expect(progress.listCertificateCompletions.mock.calls[0]?.[1]).toBe(transaction);
    expect(attempts.listFinalTestAttempts.mock.calls[0]?.[1]).toBe(transaction);
    expect(repository.issue.mock.calls[0]?.[1]).toBe(transaction);
  });

  it('derives eligibility from server readers and stores only the verification digest', async () => {
    const { service, repository, progress, attempts, randomBytes } = createHarness();
    const result = await service.issue({
      userId,
      bookId,
      issueLocale: 'vi',
      displayName: ' Nguyễn An ',
      publicNameConsent: true,
    });
    const rawCode = Buffer.alloc(32, 42).toString('base64url');
    const digest = createHash('sha256').update(rawCode).digest('hex');

    expect(progress.listCertificateCompletions).toHaveBeenCalledWith(
      { userId, contentVersionId, lessonIds },
      expect.anything(),
    );
    expect(attempts.listFinalTestAttempts).toHaveBeenCalledWith(
      { userId, bookId, contentVersionId },
      expect.anything(),
    );
    expect(randomBytes).toHaveBeenCalledWith(32);
    expect(repository.issue).toHaveBeenCalledWith(
      {
        certificateId: '00000000-0000-4000-8000-000000000004',
        userId,
        bookId,
        contentVersionId,
        finalTestAttemptId: firstPassingAttemptId,
        issueLocale: 'vi',
        displayNameSnapshot: 'Nguyễn An',
        publicNameConsentAt: fixedTime,
        verificationCodeDigest: digest,
        issuedAt: fixedTime,
      },
      expect.anything(),
    );
    expect(result).toEqual({
      eligible: true,
      alreadyIssued: false,
      certificate: {
        certificateId: certificate.certificateId,
        bookId,
        contentVersionId,
        finalTestAttemptId: certificate.finalTestAttemptId,
        issueLocale: 'vi',
        displayNameSnapshot: 'Nguyễn An',
        publicNameConsentAt: fixedTime,
        issuedAt: fixedTime,
        status: 'valid',
      },
      verificationCode: rawCode,
    });
    expect(JSON.stringify(result)).not.toContain(digest);
    expect(JSON.stringify(result)).not.toContain(userId);
  });

  it('returns an existing certificate without inventing a code on an idempotent replay', async () => {
    const replayedAttemptId = '00000000-0000-4000-8000-000000000005';
    const { service, repository } = createHarness({ created: false, replayedAttemptId });
    const result = await service.issue({
      userId,
      bookId,
      issueLocale: 'en',
      displayName: 'Different retry payload',
      publicNameConsent: false,
    });

    expect(repository.issue).toHaveBeenCalledOnce();
    expect(result).toEqual({
      eligible: true,
      alreadyIssued: true,
      certificate: {
        certificateId: certificate.certificateId,
        bookId,
        contentVersionId,
        finalTestAttemptId: replayedAttemptId,
        issueLocale: 'vi',
        displayNameSnapshot: 'Nguyễn An',
        publicNameConsentAt: fixedTime,
        issuedAt: fixedTime,
        status: 'valid',
      },
      verificationCode: null,
    });
  });

  it('does not mint a certificate or code when any lesson is incomplete', async () => {
    const { service, repository, randomBytes } = createHarness({ incomplete: true });
    const result = await service.issue({
      userId,
      bookId,
      issueLocale: 'vi',
      displayName: 'Nguyễn An',
      publicNameConsent: false,
    });

    expect(result).toMatchObject({ eligible: false, reason: 'lessons_incomplete' });
    expect(repository.issue).not.toHaveBeenCalled();
    expect(randomBytes).not.toHaveBeenCalled();
  });

  it('does not count completion against a different published lesson revision', async () => {
    const { service, repository, progress, randomBytes } = createHarness();
    progress.listCertificateCompletions.mockResolvedValue([
      { lessonId: lessonIds[0]!, contentVersionId, contentRevisionHash: 'b'.repeat(64) },
      { lessonId: lessonIds[1]!, contentVersionId, contentRevisionHash: 'a'.repeat(64) },
    ]);

    const result = await service.issue({
      userId,
      bookId,
      issueLocale: 'vi',
      displayName: 'Nguyễn An',
      publicNameConsent: false,
    });

    expect(result).toMatchObject({ eligible: false, reason: 'lessons_incomplete' });
    expect(repository.issue).not.toHaveBeenCalled();
    expect(randomBytes).not.toHaveBeenCalled();
  });

  it('rejects client input outside the supported locale and display-name bounds', async () => {
    const { service, repository } = createHarness();
    await expect(
      service.issue({ userId, bookId, issueLocale: 'fr' as 'en', displayName: 'A', publicNameConsent: false }),
    ).rejects.toMatchObject({ code: 'input_invalid' });
    await expect(
      service.issue({ userId, bookId, issueLocale: 'en', displayName: '  ', publicNameConsent: false }),
    ).rejects.toMatchObject({ code: 'input_invalid' });
    await expect(
      service.issue({ userId: '', bookId, issueLocale: 'en', displayName: 'A', publicNameConsent: false }),
    ).rejects.toMatchObject({ code: 'session_required' });
    expect(repository.issue).not.toHaveBeenCalled();
  });

  it('rotates a share code only for the authenticated owner and returns it once', async () => {
    const { service, repository, randomBytes } = createHarness();
    const result = await service.refreshShareLink({ userId, certificateId: certificate.certificateId });
    const rawCode = Buffer.alloc(32, 42).toString('base64url');
    const digest = createHash('sha256').update(rawCode).digest('hex');

    expect(randomBytes).toHaveBeenCalledWith(32);
    expect(repository.refreshShareLink).toHaveBeenCalledWith({
      userId,
      certificateId: certificate.certificateId,
      verificationCodeDigest: digest,
    });
    expect(result).toEqual({ certificateId: certificate.certificateId, verificationCode: rawCode });
  });
});
