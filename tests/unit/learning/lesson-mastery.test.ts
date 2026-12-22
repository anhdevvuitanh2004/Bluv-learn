import { describe, expect, it, vi } from 'vitest';
import {
  createLessonMasteryRecorder,
  type LessonMasteryRepository,
} from '../../../src/modules/learning/application/lesson-mastery';

const timestamp = new Date('2026-12-15T05:30:00.000Z');

function createHarness() {
  const rows = new Map<string, { attemptId: string; scoreNumerator: number; masteredAt: Date }>();
  const recordFirstQualifying: LessonMasteryRepository['recordFirstQualifying'] = async (input) => {
    const key = `${input.userId}:${input.lessonId}:${input.contentVersionId}`;
    if (rows.has(key)) return false;
    rows.set(key, {
      attemptId: input.attemptId,
      scoreNumerator: input.scoreNumerator,
      masteredAt: input.masteredAt,
    });
    return true;
  };
  const repository: LessonMasteryRepository = {
    recordFirstQualifying: vi.fn(recordFirstQualifying),
  };
  return { recorder: createLessonMasteryRecorder(repository), repository, rows };
}

describe('version-scoped lesson mastery', () => {
  it.each([
    [69, 100, false],
    [70, 100, true],
    [71, 100, true],
    [7, 10, true],
  ])('records exactly qualifying lesson quiz scores (%i/%i)', async (numerator, denominator, expected) => {
    const { recorder, repository } = createHarness();
    await expect(
      recorder.record({
        userId: 'learner-a',
        attemptId: 'attempt-a',
        contentVersionId: 'version-a',
        lessonId: '02-modeling-keys-and-constraints',
        assessment: {
          id: 'keys-quiz',
          kind: 'lesson_quiz',
          lessonId: '02-modeling-keys-and-constraints',
        },
        scoreNumerator: numerator,
        scoreDenominator: denominator,
        masteredAt: timestamp,
      }),
    ).resolves.toBe(expected);
    expect(repository.recordFirstQualifying).toHaveBeenCalledTimes(expected ? 1 : 0);
  });

  it('keeps the first qualifying attempt after later passes and does not use explicit completion', async () => {
    const { recorder, rows, repository } = createHarness();
    const base = {
      userId: 'learner-a',
      contentVersionId: 'version-a',
      lessonId: '02-modeling-keys-and-constraints',
      assessment: {
        id: 'keys-quiz',
        kind: 'lesson_quiz' as const,
        lessonId: '02-modeling-keys-and-constraints',
      },
      scoreDenominator: 10,
      masteredAt: timestamp,
    };

    await expect(recorder.record({ ...base, attemptId: 'first-pass', scoreNumerator: 7 })).resolves.toBe(true);
    await expect(
      recorder.record({
        ...base,
        attemptId: 'later-better-pass',
        scoreNumerator: 10,
        masteredAt: new Date(timestamp.getTime() + 60_000),
      }),
    ).resolves.toBe(false);
    expect(rows.get('learner-a:02-modeling-keys-and-constraints:version-a')).toEqual({
      attemptId: 'first-pass',
      scoreNumerator: 7,
      masteredAt: timestamp,
    });
    expect(repository.recordFirstQualifying).toHaveBeenCalledTimes(2);
  });

  it('ignores a final test, a different lesson association, and nonqualifying scores', async () => {
    const { recorder, repository } = createHarness();
    const base = {
      userId: 'learner-a',
      attemptId: 'attempt-a',
      contentVersionId: 'version-a',
      lessonId: '02-modeling-keys-and-constraints',
      scoreNumerator: 10,
      scoreDenominator: 10,
      masteredAt: timestamp,
    };

    await expect(
      recorder.record({
        ...base,
        assessment: { id: 'final', kind: 'book_final', lessonId: undefined },
      }),
    ).resolves.toBe(false);
    await expect(
      recorder.record({
        ...base,
        assessment: { id: 'other-lesson', kind: 'lesson_quiz', lessonId: '03-safe-queries' },
      }),
    ).resolves.toBe(false);
    await expect(
      recorder.record({
        ...base,
        assessment: { id: 'keys-quiz', kind: 'lesson_quiz', lessonId: base.lessonId },
        scoreNumerator: 6,
      }),
    ).resolves.toBe(false);
    expect(repository.recordFirstQualifying).not.toHaveBeenCalled();
  });
});
