import { describe, expect, it, vi } from 'vitest';
import type { BookSummary, LessonRecord, PublishedLessonPair } from '../../../src/modules/content';
import {
  createProgressTransferService,
  ProgressTransferError,
  type ProgressImportTransaction,
  type ProgressImportTransactionRunner,
  type ProgressImportRepository,
  type ProgressImportSummary,
} from '../../../src/modules/learning/application/progress-transfer';
import { hashCanonicalEnglishLesson } from '../../../src/modules/learning/application/server-progress';

const book: BookSummary = {
  id: 'book-a',
  slug: 'book-a',
  firstLessonId: '01-foundations',
  title: 'English book title',
  description: 'English book description',
  contentLocale: 'en',
  availableLocales: ['en', 'vi'],
};

const englishLesson: LessonRecord = {
  ...book,
  lessonId: '01-foundations',
  lessonTitle: 'English lesson title',
  summary: 'English lesson summary',
  level: 'beginner',
  estimatedMinutes: 12,
  prerequisites: [],
  tags: ['foundation'],
  lastVerified: '2026-12-14',
  sectionOutline: [{ key: 'outcomes', title: 'Learning outcomes' }],
  content: '# English lesson body\n\nStable canonical lesson text.\n',
};

const publishedPair: PublishedLessonPair = { bookId: book.id, lessonId: englishLesson.lessonId };
const fixedTime = new Date('2026-12-14T05:00:00.000Z');

type ImportInput = Parameters<ProgressImportRepository['applyImport']>[1];

function createMemoryRepository(seed: ImportInput['completedLessons'] = []) {
  const rows = seed.map((completion) => ({ userId: 'account-a', ...completion }));
  const markers = new Map<string, { digest: string; summary: ProgressImportSummary }>();
  const findImport = vi.fn(async (userId: string, idempotencyKey: string) => {
    const marker = markers.get(`${userId}:${idempotencyKey}`);
    return marker ? { payloadDigest: marker.digest, summary: marker.summary } : null;
  });
  const applyImport = vi.fn(async (transaction: ProgressImportTransaction, input: ImportInput) => {
    if (transaction.kind !== 'progress-import') throw new Error('invalid_transaction');
    const markerKey = `${input.userId}:${input.idempotencyKey}`;
    const existingMarker = markers.get(markerKey);
    if (existingMarker) {
      return existingMarker.digest === input.payloadDigest
        ? { status: 'replayed' as const, summary: existingMarker.summary }
        : { status: 'conflict' as const };
    }

    const inserted = input.completedLessons.filter((candidate) => {
      const exists = rows.some(
        (row) =>
          row.userId === input.userId &&
          row.lessonId === candidate.lessonId &&
          row.contentRevisionHash === candidate.contentRevisionHash,
      );
      if (exists) return false;
      rows.push({ userId: input.userId, ...candidate });
      return true;
    });
    const summary = {
      acceptedCount: inserted.length,
      alreadyCompleteCount: input.completedLessons.length - inserted.length,
      rejectedCount: input.rejectedCount,
    };
    markers.set(markerKey, { digest: input.payloadDigest, summary });
    return { status: 'imported' as const, summary };
  });

  const listCompletions = vi.fn(async (userId: string) =>
    rows
      .filter((row) => row.userId === userId)
      .map(({ lessonId, contentRevisionHash, completedAt, updatedAt }) => ({
        lessonId,
        contentRevisionHash,
        completedAt,
        updatedAt,
      })),
  );

  return { findImport, applyImport, listCompletions, rows };
}

function createMemoryTransactionRunner() {
  const transaction = { kind: 'progress-import' as const } satisfies ProgressImportTransaction;
  const calls = vi.fn();
  const runner: ProgressImportTransactionRunner = {
    async run<T>(operation: (tx: ProgressImportTransaction) => Promise<T>) {
      calls();
      return operation(transaction);
    },
  };
  return { calls, runner };
}

function createService(options: {
  pairs?: PublishedLessonPair[];
  repository?: ReturnType<typeof createMemoryRepository>;
}) {
  const repository = options.repository ?? createMemoryRepository();
  const transactionRunner = createMemoryTransactionRunner();
  const content = {
    listPublishedLessonPairs: vi.fn().mockResolvedValue(options.pairs ?? [publishedPair]),
    listPublishedBooks: vi.fn().mockResolvedValue([book]),
    getLesson: vi.fn().mockResolvedValue(englishLesson),
  };
  const service = createProgressTransferService({
    content,
    repository,
    transactionRunner: transactionRunner.runner,
    clock: { now: () => fixedTime },
  });
  return { service, content, repository, transactionRunner };
}

describe('server progress import and account export', () => {
  it('opens the repository transaction in the application use case', async () => {
    const { service, transactionRunner } = createService({});
    await service.importGuestProgress({
      userId: 'account-a',
      idempotencyKey: 'key-transaction',
      payload: { version: 1, completedLessons: [publishedPair] },
    });

    expect(transactionRunner.calls).toHaveBeenCalledTimes(1);
  });

  it('accepts only the exact version-one guest envelope and exact lesson pairs', async () => {
    const { service, repository } = createService({});
    const valid = await service.importGuestProgress({
      userId: 'account-a',
      idempotencyKey: 'key-1',
      payload: { version: 1, completedLessons: [publishedPair] },
    });

    expect(valid).toEqual({ acceptedCount: 1, alreadyCompleteCount: 0, rejectedCount: 0 });
    await expect(
      service.importGuestProgress({
        userId: 'account-a',
        idempotencyKey: 'key-2',
        payload: { version: 1, completedLessons: [publishedPair], quizAttempts: [] },
      }),
    ).rejects.toMatchObject({ code: 'invalid_guest_progress' });
    await expect(
      service.importGuestProgress({
        userId: 'account-a',
        idempotencyKey: 'key-3',
        payload: { version: 1, completedLessons: [{ ...publishedPair, score: 100 }] },
      }),
    ).rejects.toMatchObject({ code: 'invalid_guest_progress' });
    expect(repository.applyImport).toHaveBeenCalledTimes(1);
  });

  it('rejects unpublished and unknown pairs as aggregate counts without echoing identifiers', async () => {
    const { service, repository } = createService({});
    const draftPair = { bookId: 'database-draft', lessonId: '02-draft-only' };
    const unknownPair = { bookId: 'unknown-book', lessonId: '03-unknown' };

    const result = await service.importGuestProgress({
      userId: 'account-a',
      idempotencyKey: 'key-unknown',
      payload: { version: 1, completedLessons: [publishedPair, draftPair, unknownPair] },
    });

    expect(result).toEqual({ acceptedCount: 1, alreadyCompleteCount: 0, rejectedCount: 2 });
    expect(JSON.stringify(result)).not.toContain('database-draft');
    expect(JSON.stringify(result)).not.toContain('03-unknown');
    expect(repository.applyImport).toHaveBeenCalledWith(
      { kind: 'progress-import' },
      expect.objectContaining({ userId: 'account-a', rejectedCount: 2 }),
    );
  });

  it('rejects serialized input over the existing 16 KiB guest-progress limit', async () => {
    const { service, repository } = createService({});
    const oversizedPairs = Array.from({ length: 500 }, () => publishedPair);

    await expect(
      service.importGuestProgress({
        userId: 'account-a',
        idempotencyKey: 'key-oversized',
        payload: { version: 1, completedLessons: oversizedPairs },
      }),
    ).rejects.toMatchObject({ code: 'invalid_guest_progress' });
    expect(repository.findImport).not.toHaveBeenCalled();
  });

  it('adds only missing current-revision completions and preserves existing records', async () => {
    const existing = {
      lessonId: publishedPair.lessonId,
      contentRevisionHash: 'a'.repeat(64),
      completedAt: new Date('2026-12-01T00:00:00.000Z'),
      updatedAt: new Date('2026-12-02T00:00:00.000Z'),
    };
    const repository = createMemoryRepository([existing]);
    const { service } = createService({ repository });

    const result = await service.importGuestProgress({
      userId: 'account-a',
      idempotencyKey: 'key-additive',
      payload: {
        version: 1,
        completedLessons: [publishedPair, { bookId: 'unknown', lessonId: '02-unknown' }],
      },
    });

    expect(result).toEqual({ acceptedCount: 1, alreadyCompleteCount: 0, rejectedCount: 1 });
    expect(repository.rows).toHaveLength(2);
    expect(repository.rows[0]).toEqual({ userId: 'account-a', ...existing });
    expect(repository.rows[1]).toMatchObject({
      userId: 'account-a',
      lessonId: publishedPair.lessonId,
      completedAt: fixedTime,
      updatedAt: fixedTime,
    });
  });

  it('reports an existing current-revision completion as already complete without changing timestamps', async () => {
    const existing = {
      lessonId: publishedPair.lessonId,
      contentRevisionHash: hashCanonicalEnglishLesson(englishLesson),
      completedAt: new Date('2026-12-01T00:00:00.000Z'),
      updatedAt: new Date('2026-12-02T00:00:00.000Z'),
    };
    const repository = createMemoryRepository([existing]);
    const { service } = createService({ repository });

    const result = await service.importGuestProgress({
      userId: 'account-a',
      idempotencyKey: 'key-existing',
      payload: { version: 1, completedLessons: [publishedPair] },
    });

    expect(result).toEqual({ acceptedCount: 0, alreadyCompleteCount: 1, rejectedCount: 0 });
    expect(repository.rows).toEqual([{ userId: 'account-a', ...existing }]);
  });

  it('stores and replays the summary for the same idempotency key and payload digest', async () => {
    const { service, repository, content } = createService({});
    const payload = { version: 1, completedLessons: [publishedPair] };
    const input = { userId: 'account-a', idempotencyKey: 'key-replay', payload };

    const first = await service.importGuestProgress(input);
    vi.mocked(content.listPublishedLessonPairs).mockRejectedValueOnce(new Error('content must not be recalculated'));
    const replay = await service.importGuestProgress(input);

    expect(replay).toEqual(first);
    expect(repository.applyImport).toHaveBeenCalledTimes(1);
    expect(content.listPublishedLessonPairs).toHaveBeenCalledTimes(1);
  });

  it('returns a conflict for a different payload under the same idempotency key without changing progress', async () => {
    const { service, repository } = createService({});
    await service.importGuestProgress({
      userId: 'account-a',
      idempotencyKey: 'key-conflict',
      payload: { version: 1, completedLessons: [publishedPair] },
    });
    const before = [...repository.rows];

    await expect(
      service.importGuestProgress({
        userId: 'account-a',
        idempotencyKey: 'key-conflict',
        payload: { version: 1, completedLessons: [] },
      }),
    ).rejects.toMatchObject({ code: 'idempotency_conflict' });
    expect(repository.rows).toEqual(before);
    expect(repository.applyImport).toHaveBeenCalledTimes(1);
  });

  it('does not return an import result unless its transaction succeeds', async () => {
    const repository = createMemoryRepository();
    repository.applyImport.mockRejectedValueOnce(new Error('transaction_rollback'));
    const { service } = createService({ repository });

    await expect(
      service.importGuestProgress({
        userId: 'account-a',
        idempotencyKey: 'key-rollback',
        payload: { version: 1, completedLessons: [publishedPair] },
      }),
    ).rejects.toThrow('transaction_rollback');
    expect(repository.rows).toHaveLength(0);
  });

  it('exports only the current user profile and locale-neutral completion fields', async () => {
    const repository = createMemoryRepository([
      {
        lessonId: publishedPair.lessonId,
        contentRevisionHash: 'b'.repeat(64),
        completedAt: fixedTime,
        updatedAt: fixedTime,
      },
    ]);
    repository.rows.push({
      userId: 'account-b',
      lessonId: '02-private',
      contentRevisionHash: 'c'.repeat(64),
      completedAt: fixedTime,
      updatedAt: fixedTime,
    });
    const { service } = createService({ repository });

    const exported = await service.exportAccountProgress({
      userId: 'account-a',
      profile: { name: 'Account A', email: 'a@example.test', preferredLocale: 'vi' },
    });

    expect(exported).toEqual({
      profile: { name: 'Account A', email: 'a@example.test', preferredLocale: 'vi' },
      completedLessons: [
        {
          lessonId: publishedPair.lessonId,
          contentRevisionHash: 'b'.repeat(64),
          completedAt: fixedTime.toISOString(),
          updatedAt: fixedTime.toISOString(),
        },
      ],
    });
    expect(JSON.stringify(exported)).not.toContain('account-b');
    expect(Object.keys(exported.profile).sort()).toEqual(['email', 'name', 'preferredLocale']);
    expect(Object.keys(exported.completedLessons[0] ?? {}).sort()).toEqual([
      'completedAt',
      'contentRevisionHash',
      'lessonId',
      'updatedAt',
    ]);
  });

  it('rejects an empty idempotency key before accessing the repository', async () => {
    const { service, repository } = createService({});
    await expect(
      service.importGuestProgress({
        userId: 'account-a',
        idempotencyKey: '',
        payload: { version: 1, completedLessons: [] },
      }),
    ).rejects.toBeInstanceOf(ProgressTransferError);
    expect(repository.applyImport).not.toHaveBeenCalled();
  });
});
