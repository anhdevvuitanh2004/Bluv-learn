import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';
import enMessages from '../../../messages/en.json';
import viMessages from '../../../messages/vi.json';
import {
  getExportAvailability,
  GuestProgressTransferControls,
} from '../../../src/components/reader/guest-progress-panel';
import * as guestProgressPanel from '../../../src/components/reader/guest-progress-panel';
import { LessonCompletion } from '../../../src/components/reader/lesson-completion';
import { ProgressStatusMessage } from '../../../src/components/reader/progress-status-message';
import { hasLessonCompletion } from '../../../src/components/reader/completion-state';
import {
  createGuestProgressStore,
  mergeGuestProgress,
  parseGuestProgress,
  type ProgressStorage,
  serializeGuestProgress,
} from '../../../src/modules/learning/client';

const knownPairs = [
  { bookId: 'database', lessonId: 'intro' },
  { bookId: 'testing', lessonId: 'intro' },
  { bookId: 'database', lessonId: 'joins' },
];

const record = (completedLessons: unknown, version: unknown = 1): string =>
  JSON.stringify({ version, completedLessons });

describe('guest progress JSON', () => {
  it('round trips the exact version-1 schema and emits canonical pair ordering', () => {
    const input = record([
      { bookId: 'testing', lessonId: 'intro' },
      { bookId: 'database', lessonId: 'joins' },
    ]);
    const parsed = parseGuestProgress(input, knownPairs);

    expect(parsed).toEqual({
      version: 1,
      completedLessons: [
        { bookId: 'database', lessonId: 'joins' },
        { bookId: 'testing', lessonId: 'intro' },
      ],
    });
    expect(serializeGuestProgress(parsed, knownPairs)).toBe(
      '{\n  "version": 1,\n  "completedLessons": [\n    {\n      "bookId": "database",\n      "lessonId": "joins"\n    },\n    {\n      "bookId": "testing",\n      "lessonId": "intro"\n    }\n  ]\n}',
    );
  });

  it('rejects malformed JSON, missing and extra envelope or pair keys', () => {
    expect(() => parseGuestProgress('{', knownPairs)).toThrow();
    expect(() => parseGuestProgress('{"version":1}', knownPairs)).toThrow();
    expect(() =>
      parseGuestProgress(JSON.stringify({ version: 1, completedLessons: [], extra: true }), knownPairs),
    ).toThrow();
    expect(() =>
      parseGuestProgress(record([{ bookId: 'database', lessonId: 'intro', extra: true }]), knownPairs),
    ).toThrow();
    expect(() =>
      serializeGuestProgress(Object.assign({ version: 1 as const, completedLessons: [] }, { extra: true }), knownPairs),
    ).toThrow();
  });

  it('rejects unsupported versions and invalid field types', () => {
    expect(() => parseGuestProgress(record([], 2), knownPairs)).toThrow();
    expect(() => parseGuestProgress(record([], '1'), knownPairs)).toThrow();
    expect(() => parseGuestProgress(record('not an array'), knownPairs)).toThrow();
    expect(() => parseGuestProgress(record([{ bookId: 1, lessonId: 'intro' }]), knownPairs)).toThrow();
    expect(() => parseGuestProgress(record([{ bookId: 'database', lessonId: '' }]), knownPairs)).toThrow();
  });

  it('accepts known pairs, rejects unknown pairs, and deduplicates repeated pairs', () => {
    const parsed = parseGuestProgress(
      record([
        { bookId: 'database', lessonId: 'intro' },
        { bookId: 'database', lessonId: 'intro' },
      ]),
      knownPairs,
    );

    expect(parsed.completedLessons).toEqual([{ bookId: 'database', lessonId: 'intro' }]);
    expect(() => parseGuestProgress(record([{ bookId: 'database', lessonId: 'unknown' }]), knownPairs)).toThrow();
  });

  it('preserves the S1 {bookId, lessonId} identity for a same lesson id in different books', () => {
    const parsed = parseGuestProgress(
      record([
        { bookId: 'testing', lessonId: 'intro' },
        { bookId: 'database', lessonId: 'intro' },
      ]),
      knownPairs,
    );

    expect(parsed.completedLessons).toEqual([
      { bookId: 'database', lessonId: 'intro' },
      { bookId: 'testing', lessonId: 'intro' },
    ]);
  });

  it('enforces the 16 KiB UTF-8 byte limit inclusively', () => {
    const maxBytes = 16 * 1024;
    const prefix = '{"version":1,"completedLessons":[{"bookId":"b","lessonId":"';
    const suffix = '"}]}';
    const exactId = `${'x'.repeat(maxBytes - prefix.length - suffix.length - 2)}é`;
    const exactJson = `${prefix}${exactId}${suffix}`;

    expect(new TextEncoder().encode(exactJson)).toHaveLength(maxBytes);
    expect(parseGuestProgress(exactJson, [{ bookId: 'b', lessonId: exactId }])).toEqual({
      version: 1,
      completedLessons: [{ bookId: 'b', lessonId: exactId }],
    });
    expect(() =>
      parseGuestProgress(`${prefix}${exactId}x${suffix}`, [{ bookId: 'b', lessonId: `${exactId}x` }]),
    ).toThrow();
  });

  it('rejects invalid UTF-8 input', () => {
    expect(() => parseGuestProgress(new Uint8Array([0x7b, 0xff, 0x7d]), knownPairs)).toThrow();
    expect(() => parseGuestProgress(new Uint8Array([0xef, 0xbb, 0xbf, 0x7b, 0x7d]), knownPairs)).toThrow();
  });

  it('keeps serialized records within the same UTF-8 byte limit', () => {
    const oversizedPair = { bookId: 'b', lessonId: 'x'.repeat(16 * 1024) };

    expect(() => serializeGuestProgress({ version: 1, completedLessons: [oversizedPair] }, [oversizedPair])).toThrow();
  });
});

describe('guest progress merge', () => {
  it('derives completion only from the exact locale-neutral book and lesson pair', () => {
    const saved = [{ bookId: 'database', lessonId: 'intro' }];

    expect(hasLessonCompletion(saved, { bookId: 'database', lessonId: 'intro' })).toBe(true);
    expect(hasLessonCompletion(saved, { bookId: 'testing', lessonId: 'intro' })).toBe(false);
    expect(hasLessonCompletion(saved, { bookId: 'database', lessonId: 'joins' })).toBe(false);
  });

  it('merges additively, deduplicates, canonicalizes, and leaves prior state unchanged', () => {
    const current = {
      version: 1 as const,
      completedLessons: [{ bookId: 'database', lessonId: 'intro' }],
    };
    const priorState = structuredClone(current);
    const imported = {
      version: 1 as const,
      completedLessons: [
        { bookId: 'testing', lessonId: 'intro' },
        { bookId: 'database', lessonId: 'intro' },
      ],
    };

    const merged = mergeGuestProgress(current, imported, knownPairs);

    expect(merged).toEqual({
      version: 1,
      completedLessons: [
        { bookId: 'database', lessonId: 'intro' },
        { bookId: 'testing', lessonId: 'intro' },
      ],
    });
    expect(current).toEqual(priorState);
    expect(merged).not.toBe(current);
    expect(merged.completedLessons).not.toBe(current.completedLessons);
  });

  it('rejects an unknown imported pair without changing the current state', () => {
    const current = {
      version: 1 as const,
      completedLessons: [{ bookId: 'database', lessonId: 'intro' }],
    };
    const before = structuredClone(current);

    expect(() =>
      mergeGuestProgress(
        current,
        { version: 1, completedLessons: [{ bookId: 'other', lessonId: 'intro' }] },
        knownPairs,
      ),
    ).toThrow();
    expect(current).toEqual(before);
  });
});

describe('same-device progress store', () => {
  function memoryStorage(initial: Record<string, string> = {}) {
    const values = new Map(Object.entries(initial));
    return {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      values,
    };
  }

  it('does not complete a lesson until the explicit completion action and exports locale-neutral pairs', () => {
    const storage = memoryStorage();
    const store = createGuestProgressStore(storage, knownPairs);

    expect(store.load().progress.completedLessons).toEqual([]);
    const result = store.complete({ bookId: 'database', lessonId: 'intro' });

    expect(result.status).toBe('saved');
    expect(store.load().progress.completedLessons).toEqual([{ bookId: 'database', lessonId: 'intro' }]);
    const exported = JSON.parse(store.export());
    expect(exported).toEqual({ version: 1, completedLessons: [{ bookId: 'database', lessonId: 'intro' }] });
    expect(exported).not.toHaveProperty('locale');
    expect(exported).not.toHaveProperty('scores');
  });

  it('reports unavailable when saving completion fails after an empty read', () => {
    const storage: ProgressStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('blocked');
      },
    };
    const store = createGuestProgressStore(storage, knownPairs);

    expect(store.complete({ bookId: 'database', lessonId: 'intro' }).status).toBe('unavailable');
    expect(store.load().progress.completedLessons).toEqual([]);
  });

  it('renders completion as checking until the exact pair is loaded and disables the action while pending', () => {
    const messages = {
      reader: {
        completionHeading: 'Lesson completion',
        markComplete: 'Mark lesson complete',
        lessonCompletedAction: 'Lesson completed on this device',
        completionStatus: { checking: 'Checking this lesson completion.' },
      },
    };
    const component = createElement(NextIntlClientProvider, {
      locale: 'en',
      messages,
      children: createElement(LessonCompletion, {
        pair: { bookId: 'database', lessonId: 'intro' },
        knownPairs,
      }),
    });
    const markup = renderToStaticMarkup(component);

    expect(markup).toContain('Checking this lesson completion.');
    expect(markup).toContain('disabled=""');
    expect(markup).toContain('Mark lesson complete');
  });

  it('hides export at zero progress while preserving import and the localized explanation', () => {
    const messages = {
      reader: {
        exportProgress: 'Export progress',
        exportUnavailable: 'Export becomes available after one completion.',
        importProgress: 'Import progress',
        chooseProgressFile: 'Choose progress file',
      },
    };
    const component = createElement(NextIntlClientProvider, {
      locale: 'en',
      messages,
      children: createElement(GuestProgressTransferControls, {
        exportAvailability: 'empty',
        onExport: () => undefined,
        onImport: () => undefined,
      }),
    });
    const markup = renderToStaticMarkup(component);

    expect(markup).not.toContain('Export progress');
    expect(markup).toContain('Choose progress file');
    expect(markup).toContain('aria-labelledby="progress-file-label"');
    expect(markup).toContain('Export becomes available after one completion.');
  });

  it('shows export when verified stored progress contains a completion', () => {
    const messages = {
      reader: {
        exportProgress: 'Export progress',
        exportUnavailable: 'Export becomes available after one completion.',
        importProgress: 'Import progress',
      },
    };
    const component = createElement(NextIntlClientProvider, {
      locale: 'en',
      messages,
      children: createElement(GuestProgressTransferControls, {
        exportAvailability: 'available',
        onExport: () => undefined,
        onImport: () => undefined,
      }),
    });
    const markup = renderToStaticMarkup(component);

    expect(markup).toContain('Export progress');
    expect(markup).toContain('Import progress');
    expect(markup).not.toContain('Export becomes available after one completion.');
  });

  it('offers a localized recovery-copy download when one is available', () => {
    const messages = {
      reader: {
        importProgress: 'Import progress',
        chooseProgressFile: 'Choose progress file',
        downloadRecoveryCopy: 'Download recovery copy',
      },
    };
    const component = createElement(NextIntlClientProvider, {
      locale: 'en',
      messages,
      children: createElement(GuestProgressTransferControls, {
        exportAvailability: 'empty',
        recoveryAvailability: 'available',
        onExport: () => undefined,
        onImport: () => undefined,
        onDownloadRecovery: () => undefined,
      }),
    });

    expect(renderToStaticMarkup(component)).toContain('Download recovery copy');
  });

  it('renders a recoverable localized storage error status', () => {
    const messages = {
      reader: {
        progressStatus: { unavailable: 'Browser storage is unavailable; progress was not saved.' },
      },
    };
    const component = createElement(NextIntlClientProvider, {
      locale: 'en',
      messages,
      children: createElement(ProgressStatusMessage, { status: 'unavailable', count: 0 }),
    });

    expect(renderToStaticMarkup(component)).toContain('Browser storage is unavailable; progress was not saved.');
  });

  it('reports imported additions separately from the resulting total completion count', () => {
    const messages = {
      reader: {
        progressStatus: {
          imported:
            'Import added {added, plural, =0 {0 new lessons} one {# new lesson} other {# new lessons}} ({count} total).',
          ready: '{count, plural, =0 {No lessons complete.} one {# lesson complete.} other {# lessons complete.}}',
        },
      },
    };
    const component = createElement(NextIntlClientProvider, {
      locale: 'en',
      messages,
      children: createElement(
        'div',
        null,
        createElement(ProgressStatusMessage, { status: 'imported', added: 1, count: 5 }),
        createElement(ProgressStatusMessage, { status: 'ready', count: 5 }),
      ),
    });
    const markup = renderToStaticMarkup(component);

    expect(markup).toContain('Import added 1 new lesson (5 total).');
    expect(markup).toContain('5 lessons complete.');
  });

  it('rejects unknown completion and malformed, unsupported, or unknown imported data without overwriting', () => {
    const storage = memoryStorage();
    const store = createGuestProgressStore(storage, knownPairs);
    store.complete({ bookId: 'database', lessonId: 'intro' });
    const before = storage.values.get('bluv:guest-progress:v1');

    expect(store.complete({ bookId: 'database', lessonId: 'unknown' }).status).toBe('invalid');
    expect(store.import('{').status).toBe('invalid');
    expect(store.import(record([], 2)).status).toBe('invalid');
    expect(store.import(record([{ bookId: 'database', lessonId: 'missing' }])).status).toBe('invalid');
    expect(storage.values.get('bluv:guest-progress:v1')).toBe(before);
    expect(getExportAvailability(store.load())).toBe('available');
  });

  it('reports corrupt and throwing storage recoverably while keeping exported default usable', () => {
    const corrupt = createGuestProgressStore(memoryStorage({ 'bluv:guest-progress:v1': '{' }), knownPairs);
    expect(corrupt.load().status).toBe('corrupt');
    expect(() => corrupt.export()).toThrow();

    const throwing = createGuestProgressStore(
      {
        getItem() {
          throw new Error('blocked');
        },
        setItem() {
          throw new Error('blocked');
        },
      },
      knownPairs,
    );
    expect(throwing.load().status).toBe('unavailable');
    expect(throwing.complete(knownPairs[0]).status).toBe('unavailable');
  });

  it('leaves corrupt current data untouched when imports are malformed, unsupported, or reference unknown lessons', () => {
    const original = '{"legacy":"preserve this exact raw value"';
    const storage = memoryStorage({ 'bluv:guest-progress:v1': original });
    const store = createGuestProgressStore(storage, knownPairs);

    expect(store.import('{').status).toBe('invalid');
    expect(store.import(record([], 2)).status).toBe('invalid');
    expect(store.import(record([{ bookId: 'unknown', lessonId: 'intro' }])).status).toBe('invalid');
    expect(storage.values.get('bluv:guest-progress:v1')).toBe(original);
    expect(storage.values.has('bluv:guest-progress:v1:recovery')).toBe(false);
  });

  it('preserves the exact corrupt raw value before a valid import replaces it', () => {
    const original = '{not valid JSON; keep spacing and bytes exactly}  ';
    const storage = memoryStorage({ 'bluv:guest-progress:v1': original });
    const store = createGuestProgressStore(storage, knownPairs);
    const imported = record([knownPairs[0]]);

    expect(store.import(imported)).toEqual({ status: 'saved', added: 1 });
    expect(storage.values.get('bluv:guest-progress:v1:recovery')).toBe(original);
    expect(store.getRecoveryCopy()).toEqual({ status: 'available', value: original });
    expect(store.load().progress.completedLessons).toEqual([knownPairs[0]]);
  });

  it('fails closed on recovery-copy collisions and storage quota failures', () => {
    const original = '{corrupt old progress}';
    const collision = memoryStorage({
      'bluv:guest-progress:v1': original,
      'bluv:guest-progress:v1:recovery': 'different older recovery',
    });
    const collidedStore = createGuestProgressStore(collision, knownPairs);
    expect(collidedStore.import(record([knownPairs[0]])).status).toBe('recovery-failed');
    expect(collision.values.get('bluv:guest-progress:v1')).toBe(original);
    expect(collision.values.get('bluv:guest-progress:v1:recovery')).toBe('different older recovery');

    const quota = memoryStorage({ 'bluv:guest-progress:v1': original });
    quota.setItem = (key, value) => {
      if (key === 'bluv:guest-progress:v1:recovery') throw new Error('quota exceeded');
      return quota.values.set(key, value);
    };
    const quotaStore = createGuestProgressStore(quota, knownPairs);
    expect(quotaStore.import(record([knownPairs[0]])).status).toBe('recovery-failed');
    expect(quota.values.get('bluv:guest-progress:v1')).toBe(original);
    expect(quota.values.has('bluv:guest-progress:v1:recovery')).toBe(false);
  });

  it('does not overwrite unreadable storage when an import cannot inspect or preserve its current value', () => {
    const writes: string[] = [];
    const store = createGuestProgressStore(
      {
        getItem() {
          throw new Error('blocked');
        },
        setItem(key) {
          writes.push(key);
        },
      },
      knownPairs,
    );

    expect(store.import('{').status).toBe('invalid');
    expect(store.import(record([knownPairs[0]])).status).toBe('unavailable');
    expect(writes).toEqual([]);
  });

  it('merges imported progress additively and reports duplicate completion pairs once', () => {
    const store = createGuestProgressStore(memoryStorage(), knownPairs);
    store.complete(knownPairs[0]);

    const result = store.import(record([knownPairs[0], knownPairs[1], knownPairs[1]]));

    expect(result.status).toBe('saved');
    expect(result.added).toBe(1);
    expect(store.load().progress.completedLessons).toEqual([knownPairs[0], knownPairs[1]]);
  });

  it('does not show a zero total when an imported write succeeds but the follow-up read fails', () => {
    const storedValues = new Map<string, string>();
    let mainReadCount = 0;
    const storage: ProgressStorage = {
      getItem(key) {
        if (key !== 'bluv:guest-progress:v1') return storedValues.get(key) ?? null;
        mainReadCount += 1;
        if (mainReadCount === 1) return storedValues.get(key) ?? null;
        throw new Error('read failed after successful write');
      },
      setItem(key, value) {
        storedValues.set(key, value);
      },
    };
    const store = createGuestProgressStore(storage, knownPairs);
    const imported = store.import(record([knownPairs[0]]));
    const reread = store.load();

    expect(imported).toEqual({ status: 'saved', added: 1 });
    expect(storedValues.has('bluv:guest-progress:v1')).toBe(true);
    expect(reread.status).toBe('unavailable');
    const status = guestProgressPanel.getImportDisplayStatus(imported, reread);
    const component = createElement(NextIntlClientProvider, {
      locale: 'en',
      messages: enMessages,
      children: createElement(ProgressStatusMessage, {
        status,
        count: reread.progress.completedLessons.length,
        added: imported.added,
      }),
    });
    const markup = renderToStaticMarkup(component);

    expect(status).toBe('imported-total-unknown');
    expect(markup).toContain('total could not be confirmed.');
    expect(markup).not.toContain('(0 total)');
  });

  it('preserves existing progress and shows localized recovery feedback when the import write fails', () => {
    const original = record([knownPairs[0]]);
    const values = new Map([['bluv:guest-progress:v1', original]]);
    const storage: ProgressStorage = {
      getItem: (key) => values.get(key) ?? null,
      setItem(key, value) {
        if (key === 'bluv:guest-progress:v1') throw new Error('write failed');
        values.set(key, value);
      },
    };
    const store = createGuestProgressStore(storage, knownPairs);
    const imported = store.import(record([knownPairs[1]]));
    const reread = store.load();

    expect(imported).toEqual({ status: 'unavailable', added: 0 });
    expect(values.get('bluv:guest-progress:v1')).toBe(original);
    expect(reread).toEqual({
      status: 'ready',
      progress: { version: 1, completedLessons: [knownPairs[0]] },
    });
    const status = guestProgressPanel.getImportDisplayStatus(imported, reread);
    const component = createElement(NextIntlClientProvider, {
      locale: 'en',
      messages: enMessages,
      children: createElement(ProgressStatusMessage, {
        status,
        count: reread.progress.completedLessons.length,
      }),
    });
    const markup = renderToStaticMarkup(component);

    expect(status).toBe('unavailable');
    expect(markup).toContain('Browser storage is unavailable. Reading remains available, but progress was not saved.');

    const vietnameseComponent = createElement(NextIntlClientProvider, {
      locale: 'vi',
      messages: viMessages,
      children: createElement(ProgressStatusMessage, {
        status,
        count: reread.progress.completedLessons.length,
      }),
    });
    const vietnameseMarkup = renderToStaticMarkup(vietnameseComponent);
    expect(vietnameseMarkup).toContain(
      'Không thể dùng bộ nhớ trình duyệt. Bạn vẫn có thể đọc, nhưng tiến độ chưa được lưu.',
    );
  });
});
