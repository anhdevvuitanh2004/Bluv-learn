import { describe, expect, it } from 'vitest';
import { findUiLiteralViolations, sourceUsage, validateCatalogs } from '../../../scripts/i18n-validation.mjs';

describe('catalog validation', () => {
  it('accepts equivalent English and Vietnamese catalogs', async () => {
    const result = await validateCatalogs('messages');
    expect(result.errors).toEqual([]);
  });

  it('rejects missing keys, unused keys, duplicate raw keys, and UI literals', async () => {
    const result = await validateCatalogs('tests/fixtures/i18n/invalid');
    expect(result.errors.join('\n')).toMatch(/missing|unused|duplicate|literal/i);
  });

  it('does not count an unrelated string as a translation key use', () => {
    const used = sourceUsage("const diagnostic = 'home.empty';", new Set(['home.empty']));
    expect(used).toEqual(new Set());
  });

  it('rejects hardcoded title and description in page metadata', () => {
    const violations = findUiLiteralViolations([
      [
        'src/app/static-layout.tsx',
        "export const metadata = { title: 'Hardcoded title', description: 'Hardcoded description' };",
      ],
      [
        'src/app/generated-layout.tsx',
        "export async function generateMetadata() { return { title: 'Hardcoded title', description: 'Hardcoded description' }; }",
      ],
      [
        'src/app/template-layout.tsx',
        'export async function generateMetadata() { return { description: `Hardcoded description for ${locale}` }; }',
      ],
    ]);
    expect(violations).toHaveLength(5);
    expect(violations.join('\n')).toMatch(/page metadata title/);
    expect(violations.join('\n')).toMatch(/page metadata description/);
  });
});
