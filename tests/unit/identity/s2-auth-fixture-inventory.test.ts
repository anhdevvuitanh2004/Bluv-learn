import { describe, expect, it } from 'vitest';
import { s1FixtureContentAllowlist, s2AuthApplicationAllowlist } from '../../../scripts/s1-preview-inventory.mjs';

describe('S2 auth fixture inventory', () => {
  it('copies only the existing published S1 book for public overview navigation', () => {
    const fixturePaths = s1FixtureContentAllowlist.map((file) => `content/books/s1-fixture-book/${file}`);
    const databasePaths = s2AuthApplicationAllowlist.filter((file) => file.startsWith('content/books/database/'));

    expect(s2AuthApplicationAllowlist).toEqual(expect.arrayContaining(fixturePaths));
    expect(databasePaths).toEqual([]);
  });
});
