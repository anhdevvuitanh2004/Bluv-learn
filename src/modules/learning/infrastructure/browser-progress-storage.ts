import { createGuestProgressStore } from '../application/guest-progress-store';
import type { LessonPair } from '../domain/guest-progress';

export function createBrowserGuestProgressStore(knownPairs: readonly LessonPair[]) {
  const storage = {
    getItem(key: string): string | null {
      return globalThis.localStorage.getItem(key);
    },
    setItem(key: string, value: string): void {
      globalThis.localStorage.setItem(key, value);
    },
  };
  return createGuestProgressStore(storage, knownPairs);
}
