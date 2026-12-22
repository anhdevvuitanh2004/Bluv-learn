import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { BookSummary, LessonRecord, PublishedLessonPair } from '../../content/index.ts';
import type { Clock } from '../../../shared/index.ts';
import { hashCanonicalEnglishLesson } from './server-progress';

const MAX_IMPORT_BYTES = 16 * 1024;
const IDENTIFIER_MAX_LENGTH = 128;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._~-]{1,128}$/;

export type ProgressImportSummary = {
  acceptedCount: number;
  alreadyCompleteCount: number;
  rejectedCount: number;
};

export type ProgressImportCompletion = {
  lessonId: string;
  contentRevisionHash: string;
  completedAt: Date;
  updatedAt: Date;
};

export type ProgressImportTransaction = Readonly<{ kind: 'progress-import' }>;

export type ProgressImportTransactionRunner = {
  run<T>(operation: (transaction: ProgressImportTransaction) => Promise<T>): Promise<T>;
};

export type ProgressImportRepository = {
  findImport(
    userId: string,
    idempotencyKey: string,
  ): Promise<{
    payloadDigest: string;
    summary: ProgressImportSummary;
  } | null>;
  applyImport(
    transaction: ProgressImportTransaction,
    input: {
      userId: string;
      idempotencyKey: string;
      payloadDigest: string;
      completedLessons: Array<{
        lessonId: string;
        contentRevisionHash: string;
        completedAt: Date;
        updatedAt: Date;
      }>;
      rejectedCount: number;
    },
  ): Promise<{ status: 'imported' | 'replayed' | 'conflict'; summary?: ProgressImportSummary }>;
  listCompletions(userId: string): Promise<ProgressImportCompletion[]>;
};

type ImportPayload = { version: 1; completedLessons: PublishedLessonPair[] };
const guestImportSchema = z
  .object({
    version: z.literal(1),
    completedLessons: z.array(
      z
        .object({
          bookId: z.string().min(1).max(IDENTIFIER_MAX_LENGTH),
          lessonId: z
            .string()
            .regex(/^\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/)
            .max(IDENTIFIER_MAX_LENGTH),
        })
        .strict(),
    ),
  })
  .strict();
type TransferContent = {
  listPublishedBooks(locale: 'en' | 'vi'): Promise<BookSummary[]>;
  listPublishedLessonPairs(): Promise<PublishedLessonPair[]>;
  getLesson(locale: 'en' | 'vi', slug: string, lessonId: string): Promise<LessonRecord | null>;
};

export class ProgressTransferError extends Error {
  constructor(
    readonly code: 'session_required' | 'invalid_idempotency_key' | 'invalid_guest_progress' | 'idempotency_conflict',
  ) {
    super(code);
    this.name = 'ProgressTransferError';
  }
}

function parseImportPayload(value: unknown): ImportPayload {
  const parsed = guestImportSchema.safeParse(value);
  if (!parsed.success) throw new ProgressTransferError('invalid_guest_progress');

  let serialized: string;
  try {
    serialized = JSON.stringify(parsed.data);
  } catch {
    throw new ProgressTransferError('invalid_guest_progress');
  }
  if (new TextEncoder().encode(serialized).byteLength > MAX_IMPORT_BYTES) {
    throw new ProgressTransferError('invalid_guest_progress');
  }

  const completedLessons: PublishedLessonPair[] = [];
  const unique = new Set<string>();
  for (const pair of parsed.data.completedLessons) {
    const { bookId, lessonId } = pair;
    const key = JSON.stringify([bookId, lessonId]);
    if (!unique.has(key)) {
      unique.add(key);
      completedLessons.push({ bookId, lessonId });
    }
  }
  completedLessons.sort((left, right) => {
    if (left.bookId !== right.bookId) return left.bookId < right.bookId ? -1 : 1;
    if (left.lessonId !== right.lessonId) return left.lessonId < right.lessonId ? -1 : 1;
    return 0;
  });
  return { version: 1, completedLessons };
}

function summarizeCounts(value: ProgressImportSummary): ProgressImportSummary {
  return {
    acceptedCount: value.acceptedCount,
    alreadyCompleteCount: value.alreadyCompleteCount,
    rejectedCount: value.rejectedCount,
  };
}

export function createProgressTransferService(dependencies: {
  content: TransferContent;
  repository: ProgressImportRepository;
  transactionRunner: ProgressImportTransactionRunner;
  clock: Clock;
}) {
  const { content, repository, transactionRunner, clock } = dependencies;

  return {
    async importGuestProgress(input: {
      userId: string;
      idempotencyKey: string;
      payload: unknown;
    }): Promise<ProgressImportSummary> {
      if (typeof input.userId !== 'string' || input.userId.length === 0) {
        throw new ProgressTransferError('session_required');
      }
      if (typeof input.idempotencyKey !== 'string' || !IDEMPOTENCY_KEY_PATTERN.test(input.idempotencyKey)) {
        throw new ProgressTransferError('invalid_idempotency_key');
      }

      const payload = parseImportPayload(input.payload);
      const payloadDigest = createHash('sha256').update(JSON.stringify(payload), 'utf8').digest('hex');
      const previous = await repository.findImport(input.userId, input.idempotencyKey);
      if (previous) {
        if (previous.payloadDigest !== payloadDigest) {
          throw new ProgressTransferError('idempotency_conflict');
        }
        return summarizeCounts(previous.summary);
      }

      const publishedPairs = await content.listPublishedLessonPairs();
      const books = await content.listPublishedBooks('en');
      const booksById = new Map(books.map((book) => [book.id, book]));
      const resolved: Array<{ lessonId: string; contentRevisionHash: string; completedAt: Date; updatedAt: Date }> = [];
      let rejectedCount = 0;

      for (const pair of payload.completedLessons) {
        const sameLessonId = publishedPairs.filter((published) => published.lessonId === pair.lessonId);
        const published = sameLessonId.length === 1 && sameLessonId[0]?.bookId === pair.bookId;
        const book = published ? booksById.get(pair.bookId) : undefined;
        if (!book) {
          rejectedCount += 1;
          continue;
        }
        const lesson = await content.getLesson('en', book.slug, pair.lessonId);
        if (
          !lesson ||
          lesson.id !== pair.bookId ||
          lesson.lessonId !== pair.lessonId ||
          lesson.contentLocale !== 'en'
        ) {
          rejectedCount += 1;
          continue;
        }
        const now = clock.now();
        resolved.push({
          lessonId: lesson.lessonId,
          contentRevisionHash: hashCanonicalEnglishLesson(lesson),
          completedAt: now,
          updatedAt: now,
        });
      }

      const result = await transactionRunner.run((transaction) =>
        repository.applyImport(transaction, {
          userId: input.userId,
          idempotencyKey: input.idempotencyKey,
          payloadDigest,
          completedLessons: resolved,
          rejectedCount,
        }),
      );
      if (result.status === 'conflict') throw new ProgressTransferError('idempotency_conflict');
      if (!result.summary) throw new Error('progress_import_summary_missing');
      return summarizeCounts(result.summary);
    },

    async exportAccountProgress(input: {
      userId: string;
      profile: { name: string; email: string; preferredLocale: 'en' | 'vi' } | null;
    }) {
      if (!input.userId || !input.profile) throw new ProgressTransferError('session_required');
      const completions = await repository.listCompletions(input.userId);
      return {
        profile: {
          name: input.profile.name,
          email: input.profile.email,
          preferredLocale: input.profile.preferredLocale,
        },
        completedLessons: completions.map((completion) => ({
          lessonId: completion.lessonId,
          contentRevisionHash: completion.contentRevisionHash,
          completedAt: completion.completedAt.toISOString(),
          updatedAt: completion.updatedAt.toISOString(),
        })),
      };
    },
  };
}
