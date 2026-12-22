import { mergeGuestProgress, parseGuestProgress, serializeGuestProgress } from '../domain/guest-progress';
import type { GuestProgress, LessonPair } from '../domain/guest-progress';

export type ProgressStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};
export type ProgressRead = { status: 'ready' | 'corrupt' | 'unavailable'; progress: GuestProgress };
export type ProgressWrite = {
  status: 'saved' | 'already-complete' | 'invalid' | 'corrupt' | 'unavailable' | 'recovery-failed';
};
export type ProgressImport = ProgressWrite & { added: number };
export type RecoveryCopyRead = { status: 'available'; value: string } | { status: 'empty' | 'unavailable' };

const STORAGE_KEY = 'bluv:guest-progress:v1';
const RECOVERY_KEY = `${STORAGE_KEY}:recovery`;
const emptyProgress: GuestProgress = { version: 1, completedLessons: [] };

export function createGuestProgressStore(storage: ProgressStorage, knownPairs: readonly LessonPair[]) {
  function load(): ProgressRead {
    let serialized: string | null;
    try {
      serialized = storage.getItem(STORAGE_KEY);
    } catch {
      return { status: 'unavailable', progress: emptyProgress };
    }
    if (serialized === null) return { status: 'ready', progress: emptyProgress };
    try {
      return { status: 'ready', progress: parseGuestProgress(serialized, knownPairs) };
    } catch {
      return { status: 'corrupt', progress: emptyProgress };
    }
  }

  function preserveRecoveryCopy(raw: string): boolean {
    try {
      const existing = storage.getItem(RECOVERY_KEY);
      if (existing !== null) return existing === raw;
      storage.setItem(RECOVERY_KEY, raw);
      return storage.getItem(RECOVERY_KEY) === raw;
    } catch {
      return false;
    }
  }

  function save(progress: GuestProgress): ProgressWrite {
    try {
      storage.setItem(STORAGE_KEY, serializeGuestProgress(progress, knownPairs));
      return { status: 'saved' };
    } catch {
      return { status: 'unavailable' };
    }
  }

  return {
    load,
    getRecoveryCopy(): RecoveryCopyRead {
      try {
        const value = storage.getItem(RECOVERY_KEY);
        return value === null ? { status: 'empty' } : { status: 'available', value };
      } catch {
        return { status: 'unavailable' };
      }
    },
    complete(pair: LessonPair): ProgressWrite {
      const current = load();
      if (current.status !== 'ready') return { status: current.status };
      try {
        const next = mergeGuestProgress(current.progress, { version: 1, completedLessons: [pair] }, knownPairs);
        if (next.completedLessons.length === current.progress.completedLessons.length) {
          return { status: 'already-complete' };
        }
        return save(next);
      } catch {
        return { status: 'invalid' };
      }
    },
    import(serialized: string | Uint8Array): ProgressImport {
      let imported: GuestProgress;
      try {
        imported = parseGuestProgress(serialized, knownPairs);
      } catch {
        return { status: 'invalid', added: 0 };
      }
      let currentRaw: string | null;
      try {
        currentRaw = storage.getItem(STORAGE_KEY);
      } catch {
        return { status: 'unavailable', added: 0 };
      }
      if (currentRaw === null) {
        return mergeAndSave(emptyProgress, imported);
      }
      let currentProgress: GuestProgress;
      try {
        currentProgress = parseGuestProgress(currentRaw, knownPairs);
      } catch {
        if (!preserveRecoveryCopy(currentRaw)) return { status: 'recovery-failed', added: 0 };
        const result = save(imported);
        return { ...result, added: result.status === 'saved' ? imported.completedLessons.length : 0 };
      }
      return mergeAndSave(currentProgress, imported);
    },
    export(): string {
      const current = load();
      if (current.status !== 'ready') throw new Error('Guest progress cannot be exported until storage is readable.');
      return serializeGuestProgress(current.progress, knownPairs);
    },
  };

  function mergeAndSave(current: GuestProgress, imported: GuestProgress): ProgressImport {
    try {
      const merged = mergeGuestProgress(current, imported, knownPairs);
      const added = merged.completedLessons.length - current.completedLessons.length;
      if (added === 0) return { status: 'already-complete', added };
      const result = save(merged);
      return { ...result, added: result.status === 'saved' ? added : 0 };
    } catch {
      return { status: 'invalid', added: 0 };
    }
  }
}
