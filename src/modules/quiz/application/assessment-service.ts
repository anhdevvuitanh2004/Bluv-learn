import {
  answerSelectionDigest,
  buildAssessmentPresentation,
  gradeAssessment,
  validateAnswerSelections,
  type AnswerSelection,
  type AssessmentDefinition,
  type AssessmentKind,
  type AssessmentPresentation,
  type GradedAssessment,
} from './assessment-engine';

export const ASSESSMENT_SESSION_INACTIVITY_MILLISECONDS = 30 * 24 * 60 * 60 * 1_000;

export type AssessmentLocale = 'en' | 'vi';

export type AssessmentSession = {
  id: string;
  userId: string;
  assessmentId: string;
  kind: AssessmentKind;
  bookId: string;
  lessonId?: string;
  contentVersionId: string;
  questionOrder: string[];
  optionOrder: Record<string, string[]>;
  state: 'ready' | 'consumed' | 'expired';
  expiresAt: Date;
  lastActivityAt: Date;
};

export type AssessmentSubmissionRecord = {
  attemptId: string;
  userId: string;
  idempotencyKey: string;
  sessionId: string;
  assessmentId: string;
  kind: AssessmentKind;
  bookId: string;
  lessonId?: string;
  contentVersionId: string;
  answerDigest: string;
  submittedAt: Date;
  scoreNumerator: number;
  scoreDenominator: number;
  passed: boolean;
  masteryRecorded: boolean;
  answers: Array<{
    questionId: string;
    selectedOptionId: string;
    correctOptionId: string;
    isCorrect: boolean;
  }>;
};

export type AssessmentSessionRepository = {
  startOrResumeSession(input: {
    userId: string;
    assessmentId: string;
    kind: AssessmentKind;
    bookId: string;
    lessonId?: string;
    contentVersionId: string;
    sessionId: string;
    questionOrder: string[];
    optionOrder: Record<string, string[]>;
    now: Date;
    expiresAt: Date;
  }): Promise<{ session: AssessmentSession; resumed: boolean }>;
  findSessionForUser(userId: string, sessionId: string): Promise<AssessmentSession | null>;
  listAttemptHistory(userId: string, assessmentId: string, limit: number): Promise<AssessmentSubmissionRecord[]>;
  submitAtomically(input: {
    userId: string;
    session: AssessmentSession;
    idempotencyKey: string;
    answerDigest: string;
    selections: AnswerSelection[];
    now: Date;
    grade: () => GradedAssessment;
  }): Promise<
    | { outcome: 'accepted' | 'replayed'; record: AssessmentSubmissionRecord }
    | { outcome: 'rate_limited'; remainingAttempts: number; retryAfterSeconds: number }
  >;
};

export type AssessmentContentReader = {
  getCurrentAssessment(assessmentId: string, locale: AssessmentLocale): Promise<AssessmentDefinition | null>;
  getAssessmentVersion(
    identity: { assessmentId: string; kind: AssessmentKind; contentVersionId: string },
    locale: AssessmentLocale,
  ): Promise<AssessmentDefinition | null>;
};

export type AssessmentSubmissionResponse =
  | { outcome: 'rate_limited'; remainingAttempts: number; retryAfterSeconds: number }
  | {
      outcome: 'accepted' | 'replayed';
      attemptId: string;
      assessmentId: string;
      kind: AssessmentKind;
      scoreNumerator: number;
      scoreDenominator: number;
      passed: boolean;
      masteryRecorded: boolean;
      submittedAt: Date;
      answers: Array<{
        questionId: string;
        selectedOptionId: string;
        correctOptionId: string;
        isCorrect: boolean;
        options: Array<{ id: string; text: string; isCorrect: boolean; explanation: string }>;
      }>;
    };

export class AssessmentServiceError extends Error {
  constructor(
    readonly code:
      | 'session_required'
      | 'assessment_unavailable'
      | 'session_unavailable'
      | 'idempotency_key_invalid'
      | 'submission_conflict'
      | 'assessment_random_source_invalid'
      | 'answer_set_invalid'
      | 'submission_result_unavailable',
  ) {
    super(code);
    this.name = 'AssessmentServiceError';
  }
}

export function createAssessmentService(dependencies: {
  content: AssessmentContentReader;
  repository: AssessmentSessionRepository;
  clock: { now(): Date };
  createId(): string;
  randomInt(upperExclusive: number): number;
}) {
  const { content, repository, clock, createId, randomInt } = dependencies;

  return {
    async startSession(input: {
      userId: string;
      assessmentId: string;
      locale: AssessmentLocale;
    }): Promise<{ presentation: AssessmentPresentation; resumed: boolean }> {
      if (!input.userId) throw new AssessmentServiceError('session_required');
      const assessment = await content.getCurrentAssessment(input.assessmentId, input.locale);
      if (!assessment || assessment.id !== input.assessmentId) {
        throw new AssessmentServiceError('assessment_unavailable');
      }

      const now = clock.now();
      const optionOrder: Record<string, string[]> = {};
      for (const question of assessment.questions) {
        optionOrder[question.id] = shuffle(
          question.options.map(({ id }) => id),
          randomInt,
        );
      }
      const { session, resumed } = await repository.startOrResumeSession({
        userId: input.userId,
        assessmentId: assessment.id,
        kind: assessment.kind,
        bookId: assessment.bookId,
        lessonId: assessment.lessonId,
        contentVersionId: assessment.contentVersionId,
        sessionId: createId(),
        questionOrder: shuffle(
          assessment.questions.map(({ id }) => id),
          randomInt,
        ),
        optionOrder,
        now,
        expiresAt: new Date(now.getTime() + ASSESSMENT_SESSION_INACTIVITY_MILLISECONDS),
      });
      assertSessionAssessmentIdentity(session, input.userId, assessment);
      return {
        presentation: buildAssessmentPresentation({
          assessment,
          sessionId: session.id,
          questionOrder: session.questionOrder,
          optionOrder: session.optionOrder,
        }),
        resumed,
      };
    },

    async submit(input: {
      userId: string;
      sessionId: string;
      locale: AssessmentLocale;
      idempotencyKey: string;
      answers: readonly AnswerSelection[];
    }): Promise<AssessmentSubmissionResponse> {
      if (!input.userId) throw new AssessmentServiceError('session_required');
      if (!UUID_PATTERN.test(input.idempotencyKey)) throw new AssessmentServiceError('idempotency_key_invalid');
      const session = await repository.findSessionForUser(input.userId, input.sessionId);
      if (!session || session.userId !== input.userId) throw new AssessmentServiceError('session_unavailable');

      const now = clock.now();
      if (session.state === 'expired' || (session.state === 'ready' && session.expiresAt.getTime() <= now.getTime())) {
        throw new AssessmentServiceError('session_unavailable');
      }
      const assessment = await content.getAssessmentVersion(
        {
          assessmentId: session.assessmentId,
          kind: session.kind,
          contentVersionId: session.contentVersionId,
        },
        input.locale,
      );
      if (!assessment) throw new AssessmentServiceError('session_unavailable');
      assertSessionAssessmentIdentity(session, input.userId, assessment);

      let selections: AnswerSelection[];
      try {
        selections = validateAnswerSelections(assessment, input.answers);
      } catch {
        throw new AssessmentServiceError('answer_set_invalid');
      }
      const answerDigest = answerSelectionDigest(selections);
      const submission = await repository.submitAtomically({
        userId: input.userId,
        session,
        idempotencyKey: input.idempotencyKey,
        answerDigest,
        selections,
        now,
        grade: () => gradeAssessment(assessment, selections),
      });
      if (submission.outcome === 'rate_limited') return submission;

      const record = submission.record;
      if (
        record.userId !== input.userId ||
        record.idempotencyKey !== input.idempotencyKey ||
        record.sessionId !== session.id ||
        record.assessmentId !== session.assessmentId ||
        record.kind !== session.kind ||
        record.bookId !== session.bookId ||
        record.contentVersionId !== session.contentVersionId ||
        record.answerDigest !== answerDigest
      ) {
        throw new AssessmentServiceError('submission_conflict');
      }

      return formatSubmissionResponse(submission.outcome, record, assessment);
    },

    async getHistory(input: { userId: string; assessmentId: string; locale: AssessmentLocale }) {
      if (!input.userId) throw new AssessmentServiceError('session_required');
      const records = await repository.listAttemptHistory(input.userId, input.assessmentId, 50);
      return Promise.all(
        records.map(async (record) => {
          if (record.userId !== input.userId || record.assessmentId !== input.assessmentId) {
            throw new AssessmentServiceError('submission_result_unavailable');
          }
          const assessment = await content.getAssessmentVersion(
            {
              assessmentId: record.assessmentId,
              kind: record.kind,
              contentVersionId: record.contentVersionId,
            },
            input.locale,
          );
          if (!assessment) throw new AssessmentServiceError('submission_result_unavailable');
          return formatSubmissionResponse('accepted', record, assessment);
        }),
      );
    },
  };
}

function formatSubmissionResponse(
  outcome: 'accepted' | 'replayed',
  record: AssessmentSubmissionRecord,
  assessment: AssessmentDefinition,
): Extract<AssessmentSubmissionResponse, { outcome: 'accepted' | 'replayed' }> {
  if (
    record.assessmentId !== assessment.id ||
    record.kind !== assessment.kind ||
    record.contentVersionId !== assessment.contentVersionId
  ) {
    throw new AssessmentServiceError('submission_result_unavailable');
  }
  return {
    outcome,
    attemptId: record.attemptId,
    assessmentId: record.assessmentId,
    kind: record.kind,
    scoreNumerator: record.scoreNumerator,
    scoreDenominator: record.scoreDenominator,
    passed: record.passed,
    masteryRecorded: record.masteryRecorded,
    submittedAt: record.submittedAt,
    answers: record.answers.map((storedAnswer) => {
      const question = assessment.questions.find(({ id }) => id === storedAnswer.questionId);
      if (!question || !question.options.some(({ id }) => id === storedAnswer.correctOptionId)) {
        throw new AssessmentServiceError('submission_result_unavailable');
      }
      return {
        questionId: storedAnswer.questionId,
        selectedOptionId: storedAnswer.selectedOptionId,
        correctOptionId: storedAnswer.correctOptionId,
        isCorrect: storedAnswer.isCorrect,
        options: question.options.map((option) => ({
          id: option.id,
          text: option.text,
          isCorrect: option.id === storedAnswer.correctOptionId,
          explanation: option.explanation,
        })),
      };
    }),
  };
}

function assertSessionAssessmentIdentity(
  session: AssessmentSession,
  userId: string,
  assessment: AssessmentDefinition,
): void {
  if (
    session.userId !== userId ||
    session.assessmentId !== assessment.id ||
    session.kind !== assessment.kind ||
    session.bookId !== assessment.bookId ||
    session.lessonId !== assessment.lessonId ||
    session.contentVersionId !== assessment.contentVersionId
  ) {
    throw new AssessmentServiceError('session_unavailable');
  }
}

function shuffle<T>(values: readonly T[], randomInt: (upperExclusive: number) => number): T[] {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const upperExclusive = index + 1;
    const selectedIndex = randomInt(upperExclusive);
    if (!Number.isSafeInteger(selectedIndex) || selectedIndex < 0 || selectedIndex >= upperExclusive) {
      throw new AssessmentServiceError('assessment_random_source_invalid');
    }
    [result[index], result[selectedIndex]] = [result[selectedIndex]!, result[index]!];
  }
  return result;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
