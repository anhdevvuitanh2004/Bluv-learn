export type LessonPair = {
  bookId: string;
  lessonId: string;
};

export type GuestProgress = {
  version: 1;
  completedLessons: LessonPair[];
};

const MAX_PROGRESS_BYTES = 16 * 1024;
const ENVELOPE_KEYS = ['completedLessons', 'version'];
const PAIR_KEYS = ['bookId', 'lessonId'];

function hasExactKeys(value: object, expectedKeys: readonly string[]): boolean {
  const ownKeys = Reflect.ownKeys(value);

  return (
    ownKeys.length === expectedKeys.length &&
    ownKeys.every((key) => typeof key === 'string' && expectedKeys.includes(key))
  );
}

function isLessonPair(value: unknown): value is LessonPair {
  if (typeof value !== 'object' || value === null || Array.isArray(value) || !hasExactKeys(value, PAIR_KEYS)) {
    return false;
  }

  const bookId = Reflect.get(value, 'bookId');
  const lessonId = Reflect.get(value, 'lessonId');

  return typeof bookId === 'string' && bookId.length > 0 && typeof lessonId === 'string' && lessonId.length > 0;
}

function assertWellFormedUtf16(value: string): void {
  for (let index = 0; index < value.length; index += 1) {
    const codeUnit = value.charCodeAt(index);

    if (codeUnit >= 0xd800 && codeUnit <= 0xdbff) {
      const nextCodeUnit = value.charCodeAt(index + 1);

      if (!(nextCodeUnit >= 0xdc00 && nextCodeUnit <= 0xdfff)) {
        throw new Error('Guest progress input is not valid UTF-8 text.');
      }

      index += 1;
    } else if (codeUnit >= 0xdc00 && codeUnit <= 0xdfff) {
      throw new Error('Guest progress input is not valid UTF-8 text.');
    }
  }
}

function readUtf8Input(input: string | Uint8Array): string {
  if (typeof input === 'string') {
    assertWellFormedUtf16(input);

    if (new TextEncoder().encode(input).byteLength > MAX_PROGRESS_BYTES) {
      throw new Error('Guest progress input exceeds 16 KiB.');
    }

    return input;
  }

  if (!(input instanceof Uint8Array)) {
    throw new Error('Guest progress input must be a string or UTF-8 byte array.');
  }

  if (input.byteLength > MAX_PROGRESS_BYTES) {
    throw new Error('Guest progress input exceeds 16 KiB.');
  }

  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(input);
  } catch {
    throw new Error('Guest progress input is not valid UTF-8.');
  }
}

function pairKey(pair: LessonPair): string {
  return JSON.stringify([pair.bookId, pair.lessonId]);
}

function comparePairs(left: LessonPair, right: LessonPair): number {
  if (left.bookId !== right.bookId) {
    return left.bookId < right.bookId ? -1 : 1;
  }

  if (left.lessonId !== right.lessonId) {
    return left.lessonId < right.lessonId ? -1 : 1;
  }

  return 0;
}

function knownPairKeys(knownPairs: readonly LessonPair[]): Set<string> {
  const keys = new Set<string>();

  for (const pair of knownPairs) {
    if (!isLessonPair(pair)) {
      throw new Error('Known lesson pairs must contain non-empty book and lesson ids.');
    }

    keys.add(pairKey(pair));
  }

  return keys;
}

function normalizeRecord(value: unknown, knownPairs: readonly LessonPair[]): GuestProgress {
  if (typeof value !== 'object' || value === null || Array.isArray(value) || !hasExactKeys(value, ENVELOPE_KEYS)) {
    throw new Error('Guest progress must contain exactly version and completedLessons.');
  }

  if (Reflect.get(value, 'version') !== 1) {
    throw new Error('Guest progress version is unsupported.');
  }

  const completedLessons = Reflect.get(value, 'completedLessons');

  if (!Array.isArray(completedLessons)) {
    throw new Error('Guest progress completedLessons must be an array.');
  }

  const allowedPairs = knownPairKeys(knownPairs);
  const uniquePairs = new Map<string, LessonPair>();

  for (const pair of completedLessons as unknown[]) {
    if (!isLessonPair(pair)) {
      throw new Error('Each completed lesson must contain exactly bookId and lessonId strings.');
    }

    const key = pairKey(pair);

    if (!allowedPairs.has(key)) {
      throw new Error(`Unknown completed lesson pair: ${pair.bookId}/${pair.lessonId}.`);
    }

    if (!uniquePairs.has(key)) {
      uniquePairs.set(key, { bookId: pair.bookId, lessonId: pair.lessonId });
    }
  }

  return {
    version: 1,
    completedLessons: [...uniquePairs.values()].sort(comparePairs),
  };
}

export function parseGuestProgress(input: string | Uint8Array, knownPairs: readonly LessonPair[]): GuestProgress {
  const text = readUtf8Input(input);
  let parsed: unknown;

  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Guest progress input is not valid JSON.');
  }

  return normalizeRecord(parsed, knownPairs);
}

export function serializeGuestProgress(progress: GuestProgress, knownPairs: readonly LessonPair[]): string {
  const canonical = normalizeRecord(progress, knownPairs);
  const serialized = JSON.stringify(canonical, null, 2);

  if (new TextEncoder().encode(serialized).byteLength > MAX_PROGRESS_BYTES) {
    throw new Error('Serialized guest progress exceeds 16 KiB.');
  }

  return serialized;
}

export function mergeGuestProgress(
  current: GuestProgress,
  imported: GuestProgress,
  knownPairs: readonly LessonPair[],
): GuestProgress {
  const canonicalCurrent = normalizeRecord(current, knownPairs);
  const canonicalImported = normalizeRecord(imported, knownPairs);

  const merged = normalizeRecord(
    {
      version: 1,
      completedLessons: [...canonicalCurrent.completedLessons, ...canonicalImported.completedLessons],
    },
    knownPairs,
  );

  serializeGuestProgress(merged, knownPairs);
  return merged;
}
