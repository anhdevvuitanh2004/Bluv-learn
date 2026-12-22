export type CertificateCompletionFact = {
  lessonId: string;
  contentVersionId: string | null;
};

export type CertificateFinalTestAttempt = {
  attemptId: string;
  bookId: string;
  contentVersionId: string;
  kind: 'lesson_quiz' | 'book_final';
  scoreNumerator: number;
  scoreDenominator: number;
  submittedAt: Date;
};

export type CertificateEligibilityInput = {
  bookId: string;
  contentVersionId: string;
  lessonIds: readonly string[];
  completions: readonly CertificateCompletionFact[];
  finalTestAttempts: readonly CertificateFinalTestAttempt[];
};

export type CertificateEligibilityReason = 'eligible' | 'no_lessons' | 'lessons_incomplete' | 'final_test_not_passed';

export type CertificateEligibilityResult = {
  eligible: boolean;
  reason: CertificateEligibilityReason;
  requiredLessonCount: number;
  completedLessonCount: number;
  qualifyingAttempt: CertificateFinalTestAttempt | null;
};

export function evaluateCertificateEligibility(input: CertificateEligibilityInput): CertificateEligibilityResult {
  const expectedLessonIds = new Set(
    input.lessonIds.filter((lessonId) => typeof lessonId === 'string' && lessonId.length > 0),
  );
  const requiredLessonCount = expectedLessonIds.size;
  if (requiredLessonCount === 0) {
    return {
      eligible: false,
      reason: 'no_lessons',
      requiredLessonCount: 0,
      completedLessonCount: 0,
      qualifyingAttempt: null,
    };
  }

  const completedLessonIds = new Set(
    input.completions
      .filter(
        (completion) =>
          completion.contentVersionId === input.contentVersionId && expectedLessonIds.has(completion.lessonId),
      )
      .map(({ lessonId }) => lessonId),
  );
  const completedLessonCount = completedLessonIds.size;
  if (completedLessonCount !== requiredLessonCount) {
    return {
      eligible: false,
      reason: 'lessons_incomplete',
      requiredLessonCount,
      completedLessonCount,
      qualifyingAttempt: null,
    };
  }

  const qualifyingAttempt = input.finalTestAttempts
    .filter(
      (attempt) =>
        attempt.kind === 'book_final' &&
        attempt.bookId === input.bookId &&
        attempt.contentVersionId === input.contentVersionId &&
        Number.isInteger(attempt.scoreNumerator) &&
        attempt.scoreNumerator >= 16 &&
        attempt.scoreNumerator <= 20 &&
        attempt.scoreDenominator === 20 &&
        Number.isFinite(attempt.submittedAt.getTime()),
    )
    .sort(
      (left, right) =>
        left.submittedAt.getTime() - right.submittedAt.getTime() || compareStrings(left.attemptId, right.attemptId),
    )[0];

  if (!qualifyingAttempt) {
    return {
      eligible: false,
      reason: 'final_test_not_passed',
      requiredLessonCount,
      completedLessonCount,
      qualifyingAttempt: null,
    };
  }

  return {
    eligible: true,
    reason: 'eligible',
    requiredLessonCount,
    completedLessonCount,
    qualifyingAttempt,
  };
}

function compareStrings(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}
