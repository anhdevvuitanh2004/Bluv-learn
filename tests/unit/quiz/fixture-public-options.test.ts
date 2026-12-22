import { describe, expect, it } from 'vitest';
import { s3FinalTestQuestions, s3QuizQuestions } from '../../../scripts/s3-quiz-fixture-data.mjs';

const answerSignals = /correct|incorrect|wrong|right|đúng|sai|đáp án|phương án nhiễu/i;

function correctPositions(
  questions: Array<{
    correctOptionId: string;
    translations: Record<'en' | 'vi', { options: Array<{ id: string }> }>;
  }>,
) {
  return questions.map((question) =>
    question.translations.en.options.findIndex((option) => option.id === question.correctOptionId),
  );
}

function hasShortRepeatingPeriod(positions: number[]) {
  return [1, 2, 3].some((period) =>
    positions.every((position, index) => index < period || position === positions[index % period]),
  );
}

describe('S3 fixture public option copy', () => {
  it('keeps correctness out of every locale’s public option IDs and labels', () => {
    for (const question of [...s3QuizQuestions, ...s3FinalTestQuestions]) {
      for (const locale of ['en', 'vi'] as const) {
        const options = question.translations[locale].options;
        expect(options).toHaveLength(4);
        expect(new Set(options.map((option) => option.id)).size).toBe(4);
        for (const option of options) {
          expect(`${option.id} ${option.text}`).not.toMatch(answerSignals);
        }
      }
    }
  });

  it('uses opaque option IDs that stay stable across locales', () => {
    for (const question of [...s3QuizQuestions, ...s3FinalTestQuestions]) {
      const englishIds = question.translations.en.options.map((option) => option.id);
      const vietnameseIds = question.translations.vi.options.map((option) => option.id);
      expect(englishIds).toEqual(vietnameseIds);
      expect(new Set(englishIds).size).toBe(4);
      expect(englishIds.every((id) => /^opt_[a-f0-9]{16}$/.test(id))).toBe(true);
    }
  });

  it('places each correct-answer canary only on the mapped correct option in both locales', () => {
    for (const [questions, prefix] of [
      [s3QuizQuestions, 'S3_LESSON_QUIZ_CORRECT_SENTINEL'],
      [s3FinalTestQuestions, 'S3_FINAL_TEST_CORRECT_SENTINEL'],
    ] as const) {
      for (const question of questions) {
        const sentinel = `${prefix}_Q${String(question.number).padStart(2, '0')}`;
        for (const locale of ['en', 'vi'] as const) {
          const options = question.translations[locale].options;
          const correctOptions = options.filter((option) => option.id === question.correctOptionId);
          expect(correctOptions).toHaveLength(1);
          expect(correctOptions[0].explanation).toContain(sentinel);
          for (const option of options.filter((candidate) => candidate.id !== question.correctOptionId)) {
            expect(option.explanation).not.toContain(sentinel);
          }
        }
      }
    }
  });

  it('does not use a uniform, short-cycle, or imbalanced correct position pattern', () => {
    for (const questions of [s3QuizQuestions, s3FinalTestQuestions]) {
      const positions = correctPositions(questions);
      expect(new Set(positions).size).toBe(4);
      expect(hasShortRepeatingPeriod(positions)).toBe(false);
      const counts = [0, 1, 2, 3].map((position) => positions.filter((value) => value === position).length);
      expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
      for (const question of questions) {
        const englishPosition = question.translations.en.options.findIndex(
          (option) => option.id === question.correctOptionId,
        );
        const vietnamesePosition = question.translations.vi.options.findIndex(
          (option) => option.id === question.correctOptionId,
        );
        expect(englishPosition).toBeGreaterThanOrEqual(0);
        expect(vietnamesePosition).toBe(englishPosition);
      }
    }
  });
});
