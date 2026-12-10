import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateCatalogs, findUiLiteralViolations } from './i18n-validation.mjs';

const catalogs = await validateCatalogs('tests/fixtures/i18n/invalid');
assert(catalogs.errors.some((error) => error.includes('duplicate JSON key')));
assert(catalogs.errors.some((error) => error.includes('missing locale key')));
assert(catalogs.errors.some((error) => error.includes('unused locale key')));
assert(catalogs.errors.some((error) => error.includes('visible JSX text')));
assert(catalogs.errors.some((error) => error.includes('hardcoded UI attribute aria-label')));
assert(catalogs.errors.some((error) => error.includes('hardcoded page metadata title')));
assert(catalogs.errors.some((error) => error.includes('hardcoded page metadata description')));

const missingCatalogKey = findUiLiteralViolations([
  ['tests/fixtures/i18n/missing-key.tsx', 'export const View = () => <p>Visible without a catalog key</p>;'],
]);
assert(missingCatalogKey.length > 0, 'A literal missing from the catalog must be rejected.');

const expressionSource = await readFile('tests/fixtures/i18n/invalid/invalid-ui-expression.tsx', 'utf8');
const expressionLiteral = findUiLiteralViolations([
  ['tests/fixtures/i18n/invalid/invalid-ui-expression.tsx', expressionSource],
]);
assert.match(expressionLiteral.join('\n'), /hardcoded UI attribute aria-label/);

process.stdout.write('i18n negative fixtures passed: duplicate, missing, unused keys and UI literals rejected.\n');
