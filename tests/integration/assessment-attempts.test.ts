import { randomInt, randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { getEnv } from '../../src/shared';
import { createAssessmentService } from '../../src/modules/quiz/application/assessment-service';
import { createPostgresAssessmentSessionRepository } from '../../src/modules/quiz/infrastructure/assessment-attempt-repository';
import { createPostgresAssessmentReader } from '../../src/modules/content/infrastructure/assessment-repository';
import { connectAndAssertLocalPostgresServer, createIntegrationDatabaseClient } from './database-safety';

const databaseURL = getEnv().DATABASE_URL;
const client = createIntegrationDatabaseClient(databaseURL);
const pool = new Pool({ connectionString: databaseURL, connectionTimeoutMillis: 1_000, max: 8 });
const suffix = randomUUID().replaceAll('-', '');
const bookId = `integration-quiz-${suffix}`;
const bookSlug = `integration-quiz-${suffix}`;
const lessonId = `01-quiz-${suffix.slice(0, 8)}`;
const assessmentId = `quiz-${suffix}`;
const finalAssessmentId = `final-${suffix}`;
const contentVersionId = randomUUID();
const lessonVersionId = randomUUID();
const nextContentVersionId = randomUUID();
const nextLessonVersionId = randomUUID();
const userIds = [`integration-quiz-a-${suffix}`, `integration-quiz-b-${suffix}`];
const questionIds = Array.from(
  { length: 10 },
  (_, index) => `question-${String(index + 1).padStart(2, '0')}-${suffix}`,
);
const finalQuestionIds = Array.from(
  { length: 20 },
  (_, index) => `final-question-${String(index + 1).padStart(2, '0')}-${suffix}`,
);
const optionIds = ['a', 'b', 'c', 'd'].map((option) => `option-${option}-${suffix}`);
const baseTime = new Date('2026-12-16T12:00:00.000Z');
let now = new Date(baseTime);
let connected = false;

function createService() {
  const clock = { now: () => new Date(now) };
  const reader = createPostgresAssessmentReader(pool);
  return createAssessmentService({
    content: {
      getCurrentAssessment: (id, locale) => reader.getCurrentPublishedAssessment(id, locale),
      getAssessmentVersion: (identity, locale) => reader.getPublishedAssessmentVersion(identity, locale),
    },
    repository: createPostgresAssessmentSessionRepository(pool, clock),
    clock,
    createId: randomUUID,
    randomInt,
  });
}

async function seedSyntheticAssessment(): Promise<void> {
  const hash = 'f'.repeat(64);
  await client.query(
    `insert into books (id, slug, sort_order, level, status)
     values ($1, $2, 9997, 'beginner', 'published')`,
    [bookId, bookSlug],
  );
  await client.query(
    `insert into book_translations (book_id, locale, title, description, roadmap)
     values ($1, 'en', 'Synthetic quiz book', 'Test only.', 'Synthetic roadmap.'),
            ($1, 'vi', 'Sách câu hỏi tổng hợp', 'Chỉ dùng kiểm thử.', 'Lộ trình tổng hợp.')`,
    [bookId],
  );
  await client.query(
    `insert into content_versions (id, book_id, version, content_hash, source_revision, snapshot)
     values ($1, $2, 1, $3, 'synthetic-integration', '{}'::jsonb)`,
    [contentVersionId, bookId, hash],
  );
  await client.query(
    `insert into lesson_versions
       (id, content_version_id, lesson_id, lesson_order, source_hash, content_revision_hash)
     values ($1, $2, $3, 1, $4, $4)`,
    [lessonVersionId, contentVersionId, lessonId, hash],
  );
  await client.query(
    `insert into lesson_translations
       (lesson_version_id, locale, title, summary, content, frontmatter, source_hash)
     values ($1, 'en', 'Synthetic lesson', 'Test only.', 'English lesson body.', '{}'::jsonb, $2),
            ($1, 'vi', 'Bài học tổng hợp', 'Chỉ dùng kiểm thử.', 'Nội dung bài học.', '{}'::jsonb, $2)`,
    [lessonVersionId, hash],
  );
  await client.query(
    `insert into "user" (id, name, email)
     values ($1, 'Synthetic Quiz A', $2), ($3, 'Synthetic Quiz B', $4)`,
    [userIds[0], `${userIds[0]}@example.test`, userIds[1], `${userIds[1]}@example.test`],
  );

  for (const [questionIndex, questionId] of questionIds.entries()) {
    const questionVersionId = randomUUID();
    await client.query(
      `insert into quiz_question_versions
         (id, content_version_id, question_id, assessment_id, assessment_kind, book_id,
          lesson_id, question_order, question_type)
       values ($1, $2, $3, $4, 'lesson_quiz', $5, $6, $7, $8)`,
      [
        questionVersionId,
        contentVersionId,
        questionId,
        assessmentId,
        bookId,
        lessonId,
        questionIndex + 1,
        questionIndex % 2 === 0 ? 'knowledge' : 'scenario',
      ],
    );
    await client.query(
      `insert into quiz_question_translations (question_version_id, locale, prompt)
       values ($1, 'en', $2), ($1, 'vi', $3)`,
      [questionVersionId, `Question ${questionIndex + 1}`, `Câu hỏi ${questionIndex + 1}`],
    );
    for (const locale of ['en', 'vi'] as const) {
      for (const [optionIndex, optionId] of optionIds.entries()) {
        const label = locale === 'en' ? 'Option' : 'Lựa chọn';
        await client.query(
          `insert into quiz_option_versions
             (question_version_id, locale, option_id, text, is_correct, explanation)
           values ($1, $2, $3, $4, $5, $6)`,
          [
            questionVersionId,
            locale,
            optionId,
            `${label} ${optionIndex + 1}`,
            optionIndex === 0,
            `${locale} explanation for ${optionIndex + 1}`,
          ],
        );
      }
    }
  }

  for (const [questionIndex, questionId] of finalQuestionIds.entries()) {
    const questionVersionId = randomUUID();
    await client.query(
      `insert into quiz_question_versions
         (id, content_version_id, question_id, assessment_id, assessment_kind, book_id,
          lesson_id, question_order, question_type)
       values ($1, $2, $3, $4, 'book_final', $5, $6, $7, $8)`,
      [
        questionVersionId,
        contentVersionId,
        questionId,
        finalAssessmentId,
        bookId,
        lessonId,
        questionIndex + 1,
        questionIndex < 8 ? 'scenario' : 'knowledge',
      ],
    );
    await client.query(
      `insert into quiz_question_translations (question_version_id, locale, prompt)
       values ($1, 'en', $2), ($1, 'vi', $3)`,
      [questionVersionId, `Final question ${questionIndex + 1}`, `Câu hỏi cuối ${questionIndex + 1}`],
    );
    for (const locale of ['en', 'vi'] as const) {
      for (const [optionIndex, optionId] of optionIds.entries()) {
        const label = locale === 'en' ? 'Final option' : 'Lựa chọn cuối';
        await client.query(
          `insert into quiz_option_versions
             (question_version_id, locale, option_id, text, is_correct, explanation)
           values ($1, $2, $3, $4, $5, $6)`,
          [
            questionVersionId,
            locale,
            optionId,
            `${label} ${optionIndex + 1}`,
            optionIndex === 0,
            `${locale} final explanation ${optionIndex + 1}`,
          ],
        );
      }
    }
  }
}

async function seedNextSyntheticContentVersion(): Promise<void> {
  const hash = 'e'.repeat(64);
  await client.query(
    `insert into content_versions (id, book_id, version, content_hash, source_revision, snapshot)
     values ($1, $2, 2, $3, 'synthetic-integration-next-version', '{}'::jsonb)`,
    [nextContentVersionId, bookId, hash],
  );
  await client.query(
    `insert into lesson_versions
       (id, content_version_id, lesson_id, lesson_order, source_hash, content_revision_hash)
     values ($1, $2, $3, 1, $4, $4)`,
    [nextLessonVersionId, nextContentVersionId, lessonId, hash],
  );
  await client.query(
    `insert into lesson_translations
       (lesson_version_id, locale, title, summary, content, frontmatter, source_hash)
     values ($1, 'en', 'Synthetic lesson version two', 'Test only.', 'English lesson body v2.', '{}'::jsonb, $2),
            ($1, 'vi', 'Bài học tổng hợp phiên bản hai', 'Chỉ dùng kiểm thử.', 'Nội dung bài học v2.', '{}'::jsonb, $2)`,
    [nextLessonVersionId, hash],
  );

  const sourceQuestions = await client.query<{
    question_version_id: string;
    question_id: string;
    assessment_id: string;
    assessment_kind: 'lesson_quiz' | 'book_final';
    book_id: string;
    lesson_id: string;
    question_order: number;
    question_type: 'knowledge' | 'scenario';
  }>(
    `select id as question_version_id, question_id, assessment_id, assessment_kind, book_id,
            lesson_id, question_order, question_type
     from quiz_question_versions where content_version_id = $1`,
    [contentVersionId],
  );
  for (const question of sourceQuestions.rows) {
    const questionVersionId = randomUUID();
    await client.query(
      `insert into quiz_question_versions
         (id, content_version_id, question_id, assessment_id, assessment_kind, book_id,
          lesson_id, question_order, question_type)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        questionVersionId,
        nextContentVersionId,
        question.question_id,
        question.assessment_id,
        question.assessment_kind,
        question.book_id,
        question.lesson_id,
        question.question_order,
        question.question_type,
      ],
    );
    await client.query(
      `insert into quiz_question_translations (question_version_id, locale, prompt)
       select $2, locale, prompt from quiz_question_translations where question_version_id = $1`,
      [question.question_version_id, questionVersionId],
    );
    await client.query(
      `insert into quiz_option_versions (question_version_id, locale, option_id, text, is_correct, explanation)
       select $2, locale, option_id, text, is_correct, explanation
       from quiz_option_versions where question_version_id = $1`,
      [question.question_version_id, questionVersionId],
    );
  }
}

async function cleanupSyntheticRows(): Promise<void> {
  await client.query('delete from "user" where id = any($1::text[])', [userIds]);
  await client.query(
    `delete from quiz_option_versions where question_version_id in (
       select id from quiz_question_versions where content_version_id = any($1::uuid[])
     )`,
    [[contentVersionId, nextContentVersionId]],
  );
  await client.query(
    `delete from quiz_question_translations where question_version_id in (
       select id from quiz_question_versions where content_version_id = any($1::uuid[])
     )`,
    [[contentVersionId, nextContentVersionId]],
  );
  await client.query('delete from quiz_question_versions where content_version_id = any($1::uuid[])', [
    [contentVersionId, nextContentVersionId],
  ]);
  await client.query('delete from lesson_translations where lesson_version_id = any($1::uuid[])', [
    [lessonVersionId, nextLessonVersionId],
  ]);
  await client.query('delete from lesson_versions where content_version_id = any($1::uuid[])', [
    [contentVersionId, nextContentVersionId],
  ]);
  await client.query('delete from content_versions where id = any($1::uuid[])', [
    [contentVersionId, nextContentVersionId],
  ]);
  await client.query('delete from books where id = $1', [bookId]);
}

function selections(correctCount: number) {
  return questionIds.map((questionId, index) => ({
    questionId,
    optionId: optionIds[index < correctCount ? 0 : 1]!,
  }));
}

function finalSelections(correctCount: number) {
  return finalQuestionIds.map((questionId, index) => ({
    questionId,
    optionId: optionIds[index < correctCount ? 0 : 1]!,
  }));
}

async function submit(service: ReturnType<typeof createService>, userId: string, correctCount: number) {
  const started = await service.startSession({ userId, assessmentId, locale: 'en' });
  return service.submit({
    userId,
    sessionId: started.presentation.sessionId,
    locale: 'en',
    idempotencyKey: randomUUID(),
    answers: selections(correctCount),
  });
}

beforeAll(async () => {
  await connectAndAssertLocalPostgresServer(client);
  connected = true;
  await migrate(drizzle(client), { migrationsFolder: './drizzle' });
});

beforeEach(async () => {
  now = new Date(baseTime);
  await cleanupSyntheticRows();
  await seedSyntheticAssessment();
});

afterEach(async () => {
  await cleanupSyntheticRows();
});

afterAll(async () => {
  await pool.end();
  if (connected) await client.end();
});

describe('quiz assessment PostgreSQL persistence', () => {
  it('persists a private shuffled session and resumes the same identity and order in either locale', async () => {
    const service = createService();
    await expect(
      createPostgresAssessmentReader(pool).getCurrentPublishedLessonQuizId(bookSlug, lessonId),
    ).resolves.toBe(assessmentId);
    const english = await service.startSession({ userId: userIds[0]!, assessmentId, locale: 'en' });
    const vietnamese = await service.startSession({ userId: userIds[0]!, assessmentId, locale: 'vi' });

    expect(english.resumed).toBe(false);
    expect(vietnamese.resumed).toBe(true);
    expect(english.presentation.sessionId).toBe(vietnamese.presentation.sessionId);
    expect(english.presentation.questions.map(({ id }) => id)).toEqual(
      vietnamese.presentation.questions.map(({ id }) => id),
    );
    const firstPrompt = english.presentation.questions[0]?.prompt;
    expect(firstPrompt).toMatch(/^Question \d+$/);
    expect(vietnamese.presentation.questions[0]?.prompt).toBe(firstPrompt?.replace('Question ', 'Câu hỏi '));
    expect(JSON.stringify(english.presentation)).not.toMatch(/correctOptionId|explanation|isCorrect|scoreNumerator/);

    const stored = await client.query<{
      state: string;
      question_order: string[];
      option_order: Record<string, string[]>;
    }>(`select state, question_order, option_order from quiz_attempt_sessions where session_id = $1`, [
      english.presentation.sessionId,
    ]);
    expect(stored.rows[0]?.state).toBe('ready');
    expect(stored.rows[0]?.question_order).toEqual(english.presentation.questions.map(({ id }) => id));
    for (const question of english.presentation.questions) {
      expect(stored.rows[0]?.option_order[question.id]).toEqual(question.options.map(({ id }) => id));
    }
  });

  it('loads and grades the 20-question book-final assessment through the shared engine', async () => {
    const reader = createPostgresAssessmentReader(pool);
    await expect(reader.getCurrentPublishedFinalTestId(bookSlug)).resolves.toBe(finalAssessmentId);
    const assessment = await reader.getCurrentPublishedAssessment(finalAssessmentId, 'en');
    expect(assessment).toMatchObject({ kind: 'book_final', bookId, contentVersionId });
    expect(assessment?.questions).toHaveLength(20);

    const service = createService();
    const failingSession = await service.startSession({
      userId: userIds[0]!,
      assessmentId: finalAssessmentId,
      locale: 'en',
    });
    const failing = await service.submit({
      userId: userIds[0]!,
      sessionId: failingSession.presentation.sessionId,
      locale: 'en',
      idempotencyKey: randomUUID(),
      answers: finalSelections(15),
    });
    expect(failing).toMatchObject({ outcome: 'accepted', scoreNumerator: 15, scoreDenominator: 20, passed: false });

    now = new Date(now.getTime() + 60_000);
    const passingSession = await service.startSession({
      userId: userIds[0]!,
      assessmentId: finalAssessmentId,
      locale: 'vi',
    });
    const passing = await service.submit({
      userId: userIds[0]!,
      sessionId: passingSession.presentation.sessionId,
      locale: 'vi',
      idempotencyKey: randomUUID(),
      answers: finalSelections(16),
    });
    expect(passing).toMatchObject({ outcome: 'accepted', scoreNumerator: 16, scoreDenominator: 20, passed: true });

    const mastery = await client.query<{ count: string }>(
      'select count(*)::text as count from lesson_mastery where user_id = $1 and content_version_id = $2',
      [userIds[0], contentVersionId],
    );
    expect(mastery.rows[0]?.count).toBe('0');
  });

  it('replays two concurrent exact retries as one persisted attempt', async () => {
    const service = createService();
    const started = await service.startSession({ userId: userIds[0]!, assessmentId, locale: 'en' });
    const input = {
      userId: userIds[0]!,
      sessionId: started.presentation.sessionId,
      locale: 'en' as const,
      idempotencyKey: randomUUID(),
      answers: selections(7),
    };

    const results = await Promise.all([service.submit(input), service.submit(input)]);
    expect(results.map(({ outcome }) => outcome).sort()).toEqual(['accepted', 'replayed']);
    const rows = await client.query<{ attempts: string; answers: string }>(
      `select (select count(*) from quiz_attempts where user_id = $1 and assessment_id = $2)::text as attempts,
              (select count(*) from quiz_attempt_answers where attempt_id in
                 (select attempt_id from quiz_attempts where user_id = $1 and assessment_id = $2))::text as answers`,
      [userIds[0], assessmentId],
    );
    expect(rows.rows[0]).toEqual({ attempts: '1', answers: '10' });
  });

  it('conflicts when a user reuses a key across a new session or another assessment', async () => {
    const service = createService();
    const key = randomUUID();
    const started = await service.startSession({ userId: userIds[0]!, assessmentId, locale: 'en' });
    const accepted = await service.submit({
      userId: userIds[0]!,
      sessionId: started.presentation.sessionId,
      locale: 'en',
      idempotencyKey: key,
      answers: selections(7),
    });
    expect(accepted.outcome).toBe('accepted');

    const nextSession = await service.startSession({ userId: userIds[0]!, assessmentId, locale: 'en' });
    expect(nextSession.presentation.sessionId).not.toBe(started.presentation.sessionId);
    await expect(
      service.submit({
        userId: userIds[0]!,
        sessionId: nextSession.presentation.sessionId,
        locale: 'en',
        idempotencyKey: key,
        answers: selections(7),
      }),
    ).rejects.toMatchObject({ code: 'submission_conflict' });

    const finalSession = await service.startSession({
      userId: userIds[0]!,
      assessmentId: finalAssessmentId,
      locale: 'en',
    });
    await expect(
      service.submit({
        userId: userIds[0]!,
        sessionId: finalSession.presentation.sessionId,
        locale: 'en',
        idempotencyKey: key,
        answers: finalSelections(16),
      }),
    ).rejects.toMatchObject({ code: 'submission_conflict' });

    const rows = await client.query<{ lesson_attempts: string; final_attempts: string }>(
      `select (select count(*) from quiz_attempts where user_id = $1 and assessment_id = $2)::text as lesson_attempts,
              (select count(*) from quiz_attempts where user_id = $1 and assessment_id = $3)::text as final_attempts`,
      [userIds[0], assessmentId, finalAssessmentId],
    );
    expect(rows.rows[0]).toEqual({ lesson_attempts: '1', final_attempts: '0' });
  });

  it('conflicts when a user reuses a key for the same assessment answers from another content version', async () => {
    const service = createService();
    const key = randomUUID();
    const original = await service.startSession({ userId: userIds[1]!, assessmentId, locale: 'en' });
    const accepted = await service.submit({
      userId: userIds[1]!,
      sessionId: original.presentation.sessionId,
      locale: 'en',
      idempotencyKey: key,
      answers: selections(7),
    });
    expect(accepted.outcome).toBe('accepted');

    await seedNextSyntheticContentVersion();
    const next = await service.startSession({ userId: userIds[1]!, assessmentId, locale: 'en' });
    expect(next.presentation.sessionId).not.toBe(original.presentation.sessionId);
    const storedSession = await client.query<{ content_version_id: string }>(
      'select content_version_id from quiz_attempt_sessions where session_id = $1',
      [next.presentation.sessionId],
    );
    expect(storedSession.rows[0]?.content_version_id).toBe(nextContentVersionId);

    await expect(
      service.submit({
        userId: userIds[1]!,
        sessionId: next.presentation.sessionId,
        locale: 'en',
        idempotencyKey: key,
        answers: selections(7),
      }),
    ).rejects.toMatchObject({ code: 'submission_conflict' });
    const attempts = await client.query<{ count: string }>(
      'select count(*)::text as count from quiz_attempts where user_id = $1 and assessment_id = $2',
      [userIds[1], assessmentId],
    );
    expect(attempts.rows[0]?.count).toBe('1');
  });

  it('expires an inactive ready session at the boundary without consuming an attempt', async () => {
    const service = createService();
    const original = await service.startSession({ userId: userIds[0]!, assessmentId, locale: 'en' });
    const expiry = await client.query<{ expires_at: Date }>(
      'select expires_at from quiz_attempt_sessions where session_id = $1',
      [original.presentation.sessionId],
    );
    now = new Date(expiry.rows[0]!.expires_at);

    const replacement = await service.startSession({ userId: userIds[0]!, assessmentId, locale: 'en' });
    expect(replacement.resumed).toBe(false);
    expect(replacement.presentation.sessionId).not.toBe(original.presentation.sessionId);
    await expect(
      service.submit({
        userId: userIds[0]!,
        sessionId: original.presentation.sessionId,
        locale: 'en',
        idempotencyKey: randomUUID(),
        answers: selections(10),
      }),
    ).rejects.toMatchObject({ code: 'session_unavailable' });

    const rows = await client.query<{ expired: string; ready: string; attempts: string }>(
      `select (select count(*) from quiz_attempt_sessions where session_id = $1 and state = 'expired')::text as expired,
              (select count(*) from quiz_attempt_sessions where session_id = $2 and state = 'ready')::text as ready,
              (select count(*) from quiz_attempts where user_id = $3 and assessment_id = $4)::text as attempts`,
      [original.presentation.sessionId, replacement.presentation.sessionId, userIds[0], assessmentId],
    );
    expect(rows.rows[0]).toEqual({ expired: '1', ready: '1', attempts: '0' });
  });

  it('commits grading before disclosure, replays exact retries, retains first mastery, and never changes completion', async () => {
    const service = createService();
    const started = await service.startSession({ userId: userIds[0]!, assessmentId, locale: 'en' });
    const key = randomUUID();
    const firstAnswers = selections(7);
    const accepted = await service.submit({
      userId: userIds[0]!,
      sessionId: started.presentation.sessionId,
      locale: 'en',
      idempotencyKey: key,
      answers: firstAnswers,
    });
    if (accepted.outcome !== 'accepted') throw new Error('synthetic_quiz_attempt_was_not_accepted');
    expect(accepted).toMatchObject({
      outcome: 'accepted',
      scoreNumerator: 7,
      scoreDenominator: 10,
      passed: true,
      masteryRecorded: true,
    });

    const replay = await service.submit({
      userId: userIds[0]!,
      sessionId: started.presentation.sessionId,
      locale: 'vi',
      idempotencyKey: key,
      answers: [...firstAnswers].reverse(),
    });
    expect(replay).toMatchObject({ outcome: 'replayed', scoreNumerator: 7, scoreDenominator: 10 });
    expect(JSON.stringify(replay)).toContain('Lựa chọn');
    await expect(
      service.submit({
        userId: userIds[0]!,
        sessionId: started.presentation.sessionId,
        locale: 'en',
        idempotencyKey: key,
        answers: selections(8),
      }),
    ).rejects.toMatchObject({ code: 'submission_conflict' });

    now = new Date(now.getTime() + 60_000);
    const later = await submit(service, userIds[0]!, 10);
    expect(later).toMatchObject({ outcome: 'accepted', scoreNumerator: 10, masteryRecorded: false });
    const attempts = await client.query<{ count: string }>(
      'select count(*)::text as count from quiz_attempts where user_id = $1 and assessment_id = $2',
      [userIds[0], assessmentId],
    );
    const mastery = await client.query<{
      qualifying_attempt_id: string;
      score_numerator: number;
      score_denominator: number;
    }>(
      'select qualifying_attempt_id, score_numerator, score_denominator from lesson_mastery where user_id = $1 and lesson_id = $2 and content_version_id = $3',
      [userIds[0], lessonId, contentVersionId],
    );
    const completion = await client.query<{ count: string }>(
      'select count(*)::text as count from lesson_progress where user_id = $1 and lesson_id = $2',
      [userIds[0], lessonId],
    );
    expect(attempts.rows[0]?.count).toBe('2');
    expect(mastery.rows).toEqual([
      { qualifying_attempt_id: accepted.attemptId, score_numerator: 7, score_denominator: 10 },
    ]);
    expect(completion.rows[0]?.count).toBe('0');
  });

  it('isolates sessions, history, attempt limits, and account cleanup by session user', async () => {
    const service = createService();
    const first = await submit(service, userIds[0]!, 7);
    expect(first).toMatchObject({ outcome: 'accepted' });
    const firstSession = await client.query<{ session_id: string }>(
      "select session_id from quiz_attempt_sessions where user_id = $1 and state = 'consumed'",
      [userIds[0]],
    );
    await expect(
      service.submit({
        userId: userIds[1]!,
        sessionId: firstSession.rows[0]!.session_id,
        locale: 'en',
        idempotencyKey: randomUUID(),
        answers: selections(7),
      }),
    ).rejects.toMatchObject({ code: 'session_unavailable' });
    await expect(service.getHistory({ userId: userIds[1]!, assessmentId, locale: 'en' })).resolves.toEqual([]);
    await expect(service.getHistory({ userId: userIds[0]!, assessmentId, locale: 'en' })).resolves.toHaveLength(1);

    for (let index = 0; index < 5; index += 1) {
      now = new Date(now.getTime() + 60_000);
      await expect(submit(service, userIds[1]!, 7)).resolves.toMatchObject({ outcome: 'accepted' });
    }
    now = new Date(now.getTime() + 60_000);
    await expect(submit(service, userIds[1]!, 7)).resolves.toMatchObject({
      outcome: 'rate_limited',
      remainingAttempts: 0,
      retryAfterSeconds: 86_100,
    });
    const limitedCount = await client.query<{ count: string }>(
      'select count(*)::text as count from quiz_attempts where user_id = $1 and assessment_id = $2',
      [userIds[1], assessmentId],
    );
    expect(limitedCount.rows[0]?.count).toBe('5');

    now = new Date(baseTime.getTime() + 24 * 60 * 60 * 1_000 + 60_000 - 1);
    await expect(submit(service, userIds[1]!, 7)).resolves.toMatchObject({
      outcome: 'rate_limited',
      remainingAttempts: 0,
      retryAfterSeconds: 1,
    });

    now = new Date(baseTime.getTime() + 24 * 60 * 60 * 1_000 + 60_000);
    await expect(submit(service, userIds[1]!, 7)).resolves.toMatchObject({ outcome: 'accepted' });
    const boundaryCount = await client.query<{ count: string }>(
      'select count(*)::text as count from quiz_attempts where user_id = $1 and assessment_id = $2',
      [userIds[1], assessmentId],
    );
    expect(boundaryCount.rows[0]?.count).toBe('6');

    await client.query('delete from "user" where id = $1', [userIds[1]]);
    const cleanupCounts = await client.query<{ sessions: string; attempts: string; mastery: string }>(
      `select (select count(*) from quiz_attempt_sessions where user_id = $1)::text as sessions,
              (select count(*) from quiz_attempts where user_id = $1)::text as attempts,
              (select count(*) from lesson_mastery where user_id = $1)::text as mastery`,
      [userIds[1]],
    );
    expect(cleanupCounts.rows[0]).toEqual({ sessions: '0', attempts: '0', mastery: '0' });
  });
});
