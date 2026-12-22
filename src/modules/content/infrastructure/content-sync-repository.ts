import type { Pool } from 'pg';
import type {
  ContentSyncBook,
  ContentSyncRepository,
  PersistImmutableVersionResult,
} from '../application/content-sync.ts';
import { createContentHash } from '../application/content-sync.ts';
import { finalTestSchema, quizSchema } from '../schemas';

type JsonRecord = Record<string, unknown>;
type Locale = 'en' | 'vi';

function asRecord(value: unknown, path: string): JsonRecord {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${path} must be an object.`);
  }
  return value as JsonRecord;
}

function asString(value: unknown, path: string): string {
  if (typeof value !== 'string' || value.length === 0) throw new TypeError(`${path} must be a nonempty string.`);
  return value;
}

function asPositiveInteger(value: unknown, path: string): number {
  if (!Number.isSafeInteger(value) || Number(value) < 1) {
    throw new TypeError(`${path} must be a positive integer.`);
  }
  return Number(value);
}

function asStringArray(value: unknown, path: string): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new TypeError(`${path} must be an array of strings.`);
  }
  return value;
}

function asLocale(value: string, path: string): Locale {
  if (value !== 'en' && value !== 'vi') throw new TypeError(`${path} must use a supported locale.`);
  return value;
}

function assertHash(value: unknown, path: string): string {
  const hash = asString(value, path);
  if (!/^[a-f0-9]{64}$/.test(hash)) throw new TypeError(`${path} must be a lowercase SHA-256 digest.`);
  return hash;
}

type PreparedLesson = {
  id: string;
  order: number;
  sourceHash: string;
  contentRevisionHash: string;
  translations: Array<{
    locale: Locale;
    title: string;
    summary: string;
    content: string;
    frontmatter: JsonRecord;
    sourceHash: string;
  }>;
};

type PreparedAssessmentQuestion = {
  questionId: string;
  assessmentId: string;
  assessmentKind: 'lesson_quiz' | 'book_final';
  bookId: string;
  lessonId: string;
  questionOrder: number;
  questionType: 'knowledge' | 'scenario';
  translations: Array<{
    locale: Locale;
    prompt: string;
    options: Array<{ optionId: string; text: string; isCorrect: boolean; explanation: string }>;
  }>;
};

function prepareBook(book: ContentSyncBook, contentHash: string) {
  if (book.status !== 'published') throw new TypeError('Only published books may be persisted.');
  if (!/^[a-f0-9]{64}$/.test(contentHash) || createContentHash(book.projection) !== contentHash) {
    throw new TypeError('The supplied content hash does not match the canonical projection.');
  }
  const projection = asRecord(book.projection, 'projection');
  const bookProjection = asRecord(projection.book, 'projection.book');
  if (bookProjection.id !== book.id || bookProjection.slug !== book.slug) {
    throw new TypeError('The book envelope must match its content projection.');
  }
  const level = bookProjection.level;
  if (level !== 'beginner' && level !== 'intermediate' && level !== 'advanced') {
    throw new TypeError('projection.book.level must use a supported level.');
  }
  const order = asPositiveInteger(bookProjection.order, 'projection.book.order');
  const prerequisites = asStringArray(bookProjection.prerequisites, 'projection.book.prerequisites');
  const translationsRecord = asRecord(bookProjection.translations, 'projection.book.translations');
  const bookTranslations: Array<{ locale: Locale; title: string; description: string; roadmap: string }> = [];
  for (const [rawLocale, rawTranslation] of Object.entries(translationsRecord)) {
    const locale = asLocale(rawLocale, 'projection.book.translations key');
    const translation = asRecord(rawTranslation, `projection.book.translations.${locale}`);
    bookTranslations.push({
      locale,
      title: asString(translation.title, `${locale} book title`),
      description: asString(translation.description, `${locale} book description`),
      roadmap: asString(translation.roadmap, `${locale} book roadmap`),
    });
  }
  if (!bookTranslations.some(({ locale }) => locale === 'en')) {
    throw new TypeError('A published content projection requires English book metadata.');
  }

  if (!Array.isArray(projection.lessons) || projection.lessons.length === 0) {
    throw new TypeError('A published content projection requires lessons.');
  }
  const seenIds = new Set<string>();
  const seenOrders = new Set<number>();
  const lessons: PreparedLesson[] = projection.lessons.map((rawLesson, index) => {
    const lesson = asRecord(rawLesson, `projection.lessons.${index}`);
    const id = asString(lesson.id, `projection.lessons.${index}.id`);
    if (!/^\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || seenIds.has(id)) {
      throw new TypeError(`projection.lessons.${index}.id must be a unique stable lesson ID.`);
    }
    seenIds.add(id);
    const lessonOrder = asPositiveInteger(lesson.order, `projection.lessons.${index}.order`);
    if (seenOrders.has(lessonOrder)) throw new TypeError('Lesson ordering must be unique within a version.');
    seenOrders.add(lessonOrder);
    const translationsRecord = asRecord(lesson.translations, `projection.lessons.${index}.translations`);
    const translations: PreparedLesson['translations'] = [];
    for (const [rawLocale, rawTranslation] of Object.entries(translationsRecord)) {
      const locale = asLocale(rawLocale, 'lesson translation key');
      const translation = asRecord(rawTranslation, `lesson translation ${locale}`);
      translations.push({
        locale,
        title: asString(translation.title, `${locale} lesson title`),
        summary: asString(translation.summary, `${locale} lesson summary`),
        content: asString(translation.content, `${locale} lesson content`),
        frontmatter: asRecord(translation.frontmatter, `${locale} lesson frontmatter`),
        sourceHash: assertHash(translation.sourceHash, `${locale} lesson sourceHash`),
      });
    }
    if (!translations.some(({ locale }) => locale === 'en')) {
      throw new TypeError(`Lesson ${id} requires an English translation.`);
    }
    return {
      id,
      order: lessonOrder,
      sourceHash: assertHash(lesson.sourceHash, `lesson ${id} sourceHash`),
      contentRevisionHash: assertHash(lesson.contentRevisionHash, `lesson ${id} contentRevisionHash`),
      translations,
    };
  });

  const assessments = prepareAssessments(
    projection,
    book.id,
    lessons.map(({ id }) => id),
  );

  return { projection, level, order, prerequisites, bookTranslations, lessons, assessments };
}

function prepareAssessments(projection: JsonRecord, bookId: string, lessonIds: string[]): PreparedAssessmentQuestion[] {
  const quizzes = asRecord(projection.quizzes, 'projection.quizzes');
  const quizByLocale: Record<Locale, Map<string, ReturnType<typeof quizSchema.parse>>> = {
    en: new Map(),
    vi: new Map(),
  };
  for (const locale of ['en', 'vi'] as const) {
    const entries = quizzes[locale];
    if (!Array.isArray(entries)) throw new TypeError(`projection.quizzes.${locale} must be an array.`);
    for (const [index, rawEntry] of entries.entries()) {
      const entry = asRecord(rawEntry, `projection.quizzes.${locale}.${index}`);
      const lessonId = asString(entry.lessonId, `projection.quizzes.${locale}.${index}.lessonId`);
      const parsed = quizSchema.parse(entry.assessment);
      if (parsed.lessonId !== lessonId || quizByLocale[locale].has(lessonId)) {
        throw new TypeError(`projection.quizzes.${locale} must contain one matching assessment per lesson.`);
      }
      quizByLocale[locale].set(lessonId, parsed);
    }
    if (quizByLocale[locale].size !== lessonIds.length || lessonIds.some((id) => !quizByLocale[locale].has(id))) {
      throw new TypeError(`projection.quizzes.${locale} must contain exactly one quiz for every synchronized lesson.`);
    }
  }

  const assessmentIds = new Set<string>();
  const prepared: PreparedAssessmentQuestion[] = [];
  for (const lessonId of lessonIds) {
    const english = quizByLocale.en.get(lessonId)!;
    const vietnamese = quizByLocale.vi.get(lessonId)!;
    if (english.id !== vietnamese.id || english.questions.length !== vietnamese.questions.length) {
      throw new TypeError(
        `Lesson quiz ${lessonId} must keep the same assessment ID and question count in both locales.`,
      );
    }
    if (assessmentIds.has(english.id)) throw new TypeError(`Duplicate assessment ID: ${english.id}.`);
    assessmentIds.add(english.id);
    prepared.push(
      ...prepareQuestionPair({
        bookId,
        assessmentId: english.id,
        assessmentKind: 'lesson_quiz',
        englishQuestions: english.questions,
        vietnameseQuestions: vietnamese.questions,
        expectedLessonId: lessonId,
      }),
    );
  }

  const finalTests = asRecord(projection.finalTests, 'projection.finalTests');
  const englishFinal = finalTestSchema.parse(finalTests.en);
  const vietnameseFinal = finalTestSchema.parse(finalTests.vi);
  if (
    englishFinal.id !== vietnameseFinal.id ||
    englishFinal.version !== vietnameseFinal.version ||
    englishFinal.questions.length !== vietnameseFinal.questions.length
  ) {
    throw new TypeError('The final test must keep the same ID, version, and question count in both locales.');
  }
  if (assessmentIds.has(englishFinal.id)) throw new TypeError(`Duplicate assessment ID: ${englishFinal.id}.`);
  assessmentIds.add(englishFinal.id);
  prepared.push(
    ...prepareQuestionPair({
      bookId,
      assessmentId: englishFinal.id,
      assessmentKind: 'book_final',
      englishQuestions: englishFinal.questions,
      vietnameseQuestions: vietnameseFinal.questions,
    }),
  );

  return prepared;
}

function prepareQuestionPair(input: {
  bookId: string;
  assessmentId: string;
  assessmentKind: 'lesson_quiz' | 'book_final';
  englishQuestions: Array<{
    id: string;
    lessonId: string;
    type: 'knowledge' | 'scenario';
    prompt: string;
    options: Array<{ id: string; text: string }>;
    correctOptionId: string;
    explanations: Record<string, string>;
  }>;
  vietnameseQuestions: Array<{
    id: string;
    lessonId: string;
    type: 'knowledge' | 'scenario';
    prompt: string;
    options: Array<{ id: string; text: string }>;
    correctOptionId: string;
    explanations: Record<string, string>;
  }>;
  expectedLessonId?: string;
}): PreparedAssessmentQuestion[] {
  if (input.englishQuestions.length !== input.vietnameseQuestions.length) {
    throw new TypeError(`Assessment ${input.assessmentId} must keep the same question count in both locales.`);
  }
  return input.englishQuestions.map((english, index) => {
    const vietnamese = input.vietnameseQuestions[index];
    if (
      !vietnamese ||
      english.id !== vietnamese.id ||
      english.lessonId !== vietnamese.lessonId ||
      english.type !== vietnamese.type ||
      english.correctOptionId !== vietnamese.correctOptionId ||
      (input.expectedLessonId !== undefined && english.lessonId !== input.expectedLessonId)
    ) {
      throw new TypeError(`Assessment ${input.assessmentId} question ${index + 1} has inconsistent locale identity.`);
    }
    const englishOptions = new Map(english.options.map((option) => [option.id, option]));
    const vietnameseOptions = new Map(vietnamese.options.map((option) => [option.id, option]));
    if (
      englishOptions.size !== 4 ||
      vietnameseOptions.size !== 4 ||
      englishOptions.size !== vietnameseOptions.size ||
      [...englishOptions.keys()].some((id) => !vietnameseOptions.has(id))
    ) {
      throw new TypeError(`Assessment ${input.assessmentId} question ${english.id} has inconsistent option IDs.`);
    }
    const makeOptions = (question: typeof english) =>
      question.options.map((option) => ({
        optionId: option.id,
        text: option.text,
        isCorrect: option.id === question.correctOptionId,
        explanation: question.explanations[option.id]!,
      }));
    return {
      questionId: english.id,
      assessmentId: input.assessmentId,
      assessmentKind: input.assessmentKind,
      bookId: input.bookId,
      lessonId: english.lessonId,
      questionOrder: index + 1,
      questionType: english.type,
      translations: [
        { locale: 'en', prompt: english.prompt, options: makeOptions(english) },
        { locale: 'vi', prompt: vietnamese.prompt, options: makeOptions(vietnamese) },
      ],
    };
  });
}

export function createPostgresContentSyncRepository(pool: Pool, sourceRevision = 'local'): ContentSyncRepository {
  return {
    async persistImmutableVersion(book, contentHash): Promise<PersistImmutableVersionResult> {
      const prepared = prepareBook(book, contentHash);
      const client = await pool.connect();
      try {
        await client.query('begin');
        await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [book.id]);

        const existing = await client.query<{ id: string; version: number }>(
          'select id, version from content_versions where book_id = $1 and content_hash = $2',
          [book.id, contentHash],
        );
        if (existing.rows[0]) {
          await client.query('commit');
          return {
            outcome: 'reused',
            contentVersionId: existing.rows[0].id,
            version: existing.rows[0].version,
          };
        }

        await client.query(
          `insert into books (id, slug, sort_order, level, status, prerequisites)
           values ($1, $2, $3, $4, 'published', $5::jsonb)
           on conflict (id) do update set
             slug = excluded.slug,
             sort_order = excluded.sort_order,
             level = excluded.level,
             status = 'published',
             prerequisites = excluded.prerequisites`,
          [book.id, book.slug, prepared.order, prepared.level, JSON.stringify(prepared.prerequisites)],
        );

        for (const translation of prepared.bookTranslations) {
          await client.query(
            `insert into book_translations (book_id, locale, title, description, roadmap, is_fallback)
             values ($1, $2, $3, $4, $5, false)
             on conflict (book_id, locale) do update set
               title = excluded.title,
               description = excluded.description,
               roadmap = excluded.roadmap,
               is_fallback = excluded.is_fallback`,
            [book.id, translation.locale, translation.title, translation.description, translation.roadmap],
          );
        }

        const nextVersion = await client.query<{ version: number }>(
          'select coalesce(max(version), 0) + 1 as version from content_versions where book_id = $1',
          [book.id],
        );
        const insertedVersion = await client.query<{ id: string }>(
          `insert into content_versions (book_id, version, content_hash, source_revision, snapshot)
           values ($1, $2, $3, $4, $5::jsonb) returning id`,
          [book.id, nextVersion.rows[0].version, contentHash, sourceRevision, JSON.stringify(prepared.projection)],
        );
        const contentVersionId = insertedVersion.rows[0].id;

        for (const lesson of prepared.lessons) {
          const insertedLesson = await client.query<{ id: string }>(
            `insert into lesson_versions
              (content_version_id, lesson_id, lesson_order, source_hash, content_revision_hash)
             values ($1, $2, $3, $4, $5) returning id`,
            [contentVersionId, lesson.id, lesson.order, lesson.sourceHash, lesson.contentRevisionHash],
          );
          const lessonVersionId = insertedLesson.rows[0].id;
          for (const translation of lesson.translations) {
            await client.query(
              `insert into lesson_translations
                (lesson_version_id, locale, title, summary, content, frontmatter, source_hash)
               values ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
              [
                lessonVersionId,
                translation.locale,
                translation.title,
                translation.summary,
                translation.content,
                JSON.stringify(translation.frontmatter),
                translation.sourceHash,
              ],
            );
          }
        }

        for (const question of prepared.assessments) {
          const insertedQuestion = await client.query<{ id: string }>(
            `insert into quiz_question_versions
              (content_version_id, question_id, assessment_id, assessment_kind, book_id, lesson_id, question_order, question_type)
             values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
            [
              contentVersionId,
              question.questionId,
              question.assessmentId,
              question.assessmentKind,
              question.bookId,
              question.lessonId,
              question.questionOrder,
              question.questionType,
            ],
          );
          const questionVersionId = insertedQuestion.rows[0]!.id;
          for (const translation of question.translations) {
            await client.query(
              `insert into quiz_question_translations (question_version_id, locale, prompt)
               values ($1, $2, $3)`,
              [questionVersionId, translation.locale, translation.prompt],
            );
            for (const option of translation.options) {
              await client.query(
                `insert into quiz_option_versions
                  (question_version_id, locale, option_id, text, is_correct, explanation)
                 values ($1, $2, $3, $4, $5, $6)`,
                [
                  questionVersionId,
                  translation.locale,
                  option.optionId,
                  option.text,
                  option.isCorrect,
                  option.explanation,
                ],
              );
            }
          }
        }

        await client.query('commit');
        return { outcome: 'created', contentVersionId, version: nextVersion.rows[0].version };
      } catch (error) {
        await client.query('rollback');
        throw error;
      } finally {
        client.release();
      }
    },
  };
}
