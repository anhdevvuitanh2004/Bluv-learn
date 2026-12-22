import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

type QuizQuestion = {
  id: string;
  prompt: string;
  options: Array<{ id: string; text: string }>;
  correctOptionId: string;
  explanations: Record<string, string>;
};

type Assessment = { questions: QuizQuestion[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isQuizQuestion(value: unknown): value is QuizQuestion {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.prompt !== 'string' ||
    typeof value.correctOptionId !== 'string' ||
    !Array.isArray(value.options) ||
    !isRecord(value.explanations)
  ) {
    return false;
  }

  const options: unknown[] = value.options;
  return (
    options.every((option) => isRecord(option) && typeof option.id === 'string' && typeof option.text === 'string') &&
    Object.values(value.explanations).every((explanation) => typeof explanation === 'string')
  );
}

function parseAssessment(source: string): Assessment {
  const parsed: unknown = JSON.parse(source);
  if (!isRecord(parsed) || !Array.isArray(parsed.questions)) {
    throw new Error('Expected an assessment object with a questions array.');
  }

  const questions: unknown[] = parsed.questions;
  const validQuestions = questions.filter(isQuizQuestion);
  if (validQuestions.length !== questions.length) {
    throw new Error('Expected every assessment question to match the quiz question shape.');
  }

  return { questions: validQuestions };
}

const bookRoot = resolve(process.cwd(), 'content/books/database');

function readLesson(locale: 'en' | 'vi', slug: string): string {
  return readFileSync(resolve(bookRoot, locale, 'lessons', `${slug}.mdx`), 'utf8');
}

function readQuiz(locale: 'en' | 'vi', slug: string): Assessment {
  return parseAssessment(readFileSync(resolve(bookRoot, locale, 'quizzes', `${slug}.json`), 'utf8'));
}

describe('Database editorial clarifications', () => {
  it('describes the ten draft lessons in both roadmaps without implying they are available or missing', () => {
    const manifest = JSON.parse(readFileSync(resolve(bookRoot, 'book.json'), 'utf8')) as {
      lessons: string[];
      status: string;
    };
    expect(manifest.lessons).toHaveLength(10);
    expect(manifest.status).toBe('draft');

    for (const locale of ['en', 'vi'] as const) {
      const roadmap = readFileSync(resolve(bookRoot, locale, 'roadmap.mdx'), 'utf8');
      expect(roadmap).toMatch(locale === 'en' ? /ten .*draft.*lessons/is : /mười .*bài học.*bản nháp/is);
      expect(roadmap).toMatch(locale === 'en' ? /unpublished|not yet published/i : /chưa (được )?xuất bản/i);
      expect(roadmap).not.toMatch(
        locale === 'en'
          ? /one available lesson|remaining curriculum.*not included/i
          : /một bài học.*các bài còn lại.*chưa/i,
      );
    }
  });

  it('uses PostgreSQL 18 references in the shared resource list', () => {
    const resources = JSON.parse(readFileSync(resolve(bookRoot, 'resources.json'), 'utf8')) as {
      resources: Array<{ title: string; url: string }>;
    };
    const postgresResources = resources.resources.filter(
      (resource) => new URL(resource.url).hostname === 'www.postgresql.org',
    );

    expect(postgresResources.length).toBeGreaterThan(0);
    for (const resource of postgresResources) {
      expect(resource.title).toContain('PostgreSQL 18');
      expect(new URL(resource.url).pathname).toMatch(/^\/docs\/18\//);
    }
  });

  it('keeps the Vietnamese lesson and assessments free of accidental English learner nouns and editorial status text', () => {
    const quiz = readFileSync(resolve(bookRoot, 'vi/quizzes/01-relational-foundations.json'), 'utf8');
    const finalTest = readFileSync(resolve(bookRoot, 'vi/final-test.json'), 'utf8');
    const englishLesson = readLesson('en', '01-relational-foundations');
    const vietnameseLesson = readLesson('vi', '01-relational-foundations');

    expect(quiz).toContain('các bản ghi lượt mượn');
    expect(quiz).not.toContain('các hàng loan');
    expect(finalTest).toContain('người học đã đăng nhập yêu cầu bản ghi tiến độ');
    expect(finalTest).not.toContain('Một learner đã đăng nhập yêu cầu bản ghi progress');
    expect(englishLesson).not.toContain('The Vietnamese text is an explicit draft translation.');
    expect(vietnameseLesson).not.toMatch(/Bản tiếng Việt là bản dịch nháp rõ ràng\./);
    expect(vietnameseLesson).not.toMatch(/Cần có biên tập viên tiếng Việt độc lập xem lại trước khi xuất bản\./);
  });

  it('translates the generic course noun in the Vietnamese final-test option', () => {
    const finalTest = parseAssessment(readFileSync(resolve(bookRoot, 'vi/final-test.json'), 'utf8'));
    const question = finalTest.questions.find(({ id }) => id === 'db-final-q04');
    const option = question?.options.find(({ id }) => id === 'db-final-q04-b');

    expect(option?.text).toBe('Đặt mã khóa học (`course_id`) là duy nhất trên toàn bảng đăng ký.');
  });

  it('uses the lesson 05 Vietnamese registration terminology throughout the final test', () => {
    const finalTest = parseAssessment(readFileSync(resolve(bookRoot, 'vi/final-test.json'), 'utf8'));
    const allQuestionCopy = finalTest.questions
      .flatMap(({ prompt, options, explanations }) => [
        prompt,
        ...options.map(({ text }) => text),
        ...Object.values(explanations),
      ])
      .join('\n');
    const enrollmentQuestion = finalTest.questions.find(({ id }) => id === 'db-final-q04');
    const normalizationQuestion = finalTest.questions.find(({ id }) => id === 'db-final-q10');

    expect(allQuestionCopy).not.toMatch(/\bghi danh\b/i);
    expect(enrollmentQuestion?.prompt).toContain('đăng ký tối đa một lần');
    expect(normalizationQuestion?.prompt).toContain('lượt đăng ký');
  });

  it('uses consistent Vietnamese terms for course and learner prose in the final test', () => {
    const finalTest = parseAssessment(readFileSync(resolve(bookRoot, 'vi/final-test.json'), 'utf8'));
    const enrollmentQuestion = finalTest.questions.find(({ id }) => id === 'db-final-q04');
    const normalizationQuestion = finalTest.questions.find(({ id }) => id === 'db-final-q10');

    expect(enrollmentQuestion?.explanations['db-final-q04-b']).toBe(
      'Chỉ định danh khóa học duy nhất sẽ cấm nhiều người học cùng tham gia một khóa.',
    );
    expect(normalizationQuestion?.options.find(({ id }) => id === 'db-final-q10-d')?.text).toContain('mã khóa học');
    expect(normalizationQuestion?.options.find(({ id }) => id === 'db-final-q10-d')?.text).not.toMatch(/course\s+ID/i);
    expect(normalizationQuestion?.explanations['db-final-q10-b']).toContain('Người học');
    expect(normalizationQuestion?.explanations['db-final-q10-b']).not.toContain('Learner');
    expect(normalizationQuestion?.explanations['db-final-q10-d']).toMatch(/\bcourse_id\b/);
  });

  it('uses Vietnamese progress terms in the access-boundary quiz', () => {
    const quiz = readQuiz('vi', '08-safe-inputs-and-access-boundaries');
    const validationQuestion = quiz.questions.find(({ id }) => id === 'db08-q02');
    const progressRecordQuestion = quiz.questions.find(({ id }) => id === 'db08-q04');
    const ownershipQuestion = quiz.questions.find(({ id }) => id === 'db08-q06');
    const ownershipCopy = [
      ownershipQuestion?.prompt ?? '',
      ...(ownershipQuestion?.options.map(({ text }) => text) ?? []),
    ].join('\n');
    const progressRecordCopy = [
      validationQuestion?.prompt ?? '',
      ...(validationQuestion?.options.map(({ text }) => text) ?? []),
      ...Object.values(validationQuestion?.explanations ?? {}),
      progressRecordQuestion?.prompt ?? '',
      ...(progressRecordQuestion?.options.map(({ text }) => text) ?? []),
      ...Object.values(progressRecordQuestion?.explanations ?? {}),
    ].join('\n');

    expect(progressRecordQuestion?.prompt).toContain('bản ghi tiến độ P2');
    expect(progressRecordQuestion?.prompt).not.toMatch(/progress\s+record/i);
    expect(validationQuestion?.options.find(({ id }) => id === 'db08-q02-a')?.text).toMatch(/mã tiến độ/i);
    expect(validationQuestion?.options.find(({ id }) => id === 'db08-q02-a')?.text).toContain('bản ghi');
    expect(progressRecordCopy).not.toMatch(/\b(?:progress|record)\b/i);
    expect(progressRecordQuestion?.options.find(({ id }) => id === 'db08-q04-b')?.text).toContain('userId');
    expect(progressRecordQuestion?.options.find(({ id }) => id === 'db08-q04-b')?.text).toContain('U2');
    expect(progressRecordQuestion?.options.find(({ id }) => id === 'db08-q04-b')?.text).toContain('P2');
    expect(ownershipQuestion?.prompt).toContain('Truy vấn tiến độ riêng tư');
    expect(ownershipCopy).not.toMatch(/\bprogress\b/i);
  });

  it('states explicitly that lesson 01 has no prerequisites in both locales', () => {
    for (const locale of ['en', 'vi'] as const) {
      const frontmatter = readLesson(locale, '01-relational-foundations').match(/^---\n([\s\S]*?)\n---/m)?.[1];

      expect(frontmatter, `${locale} lesson 01 frontmatter`).toMatch(/^prerequisites: \["none"\]$/m);
    }
  });

  it('states the at-most-one enrollment-per-pair rule in the lesson 05 quiz', () => {
    const expectedRule = {
      en: /at most one enrollment per learner\/course pair/i,
      vi: /mỗi cặp người học[-–]khóa học chỉ có tối đa một lượt đăng ký/i,
    } as const;

    for (const locale of ['en', 'vi'] as const) {
      const question = readQuiz(locale, '05-normalization').questions.find(({ id }) => id === 'db05-q03');
      expect(question, `${locale} db05-q03`).toBeDefined();
      const correctOption = question?.options.find(({ id }) => id === question.correctOptionId);
      const correctExplanation = question?.explanations[question.correctOptionId] ?? '';

      expect(`${correctOption?.text ?? ''}\n${correctExplanation}`, `${locale} enrollment key rule`).toMatch(
        expectedRule[locale],
      );
    }
  });

  it('names and checks the PostgreSQL contract operation in lesson 09', () => {
    const operation = 'ALTER TABLE course ALTER COLUMN slug SET NOT NULL';
    const nullCheck = 'SELECT count(*) FROM course WHERE slug IS NULL';

    for (const locale of ['en', 'vi'] as const) {
      const lesson = readLesson(locale, '09-migrations-and-compatibility');
      const checkableResult = lesson.split('<h2 id="checkable-result">')[1]?.split('<h2')[0] ?? '';

      expect(lesson, `${locale} required contract operation`).toContain(operation);
      expect(checkableResult, `${locale} checked null invariant`).toContain(nullCheck);
      expect(checkableResult, `${locale} PostgreSQL version and lock review`).toMatch(
        locale === 'en'
          ? /PostgreSQL version.*lock|lock.*PostgreSQL version/is
          : /phiên bản PostgreSQL.*khóa|khóa.*phiên bản PostgreSQL/is,
      );
    }
  });
});
