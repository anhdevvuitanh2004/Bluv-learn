import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import {
  codeCopyAccessibleName,
  codeLanguageFromNode,
  humanReadableCodeLanguage,
} from '../../../src/components/reader/lesson-content';

describe('reader code language labels', () => {
  it('derives readable labels from the MDX code node language class', () => {
    expect(
      codeLanguageFromNode(
        createElement('pre', null, createElement('code', { className: 'language-sql' }, 'SELECT 1')),
      ),
    ).toBe('SQL');
    expect(
      codeLanguageFromNode(
        createElement('pre', null, createElement('code', { className: 'language-typescript' }, 'const n = 1')),
      ),
    ).toBe('TypeScript');
    expect(humanReadableCodeLanguage('language-postgresql')).toBe('PostgreSQL');
  });

  it('leaves the localized generic fallback to the renderer when MDX has no language', () => {
    expect(codeLanguageFromNode(createElement('pre', null, createElement('code', null, 'plain code')))).toBeUndefined();
    expect(humanReadableCodeLanguage(undefined)).toBeUndefined();
  });

  it('gives repeated copy controls distinct names that include their localized sample label', () => {
    const first = codeCopyAccessibleName('Sao chép mã', 'Mẫu mã (SQL)', 1);
    const second = codeCopyAccessibleName('Sao chép mã', 'Mẫu mã (SQL)', 2);

    expect(first).toBe('Sao chép mã: Mẫu mã (SQL), 1');
    expect(second).toBe('Sao chép mã: Mẫu mã (SQL), 2');
    expect(first).not.toBe(second);
  });
});
