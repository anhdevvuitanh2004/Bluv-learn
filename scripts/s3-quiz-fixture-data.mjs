import { createHash } from 'node:crypto';

export const s3QuizFixture = {
  bookId: 's1-fixture-book-id',
  bookSlug: 's1-fixture-book',
  lessonId: '01-guest-progress',
  assessmentId: 's3-fixture-lesson-quiz',
  finalAssessmentId: 's3-fixture-book-final-v1',
  contentVersionId: '30000000-0000-4000-8000-000000000001',
  lessonVersionId: '30000000-0000-4000-8000-000000000002',
  questionCount: 10,
};

// These grading positions are deterministic test data but deliberately balanced and non-cyclic.
// Public IDs are opaque hashes and remain locale-neutral; this mapping is never sent to the browser.
const lessonCorrectPositions = [2, 0, 3, 1, 1, 3, 0, 2, 3, 0];
const finalCorrectPositions = [3, 1, 0, 2, 0, 3, 2, 1, 1, 2, 3, 0, 2, 0, 1, 3, 0, 2, 1, 3];

function createOptionIds(questionId) {
  return [0, 1, 2, 3].map((choice) => {
    const opaqueId = createHash('sha256').update(`s3-fixture-option:${questionId}:${choice}`, 'utf8').digest('hex');
    return `opt_${opaqueId.slice(0, 16)}`;
  });
}

export const s3QuizQuestions = Array.from({ length: s3QuizFixture.questionCount }, (_, index) => {
  const number = index + 1;
  const questionNumber = String(number).padStart(2, '0');
  const questionId = `s3-q${questionNumber}`;
  const optionIds = createOptionIds(questionId);
  const correctOptionId = optionIds[lessonCorrectPositions[index]];
  const incorrectOptionIds = optionIds.filter((id) => id !== correctOptionId);
  const correctCanary = `S3_LESSON_QUIZ_CORRECT_SENTINEL_Q${questionNumber}`;
  const explanationCanary = `S3_LESSON_QUIZ_EXPLANATION_SENTINEL_Q${questionNumber}`;

  function options(locale) {
    return optionIds.map((id, choice) => {
      const choiceLabel = String.fromCharCode(65 + choice);
      const text =
        locale === 'en' ? `Choice ${choiceLabel} for question ${number}` : `Lựa chọn ${choiceLabel} cho câu ${number}`;
      const explanation = `${id === correctOptionId ? `${correctCanary} ` : ''}${explanationCanary}_${choiceLabel}`;
      return { id, text, explanation };
    });
  }

  return {
    id: questionId,
    number,
    questionVersionId: `30000000-0000-4000-8000-${String(number).padStart(12, '0')}`,
    type: number <= 4 ? 'scenario' : 'knowledge',
    correctOptionId,
    incorrectOptionIds,
    translations: {
      en: {
        prompt: `Which choice correctly answers synthetic fixture question ${number}?`,
        options: options('en'),
      },
      vi: {
        prompt: `Lựa chọn nào trả lời đúng câu hỏi kiểm thử ${number}?`,
        options: options('vi'),
      },
    },
  };
});

export const s3FinalTestQuestions = Array.from({ length: 20 }, (_, index) => {
  const number = index + 1;
  const questionNumber = String(number).padStart(2, '0');
  const questionId = `s3-final-q${questionNumber}`;
  const optionIds = createOptionIds(questionId);
  const correctOptionId = optionIds[finalCorrectPositions[index]];
  const incorrectOptionIds = optionIds.filter((id) => id !== correctOptionId);
  const correctCanary = `S3_FINAL_TEST_CORRECT_SENTINEL_Q${questionNumber}`;
  const explanationCanary = `S3_FINAL_TEST_EXPLANATION_SENTINEL_Q${questionNumber}`;

  function options(locale) {
    return optionIds.map((id, choice) => {
      const choiceLabel = String.fromCharCode(65 + choice);
      const text =
        locale === 'en'
          ? `Choice ${choiceLabel} for final question ${number}`
          : `Lựa chọn ${choiceLabel} cho câu cuối ${number}`;
      const explanation = `${id === correctOptionId ? `${correctCanary} ` : ''}${explanationCanary}_${choiceLabel}`;
      return { id, text, explanation };
    });
  }

  return {
    id: questionId,
    number,
    questionVersionId: `30000000-0000-4000-8000-${String(100 + number).padStart(12, '0')}`,
    type: number <= 8 ? 'scenario' : 'knowledge',
    correctOptionId,
    incorrectOptionIds,
    translations: {
      en: {
        prompt: `Which choice correctly answers synthetic final-test question ${number}?`,
        options: options('en'),
      },
      vi: {
        prompt: `Lựa chọn nào trả lời đúng câu hỏi cuối sách kiểm thử ${number}?`,
        options: options('vi'),
      },
    },
  };
});

function sha256(value) {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export async function seedS3QuizFixture(pool, { lessonRevisionHash } = {}) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query(
      `insert into content_versions (id, book_id, version, content_hash, source_revision, snapshot)
       values ($1, $2, 1, $3, 's3-e2e-fixture', $4::jsonb)`,
      [
        s3QuizFixture.contentVersionId,
        s3QuizFixture.bookId,
        sha256('s3-quiz-fixture-v1'),
        JSON.stringify({ fixture: true }),
      ],
    );
    await client.query(
      `insert into lesson_versions
         (id, content_version_id, lesson_id, lesson_order, source_hash, content_revision_hash)
       values ($1, $2, $3, 1, $4, $5)`,
      [
        s3QuizFixture.lessonVersionId,
        s3QuizFixture.contentVersionId,
        s3QuizFixture.lessonId,
        sha256('s3-quiz-fixture-lesson-source'),
        lessonRevisionHash ?? sha256('s3-quiz-fixture-lesson-revision'),
      ],
    );

    for (const locale of ['en', 'vi']) {
      await client.query(
        `insert into lesson_translations
           (lesson_version_id, locale, title, summary, content, frontmatter, source_hash)
         values ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
        [
          s3QuizFixture.lessonVersionId,
          locale,
          locale === 'en' ? 'Fixture lesson' : 'Bài học kiểm thử',
          locale === 'en' ? 'A synthetic lesson for the quiz flow.' : 'Bài học tổng hợp cho luồng ôn tập.',
          locale === 'en' ? 'Synthetic quiz fixture content.' : 'Nội dung kiểm thử bài ôn tập.',
          JSON.stringify({ title: locale === 'en' ? 'Fixture lesson' : 'Bài học kiểm thử' }),
          sha256(`s3-quiz-fixture-${locale}-lesson-source`),
        ],
      );
    }

    for (const question of s3QuizQuestions) {
      await client.query(
        `insert into quiz_question_versions
           (id, content_version_id, question_id, assessment_id, assessment_kind, book_id,
            lesson_id, question_order, question_type)
         values ($1, $2, $3, $4, 'lesson_quiz', $5, $6, $7, $8)`,
        [
          question.questionVersionId,
          s3QuizFixture.contentVersionId,
          question.id,
          s3QuizFixture.assessmentId,
          s3QuizFixture.bookId,
          s3QuizFixture.lessonId,
          question.number,
          question.type,
        ],
      );
      for (const locale of ['en', 'vi']) {
        const translation = question.translations[locale];
        await client.query(
          'insert into quiz_question_translations (question_version_id, locale, prompt) values ($1, $2, $3)',
          [question.questionVersionId, locale, translation.prompt],
        );
        for (const option of translation.options) {
          await client.query(
            `insert into quiz_option_versions
               (question_version_id, locale, option_id, text, is_correct, explanation)
             values ($1, $2, $3, $4, $5, $6)`,
            [
              question.questionVersionId,
              locale,
              option.id,
              option.text,
              option.id === question.correctOptionId,
              option.explanation,
            ],
          );
        }
      }
    }

    for (const question of s3FinalTestQuestions) {
      await client.query(
        `insert into quiz_question_versions
           (id, content_version_id, question_id, assessment_id, assessment_kind, book_id,
            lesson_id, question_order, question_type)
         values ($1, $2, $3, $4, 'book_final', $5, $6, $7, $8)`,
        [
          question.questionVersionId,
          s3QuizFixture.contentVersionId,
          question.id,
          s3QuizFixture.finalAssessmentId,
          s3QuizFixture.bookId,
          s3QuizFixture.lessonId,
          question.number,
          question.type,
        ],
      );
      for (const locale of ['en', 'vi']) {
        const translation = question.translations[locale];
        await client.query(
          'insert into quiz_question_translations (question_version_id, locale, prompt) values ($1, $2, $3)',
          [question.questionVersionId, locale, translation.prompt],
        );
        for (const option of translation.options) {
          await client.query(
            `insert into quiz_option_versions
               (question_version_id, locale, option_id, text, is_correct, explanation)
             values ($1, $2, $3, $4, $5, $6)`,
            [
              question.questionVersionId,
              locale,
              option.id,
              option.text,
              option.id === question.correctOptionId,
              option.explanation,
            ],
          );
        }
      }
    }
    await client.query('commit');
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}
