import { createHash } from 'node:crypto';

export type AssessmentKind = 'lesson_quiz' | 'book_final';

export type AssessmentOption = {
  id: string;
  text: string;
  explanation: string;
};

export type AssessmentQuestion = {
  id: string;
  lessonId: string;
  type: 'knowledge' | 'scenario';
  prompt: string;
  correctOptionId: string;
  options: AssessmentOption[];
};

export type AssessmentDefinition = {
  id: string;
  kind: AssessmentKind;
  bookId: string;
  contentVersionId: string;
  lessonId?: string;
  questions: AssessmentQuestion[];
};

export type AnswerSelection = { questionId: string; optionId: string };

export type AssessmentPresentation = {
  sessionId: string;
  assessmentId: string;
  kind: AssessmentKind;
  questions: Array<{
    id: string;
    lessonId: string;
    type: 'knowledge' | 'scenario';
    prompt: string;
    options: Array<{ id: string; text: string }>;
  }>;
};

export type GradedAssessment = {
  scoreNumerator: number;
  scoreDenominator: number;
  passed: boolean;
  answers: Array<{
    questionId: string;
    selectedOptionId: string;
    correctOptionId: string;
    isCorrect: boolean;
    options: Array<{ id: string; text: string; isCorrect: boolean; explanation: string }>;
  }>;
};

export class AssessmentEngineError extends Error {
  constructor(readonly code: 'answer_set_invalid' | 'stored_permutation_invalid' | 'assessment_invalid') {
    super(code);
    this.name = 'AssessmentEngineError';
  }
}

export function validateAnswerSelections(
  assessment: AssessmentDefinition,
  selections: readonly AnswerSelection[],
): AnswerSelection[] {
  if (!Array.isArray(selections) || selections.length !== assessment.questions.length) {
    throw new AssessmentEngineError('answer_set_invalid');
  }

  const questions = new Map(assessment.questions.map((question) => [question.id, question]));
  const seen = new Set<string>();
  for (const selection of selections) {
    if (
      !selection ||
      typeof selection.questionId !== 'string' ||
      typeof selection.optionId !== 'string' ||
      seen.has(selection.questionId)
    ) {
      throw new AssessmentEngineError('answer_set_invalid');
    }
    const question = questions.get(selection.questionId);
    if (!question || !question.options.some((option) => option.id === selection.optionId)) {
      throw new AssessmentEngineError('answer_set_invalid');
    }
    seen.add(selection.questionId);
  }
  if (seen.size !== questions.size) throw new AssessmentEngineError('answer_set_invalid');
  return selections.map(({ questionId, optionId }) => ({ questionId, optionId }));
}

export function answerSelectionDigest(selections: readonly AnswerSelection[]): string {
  const canonical = [...selections]
    .map(({ questionId, optionId }) => ({ questionId, optionId }))
    .sort(
      (left, right) =>
        compareStrings(left.questionId, right.questionId) || compareStrings(left.optionId, right.optionId),
    );
  return createHash('sha256').update(JSON.stringify(canonical), 'utf8').digest('hex');
}

export function gradeAssessment(
  assessment: AssessmentDefinition,
  rawSelections: readonly AnswerSelection[],
): GradedAssessment {
  assertAssessmentDefinition(assessment);
  const selections = validateAnswerSelections(assessment, rawSelections);
  const selectionByQuestion = new Map(selections.map((selection) => [selection.questionId, selection.optionId]));
  const answers = assessment.questions.map((question) => {
    const selectedOptionId = selectionByQuestion.get(question.id)!;
    const correct = selectedOptionId === question.correctOptionId;
    return {
      questionId: question.id,
      selectedOptionId,
      correctOptionId: question.correctOptionId,
      isCorrect: correct,
      options: question.options.map((option) => ({
        id: option.id,
        text: option.text,
        isCorrect: option.id === question.correctOptionId,
        explanation: option.explanation,
      })),
    };
  });
  const scoreNumerator = answers.filter(({ isCorrect }) => isCorrect).length;
  const scoreDenominator = answers.length;
  const passed =
    assessment.kind === 'book_final'
      ? scoreDenominator === 20 && scoreNumerator >= 16
      : scoreNumerator * 100 >= scoreDenominator * 70;

  return { scoreNumerator, scoreDenominator, passed, answers };
}

export function buildAssessmentPresentation(input: {
  assessment: AssessmentDefinition;
  sessionId: string;
  questionOrder: readonly string[];
  optionOrder: Readonly<Record<string, readonly string[]>>;
}): AssessmentPresentation {
  assertAssessmentDefinition(input.assessment);
  const questionsById = new Map(input.assessment.questions.map((question) => [question.id, question]));
  if (
    !isExactPermutation(
      input.assessment.questions.map(({ id }) => id),
      input.questionOrder,
    )
  ) {
    throw new AssessmentEngineError('stored_permutation_invalid');
  }

  const questions = input.questionOrder.map((questionId) => {
    const question = questionsById.get(questionId)!;
    const optionIds = input.optionOrder[questionId];
    if (
      !optionIds ||
      !isExactPermutation(
        question.options.map(({ id }) => id),
        optionIds,
      )
    ) {
      throw new AssessmentEngineError('stored_permutation_invalid');
    }
    const optionsById = new Map(question.options.map((option) => [option.id, option]));
    return {
      id: question.id,
      lessonId: question.lessonId,
      type: question.type,
      prompt: question.prompt,
      options: optionIds.map((id) => {
        const option = optionsById.get(id)!;
        return { id: option.id, text: option.text };
      }),
    };
  });

  return {
    sessionId: input.sessionId,
    assessmentId: input.assessment.id,
    kind: input.assessment.kind,
    questions,
  };
}

function assertAssessmentDefinition(assessment: AssessmentDefinition): void {
  if (
    !assessment.id ||
    !assessment.bookId ||
    !assessment.contentVersionId ||
    assessment.questions.length === 0 ||
    (assessment.kind === 'lesson_quiz' && !assessment.lessonId) ||
    (assessment.kind === 'book_final' && assessment.questions.length !== 20)
  ) {
    throw new AssessmentEngineError('assessment_invalid');
  }
  const questionIds = new Set<string>();
  for (const question of assessment.questions) {
    if (!question.id || questionIds.has(question.id) || question.options.length !== 4) {
      throw new AssessmentEngineError('assessment_invalid');
    }
    questionIds.add(question.id);
    const optionIds = new Set(question.options.map(({ id }) => id));
    if (
      optionIds.size !== question.options.length ||
      !optionIds.has(question.correctOptionId) ||
      question.options.some((option) => !option.id || !option.text || !option.explanation)
    ) {
      throw new AssessmentEngineError('assessment_invalid');
    }
  }
}

function isExactPermutation(expected: readonly string[], actual: readonly string[]): boolean {
  if (actual.length !== expected.length) return false;
  const actualSet = new Set(actual);
  return actualSet.size === actual.length && expected.every((value) => actualSet.has(value));
}

function compareStrings(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}
