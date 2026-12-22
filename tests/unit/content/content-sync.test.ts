import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { createContentHash, createContentSyncUseCase } from '../../../src/modules/content/application/content-sync';

type SyntheticBook = {
  id: string;
  slug: string;
  status: 'draft' | 'published';
  projection: unknown;
};

type PersistedVersion = {
  contentVersionId: string;
  version: number;
  contentHash: string;
  projection: unknown;
};

function contentProjection() {
  return {
    book: {
      id: 'synthetic-database',
      slug: 'synthetic-database',
      translations: {
        en: { title: 'Relational foundations', description: 'A synthetic English description.' },
        vi: { title: 'Nền tảng quan hệ', description: 'Mô tả tiếng Việt tổng hợp.' },
      },
    },
    lessons: [
      {
        id: '01-relational-foundations',
        content: {
          en: '# Relational foundations\n\nA row represents one record.',
          vi: '# Nền tảng quan hệ\n\nMột hàng đại diện cho một bản ghi.',
        },
      },
    ],
    quizzes: [
      {
        id: '01-relational-foundations-quiz',
        lessonId: '01-relational-foundations',
        questions: [
          {
            id: 'row-meaning',
            prompt: {
              en: 'What does a row represent?',
              vi: 'Một hàng đại diện cho điều gì?',
            },
            options: [
              { id: 'record', text: { en: 'One record', vi: 'Một bản ghi' } },
              { id: 'table', text: { en: 'A whole table', vi: 'Toàn bộ bảng' } },
            ],
            correctOptionId: 'record',
          },
        ],
      },
    ],
  };
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const object = value as Record<string, unknown>;
    const entries = Object.keys(object)
      .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0))
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(object[key])}`);
    return `{${entries.join(',')}}`;
  }
  const encoded = JSON.stringify(value);
  if (encoded === undefined) throw new Error('Test projections must contain JSON values.');
  return encoded;
}

function expectedContentHash(projection: unknown): string {
  return createHash('sha256').update(canonicalJson(projection), 'utf8').digest('hex');
}

function reorderObjectKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(reorderObjectKeys);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .reverse()
        .map(([key, child]) => [key, reorderObjectKeys(child)]),
    );
  }
  return value;
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach((child) => deepFreeze(child));
  }
  return value;
}

function makeBook(status: SyntheticBook['status'], projection: unknown = contentProjection()): SyntheticBook {
  return { id: 'synthetic-database', slug: 'synthetic-database', status, projection };
}

describe('content identity and sync', () => {
  it('hashes canonical JSON as deterministic lowercase SHA-256 independent of object-key order', () => {
    const projection = contentProjection();
    const reordered = reorderObjectKeys(projection);
    const expected = expectedContentHash(projection);

    expect(createContentHash(projection)).toBe(expected);
    expect(createContentHash(reordered)).toBe(expected);
    expect(createContentHash(projection)).toMatch(/^[a-f0-9]{64}$/);
  });

  it('keeps locale-map key order identity-neutral while translated and lesson-body changes alter the hash', () => {
    const projection = contentProjection();
    const reorderedLocales = structuredClone(projection);
    reorderedLocales.book.translations = {
      vi: reorderedLocales.book.translations.vi,
      en: reorderedLocales.book.translations.en,
    };
    reorderedLocales.lessons[0]!.content = {
      vi: reorderedLocales.lessons[0]!.content.vi,
      en: reorderedLocales.lessons[0]!.content.en,
    };

    const translatedChange = structuredClone(projection);
    translatedChange.quizzes[0]!.questions[0]!.prompt.vi = 'Một hàng biểu diễn điều gì?';
    const bodyChange = structuredClone(projection);
    bodyChange.lessons[0]!.content.en += '\n\nA table has a stable name.';

    expect(createContentHash(reorderedLocales)).toBe(createContentHash(projection));
    expect(createContentHash(translatedChange)).not.toBe(createContentHash(projection));
    expect(createContentHash(bodyChange)).not.toBe(createContentHash(projection));
  });

  it('preserves array order as part of immutable content identity', () => {
    const projection = contentProjection();
    const reorderedOptions = structuredClone(projection);
    reorderedOptions.quizzes[0]!.questions[0]!.options.reverse();

    expect(createContentHash(reorderedOptions)).not.toBe(createContentHash(projection));
  });

  it('rejects values that cannot be represented as ordinary JSON without loss', () => {
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    const hidden = {};
    Object.defineProperty(hidden, 'hiddenValue', { value: 'omitted by JSON.stringify' });
    const accessor = Object.defineProperty({}, 'value', { enumerable: true, get: () => 'unstable' });
    const sparse: unknown[] = [];
    sparse.length = 1;

    for (const invalid of [
      undefined,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      BigInt(1),
      cyclic,
      hidden,
      accessor,
      sparse,
    ]) {
      expect(() => createContentHash(invalid)).toThrow(/projections/);
    }
  });

  it('skips draft books without calling the repository', async () => {
    const repository = { persistImmutableVersion: vi.fn() };
    const sync = createContentSyncUseCase(repository);

    await expect(sync.sync([makeBook('draft')])).resolves.toEqual([]);
    expect(repository.persistImmutableVersion).not.toHaveBeenCalled();
  });

  it('persists only published projections, reuses unchanged versions, and creates a version after translated/body changes', async () => {
    const versions = new Map<string, PersistedVersion>();
    const repository = {
      persistImmutableVersion: vi.fn(async (book: SyntheticBook, contentHash: string) => {
        const key = `${book.id}:${contentHash}`;
        const existing = versions.get(key);
        if (existing) {
          return {
            outcome: 'reused' as const,
            contentVersionId: existing.contentVersionId,
            version: existing.version,
          };
        }

        const version: PersistedVersion = deepFreeze({
          contentVersionId: `version-${versions.size + 1}`,
          version: versions.size + 1,
          contentHash,
          projection: structuredClone(book.projection),
        });
        versions.set(key, version);
        return {
          outcome: 'created' as const,
          contentVersionId: version.contentVersionId,
          version: version.version,
        };
      }),
    };
    const sync = createContentSyncUseCase(repository);
    const originalBook = deepFreeze(makeBook('published'));
    const reorderedSameContent = deepFreeze(makeBook('published', reorderObjectKeys(contentProjection())));
    const changedProjection = contentProjection();
    changedProjection.lessons[0]!.content.vi += '\n\nMột khóa ngoại tham chiếu đến khóa chính.';
    const changedBook = deepFreeze(makeBook('published', changedProjection));
    const originalSnapshot = structuredClone(originalBook);
    const originalHash = createContentHash(originalBook.projection);

    const first = await sync.sync([makeBook('draft'), originalBook]);
    const storedOriginal = versions.get(`${originalBook.id}:${originalHash}`);
    if (!storedOriginal) throw new Error('The first published version should be persisted.');
    const storedOriginalSnapshot = structuredClone(storedOriginal);
    const unchanged = await sync.sync([reorderedSameContent]);
    const changed = await sync.sync([changedBook]);

    expect(repository.persistImmutableVersion).toHaveBeenCalledTimes(3);
    expect(repository.persistImmutableVersion).toHaveBeenNthCalledWith(1, originalBook, originalHash);
    expect(repository.persistImmutableVersion).toHaveBeenNthCalledWith(2, reorderedSameContent, originalHash);
    expect(first).toEqual([
      {
        bookId: originalBook.id,
        contentHash: originalHash,
        outcome: 'created',
        contentVersionId: 'version-1',
        version: 1,
      },
    ]);
    expect(unchanged).toEqual([
      {
        bookId: originalBook.id,
        contentHash: originalHash,
        outcome: 'reused',
        contentVersionId: 'version-1',
        version: 1,
      },
    ]);
    expect(changed).toEqual([
      {
        bookId: changedBook.id,
        contentHash: createContentHash(changedBook.projection),
        outcome: 'created',
        contentVersionId: 'version-2',
        version: 2,
      },
    ]);
    expect(versions.get(`${originalBook.id}:${originalHash}`)).toBe(storedOriginal);
    expect(storedOriginal).toEqual(storedOriginalSnapshot);
    expect(originalBook).toEqual(originalSnapshot);
  });
});
