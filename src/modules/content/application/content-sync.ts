import { createHash } from 'node:crypto';

export type ContentSyncBook = {
  id: string;
  slug: string;
  status: 'draft' | 'published';
  projection: unknown;
};

export type PersistImmutableVersionResult = {
  outcome: 'created' | 'reused';
  contentVersionId: string;
  version: number;
};

export type ContentSyncRepository = {
  persistImmutableVersion(book: ContentSyncBook, contentHash: string): Promise<PersistImmutableVersionResult>;
};

export type ContentSyncResult = {
  bookId: string;
  contentHash: string;
} & PersistImmutableVersionResult;

function canonicalJson(value: unknown, ancestors = new Set<object>()): string {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return JSON.stringify(value);
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('Content projections must contain finite JSON numbers.');
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    if (ancestors.has(value)) throw new TypeError('Content projections cannot contain cycles.');
    if (Object.getOwnPropertySymbols(value).length > 0) {
      throw new TypeError('Content projections cannot contain symbol keys.');
    }
    ancestors.add(value);
    const values = Array.from({ length: value.length }, (_, index) => {
      if (!Object.hasOwn(value, index)) throw new TypeError('Content projections cannot contain sparse arrays.');
      const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
      if (!descriptor || !descriptor.enumerable || !('value' in descriptor)) {
        throw new TypeError('Content projections cannot contain hidden or accessor properties.');
      }
      return canonicalJson(value[index], ancestors);
    });
    const arrayKeys = Object.getOwnPropertyNames(value).filter((key) => key !== 'length');
    if (arrayKeys.length !== value.length || arrayKeys.some((key) => !/^\d+$/.test(key))) {
      throw new TypeError('Content projections cannot contain extra array properties.');
    }
    ancestors.delete(value);
    return `[${values.join(',')}]`;
  }

  if (typeof value === 'object') {
    const object = value as Record<string, unknown>;
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new TypeError('Content projections must use plain JSON objects.');
    }
    if (ancestors.has(object)) throw new TypeError('Content projections cannot contain cycles.');
    if (Object.getOwnPropertySymbols(object).length > 0) {
      throw new TypeError('Content projections cannot contain symbol keys.');
    }
    ancestors.add(object);
    const ownNames = Object.getOwnPropertyNames(object);
    const enumerableKeys = Object.keys(object);
    if (ownNames.length !== enumerableKeys.length) {
      throw new TypeError('Content projections cannot contain hidden properties.');
    }
    const properties = enumerableKeys
      .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0))
      .map((key) => {
        const descriptor = Object.getOwnPropertyDescriptor(object, key);
        if (!descriptor || !('value' in descriptor)) {
          throw new TypeError('Content projections cannot contain accessor properties.');
        }
        const serializedValue = canonicalJson(descriptor.value, ancestors);
        return `${JSON.stringify(key)}:${serializedValue}`;
      });
    ancestors.delete(object);
    return `{${properties.join(',')}}`;
  }

  throw new TypeError('Content projections must contain only JSON values.');
}

export function createContentHash(projection: unknown): string {
  return createHash('sha256').update(canonicalJson(projection), 'utf8').digest('hex');
}

export function createContentSyncUseCase(repository: ContentSyncRepository) {
  return {
    async sync(books: ContentSyncBook[]): Promise<ContentSyncResult[]> {
      const seenIds = new Set<string>();
      const results: ContentSyncResult[] = [];

      for (const book of books) {
        if (book.status === 'draft') continue;
        if (!book.id || !book.slug) throw new TypeError('Published content requires a stable book id and slug.');
        if (seenIds.has(book.id)) throw new TypeError(`Duplicate published book id: ${book.id}.`);
        seenIds.add(book.id);

        const contentHash = createContentHash(book.projection);
        const persisted = await repository.persistImmutableVersion(book, contentHash);
        results.push({ bookId: book.id, contentHash, ...persisted });
      }

      return results;
    },
  };
}
