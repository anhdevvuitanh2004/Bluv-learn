import type { Pool } from 'pg';
import type {
  AssessmentLocale,
  AssessmentReader,
  SynchronizedAssessment,
  SynchronizedAssessmentKind,
} from '../application/assessment-reader';

type AssessmentRow = {
  assessment_id: string;
  assessment_kind: SynchronizedAssessmentKind;
  book_id: string;
  content_version_id: string;
  lesson_id: string;
  question_id: string;
  question_type: 'knowledge' | 'scenario';
  prompt: string;
  option_id: string;
  option_text: string;
  is_correct: boolean;
  explanation: string;
};

export function createPostgresAssessmentReader(pool: Pool): AssessmentReader {
  return {
    async getCurrentPublishedAssessment(assessmentId, locale) {
      return loadAssessment(
        pool,
        locale,
        `
        where qv.assessment_id = $1
          and b.status = 'published'
          and cv.id = (
            select current_cv.id from content_versions current_cv
            where current_cv.book_id = cv.book_id
            order by current_cv.version desc limit 1
          )`,
        [assessmentId],
      );
    },

    async getCurrentPublishedLessonQuizId(bookSlug, lessonId) {
      const result = await pool.query<{ assessment_id: string }>(
        `select distinct qv.assessment_id
         from quiz_question_versions qv
         join content_versions cv on cv.id = qv.content_version_id
         join books b on b.id = cv.book_id
         join lesson_versions lv on lv.content_version_id = cv.id and lv.lesson_id = qv.lesson_id
         where b.slug = $1
           and b.status = 'published'
           and qv.lesson_id = $2
           and qv.assessment_kind = 'lesson_quiz'
           and cv.id = (
             select current_cv.id from content_versions current_cv
             where current_cv.book_id = cv.book_id
             order by current_cv.version desc limit 1
           )
         limit 2`,
        [bookSlug, lessonId],
      );
      if (result.rows.length > 1) throw new Error('content_lesson_quiz_identity_inconsistent');
      return result.rows[0]?.assessment_id ?? null;
    },

    async getCurrentPublishedFinalTestId(bookSlug) {
      const result = await pool.query<{ assessment_id: string }>(
        `select distinct qv.assessment_id
         from quiz_question_versions qv
         join content_versions cv on cv.id = qv.content_version_id
         join books b on b.id = cv.book_id
         where b.slug = $1
           and b.status = 'published'
           and qv.assessment_kind = 'book_final'
           and cv.id = (
             select current_cv.id from content_versions current_cv
             where current_cv.book_id = cv.book_id
             order by current_cv.version desc limit 1
           )
         limit 2`,
        [bookSlug],
      );
      if (result.rows.length > 1) throw new Error('content_book_final_identity_inconsistent');
      return result.rows[0]?.assessment_id ?? null;
    },

    async getPublishedAssessmentVersion(input, locale) {
      return loadAssessment(
        pool,
        locale,
        `
        where qv.assessment_id = $1
          and qv.assessment_kind = $2
          and qv.content_version_id = $3
          and b.status = 'published'`,
        [input.assessmentId, input.kind, input.contentVersionId],
      );
    },
  };
}

async function loadAssessment(
  pool: Pool,
  locale: AssessmentLocale,
  where: string,
  identityParameters: readonly string[],
): Promise<SynchronizedAssessment | null> {
  const result = await pool.query<AssessmentRow>(
    `select qv.assessment_id, qv.assessment_kind, qv.book_id, qv.content_version_id,
            qv.lesson_id, qv.question_id, qv.question_type, qt.prompt,
            ov.option_id, ov.text as option_text, ov.is_correct, ov.explanation
     from quiz_question_versions qv
     join content_versions cv on cv.id = qv.content_version_id
     join books b on b.id = cv.book_id
     join quiz_question_translations qt on qt.question_version_id = qv.id and qt.locale = $${identityParameters.length + 1}
     join quiz_option_versions ov on ov.question_version_id = qv.id and ov.locale = qt.locale
     ${where}
     order by qv.question_order, ov.option_id`,
    [...identityParameters, locale],
  );
  const first = result.rows[0];
  if (!first) return null;

  const grouped = new Map<string, { row: AssessmentRow; options: AssessmentRow[] }>();
  for (const row of result.rows) {
    if (
      row.assessment_id !== first.assessment_id ||
      row.assessment_kind !== first.assessment_kind ||
      row.book_id !== first.book_id ||
      row.content_version_id !== first.content_version_id
    ) {
      throw new Error('content_assessment_identity_inconsistent');
    }
    const question = grouped.get(row.question_id);
    if (question) question.options.push(row);
    else grouped.set(row.question_id, { row, options: [row] });
  }

  const questions: SynchronizedAssessment['questions'] = [];
  for (const [questionId, { row, options }] of grouped) {
    const correctOptions = options.filter(({ is_correct }) => is_correct);
    if (options.length !== 4 || correctOptions.length !== 1) {
      throw new Error('content_assessment_options_invalid');
    }
    questions.push({
      id: questionId,
      lessonId: row.lesson_id,
      type: row.question_type,
      prompt: row.prompt,
      correctOptionId: correctOptions[0]!.option_id,
      options: options.map((option) => ({
        id: option.option_id,
        text: option.option_text,
        explanation: option.explanation,
      })),
    });
  }
  const lessonId = first.assessment_kind === 'lesson_quiz' ? first.lesson_id : undefined;
  if (first.assessment_kind === 'lesson_quiz' && questions.some((question) => question.lessonId !== lessonId)) {
    throw new Error('content_assessment_lesson_identity_invalid');
  }

  return {
    id: first.assessment_id,
    kind: first.assessment_kind,
    bookId: first.book_id,
    contentVersionId: first.content_version_id,
    ...(lessonId ? { lessonId } : {}),
    questions,
  };
}
