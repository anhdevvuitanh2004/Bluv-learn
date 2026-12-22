import { describe, expect, it } from 'vitest';
import { s3FinalTestQuestions, s3QuizFixture } from '../../../scripts/s3-quiz-fixture-data.mjs';
import {
  s2AuthApplicationAllowlist,
  s2AuthGeneratedDependencyAllowlist,
  s3QuizApplicationAllowlist,
  s3QuizGeneratedDependencyAllowlist,
  s3QuizMigrationAllowlist,
  s3QuizSourceAllowlist,
} from '../../../scripts/s1-preview-inventory.mjs';

describe('S3 quiz fixture inventory', () => {
  it('extends the exact S2 fixture with only approved quiz routes, sources, and additive migrations', () => {
    expect(s3QuizApplicationAllowlist).toEqual(
      expect.arrayContaining(
        s2AuthApplicationAllowlist.filter((path) => !s2AuthGeneratedDependencyAllowlist.includes(path)),
      ),
    );
    expect(s3QuizApplicationAllowlist).toEqual(expect.arrayContaining(s3QuizSourceAllowlist));
    expect(s3QuizApplicationAllowlist).toEqual(expect.arrayContaining(s3QuizMigrationAllowlist));
    expect(new Set(s3QuizApplicationAllowlist).size).toBe(s3QuizApplicationAllowlist.length);
    expect(s3QuizApplicationAllowlist.some((path) => path.startsWith('content/books/database/'))).toBe(false);
    expect(s3QuizApplicationAllowlist.some((path) => path === '.env' || path.startsWith('.env.'))).toBe(false);
    expect(s3QuizApplicationAllowlist).toContain('src/modules/content/application/content-revision-hash.ts');
    expect(s3QuizGeneratedDependencyAllowlist).toContain(
      'src/modules/learning/infrastructure/certificate-progress-reader.ts',
    );
    expect(s3QuizSourceAllowlist).toContain('src/app/[locale]/books/[slug]/final-test/page.tsx');
    expect(s3QuizSourceAllowlist).toContain('src/modules/quiz/infrastructure/certificate-attempt-reader.ts');
    expect(s3QuizApplicationAllowlist).toEqual(expect.arrayContaining(s3QuizGeneratedDependencyAllowlist));
  });

  it('seeds a synthetic bilingual 20-question final fixture through the shared assessment identity', () => {
    expect(s3QuizFixture.finalAssessmentId).toBe('s3-fixture-book-final-v1');
    expect(s3FinalTestQuestions).toHaveLength(20);
    expect(new Set(s3FinalTestQuestions.map(({ id }) => id)).size).toBe(20);
    expect(s3FinalTestQuestions.filter(({ type }) => type === 'scenario')).toHaveLength(8);
    expect(s3FinalTestQuestions.filter(({ type }) => type === 'knowledge')).toHaveLength(12);
    for (const question of s3FinalTestQuestions) {
      expect(question.translations.en.options).toHaveLength(4);
      expect(question.translations.vi.options).toHaveLength(4);
      expect(question.translations.en.prompt).not.toBe(question.translations.vi.prompt);
      expect(question.translations.en.options.filter(({ id }) => id === question.correctOptionId)).toHaveLength(1);
      expect(question.translations.vi.options.filter(({ id }) => id === question.correctOptionId)).toHaveLength(1);
    }
  });
});
