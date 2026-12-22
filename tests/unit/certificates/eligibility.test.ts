import { describe, expect, it } from 'vitest';
import { evaluateCertificateEligibility } from '../../../src/modules/certificates/domain/eligibility';

const bookId = 'testing';
const contentVersionId = 'version-2';
const lessonIds = ['01-foundations', '02-unit-tests', '03-integration'];
const completed = lessonIds.map((lessonId) => ({ lessonId, contentVersionId }));

function attempt(
  input: Partial<Parameters<typeof evaluateCertificateEligibility>[0]['finalTestAttempts'][number]> = {},
) {
  return {
    attemptId: 'attempt-1',
    bookId,
    contentVersionId,
    kind: 'book_final' as const,
    scoreNumerator: 16,
    scoreDenominator: 20,
    submittedAt: new Date('2026-12-17T04:00:00.000Z'),
    ...input,
  };
}

function evaluate(input: Partial<Parameters<typeof evaluateCertificateEligibility>[0]> = {}) {
  return evaluateCertificateEligibility({
    bookId,
    contentVersionId,
    lessonIds,
    completions: completed,
    finalTestAttempts: [attempt()],
    ...input,
  });
}

describe('certificate eligibility', () => {
  it('requires at least one lesson and explicitly completed lessons on the selected version', () => {
    expect(evaluate({ lessonIds: [], completions: [] })).toMatchObject({
      eligible: false,
      reason: 'no_lessons',
      requiredLessonCount: 0,
      completedLessonCount: 0,
    });

    expect(evaluate({ completions: completed.slice(0, 2) })).toMatchObject({
      eligible: false,
      reason: 'lessons_incomplete',
      requiredLessonCount: 3,
      completedLessonCount: 2,
    });
  });

  it('does not count legacy or other-version completions toward current eligibility', () => {
    const progress = [
      { lessonId: lessonIds[0]!, contentVersionId: null },
      { lessonId: lessonIds[1]!, contentVersionId: 'version-1' },
      { lessonId: lessonIds[2]!, contentVersionId },
    ];

    expect(evaluate({ completions: progress })).toMatchObject({
      eligible: false,
      reason: 'lessons_incomplete',
      completedLessonCount: 1,
    });
  });

  it('requires a final-test attempt for the same book and immutable version', () => {
    expect(evaluate({ finalTestAttempts: [attempt({ bookId: 'other-book' })] })).toMatchObject({
      eligible: false,
      reason: 'final_test_not_passed',
      qualifyingAttempt: null,
    });
    expect(evaluate({ finalTestAttempts: [attempt({ contentVersionId: 'version-1' })] })).toMatchObject({
      eligible: false,
      reason: 'final_test_not_passed',
      qualifyingAttempt: null,
    });
    expect(evaluate({ finalTestAttempts: [attempt({ kind: 'lesson_quiz' })] })).toMatchObject({
      eligible: false,
      reason: 'final_test_not_passed',
    });
  });

  it('requires exactly twenty questions and a score of at least 16', () => {
    for (const candidate of [
      attempt({ scoreNumerator: 15 }),
      attempt({ scoreNumerator: 16, scoreDenominator: 19 }),
      attempt({ scoreNumerator: 21 }),
      attempt({ scoreNumerator: -1 }),
    ]) {
      expect(evaluate({ finalTestAttempts: [candidate] })).toMatchObject({
        eligible: false,
        reason: 'final_test_not_passed',
        qualifyingAttempt: null,
      });
    }

    for (const scoreNumerator of [16, 17]) {
      expect(evaluate({ finalTestAttempts: [attempt({ scoreNumerator })] })).toMatchObject({
        eligible: true,
        reason: 'eligible',
        completedLessonCount: 3,
        requiredLessonCount: 3,
        qualifyingAttempt: expect.objectContaining({ scoreNumerator, scoreDenominator: 20 }),
      });
    }
  });

  it('selects the earliest qualifying attempt deterministically, ignoring earlier failing attempts', () => {
    const earlierFailure = attempt({ attemptId: 'attempt-a', scoreNumerator: 15 });
    const firstPass = attempt({
      attemptId: 'attempt-b',
      submittedAt: new Date('2026-12-17T04:01:00.000Z'),
    });
    const laterPass = attempt({
      attemptId: 'attempt-c',
      scoreNumerator: 20,
      submittedAt: new Date('2026-12-17T04:02:00.000Z'),
    });

    expect(evaluate({ finalTestAttempts: [laterPass, earlierFailure, firstPass] })).toMatchObject({
      eligible: true,
      qualifyingAttempt: firstPass,
    });
  });

  it('counts duplicate completion rows once and ignores unrelated lesson rows', () => {
    const withNoise = [
      ...completed,
      completed[0]!,
      { lessonId: '99-unrelated', contentVersionId },
      { lessonId: lessonIds[0]!, contentVersionId: 'version-1' },
    ];

    expect(evaluate({ completions: withNoise })).toMatchObject({
      eligible: true,
      completedLessonCount: 3,
      requiredLessonCount: 3,
    });
  });
});
