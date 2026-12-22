export type LessonQuizMasteryInput = {
  userId: string;
  attemptId: string;
  contentVersionId: string;
  lessonId: string;
  assessment: { id: string; kind: 'lesson_quiz' | 'book_final'; lessonId?: string };
  scoreNumerator: number;
  scoreDenominator: number;
  masteredAt: Date;
};

export type LessonMasteryRepository = {
  recordFirstQualifying(input: LessonQuizMasteryInput): Promise<boolean>;
};

export function createLessonMasteryRecorder(repository: LessonMasteryRepository) {
  return {
    async record(input: LessonQuizMasteryInput): Promise<boolean> {
      if (
        !input.userId ||
        !input.attemptId ||
        !input.contentVersionId ||
        !input.lessonId ||
        input.assessment.kind !== 'lesson_quiz' ||
        input.assessment.lessonId !== input.lessonId
      ) {
        return false;
      }
      if (
        !Number.isSafeInteger(input.scoreNumerator) ||
        !Number.isSafeInteger(input.scoreDenominator) ||
        input.scoreNumerator < 0 ||
        input.scoreDenominator < 1 ||
        input.scoreNumerator > input.scoreDenominator
      ) {
        throw new TypeError('lesson_mastery_score_invalid');
      }
      if (input.scoreNumerator * 100 < input.scoreDenominator * 70) return false;
      return repository.recordFirstQualifying(input);
    },
  };
}
