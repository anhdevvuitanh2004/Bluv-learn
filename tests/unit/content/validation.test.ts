import { describe, expect, it } from 'vitest';
import { chmod, cp, mkdir, mkdtemp, readFile, realpath, rm, symlink, unlink, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { loadDocumentedSourceHashWaivers, runContentValidation } from '../../../scripts/content-validation.mjs';

type ValidationAssessment = {
  id?: string;
  version?: string;
  questions: Array<{
    id: string;
    lessonId: string;
    type: string;
    options: Array<{ id: string }>;
    correctOptionId: string;
    explanations: Record<string, string>;
  }>;
};

const requiredDatabaseSections = [
  ['outcomes', 'Learning outcomes', 'Mục tiêu học tập'],
  ['concepts-mental-model', 'Concepts and mental model', 'Khái niệm và mô hình tư duy'],
  ['contextual-worked-example', 'Contextual worked example', 'Ví dụ có ngữ cảnh'],
  ['guided-practice', 'Guided practice', 'Thực hành có hướng dẫn'],
  ['checkable-result', 'Checkable result', 'Kết quả có thể kiểm tra'],
  ['pitfalls-diagnosis', 'Pitfalls and diagnosis', 'Lỗi thường gặp và chẩn đoán'],
  ['recap-reflection', 'Recap and reflection', 'Ôn tập và suy ngẫm'],
  ['working-with-ai-agents', 'Working with AI agents', 'Làm việc với AI agent'],
  ['sources', 'Sources', 'Nguồn'],
] as const;

type DatabaseSectionFixtureOptions = {
  omitId?: string;
  duplicateId?: string;
  order?: readonly string[];
  invalidSection?: { id: string; content: 'empty' | 'code-only' | 'markup-only' };
  fabricatedSources?: boolean;
  fabricateOnlyNonRenderedIds?: 'inline-code' | 'pre' | 'code' | 'comment';
};

function databaseLessonBody(locale: 'en' | 'vi', options: DatabaseSectionFixtureOptions = {}): string {
  const headings = new Map<string, string>(
    requiredDatabaseSections.map(([id, english, vietnamese]) => [id, locale === 'en' ? english : vietnamese]),
  );
  const ids = [...(options.order ?? requiredDatabaseSections.map(([id]) => id))].filter((id) => id !== options.omitId);
  if (options.duplicateId) {
    const index = ids.indexOf(options.duplicateId);
    if (index !== -1) ids.splice(index + 1, 0, options.duplicateId);
  }
  const prose = Array.from(
    { length: 6 },
    () =>
      'This explanation helps learners reason through each decision before they continue to the next practical step.',
  ).join(' ');
  if (options.fabricateOnlyNonRenderedIds) {
    const fakeHeadings = requiredDatabaseSections.map(([id]) => `<h2 id="${id}">Fabricated section</h2>`).join('\n');
    const fabricated = {
      'inline-code': `\`${fakeHeadings}\``,
      pre: `<pre>\n${fakeHeadings}\n</pre>`,
      code: `<code>\n${fakeHeadings}\n</code>`,
      comment: `<!--\n${fakeHeadings}\n-->`,
    }[options.fabricateOnlyNonRenderedIds];
    return `<p>${prose}</p>\n\n${fabricated}`;
  }
  const sections = ids.map((id) => {
    const title = headings.get(id) ?? id;
    let body = `<p>${prose}</p>`;
    if (id === 'sources') {
      body = options.fabricatedSources
        ? '- [Placeholder reference](https://example.com/fake-source)'
        : '- [PostgreSQL 17 documentation](https://www.postgresql.org/docs/17/ddl-basics.html) — table structure and column types.';
    }
    if (options.invalidSection?.id === id) {
      body = {
        empty: '',
        'code-only': '```sql\nSELECT 1;\n```',
        'markup-only': [
          ...Array.from({ length: 12 }, () => '## A heading with several descriptive-looking words'),
          ...Array.from({ length: 12 }, () => 'https://docs.example.test/reference/a-long-descriptive-source-name'),
          ...Array.from(
            { length: 12 },
            () => '<div data-label="these attributes contain many descriptive looking words"></div>',
          ),
        ].join('\n'),
      }[options.invalidSection.content];
    }
    return `<h2 id="${id}">${title}</h2>\n\n${body}`;
  });
  const outcomesIndex = sections.findIndex((section) => section.includes('id="outcomes"'));
  if (outcomesIndex !== -1 && !options.omitId) {
    sections.splice(
      outcomesIndex + (options.duplicateId === 'outcomes' ? 2 : 1),
      0,
      `<h2 id="setup-disposable-session">${locale === 'en' ? 'Set up a disposable session' : 'Thiết lập phiên dùng một lần'}</h2>\n\n<p>${prose}</p>`,
    );
  }
  return sections.join('\n\n');
}

async function validateDatabaseSectionFixture(options: DatabaseSectionFixtureOptions = {}) {
  const directory = await copyValidationFixture();
  try {
    const manifestPath = join(directory, 'book.json');
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as { slug: string; lessons: string[] };
    await writeFile(manifestPath, JSON.stringify({ ...manifest, slug: 'database' }));
    for (const locale of ['en', 'vi'] as const) {
      for (const lessonId of manifest.lessons) {
        const path = join(directory, `${locale}/lessons/${lessonId}.mdx`);
        const source = await readFile(path, 'utf8');
        const frontmatter = source.match(/^---[\s\S]*?---\n/)?.[0];
        if (!frontmatter) throw new Error('The validation fixture must retain valid frontmatter.');
        const lessonOptions = lessonId === '01-introduction' ? options : {};
        await writeFile(path, `${frontmatter}\n${databaseLessonBody(locale, lessonOptions)}\n`);
      }
    }
    await refreshVietnameseSourceHashes(directory);
    return await runTempValidation(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function copyValidationFixture() {
  const directory = await mkdtemp(join(await realpath(tmpdir()), 'bluv-s0-content-validation-'));
  await cp(resolve('tests/fixtures/content/validation-book'), directory, { recursive: true });
  await writeFile(join(directory, 'en/roadmap.mdx'), '# Validation roadmap\n');
  return directory;
}

type TempValidationOptions = {
  promote?: boolean;
  trustedRoot?: string;
  sourceHashWaivers?: Array<Record<string, string>>;
};

async function runTempValidation(directory: string, options: TempValidationOptions = {}) {
  const trustedRoot = options?.trustedRoot ?? (await realpath(dirname(resolve(directory))));
  return runContentValidation(directory, { ...options, trustedRoot });
}

async function refreshVietnameseSourceHashes(directory: string) {
  const manifest = JSON.parse(await readFile(join(directory, 'book.json'), 'utf8')) as { lessons: string[] };
  for (const lessonId of manifest.lessons) {
    const english = await readFile(join(directory, `en/lessons/${lessonId}.mdx`), 'utf8');
    const expected = createHash('sha256').update(english.replace(/\r\n?/g, '\n'), 'utf8').digest('hex');
    const translatedPath = join(directory, `vi/lessons/${lessonId}.mdx`);
    const translated = await readFile(translatedPath, 'utf8');
    await writeFile(translatedPath, translated.replace(/sourceHash: "[a-f0-9]{64}"/, `sourceHash: "${expected}"`));
  }
}

async function mutateAssessment(
  directory: string,
  locale: 'en' | 'vi',
  mutation: (assessment: ValidationAssessment) => void,
) {
  const path = join(directory, `${locale}/final-test.json`);
  const assessment = JSON.parse(await readFile(path, 'utf8')) as ValidationAssessment;
  mutation(assessment);
  await writeFile(path, JSON.stringify(assessment));
  return runTempValidation(directory);
}

async function mutateLessonQuiz(
  directory: string,
  locale: 'en' | 'vi',
  mutation: (quiz: ValidationAssessment & { id: string; lessonId: string }) => void,
) {
  const path = join(directory, `${locale}/quizzes/01-introduction.json`);
  const quiz = JSON.parse(await readFile(path, 'utf8')) as ValidationAssessment & { id: string; lessonId: string };
  mutation(quiz);
  await writeFile(path, JSON.stringify(quiz));
  return runTempValidation(directory);
}

async function mutateBothLessonQuizzes(
  directory: string,
  mutation: (quiz: ValidationAssessment & { id: string; lessonId: string }) => void,
) {
  for (const locale of ['en', 'vi'] as const) {
    const path = join(directory, `${locale}/quizzes/01-introduction.json`);
    const quiz = JSON.parse(await readFile(path, 'utf8')) as ValidationAssessment & { id: string; lessonId: string };
    mutation(quiz);
    await writeFile(path, JSON.stringify(quiz));
  }
  return runTempValidation(directory);
}

async function mutateBothFinalTests(directory: string, mutation: (assessment: ValidationAssessment) => void) {
  for (const locale of ['en', 'vi'] as const) {
    const path = join(directory, `${locale}/final-test.json`);
    const assessment = JSON.parse(await readFile(path, 'utf8')) as ValidationAssessment;
    mutation(assessment);
    await writeFile(path, JSON.stringify(assessment));
  }
  return runTempValidation(directory);
}

describe('content validation', () => {
  it('rejects a lesson id reused across two book manifests, including drafts', async () => {
    const trustedRoot = await mkdtemp(join(await realpath(tmpdir()), 'bluv-s0-global-lesson-id-root-'));
    const booksRoot = join(trustedRoot, 'books');
    const firstBook = join(booksRoot, 'first-book');
    const secondBook = join(booksRoot, 'second-book');
    try {
      await mkdir(booksRoot, { recursive: true });
      await cp(resolve('tests/fixtures/content/validation-book'), firstBook, { recursive: true });
      await cp(resolve('tests/fixtures/content/validation-book'), secondBook, { recursive: true });
      for (const [directory, id, slug] of [
        [firstBook, 'first-book', 'first-book'],
        [secondBook, 'second-book', 'second-book'],
      ] as const) {
        const manifestPath = join(directory, 'book.json');
        const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
        await writeFile(manifestPath, JSON.stringify({ ...manifest, id, slug }));
      }

      const result = await runContentValidation(booksRoot, { trustedRoot });

      expect(result.errors.join('\n')).toContain(
        'books/second-book/book.json: lesson id 01-introduction is already used in books/first-book/book.json.',
      );
    } finally {
      await rm(trustedRoot, { recursive: true, force: true });
    }
  });

  it('accepts the complete validation-only bilingual fixture and counts stale hashes as warnings', async () => {
    const directory = await copyValidationFixture();
    try {
      const result = await runTempValidation(directory);
      expect(result.errors).toEqual([]);
      expect(result.warnings).toHaveLength(1);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('accepts the bilingual Database stable section IDs in canonical order', async () => {
    const result = await validateDatabaseSectionFixture();

    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  it('rejects a missing required Database section', async () => {
    const result = await validateDatabaseSectionFixture({ omitId: 'checkable-result' });
    const errors = result.errors.join('\n');

    expect(errors).toContain('en/lessons/01-introduction.mdx: missing required section id "checkable-result".');
    expect(errors).toContain('vi/lessons/01-introduction.mdx: missing required section id "checkable-result".');
  });

  it('rejects all nine required Database IDs fabricated inside inline code spans', async () => {
    const result = await validateDatabaseSectionFixture({ fabricateOnlyNonRenderedIds: 'inline-code' });
    const errors = result.errors.join('\n');

    for (const [id] of requiredDatabaseSections) {
      expect(errors).toContain(`en/lessons/01-introduction.mdx: missing required section id "${id}".`);
      expect(errors).toContain(`vi/lessons/01-introduction.mdx: missing required section id "${id}".`);
    }
  });

  it.each(['pre', 'code', 'comment'] as const)(
    'rejects required Database IDs fabricated inside raw HTML %s content',
    async (fabricatedContent) => {
      const result = await validateDatabaseSectionFixture({ fabricateOnlyNonRenderedIds: fabricatedContent });
      const errors = result.errors.join('\n');

      for (const [id] of requiredDatabaseSections) {
        expect(errors).toContain(`en/lessons/01-introduction.mdx: missing required section id "${id}".`);
        expect(errors).toContain(`vi/lessons/01-introduction.mdx: missing required section id "${id}".`);
      }
    },
  );

  it('rejects duplicate required Database section IDs', async () => {
    const result = await validateDatabaseSectionFixture({ duplicateId: 'outcomes' });
    const errors = result.errors.join('\n');

    expect(errors).toContain('en/lessons/01-introduction.mdx: duplicate required section id "outcomes".');
    expect(errors).toContain('vi/lessons/01-introduction.mdx: duplicate required section id "outcomes".');
  });

  it('rejects required Database sections that are out of canonical order', async () => {
    const order = requiredDatabaseSections.map(([id]) => id);
    [order[1], order[2]] = [order[2], order[1]];
    const result = await validateDatabaseSectionFixture({ order });
    const errors = result.errors.join('\n');

    expect(errors).toContain('en/lessons/01-introduction.mdx: required section ids must appear in canonical S1 order.');
    expect(errors).toContain('vi/lessons/01-introduction.mdx: required section ids must appear in canonical S1 order.');
  });

  it.each(
    [
      'outcomes',
      'concepts-mental-model',
      'contextual-worked-example',
      'guided-practice',
      'checkable-result',
      'pitfalls-diagnosis',
      'recap-reflection',
      'working-with-ai-agents',
    ].flatMap((id) => (['empty', 'code-only'] as const).map((content) => [id, content] as const)),
  )('rejects %s with %s content in both Database lesson locales', async (id, content) => {
    const result = await validateDatabaseSectionFixture({ invalidSection: { id, content } });
    const errors = result.errors.join('\n');

    expect(errors).toMatch(
      new RegExp(
        `en/lessons/01-introduction\\.mdx: section "${id}" requires at least \\d+ words of substantive prose \\(found 0\\)\\.`,
      ),
    );
    expect(errors).toMatch(
      new RegExp(
        `vi/lessons/01-introduction\\.mdx: section "${id}" requires at least \\d+ words of substantive prose \\(found 0\\)\\.`,
      ),
    );
  });

  it('does not count headings, URLs, or raw HTML attributes as teaching prose', async () => {
    const result = await validateDatabaseSectionFixture({
      invalidSection: { id: 'outcomes', content: 'markup-only' },
    });
    const errors = result.errors.join('\n');

    expect(errors).toContain('en/lessons/01-introduction.mdx: section "outcomes" requires at least');
    expect(errors).toContain('vi/lessons/01-introduction.mdx: section "outcomes" requires at least');
  });

  it.each(['empty', 'code-only'] as const)('rejects a %s Database sources section', async (content) => {
    const result = await validateDatabaseSectionFixture({ invalidSection: { id: 'sources', content } });
    const errors = result.errors.join('\n');

    expect(errors).toContain(
      'en/lessons/01-introduction.mdx: section "sources" requires at least one valid citation or link.',
    );
    expect(errors).toContain(
      'vi/lessons/01-introduction.mdx: section "sources" requires at least one valid citation or link.',
    );
  });

  it('rejects a fabricated placeholder source link', async () => {
    const result = await validateDatabaseSectionFixture({ fabricatedSources: true });
    const errors = result.errors.join('\n');

    expect(errors).toContain(
      'en/lessons/01-introduction.mdx: section "sources" contains an invalid or placeholder citation.',
    );
    expect(errors).toContain(
      'vi/lessons/01-introduction.mdx: section "sources" contains an invalid or placeholder citation.',
    );
  });

  it('requires exactly 20 final-test questions', async () => {
    const directory = await copyValidationFixture();
    try {
      const result = await mutateAssessment(directory, 'en', (assessment) => assessment.questions.pop());
      expect(result.errors.join('\n')).toMatch(/en\/final-test\.json.*questions/);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('requires every lesson to have balanced final-test coverage', async () => {
    const directory = await copyValidationFixture();
    try {
      const result = await mutateAssessment(directory, 'en', (assessment) => {
        assessment.questions.forEach((question: { lessonId: string }) => (question.lessonId = '01-introduction'));
      });
      expect(result.errors.join('\n')).toContain(
        'each lesson must be represented and question counts may differ by at most one',
      );
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('requires at least 30 percent scenario questions', async () => {
    const directory = await copyValidationFixture();
    try {
      const result = await mutateAssessment(directory, 'en', (assessment) => {
        assessment.questions.slice(0, 15).forEach((question: { type: string }) => (question.type = 'knowledge'));
      });
      expect(result.errors.join('\n')).toContain('at least 30% of questions must be scenarios');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('requires exactly four options per final-test question', async () => {
    const directory = await copyValidationFixture();
    try {
      const result = await mutateAssessment(directory, 'en', (assessment) => assessment.questions[0].options.pop());
      expect(result.errors.join('\n')).toMatch(/en\/final-test\.json: questions\.0\.options/);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('requires the correct option id to identify an option', async () => {
    const directory = await copyValidationFixture();
    try {
      const result = await mutateAssessment(
        directory,
        'en',
        (assessment) => (assessment.questions[0].correctOptionId = 'missing-option'),
      );
      expect(result.errors.join('\n')).toContain('Correct option id must match an option.');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('requires an explanation for every final-test option', async () => {
    const directory = await copyValidationFixture();
    try {
      const result = await mutateAssessment(directory, 'en', (assessment) => {
        delete assessment.questions[0].explanations['option-a'];
      });
      expect(result.errors.join('\n')).toContain('Each option needs an explanation.');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('requires locale-stable final-test question ids and correct option ids', async () => {
    const directory = await copyValidationFixture();
    try {
      const questionIdMismatch = await mutateAssessment(directory, 'vi', (assessment) => {
        assessment.questions[0].id = 'different-question-id';
      });
      expect(questionIdMismatch.errors.join('\n')).toContain(
        'final-test: question 1 has different locale-stable ids or correct option.',
      );

      const correctIdMismatch = await mutateAssessment(directory, 'vi', (assessment) => {
        assessment.questions[0].correctOptionId = 'option-a';
      });
      expect(correctIdMismatch.errors.join('\n')).toContain(
        'final-test: question 1 has different locale-stable ids or correct option.',
      );
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('requires unique question ids within each locale lesson quiz', async () => {
    const directory = await copyValidationFixture();
    try {
      const result = await mutateBothLessonQuizzes(directory, (quiz) => {
        quiz.questions[1].id = quiz.questions[0].id;
      });
      const errors = result.errors.join('\n');
      expect(errors).toContain(
        'en/quizzes/01-introduction.json: questions.1.id: Question ids must be unique within an assessment.',
      );
      expect(errors).toContain(
        'vi/quizzes/01-introduction.json: questions.1.id: Question ids must be unique within an assessment.',
      );
      expect(errors).not.toContain('different locale-stable ids or correct option');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('requires unique question ids within each locale final test', async () => {
    const directory = await copyValidationFixture();
    try {
      const result = await mutateBothFinalTests(directory, (assessment) => {
        assessment.questions[1].id = assessment.questions[0].id;
      });
      const errors = result.errors.join('\n');
      expect(errors).toContain('en/final-test.json: questions.1.id: Question ids must be unique within an assessment.');
      expect(errors).toContain('vi/final-test.json: questions.1.id: Question ids must be unique within an assessment.');
      expect(errors).not.toContain('different locale-stable ids or correct option');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('requires question ids to remain unique across assessments in each locale', async () => {
    const directory = await copyValidationFixture();
    try {
      for (const locale of ['en', 'vi'] as const) {
        const quizPath = join(directory, `${locale}/quizzes/01-introduction.json`);
        const finalTestPath = join(directory, `${locale}/final-test.json`);
        const quiz = JSON.parse(await readFile(quizPath, 'utf8')) as ValidationAssessment;
        const finalTest = JSON.parse(await readFile(finalTestPath, 'utf8')) as ValidationAssessment;
        quiz.questions[0].id = finalTest.questions[0].id;
        await writeFile(quizPath, JSON.stringify(quiz));
      }

      const result = await runTempValidation(directory);
      const errors = result.errors.join('\n');
      expect(errors).toContain(
        'en/final-test.json: question id final-q-01 is already used in en/quizzes/01-introduction.json.',
      );
      expect(errors).toContain(
        'vi/final-test.json: question id final-q-01 is already used in vi/quizzes/01-introduction.json.',
      );
      expect(errors).not.toContain('different locale-stable ids or correct option');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it.each([
    ['English locale root', 'en', /en.*published book requires valid English content/i],
    [
      'English manifest lesson',
      'en/lessons/01-introduction.mdx',
      /en\/lessons\/01-introduction\.mdx.*English lesson is missing/i,
    ],
    ['Vietnamese locale root', 'vi', /vi.*published book requires valid Vietnamese content/i],
    ['Vietnamese metadata', 'vi/book.meta.json', /vi\/book\.meta\.json.*Vietnamese metadata/i],
    [
      'Vietnamese manifest lesson',
      'vi/lessons/01-introduction.mdx',
      /vi\/lessons\/01-introduction\.mdx.*Vietnamese lesson is missing/i,
    ],
    [
      'Vietnamese lesson quiz',
      'vi/quizzes/01-introduction.json',
      /vi\/quizzes\/01-introduction\.json.*Vietnamese quiz is missing/i,
    ],
    ['Vietnamese final test', 'vi/final-test.json', /vi\/final-test\.json.*Vietnamese final test is missing/i],
  ])('rejects published content missing its %s', async (_case, relativePath, expectedError) => {
    const directory = await copyValidationFixture();
    try {
      await refreshVietnameseSourceHashes(directory);
      const manifestPath = join(directory, 'book.json');
      const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
      await writeFile(manifestPath, JSON.stringify({ ...manifest, status: 'published' }));
      const missingPath = join(directory, relativePath);
      if (relativePath === 'en' || relativePath === 'vi') await rm(missingPath, { recursive: true });
      else await unlink(missingPath);

      const result = await runTempValidation(directory);
      expect(result.errors.join('\n')).toMatch(expectedError);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it.each([
    ['Vietnamese locale root', 'vi', /vi.*published book requires valid Vietnamese content/i],
    ['Vietnamese metadata', 'vi/book.meta.json', /vi\/book\.meta\.json.*Vietnamese metadata/i],
    [
      'Vietnamese manifest lesson',
      'vi/lessons/01-introduction.mdx',
      /vi\/lessons\/01-introduction\.mdx.*Vietnamese lesson is missing/i,
    ],
    [
      'Vietnamese lesson quiz',
      'vi/quizzes/01-introduction.json',
      /vi\/quizzes\/01-introduction\.json.*Vietnamese quiz is missing/i,
    ],
    ['Vietnamese final test', 'vi/final-test.json', /vi\/final-test\.json.*Vietnamese final test is missing/i],
  ])('rejects draft promotion when its %s is missing', async (_case, relativePath, expectedError) => {
    const directory = await copyValidationFixture();
    try {
      await refreshVietnameseSourceHashes(directory);
      const manifestPath = join(directory, 'book.json');
      const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
      await writeFile(manifestPath, JSON.stringify({ ...manifest, status: 'draft' }));
      const missingPath = join(directory, relativePath);
      if (relativePath === 'vi') await rm(missingPath, { recursive: true });
      else await unlink(missingPath);

      const result = await runTempValidation(directory, { promote: true });
      expect(result.errors.join('\n')).toMatch(expectedError);
      expect(result.warnings).toEqual([]);
      expect(result.errors.join('\n')).not.toMatch(/stale sourceHash/i);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it.each([
    ['published validation', 'published', false],
    ['draft promotion', 'draft', true],
  ] as const)('rejects malformed Vietnamese book metadata during %s', async (_mode, status, promote) => {
    const directory = await copyValidationFixture();
    try {
      await refreshVietnameseSourceHashes(directory);
      const manifestPath = join(directory, 'book.json');
      const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
      await writeFile(manifestPath, JSON.stringify({ ...manifest, status }));
      const metadataPath = join(directory, 'vi/book.meta.json');
      await writeFile(metadataPath, '{"title":');

      const result = await runTempValidation(directory, { promote });
      expect(result.errors.join('\n')).toMatch(/vi\/book\.meta\.json: invalid JSON/i);
      expect(result.warnings).toEqual([]);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it.each([
    ['published validation', 'published', false],
    ['draft promotion', 'draft', true],
  ] as const)('rejects schema-invalid Vietnamese book metadata during %s', async (_mode, status, promote) => {
    const directory = await copyValidationFixture();
    try {
      await refreshVietnameseSourceHashes(directory);
      const manifestPath = join(directory, 'book.json');
      const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
      await writeFile(manifestPath, JSON.stringify({ ...manifest, status }));
      const metadataPath = join(directory, 'vi/book.meta.json');
      await writeFile(metadataPath, JSON.stringify({ title: '', description: 42 }));

      const result = await runTempValidation(directory, { promote });
      expect(result.errors.join('\n')).toMatch(/vi\/book\.meta\.json: (?:title|description)/i);
      expect(result.errors.join('\n')).not.toMatch(/required valid Vietnamese content/i);
      expect(result.warnings).toEqual([]);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it.each([
    ['published validation', 'published', false],
    ['draft promotion', 'draft', true],
  ] as const)('accepts bilingual %s without a Vietnamese roadmap', async (_mode, status, promote) => {
    const directory = await copyValidationFixture();
    try {
      await refreshVietnameseSourceHashes(directory);
      const manifestPath = join(directory, 'book.json');
      const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
      await writeFile(manifestPath, JSON.stringify({ ...manifest, status }));
      await rm(join(directory, 'vi/roadmap.mdx'), { force: true });

      const result = await runTempValidation(directory, { promote });
      expect(result.errors).toEqual([]);
      expect(result.warnings).toEqual([]);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('allows ordinary draft authoring validation without an English roadmap', async () => {
    const directory = await copyValidationFixture();
    try {
      await unlink(join(directory, 'en/roadmap.mdx'));
      const result = await runTempValidation(directory);
      expect(result.errors).toEqual([]);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it.each([
    ['published validation', 'published', false, 'missing'],
    ['published validation', 'published', false, 'empty'],
    ['draft promotion', 'draft', true, 'missing'],
    ['draft promotion', 'draft', true, 'empty'],
  ] as const)('rejects a missing or empty English roadmap for %s', async (_label, status, promote, roadmapState) => {
    const directory = await copyValidationFixture();
    try {
      const manifestPath = join(directory, 'book.json');
      const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
      await writeFile(manifestPath, JSON.stringify({ ...manifest, status }));
      const roadmapPath = join(directory, 'en/roadmap.mdx');
      if (roadmapState === 'missing') await unlink(roadmapPath);
      else await writeFile(roadmapPath, ' \n\t');

      const result = await runTempValidation(directory, { promote });
      expect(result.errors.join('\n')).toMatch(/en\/roadmap\.mdx.*(?:regular|nonempty) English roadmap/i);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it.each([
    ['published validation', 'published', false],
    ['draft promotion', 'draft', true],
  ] as const)('rejects a non-regular English roadmap during %s', async (_label, status, promote) => {
    const directory = await copyValidationFixture();
    try {
      const manifestPath = join(directory, 'book.json');
      const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
      await writeFile(manifestPath, JSON.stringify({ ...manifest, status }));
      const roadmapPath = join(directory, 'en/roadmap.mdx');
      await unlink(roadmapPath);
      await mkdir(roadmapPath);

      const result = await runTempValidation(directory, { promote });
      expect(result.errors.join('\n')).toContain(`${roadmapPath}: publication requires a regular English roadmap.`);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  for (const [mode, status, promote] of [
    ['published validation', 'published', false],
    ['draft promotion', 'draft', true],
  ] as const) {
    it.skipIf(typeof process.getuid === 'function' && process.getuid() === 0)(
      `reports a controlled read failure for a regular English roadmap during ${mode}`,
      async () => {
        const directory = await copyValidationFixture();
        const roadmapPath = join(directory, 'en/roadmap.mdx');
        try {
          const manifestPath = join(directory, 'book.json');
          const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
          await writeFile(manifestPath, JSON.stringify({ ...manifest, status }));
          await chmod(roadmapPath, 0);

          const result = await runTempValidation(directory, { promote });
          expect(result.errors.join('\n')).toContain(
            `${roadmapPath}: publication requires a readable English roadmap.`,
          );
        } finally {
          await chmod(roadmapPath, 0o600);
          await rm(directory, { recursive: true, force: true });
        }
      },
    );
  }

  it('rejects files that are not listed in the content manifest', async () => {
    const directory = await copyValidationFixture();
    try {
      await writeFile(join(directory, 'en/lessons/99-unlisted.mdx'), 'unlisted content');
      const result = await runTempValidation(directory);
      expect(result.errors.join('\n')).toMatch(/99-unlisted\.mdx.*unlisted content file/i);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('rejects a symlinked top-level book entry in directory validation mode', async () => {
    const trustedRoot = await mkdtemp(join(tmpdir(), 'bluv-s0-validator-book-link-'));
    const booksRoot = join(trustedRoot, 'books');
    const realBook = join(trustedRoot, 'outside/validation-fixture');
    try {
      await mkdir(booksRoot, { recursive: true });
      await cp(resolve('tests/fixtures/content/validation-book'), realBook, { recursive: true });
      await writeFile(join(realBook, 'book.json'), '{"outsideReadSentinel":0,"outsideReadSentinel":1}');
      await symlink(realBook, join(booksRoot, 'validation-fixture'), 'dir');

      const result = await runContentValidation(booksRoot, { trustedRoot });
      expect(result.errors.join('\n')).toMatch(/symbolic link|symlinked content (?:path|root or book path)/i);
      expect(result.errors.join('\n')).not.toContain('outsideReadSentinel');
    } finally {
      await rm(trustedRoot, { recursive: true, force: true });
    }
  });

  it('rejects a symlinked direct-book root', async () => {
    const trustedRoot = await mkdtemp(join(tmpdir(), 'bluv-s0-validator-direct-link-'));
    const realBook = join(trustedRoot, 'real/validation-fixture');
    const linkedBook = join(trustedRoot, 'book-link');
    try {
      await cp(resolve('tests/fixtures/content/validation-book'), realBook, { recursive: true });
      await writeFile(join(realBook, 'book.json'), '{"outsideReadSentinel":0,"outsideReadSentinel":1}');
      await symlink(realBook, linkedBook, 'dir');

      const result = await runContentValidation(linkedBook, { trustedRoot });
      expect(result.errors.join('\n')).toMatch(/symlinked content root/i);
      expect(result.errors.join('\n')).not.toContain('outsideReadSentinel');
    } finally {
      await rm(trustedRoot, { recursive: true, force: true });
    }
  });

  it('rejects a symlinked direct-book manifest without reading outside content', async () => {
    const trustedRoot = await mkdtemp(join(tmpdir(), 'bluv-s0-validator-manifest-link-'));
    const directBook = join(trustedRoot, 'book');
    const outsideManifest = join(trustedRoot, 'outside/book.json');
    try {
      await mkdir(directBook, { recursive: true });
      await mkdir(join(trustedRoot, 'outside'));
      await writeFile(outsideManifest, '{"outsideManifestSentinel":0,"outsideManifestSentinel":1}');
      await symlink(outsideManifest, join(directBook, 'book.json'), 'file');

      const result = await runContentValidation(directBook, { trustedRoot });
      expect(result.errors.join('\n')).toMatch(/symbolic link/);
      expect(result.errors.join('\n')).not.toContain('outsideManifestSentinel');
    } finally {
      await rm(trustedRoot, { recursive: true, force: true });
    }
  });

  it('rejects a content root reached through a symlinked ancestor', async () => {
    const trustedRoot = await mkdtemp(join(tmpdir(), 'bluv-s0-validator-ancestor-link-'));
    const realProject = join(trustedRoot, 'real-project');
    const linkedProject = join(trustedRoot, 'project-link');
    const realBooksRoot = join(realProject, 'content/books');
    const linkedBooksRoot = join(linkedProject, 'content/books');
    try {
      await mkdir(realBooksRoot, { recursive: true });
      await cp(resolve('tests/fixtures/content/validation-book'), join(realBooksRoot, 'validation-fixture'), {
        recursive: true,
      });
      await symlink(realProject, linkedProject, 'dir');

      const result = await runContentValidation(linkedBooksRoot, { trustedRoot });
      expect(result.errors.join('\n')).toMatch(/symlinked content root/i);
    } finally {
      await rm(trustedRoot, { recursive: true, force: true });
    }
  });

  it('allows draft translation files to fall back and validates translated files that remain', async () => {
    const directory = await copyValidationFixture();
    try {
      await rm(join(directory, 'vi'), { recursive: true });
      const missingTranslation = await runTempValidation(directory);
      expect(missingTranslation.errors).toEqual([]);

      await mkdir(join(directory, 'vi/lessons'), { recursive: true });
      await writeFile(join(directory, 'vi/lessons/01-introduction.mdx'), 'missing required frontmatter');
      const invalidPresentTranslation = await runTempValidation(directory);
      expect(invalidPresentTranslation.errors.join('\n')).toMatch(/Missing YAML frontmatter/);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('rejects promoting a draft without the required English final test', async () => {
    const directory = await copyValidationFixture();
    try {
      const manifestPath = join(directory, 'book.json');
      const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
      await writeFile(manifestPath, JSON.stringify({ ...manifest, status: 'draft' }));
      await unlink(join(directory, 'en/final-test.json'));

      const result = await runTempValidation(directory, { promote: true });
      expect(result.errors.join('\n')).toMatch(
        /required (?:English )?final test is missing|require a valid final test/i,
      );
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('keeps stale translation hashes as ordinary warnings but blocks promotion without a recorded waiver', async () => {
    const directory = await copyValidationFixture();
    try {
      const ordinary = await runTempValidation(directory);
      expect(ordinary.errors).toEqual([]);
      expect(ordinary.warnings).toHaveLength(1);

      const promoted = await runTempValidation(directory, { promote: true });
      expect(promoted.errors.join('\n')).toMatch(/stale sourceHash blocks promotion without an exact approved waiver/i);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('keeps draft stale hashes as warnings but blocks ordinary validation of published content', async () => {
    const directory = await copyValidationFixture();
    try {
      const draft = await runTempValidation(directory);
      expect(draft.errors).toEqual([]);
      expect(draft.warnings).toHaveLength(1);

      const manifestPath = join(directory, 'book.json');
      const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
      await writeFile(manifestPath, JSON.stringify({ ...manifest, status: 'published' }));
      const published = await runTempValidation(directory);
      expect(published.errors.join('\n')).toMatch(/stale sourceHash blocks published validation/i);
      expect(published.warnings).toHaveLength(1);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('allows promotion after refreshing the translated source hash', async () => {
    const directory = await copyValidationFixture();
    try {
      const english = await readFile(join(directory, 'en/lessons/01-introduction.mdx'), 'utf8');
      const expected = createHash('sha256').update(english.replace(/\r\n?/g, '\n'), 'utf8').digest('hex');
      const translatedPath = join(directory, 'vi/lessons/01-introduction.mdx');
      const translated = await readFile(translatedPath, 'utf8');
      await writeFile(translatedPath, translated.replace(/sourceHash: "[a-f0-9]{64}"/, `sourceHash: "${expected}"`));

      const promoted = await runTempValidation(directory, { promote: true });
      expect(promoted.errors).toEqual([]);
      expect(promoted.warnings).toEqual([]);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('allows ordinary published validation after refreshing the translated source hash', async () => {
    const directory = await copyValidationFixture();
    try {
      const english = await readFile(join(directory, 'en/lessons/01-introduction.mdx'), 'utf8');
      const expected = createHash('sha256').update(english.replace(/\r\n?/g, '\n'), 'utf8').digest('hex');
      const translatedPath = join(directory, 'vi/lessons/01-introduction.mdx');
      const translated = await readFile(translatedPath, 'utf8');
      await writeFile(translatedPath, translated.replace(/sourceHash: "[a-f0-9]{64}"/, `sourceHash: "${expected}"`));
      const manifestPath = join(directory, 'book.json');
      const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
      await writeFile(manifestPath, JSON.stringify({ ...manifest, status: 'published' }));

      const published = await runTempValidation(directory);
      expect(published.errors).toEqual([]);
      expect(published.warnings).toEqual([]);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('allows promotion only for an exact approved source-hash waiver', async () => {
    const directory = await copyValidationFixture();
    const waiverDirectory = await mkdtemp(join(tmpdir(), 'bluv-s0-content-waiver-'));
    try {
      const waiver = {
        bookSlug: 'validation-fixture',
        lessonId: '01-introduction',
        locale: 'vi',
        staleHash: '0'.repeat(64),
        approvedBy: 'Quản lý',
        approvalReference: 'S0-review-123',
        rationale: 'Validation fixture records the approved waiver case.',
      };
      const waiverDocumentPath = join(waiverDirectory, 'assumptions.md');
      await writeFile(
        waiverDocumentPath,
        `<!-- source-hash-waivers:start -->\n\`\`\`json\n${JSON.stringify([waiver])}\n\`\`\`\n<!-- source-hash-waivers:end -->\n`,
      );
      const promoted = await runTempValidation(directory, {
        promote: true,
        sourceHashWaivers: await loadDocumentedSourceHashWaivers(waiverDocumentPath),
      });
      expect(promoted.errors).toEqual([]);
      expect(promoted.warnings).toHaveLength(1);
    } finally {
      await rm(directory, { recursive: true, force: true });
      await rm(waiverDirectory, { recursive: true, force: true });
    }
  });

  it('allows published validation only for an exact approved source-hash waiver', async () => {
    const directory = await copyValidationFixture();
    const waiverDirectory = await mkdtemp(join(tmpdir(), 'bluv-s0-published-waiver-'));
    try {
      const manifestPath = join(directory, 'book.json');
      const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
      await writeFile(manifestPath, JSON.stringify({ ...manifest, status: 'published' }));
      const waiver = {
        bookSlug: 'validation-fixture',
        lessonId: '01-introduction',
        locale: 'vi',
        staleHash: '0'.repeat(64),
        approvedBy: 'Quản lý',
        approvalReference: 'S0-review-456',
        rationale: 'Validation fixture records the approved published waiver case.',
      };
      const waiverDocumentPath = join(waiverDirectory, 'assumptions.md');
      await writeFile(
        waiverDocumentPath,
        `<!-- source-hash-waivers:start -->\n\`\`\`json\n${JSON.stringify([waiver])}\n\`\`\`\n<!-- source-hash-waivers:end -->\n`,
      );

      const published = await runTempValidation(directory, {
        sourceHashWaivers: await loadDocumentedSourceHashWaivers(waiverDocumentPath),
      });
      expect(published.errors).toEqual([]);
      expect(published.warnings).toHaveLength(1);
    } finally {
      await rm(directory, { recursive: true, force: true });
      await rm(waiverDirectory, { recursive: true, force: true });
    }
  });

  it.each([
    ['wrong hash', (waiver: Record<string, string>) => (waiver.staleHash = '1'.repeat(64))],
    ['wrong book slug', (waiver: Record<string, string>) => (waiver.bookSlug = 'other-book')],
    ['wrong lesson id', (waiver: Record<string, string>) => (waiver.lessonId = '02-safe-queries')],
    ['wrong locale', (waiver: Record<string, string>) => (waiver.locale = 'en')],
    ['missing approver', (waiver: Record<string, string>) => (waiver.approvedBy = '')],
    ['missing approval reference', (waiver: Record<string, string>) => (waiver.approvalReference = '')],
    ['missing rationale', (waiver: Record<string, string>) => (waiver.rationale = '')],
  ])('rejects a published source-hash waiver with %s', async (_case, mutateWaiver) => {
    const directory = await copyValidationFixture();
    const waiverDirectory = await mkdtemp(join(tmpdir(), 'bluv-s0-invalid-published-waiver-'));
    try {
      const manifestPath = join(directory, 'book.json');
      const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
      await writeFile(manifestPath, JSON.stringify({ ...manifest, status: 'published' }));
      const waiver: Record<string, string> = {
        bookSlug: 'validation-fixture',
        lessonId: '01-introduction',
        locale: 'vi',
        staleHash: '0'.repeat(64),
        approvedBy: 'Quản lý',
        approvalReference: 'S0-review-valid',
        rationale: 'A complete approval record for a negative mutation.',
      };
      mutateWaiver(waiver);
      const waiverDocumentPath = join(waiverDirectory, 'assumptions.md');
      await writeFile(
        waiverDocumentPath,
        `<!-- source-hash-waivers:start -->\n\`\`\`json\n${JSON.stringify([waiver])}\n\`\`\`\n<!-- source-hash-waivers:end -->\n`,
      );

      const result = await runTempValidation(directory, {
        sourceHashWaivers: [waiver],
      });
      expect(result.errors.join('\n')).toMatch(/stale sourceHash blocks published validation/i);
    } finally {
      await rm(directory, { recursive: true, force: true });
      await rm(waiverDirectory, { recursive: true, force: true });
    }
  });

  it('requires four unique lesson-quiz options and one matching correct option id', async () => {
    const directory = await copyValidationFixture();
    try {
      const missingOption = await mutateLessonQuiz(directory, 'en', (quiz) => quiz.questions[0].options.pop());
      expect(missingOption.errors.join('\n')).toMatch(/en\/quizzes\/01-introduction\.json: questions\.0\.options/);

      await cp(
        resolve('tests/fixtures/content/validation-book/en/quizzes/01-introduction.json'),
        join(directory, 'en/quizzes/01-introduction.json'),
      );
      const duplicateOption = await mutateLessonQuiz(directory, 'en', (quiz) => {
        quiz.questions[0].options[1].id = quiz.questions[0].options[0].id;
      });
      expect(duplicateOption.errors.join('\n')).toContain('Option ids must be unique.');

      await cp(
        resolve('tests/fixtures/content/validation-book/en/quizzes/01-introduction.json'),
        join(directory, 'en/quizzes/01-introduction.json'),
      );
      const incorrectCorrectId = await mutateLessonQuiz(directory, 'en', (quiz) => {
        quiz.questions[0].correctOptionId = 'missing-option';
      });
      expect(incorrectCorrectId.errors.join('\n')).toContain('Correct option id must match an option.');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('requires lesson-quiz explanations and at least 30 percent scenario questions', async () => {
    const directory = await copyValidationFixture();
    try {
      const missingExplanation = await mutateLessonQuiz(directory, 'en', (quiz) => {
        delete quiz.questions[0].explanations['option-a'];
      });
      expect(missingExplanation.errors.join('\n')).toContain('Each option needs an explanation.');

      await cp(
        resolve('tests/fixtures/content/validation-book/en/quizzes/01-introduction.json'),
        join(directory, 'en/quizzes/01-introduction.json'),
      );
      const noScenarios = await mutateLessonQuiz(directory, 'en', (quiz) => {
        quiz.questions.forEach((question) => (question.type = 'knowledge'));
      });
      expect(noScenarios.errors.join('\n')).toMatch(/en\/quizzes\/01-introduction\.json.*at least 30%/);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('requires each lesson quiz to match its lesson id', async () => {
    const directory = await copyValidationFixture();
    try {
      const result = await mutateLessonQuiz(directory, 'en', (quiz) => (quiz.lessonId = '02-safe-queries'));
      expect(result.errors.join('\n')).toContain('quiz lessonId must match the lesson file.');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('rejects question lesson ids that both locales share but that mismatch the containing lesson', async () => {
    const directory = await copyValidationFixture();
    try {
      const result = await mutateBothLessonQuizzes(directory, (quiz) => {
        quiz.questions.forEach((question) => (question.lessonId = '02-safe-queries'));
      });
      expect(result.errors.join('\n')).toContain('question lessonId must match the containing lesson.');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('requires final-test locale versions to match', async () => {
    const directory = await copyValidationFixture();
    try {
      const path = join(directory, 'vi/final-test.json');
      const assessment = JSON.parse(await readFile(path, 'utf8')) as ValidationAssessment;
      assessment.version = 'v2';
      await writeFile(path, JSON.stringify(assessment));
      const result = await runTempValidation(directory);
      expect(result.errors.join('\n')).toContain('localized assessment versions differ.');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it.each([
    [
      'assessment id',
      (quiz: ValidationAssessment & { id: string }) => (quiz.id = 'different-assessment'),
      'localized assessment ids or question counts differ',
    ],
    [
      'question count',
      (quiz: ValidationAssessment) => quiz.questions.pop(),
      'localized assessment ids or question counts differ',
    ],
    [
      'per-question lesson id',
      (quiz: ValidationAssessment) => (quiz.questions[0].lessonId = '02-safe-queries'),
      'question 1 has different locale-stable ids or correct option',
    ],
    [
      'question id',
      (quiz: ValidationAssessment) => (quiz.questions[0].id = 'different-question'),
      'question 1 has different locale-stable ids or correct option',
    ],
    [
      'option id',
      (quiz: ValidationAssessment) => {
        const explanations = quiz.questions[0].explanations;
        const explanation = explanations['option-a'];
        quiz.questions[0].options[0].id = 'different-option';
        delete explanations['option-a'];
        explanations['different-option'] = explanation;
      },
      'question 1 has different locale-stable ids or correct option',
    ],
    [
      'correct option id',
      (quiz: ValidationAssessment) => (quiz.questions[0].correctOptionId = 'option-a'),
      'question 1 has different locale-stable ids or correct option',
    ],
  ])('requires cross-locale lesson quiz %s parity', async (_field, mutation, expectedDiagnostic) => {
    const directory = await copyValidationFixture();
    try {
      const result = await mutateLessonQuiz(directory, 'vi', mutation);
      expect(result.errors.join('\n')).toContain(expectedDiagnostic);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
