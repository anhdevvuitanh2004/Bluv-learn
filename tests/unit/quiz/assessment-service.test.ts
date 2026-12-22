import { describe, expect, it, vi } from 'vitest';
import {
  createAssessmentService,
  type AssessmentSession,
  type AssessmentSessionRepository,
  type AssessmentSubmissionRecord,
} from '../../../src/modules/quiz/application/assessment-service';
import { type AssessmentDefinition } from '../../../src/modules/quiz/application/assessment-engine';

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
      prompt: 'Choose the primary key.',
      correctOptionId: 'q-01-a',
      options: [
        { id: 'q-01-a', text: 'Stable ID', explanation: 'It identifies the row.' },
        { id: 'q-01-b', text: 'Label', explanation: 'Labels can repeat.' },
        { id: 'q-01-c', text: 'Position', explanation: 'Positions change.' },
        { id: 'q-01-d', text: 'Comment', explanation: 'Comments do not enforce identity.' },
      ],
    },
  ],
};

const localeVersions = {
  en: assessment,
  vi: {
    ...assessment,
    questions: assessment.questions.map((question) => ({
      ...question,
      prompt: 'Chọn khóa chính.',
      options: question.options.map((option) => ({ ...option, text: `VI ${option.text}` })),
    })),
  },
} as const;

const fixedNow = new Date('2026-12-15T05:00:00.000Z');
const idempotencyKey = '00000000-0000-4000-8000-000000000001';

function createHarness() {
  const sessions = new Map<string, AssessmentSession>();
  const attempts = new Map<string, AssessmentSubmissionRecord>();
  const orderInputs: unknown[] = [];
  const assessments = new Map<string, AssessmentDefinition>([[assessment.id, assessment]]);
  const localized = (definition: AssessmentDefinition, locale: 'en' | 'vi'): AssessmentDefinition => {
    if (definition.id === assessment.id && definition.contentVersionId === assessment.contentVersionId) {
      return localeVersions[locale];
    }
    if (locale === 'en') return definition;
    return {
      ...definition,
      questions: definition.questions.map((question) => ({
        ...question,
        prompt: `Chọn: ${question.prompt}`,
        options: question.options.map((option) => ({ ...option, text: `VI ${option.text}` })),
      })),
    };
  };
  const content = {
    getCurrentAssessment: vi.fn(async (assessmentId: string, locale: 'en' | 'vi') => {
      const definition = assessments.get(assessmentId);
      return definition ? localized(definition, locale) : null;
    }),
    getAssessmentVersion: vi.fn(
      async (
        identity: { assessmentId: string; kind: 'lesson_quiz' | 'book_final'; contentVersionId: string },
        locale: 'en' | 'vi',
      ) => {
        const definition = assessments.get(identity.assessmentId);
        return definition &&
          definition.kind === identity.kind &&
          definition.contentVersionId === identity.contentVersionId
          ? localized(definition, locale)
          : null;
      },
    ),
  };
  const startOrResumeSession: AssessmentSessionRepository['startOrResumeSession'] = async (input) => {
    const key = `${input.userId}:${input.assessmentId}:${input.contentVersionId}`;
    const existing = sessions.get(key);
    if (existing && existing.state === 'ready' && existing.expiresAt > input.now) {
      existing.lastActivityAt = input.now;
      orderInputs.push(input);
      return { session: existing, resumed: true };
    }
    const session: AssessmentSession = {
      id: input.sessionId,
      userId: input.userId,
      assessmentId: input.assessmentId,
      kind: input.kind,
      bookId: input.bookId,
      lessonId: input.lessonId,
      contentVersionId: input.contentVersionId,
      questionOrder: input.questionOrder,
      optionOrder: input.optionOrder,
      state: 'ready',
      expiresAt: input.expiresAt,
      lastActivityAt: input.now,
    };
    sessions.set(key, session);
    orderInputs.push(input);
    return { session, resumed: false };
  };
  const findSessionForUser: AssessmentSessionRepository['findSessionForUser'] = async (userId, sessionId) => {
    return [...sessions.values()].find((session) => session.userId === userId && session.id === sessionId) ?? null;
  };
  const listAttemptHistory: AssessmentSessionRepository['listAttemptHistory'] = async (userId, assessmentId, limit) =>
    [...attempts.values()]
      .filter((attempt) => attempt.userId === userId && attempt.assessmentId === assessmentId)
      .sort((left, right) => right.submittedAt.getTime() - left.submittedAt.getTime())
      .slice(0, limit);
  const submitAtomically: AssessmentSessionRepository['submitAtomically'] = async (input) => {
    const key = `${input.userId}:${input.idempotencyKey}`;
    const existing = attempts.get(key);
    if (existing) {
      const identityMatches =
        existing.sessionId === input.session.id &&
        existing.assessmentId === input.session.assessmentId &&
        existing.kind === input.session.kind &&
        existing.contentVersionId === input.session.contentVersionId &&
        existing.answerDigest === input.answerDigest;
      if (!identityMatches) throw Object.assign(new Error('submission_conflict'), { code: 'submission_conflict' });
      return { outcome: 'replayed' as const, record: existing };
    }
    if (input.session.state !== 'ready' || input.session.expiresAt <= input.now) {
      throw new Error('session_unavailable');
    }
    const grade = input.grade();
    const record: AssessmentSubmissionRecord = {
      attemptId: 'b9977a2e-5b6c-4518-9317-75acd2aefbc2',
      userId: input.userId,
      idempotencyKey: input.idempotencyKey,
      sessionId: input.session.id,
      assessmentId: input.session.assessmentId,
      kind: input.session.kind,
      bookId: input.session.bookId,
      lessonId: input.session.lessonId,
      contentVersionId: input.session.contentVersionId,
      answerDigest: input.answerDigest,
      submittedAt: input.now,
      scoreNumerator: grade.scoreNumerator,
      scoreDenominator: grade.scoreDenominator,
      passed: grade.passed,
      masteryRecorded: input.session.kind === 'lesson_quiz' && grade.passed,
      answers: grade.answers.map(({ questionId, selectedOptionId, correctOptionId, isCorrect }) => ({
        questionId,
        selectedOptionId,
        correctOptionId,
        isCorrect,
      })),
    };
    attempts.set(key, record);
    input.session.state = 'consumed';
    return { outcome: 'accepted' as const, record };
  };
  const repository: AssessmentSessionRepository = {
    startOrResumeSession: vi.fn(startOrResumeSession),
    findSessionForUser: vi.fn(findSessionForUser),
    listAttemptHistory: vi.fn(listAttemptHistory),
    submitAtomically: vi.fn(submitAtomically),
  };
  const randomValues = [0, 0, 0, 0, 0];
  let sessionSequence = 0;
  const randomInt = vi.fn((upperExclusive: number) => {
    const value = randomValues.shift() ?? 0;
    return value % upperExclusive;
  });
  const service = createAssessmentService({
    content,
    repository,
    clock: { now: () => new Date(fixedNow) },
    createId: () => `7df84a63-5374-4fcf-a08e-${String(++sessionSequence).padStart(12, '0')}`,
    randomInt,
  });
  return { service, content, repository, sessions, attempts, assessments, orderInputs, randomInt };
}

describe('assessment application service', () => {
  it('stores a cryptographically shuffled presentation once and resumes the same permutation', async () => {
    const { service, repository, randomInt, orderInputs } = createHarness();
    const input = { userId: 'user-a', assessmentId: assessment.id, locale: 'en' as const };

    const first = await service.startSession(input);
    const resumed = await service.startSession(input);

    expect(repository.startOrResumeSession).toHaveBeenCalledTimes(2);
    expect(resumed.resumed).toBe(true);
    expect(resumed.presentation).toEqual(first.presentation);
    expect(randomInt).toHaveBeenCalled();
    expect(orderInputs[0]).toMatchObject({
      questionOrder: ['q-01'],
      optionOrder: { 'q-01': expect.arrayContaining(['q-01-a', 'q-01-b', 'q-01-c', 'q-01-d']) },
    });
  });

  it('requires a UUID idempotency key, validates answers, then exposes result only after repository acceptance', async () => {
    const { service, repository } = createHarness();
    const { presentation } = await service.startSession({
      userId: 'user-a',
      assessmentId: assessment.id,
      locale: 'en',
    });
    const pending = service.submit({
      userId: 'user-a',
      sessionId: presentation.sessionId,
      locale: 'en',
      idempotencyKey: 'not-a-uuid',
      answers: [{ questionId: 'q-01', optionId: 'q-01-a' }],
    });
    await expect(pending).rejects.toMatchObject({ code: 'idempotency_key_invalid' });
    expect(repository.submitAtomically).not.toHaveBeenCalled();

    const result = await service.submit({
      userId: 'user-a',
      sessionId: presentation.sessionId,
      locale: 'en',
      idempotencyKey,
      answers: [{ questionId: 'q-01', optionId: 'q-01-a' }],
    });
    if (result.outcome === 'rate_limited') throw new Error('Unexpected rate limit in the unit harness.');
    expect(result).toMatchObject({
      outcome: 'accepted',
      scoreNumerator: 1,
      scoreDenominator: 1,
      passed: true,
      masteryRecorded: true,
      answers: [{ questionId: 'q-01', correctOptionId: 'q-01-a', isCorrect: true }],
    });
  });

  it('replays an exact accepted submission without grading again and localizes its stored answer by requested locale', async () => {
    const { service, repository } = createHarness();
    const { presentation } = await service.startSession({
      userId: 'user-a',
      assessmentId: assessment.id,
      locale: 'en',
    });
    const answers = [{ questionId: 'q-01', optionId: 'q-01-a' }];
    const first = await service.submit({
      userId: 'user-a',
      sessionId: presentation.sessionId,
      locale: 'en',
      idempotencyKey,
      answers,
    });
    const replay = await service.submit({
      userId: 'user-a',
      sessionId: presentation.sessionId,
      locale: 'vi',
      idempotencyKey,
      answers,
    });

    if (first.outcome !== 'accepted' || replay.outcome !== 'replayed') {
      throw new Error('Expected an accepted result followed by a replay.');
    }
    expect(replay).toMatchObject({ outcome: 'replayed', attemptId: first.attemptId });
    expect(replay.answers[0]?.options[0]?.text).toContain('VI ');
    expect(vi.mocked(repository.submitAtomically)).toHaveBeenCalledTimes(2);
    expect(vi.mocked(repository.submitAtomically).mock.calls[0]?.[0].grade).toBeTypeOf('function');
  });

  it('returns a non-disclosing conflict when a key is reused with a different answer digest', async () => {
    const { service, repository } = createHarness();
    const { presentation } = await service.startSession({
      userId: 'user-a',
      assessmentId: assessment.id,
      locale: 'en',
    });
    await service.submit({
      userId: 'user-a',
      sessionId: presentation.sessionId,
      locale: 'en',
      idempotencyKey,
      answers: [{ questionId: 'q-01', optionId: 'q-01-a' }],
    });

    await expect(
      service.submit({
        userId: 'user-a',
        sessionId: presentation.sessionId,
        locale: 'en',
        idempotencyKey,
        answers: [{ questionId: 'q-01', optionId: 'q-01-b' }],
      }),
    ).rejects.toMatchObject({ code: 'submission_conflict' });
    expect(vi.mocked(repository.submitAtomically)).toHaveBeenCalledTimes(2);
  });

  it('rejects a user-scoped key reused by a different session with the same answers', async () => {
    const { service, repository } = createHarness();
    const firstSession = await service.startSession({
      userId: 'user-a',
      assessmentId: assessment.id,
      locale: 'en',
    });
    const answers = [{ questionId: 'q-01', optionId: 'q-01-a' }];
    const accepted = await service.submit({
      userId: 'user-a',
      sessionId: firstSession.presentation.sessionId,
      locale: 'en',
      idempotencyKey,
      answers,
    });
    expect(accepted.outcome).toBe('accepted');

    const secondSession = await service.startSession({
      userId: 'user-a',
      assessmentId: assessment.id,
      locale: 'en',
    });
    expect(secondSession.presentation.sessionId).not.toBe(firstSession.presentation.sessionId);
    await expect(
      service.submit({
        userId: 'user-a',
        sessionId: secondSession.presentation.sessionId,
        locale: 'en',
        idempotencyKey,
        answers,
      }),
    ).rejects.toMatchObject({ code: 'submission_conflict' });
    expect(vi.mocked(repository.submitAtomically)).toHaveBeenCalledTimes(2);
  });

  it('rejects a user-scoped key reused for a different assessment with the same session and answers', async () => {
    const { service, assessments, sessions, repository } = createHarness();
    const { presentation } = await service.startSession({
      userId: 'user-a',
      assessmentId: assessment.id,
      locale: 'en',
    });
    const answers = [{ questionId: 'q-01', optionId: 'q-01-a' }];
    const accepted = await service.submit({
      userId: 'user-a',
      sessionId: presentation.sessionId,
      locale: 'en',
      idempotencyKey,
      answers,
    });
    expect(accepted.outcome).toBe('accepted');

    const otherAssessment: AssessmentDefinition = {
      ...assessment,
      id: 'book-final',
      kind: 'book_final',
      lessonId: undefined,
    };
    assessments.set(otherAssessment.id, otherAssessment);
    const storedSession = [...sessions.values()][0]!;
    storedSession.assessmentId = otherAssessment.id;
    storedSession.kind = otherAssessment.kind;
    storedSession.lessonId = otherAssessment.lessonId;

    await expect(
      service.submit({
        userId: 'user-a',
        sessionId: presentation.sessionId,
        locale: 'en',
        idempotencyKey,
        answers,
      }),
    ).rejects.toMatchObject({ code: 'submission_conflict' });
    expect(vi.mocked(repository.submitAtomically)).toHaveBeenCalledTimes(2);
  });

  it('rejects a user-scoped key reused for a different content version with the same session and answers', async () => {
    const { service, assessments, sessions, repository } = createHarness();
    const { presentation } = await service.startSession({
      userId: 'user-a',
      assessmentId: assessment.id,
      locale: 'en',
    });
    const answers = [{ questionId: 'q-01', optionId: 'q-01-a' }];
    const accepted = await service.submit({
      userId: 'user-a',
      sessionId: presentation.sessionId,
      locale: 'en',
      idempotencyKey,
      answers,
    });
    expect(accepted.outcome).toBe('accepted');

    const nextVersion: AssessmentDefinition = { ...assessment, contentVersionId: 'version-2' };
    assessments.set(nextVersion.id, nextVersion);
    const storedSession = [...sessions.values()][0]!;
    storedSession.contentVersionId = nextVersion.contentVersionId;

    await expect(
      service.submit({
        userId: 'user-a',
        sessionId: presentation.sessionId,
        locale: 'en',
        idempotencyKey,
        answers,
      }),
    ).rejects.toMatchObject({ code: 'submission_conflict' });
    expect(vi.mocked(repository.submitAtomically)).toHaveBeenCalledTimes(2);
  });

  it('never resumes another account session and keeps completion out of the mastery result', async () => {
    const { service, repository } = createHarness();
    const sessionA = await service.startSession({ userId: 'user-a', assessmentId: assessment.id, locale: 'en' });
    const sessionB = await service.startSession({ userId: 'user-b', assessmentId: assessment.id, locale: 'en' });

    expect(sessionA.presentation.sessionId).not.toBe(sessionB.presentation.sessionId);
    await expect(
      service.submit({
        userId: 'user-b',
        sessionId: sessionA.presentation.sessionId,
        locale: 'en',
        idempotencyKey,
        answers: [{ questionId: 'q-01', optionId: 'q-01-a' }],
      }),
    ).rejects.toMatchObject({ code: 'session_unavailable' });
    const result = await service.submit({
      userId: 'user-b',
      sessionId: sessionB.presentation.sessionId,
      locale: 'en',
      idempotencyKey,
      answers: [{ questionId: 'q-01', optionId: 'q-01-b' }],
    });
    if (result.outcome === 'rate_limited') throw new Error('Unexpected rate limit in the unit harness.');
    expect(result.masteryRecorded).toBe(false);
    expect(result).not.toHaveProperty('completion');
    expect(repository.findSessionForUser).toHaveBeenCalledWith('user-b', sessionA.presentation.sessionId);
  });

  it('scopes attempt history by user and resolves explanations in the requested locale', async () => {
    const { service } = createHarness();
    const sessionA = await service.startSession({ userId: 'user-a', assessmentId: assessment.id, locale: 'en' });
    const sessionB = await service.startSession({ userId: 'user-b', assessmentId: assessment.id, locale: 'en' });
    await service.submit({
      userId: 'user-a',
      sessionId: sessionA.presentation.sessionId,
      locale: 'en',
      idempotencyKey,
      answers: [{ questionId: 'q-01', optionId: 'q-01-a' }],
    });
    await service.submit({
      userId: 'user-b',
      sessionId: sessionB.presentation.sessionId,
      locale: 'en',
      idempotencyKey: '00000000-0000-4000-8000-000000000002',
      answers: [{ questionId: 'q-01', optionId: 'q-01-b' }],
    });

    const history = await service.getHistory({ userId: 'user-a', assessmentId: assessment.id, locale: 'vi' });
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ attemptId: 'b9977a2e-5b6c-4518-9317-75acd2aefbc2' });
    expect(history[0]?.answers[0]?.options[0]?.text).toContain('VI ');
  });
});
