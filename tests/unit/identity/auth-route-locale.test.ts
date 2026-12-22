import { describe, expect, it } from 'vitest';
import { isLocale } from '../../../src/i18n/routing';

describe('localized auth route locale validation', () => {
  it.each(['en', 'vi'])('accepts the supported route locale %s', (locale) => {
    expect(isLocale(locale)).toBe(true);
  });

  it.each(['', 'fr', 'EN', 'en-US', 'undefined'])('rejects an unsupported route locale %s', (locale) => {
    expect(isLocale(locale)).toBe(false);
  });
});
