import { describe, expect, it } from 'vitest';
import {
  answerSelectionDigest,
  buildAssessmentPresentation,
  gradeAssessment,
  validateAnswerSelections,
  type AssessmentDefinition,
} from '../../../src/modules/quiz/application/assessment-engine';

const assessment: AssessmentDefinition = {
  id: 'keys-and-constraints',
  kind: 'lesson_quiz',
  bookId: 'database',
  contentVersionId: 'version-1',
  lessonId: '02-modeling-keys-and-constraints',
  questions: [
    {
      id: 'q-01',
      lessonId: '02-modeling-keys-and-constraints',
      type: 'knowledge',
      prompt: 'Which identifier is stable?',
      correctOptionId: 'q-01-b',
      options: [
        { id: 'q-01-a', text: 'A row position', explanation: 'Positions can change.' },
        { id: 'q-01-b', text: 'A primary key', explanation: 'A key identifies the row.' },
        { id: 'q-01-c', text: 'A display label', explanation: 'Labels can repeat.' },
        { id: 'q-01-d', text: 'A query plan', explanation: 'Plans are not row identity.' },
      ],
    },
    {
      id: 'q-02',
      lessonId: '02-modeling-keys-and-constraints',
      type: 'scenario',
      prompt: 'What protects this relation?',
      correctOptionId: 'q-02-d',
      options: [
        { id: 'q-02-a', text: 'A comment', explanation: 'Comments do not enforce data.' },
        { id: 'q-02-b', text: 'A naming rule', explanation: 'Naming alone is not enforced.' },
        { id: 'q-02-c', text: 'A UI hint', explanation: 'The UI can be bypassed.' },
        { id: 'q-02-d', text: 'A foreign key', explanation: 'The database checks the reference.' },
      ],
    },
  ],
};

describe('server assessment engine', () => {
  it('grades stable option IDs independent of submitted or displayed order', () => {
    const shuffledDefinition = structuredClone(assessment);
    shuffledDefinition.questions[0]!.options.reverse();
    const result = gradeAssessment(shuffledDefinition, [
      { questionId: 'q-02', optionId: 'q-02-d' },
      { questionId: 'q-01', optionId: 'q-01-b' },
    ]);

    expect(result).toMatchObject({ scoreNumerator: 2, scoreDenominator: 2, passed: true });
    expect(result.answers.map(({ questionId, isCorrect }) => ({ questionId, isCorrect }))).toEqual([
      { questionId: 'q-01', isCorrect: true },
      { questionId: 'q-02', isCorrect: true },
    ]);
  });

  it('uses the exact lesson and final passing boundaries with integer arithmetic', () => {
    const lesson = {
      ...assessment,
      questions: Array.from({ length: 100 }, (_, index) => ({
        ...assessment.questions[0]!,
        id: `lesson-${index}`,
        correctOptionId: `lesson-${index}-a`,
        options: assessment.questions[0]!.options.map((option, optionIndex) => ({
          ...option,
          id: `lesson-${index}-${String.fromCharCode(97 + optionIndex)}`,
        })),
      })),
    } satisfies AssessmentDefinition;
    const answersAt = (correct: number) =>
      lesson.questions.map((question, index) => ({
        questionId: question.id,
        optionId: index < correct ? question.correctOptionId : question.options[1]!.id,
      }));

    expect(gradeAssessment(lesson, answersAt(69)).passed).toBe(false);
    expect(gradeAssessment(lesson, answersAt(70)).passed).toBe(true);
    expect(gradeAssessment(lesson, answersAt(71)).passed).toBe(true);

    const final = { ...lesson, kind: 'book_final' as const, questions: lesson.questions.slice(0, 20) };
    const finalAnswersAt = (correct: number) =>
      final.questions.map((question, index) => ({
        questionId: question.id,
        optionId: index < correct ? question.correctOptionId : question.options[1]!.id,
      }));
    expect(gradeAssessment(final, finalAnswersAt(15)).passed).toBe(false);
    expect(gradeAssessment(final, finalAnswersAt(16)).passed).toBe(true);
    expect(gradeAssessment(final, finalAnswersAt(17)).passed).toBe(true);
  });

  it('canonicalizes answer-selection digests regardless of request order', () => {
    const first = [
      { questionId: 'q-01', optionId: 'q-01-a' },
      { questionId: 'q-02', optionId: 'q-02-b' },
    ];

    expect(answerSelectionDigest(first)).toMatch(/^[a-f0-9]{64}$/);
    expect(answerSelectionDigest([...first].reverse())).toBe(answerSelectionDigest(first));
    expect(answerSelectionDigest([{ questionId: 'q-01', optionId: 'q-01-b' }, first[1]!])).not.toBe(
      answerSelectionDigest(first),
    );
  });

  it('rejects missing, duplicate, unknown question, and unknown option selections', () => {
    expect(() => validateAnswerSelections(assessment, [{ questionId: 'q-01', optionId: 'q-01-a' }])).toThrow(
      'answer_set_invalid',
    );
    expect(() =>
      validateAnswerSelections(assessment, [
        { questionId: 'q-01', optionId: 'q-01-a' },
        { questionId: 'q-01', optionId: 'q-01-b' },
      ]),
    ).toThrow('answer_set_invalid');
    expect(() =>
      validateAnswerSelections(assessment, [
        { questionId: 'unknown', optionId: 'q-01-a' },
        { questionId: 'q-02', optionId: 'q-02-a' },
      ]),
    ).toThrow('answer_set_invalid');
    expect(() =>
      validateAnswerSelections(assessment, [
        { questionId: 'q-01', optionId: 'forged-option' },
        { questionId: 'q-02', optionId: 'q-02-a' },
      ]),
    ).toThrow('answer_set_invalid');
  });

  it('builds a reproducible presentation from stored order without answer material', () => {
    const presentation = buildAssessmentPresentation({
      assessment,
      sessionId: 'session-public-id',
      questionOrder: ['q-02', 'q-01'],
      optionOrder: {
        'q-01': ['q-01-c', 'q-01-b', 'q-01-a', 'q-01-d'],
        'q-02': ['q-02-d', 'q-02-c', 'q-02-b', 'q-02-a'],
      },
    });
    const serialized = JSON.stringify(presentation);

    expect(presentation).toMatchObject({
      sessionId: 'session-public-id',
      assessmentId: assessment.id,
      questions: [
        { id: 'q-02', options: [{ id: 'q-02-d' }, { id: 'q-02-c' }, { id: 'q-02-b' }, { id: 'q-02-a' }] },
        { id: 'q-01', options: [{ id: 'q-01-c' }, { id: 'q-01-b' }, { id: 'q-01-a' }, { id: 'q-01-d' }] },
      ],
    });
    expect(serialized).not.toContain('correctOptionId');
    expect(serialized).not.toContain('explanation');
    expect(serialized).not.toContain('scoreNumerator');
    expect(serialized).not.toContain('isCorrect');
  });

  it('rejects incomplete, duplicate, or foreign stored permutations instead of silently repairing them', () => {
    expect(() =>
      buildAssessmentPresentation({
        assessment,
        sessionId: 'session-invalid-order',
        questionOrder: ['q-01'],
        optionOrder: {},
      }),
    ).toThrow('stored_permutation_invalid');
    expect(() =>
      buildAssessmentPresentation({
        assessment,
        sessionId: 'session-invalid-order',
        questionOrder: ['q-01', 'q-01'],
        optionOrder: {},
      }),
    ).toThrow('stored_permutation_invalid');
  });
});
