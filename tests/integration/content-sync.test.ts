import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { getEnv } from '../../src/shared';
import { connectAndAssertLocalPostgresServer, createIntegrationDatabaseClient } from './database-safety';
import { createContentHash } from '../../src/modules/content/application/content-sync';
import { createPostgresContentSyncRepository } from '../../src/modules/content/infrastructure/content-sync-repository';
import { backfillLessonProgressVersions } from '../../scripts/content-version-backfill';

const databaseURL = getEnv().DATABASE_URL;
const client = createIntegrationDatabaseClient(databaseURL);
const pool = new Pool({ connectionString: databaseURL, connectionTimeoutMillis: 1_000, max: 8 });
const suffix = randomUUID().replaceAll('-', '');
const syntheticBookId = `integration-content-sync-${suffix}`;
const syntheticBookSlug = `integration-content-sync-${suffix}`;
const syntheticUserId = `integration-content-sync-user-${suffix}`;
const revision = {
  exact: 'a'.repeat(64),
  noMatch: 'b'.repeat(64),
  ambiguous: 'c'.repeat(64),
  absent: 'd'.repeat(64),
  changed: 'e'.repeat(64),
};
const lessonIds = {
  exact: `96-sync-exact-${suffix}`,
  noMatch: `96-sync-no-match-${suffix}`,
  ambiguous: `96-sync-ambiguous-${suffix}`,
};
const completedAt = new Date('2026-12-15T03:00:00.000Z');
const updatedAt = new Date('2026-12-15T03:05:00.000Z');
let connected = false;

type SyntheticLesson = {
  id: string;
  order: number;
  sourceHash: string;
  contentRevisionHash: string;
  translations: {
    en: { title: string; summary: string; content: string; frontmatter: Record<string, unknown>; sourceHash: string };
    vi: { title: string; summary: string; content: string; frontmatter: Record<string, unknown>; sourceHash: string };
  };
};

function syntheticLesson(id: string, order: number, hash: string): SyntheticLesson {
  const frontmatter = {
    level: 'beginner',
    estimatedMinutes: 3,
    prerequisites: [],
    tags: ['synthetic'],
    lastVerified: '2026-12-15',
    sources: ['https://example.test/synthetic-content-sync'],
  };
  return {
    id,
    order,
    sourceHash: hash,
    contentRevisionHash: hash,
    translations: {
      en: {
        title: `Synthetic lesson ${order}`,
        summary: 'A small test-only lesson.',
        content: `# Synthetic lesson ${order}\n\nEnglish body revision ${hash.slice(0, 8)}.`,
        frontmatter: { ...frontmatter, title: `Synthetic lesson ${order}`, summary: 'A small test-only lesson.' },
        sourceHash: hash,
      },
      vi: {
        title: `Bài học tổng hợp ${order}`,
        summary: 'Bài học chỉ dùng trong kiểm thử.',
        content: `# Bài học tổng hợp ${order}\n\nNội dung phiên bản ${hash.slice(0, 8)}.`,
        frontmatter: {
          ...frontmatter,
          title: `Bài học tổng hợp ${order}`,
          summary: 'Bài học chỉ dùng trong kiểm thử.',
        },
        sourceHash: hash,
      },
    },
  };
}

function syntheticQuestion(id: string, lessonId: string, locale: 'en' | 'vi', type: 'knowledge' | 'scenario') {
  const label = locale === 'en' ? 'Option' : 'Lựa chọn';
  const options = ['a', 'b', 'c', 'd'].map((suffix) => ({
    id: `${id}-${suffix}`,
    text: `${label} ${suffix}`,
  }));
  return {
    id,
    lessonId,
    type,
    prompt: `${locale} prompt ${id}`,
    options,
    correctOptionId: `${id}-a`,
    explanations: Object.fromEntries(options.map((option) => [option.id, `${locale} explanation ${option.id}`])),
  };
}

function makeBook(lessons: SyntheticLesson[]) {
  const quizByLocale = {
    en: lessons.map((lesson) => ({
      lessonId: lesson.id,
      assessment: {
        id: `${lesson.id}-quiz`,
        lessonId: lesson.id,
        questions: [
          syntheticQuestion(`${lesson.id}-q01`, lesson.id, 'en', 'knowledge'),
          syntheticQuestion(`${lesson.id}-q02`, lesson.id, 'en', 'scenario'),
        ],
      },
    })),
    vi: lessons.map((lesson) => ({
      lessonId: lesson.id,
      assessment: {
        id: `${lesson.id}-quiz`,
        lessonId: lesson.id,
        questions: [
          syntheticQuestion(`${lesson.id}-q01`, lesson.id, 'vi', 'knowledge'),
          syntheticQuestion(`${lesson.id}-q02`, lesson.id, 'vi', 'scenario'),
        ],
      },
    })),
  };
  const finalTests = {
    en: {
      id: `${syntheticBookId}-final`,
      version: '1',
      questions: Array.from({ length: 20 }, (_, index) => {
        const lessonId = lessons[index % lessons.length]!.id;
        return syntheticQuestion(
          `${syntheticBookId}-final-q${index + 1}`,
          lessonId,
          'en',
          index < 6 ? 'scenario' : 'knowledge',
        );
      }),
    },
    vi: {
      id: `${syntheticBookId}-final`,
      version: '1',
      questions: Array.from({ length: 20 }, (_, index) => {
        const lessonId = lessons[index % lessons.length]!.id;
        return syntheticQuestion(
          `${syntheticBookId}-final-q${index + 1}`,
          lessonId,
          'vi',
          index < 6 ? 'scenario' : 'knowledge',
        );
      }),
    },
  };
  return {
    id: syntheticBookId,
    slug: syntheticBookSlug,
    status: 'published' as const,
    projection: {
      book: {
        id: syntheticBookId,
        slug: syntheticBookSlug,
        order: 9998,
        level: 'beginner',
        prerequisites: [],
        translations: {
          en: {
            title: 'Synthetic sync book',
            description: 'Test-only book.',
            roadmap: 'Synthetic English roadmap.',
          },
          vi: {
            title: 'Sách đồng bộ tổng hợp',
            description: 'Sách chỉ dùng trong kiểm thử.',
            roadmap: 'Lộ trình tiếng Việt tổng hợp.',
          },
        },
      },
      lessons,
      quizzes: quizByLocale,
      finalTests,
      resources: [],
    },
  };
}

async function seedPublishedBook(): Promise<void> {
  await client.query(
    "insert into books (id, slug, sort_order, level, status) values ($1, $2, 9998, 'beginner', 'published')",
    [syntheticBookId, syntheticBookSlug],
  );
  await client.query(
    `insert into book_translations (book_id, locale, title, description, roadmap)
     values ($1, 'en', 'Synthetic sync book', 'Test-only book.', 'Synthetic English roadmap.'),
            ($1, 'vi', 'Sách đồng bộ tổng hợp', 'Sách chỉ dùng trong kiểm thử.', 'Lộ trình tiếng Việt tổng hợp.')`,
    [syntheticBookId],
  );
}

async function seedSyntheticUser(): Promise<void> {
  await client.query('insert into "user" (id, name, email) values ($1, $2, $3)', [
    syntheticUserId,
    'Synthetic Content Sync Learner',
    `${syntheticUserId}@example.test`,
  ]);
}

async function cleanupSyntheticRows(): Promise<void> {
  await client.query('delete from "user" where id = $1', [syntheticUserId]);
  const relations = await client.query<{
    content_versions: string | null;
    lesson_versions: string | null;
    lesson_translations: string | null;
    quiz_question_versions: string | null;
    quiz_question_translations: string | null;
    quiz_option_versions: string | null;
    books: string | null;
    identity_user: string | null;
  }>(
    `select to_regclass('public.content_versions')::text as content_versions,
            to_regclass('public.lesson_versions')::text as lesson_versions,
            to_regclass('public.lesson_translations')::text as lesson_translations,
            to_regclass('public.quiz_question_versions')::text as quiz_question_versions,
            to_regclass('public.quiz_question_translations')::text as quiz_question_translations,
            to_regclass('public.quiz_option_versions')::text as quiz_option_versions,
            to_regclass('public.books')::text as books,
            to_regclass('public."user"')::text as identity_user`,
  );
  if (relations.rows[0]?.identity_user) await client.query('delete from "user" where id = $1', [syntheticUserId]);
  if (relations.rows[0]?.quiz_question_versions && relations.rows[0]?.content_versions) {
    await client.query(
      `delete from quiz_option_versions where question_version_id in (
         select qv.id from quiz_question_versions qv
         join content_versions cv on cv.id = qv.content_version_id where cv.book_id = $1
       )`,
      [syntheticBookId],
    );
    await client.query(
      `delete from quiz_question_translations where question_version_id in (
         select qv.id from quiz_question_versions qv
         join content_versions cv on cv.id = qv.content_version_id where cv.book_id = $1
       )`,
      [syntheticBookId],
    );
    await client.query(
      'delete from quiz_question_versions where content_version_id in (select id from content_versions where book_id = $1)',
      [syntheticBookId],
    );
    await client.query(
      `delete from quiz_question_translations where question_version_id in (
         select qv.id from quiz_question_versions qv
         join content_versions cv on cv.id = qv.content_version_id where cv.book_id = $1
       )`,
      [syntheticBookId],
    );
    await client.query(
      'delete from quiz_question_versions where content_version_id in (select id from content_versions where book_id = $1)',
      [syntheticBookId],
    );
  }
  if (
    relations.rows[0]?.lesson_translations &&
    relations.rows[0]?.lesson_versions &&
    relations.rows[0]?.content_versions
  ) {
    await client.query(
      `delete from lesson_translations
       where lesson_version_id in (
         select lv.id from lesson_versions lv
         join content_versions cv on cv.id = lv.content_version_id
         where cv.book_id = $1
       )`,
      [syntheticBookId],
    );
  }
  if (relations.rows[0]?.lesson_versions && relations.rows[0]?.content_versions) {
    await client.query(
      'delete from lesson_versions where content_version_id in (select id from content_versions where book_id = $1)',
      [syntheticBookId],
    );
  }
  if (relations.rows[0]?.content_versions) {
    await client.query('delete from content_versions where book_id = $1', [syntheticBookId]);
  }
  if (relations.rows[0]?.books) await client.query('delete from books where id = $1', [syntheticBookId]);
}

beforeAll(async () => {
  await connectAndAssertLocalPostgresServer(client);
  connected = true;
  await migrate(drizzle(client), { migrationsFolder: './drizzle' });
});

afterAll(async () => {
  if (connected) await cleanupSyntheticRows();
  await pool.end();
  if (connected) await client.end();
});

describe('content sync PostgreSQL migration and immutable versions', () => {
  it('adds empty immutable-version tables and a nullable progress version reference', async () => {
    const relations = await client.query<{
      content_versions: string | null;
      lesson_versions: string | null;
      lesson_translations: string | null;
      quiz_question_versions: string | null;
      quiz_question_translations: string | null;
      quiz_option_versions: string | null;
      progress_table: string | null;
    }>(
      `select to_regclass('public.content_versions')::text as content_versions,
              to_regclass('public.lesson_versions')::text as lesson_versions,
              to_regclass('public.lesson_translations')::text as lesson_translations,
              to_regclass('public.quiz_question_versions')::text as quiz_question_versions,
              to_regclass('public.quiz_question_translations')::text as quiz_question_translations,
              to_regclass('public.quiz_option_versions')::text as quiz_option_versions,
              to_regclass('public.lesson_progress')::text as progress_table`,
    );
    expect(relations.rows[0]).toEqual({
      content_versions: 'content_versions',
      lesson_versions: 'lesson_versions',
      lesson_translations: 'lesson_translations',
      quiz_question_versions: 'quiz_question_versions',
      quiz_question_translations: 'quiz_question_translations',
      quiz_option_versions: 'quiz_option_versions',
      progress_table: 'lesson_progress',
    });

    const progressVersionColumn = await client.query<{ is_nullable: string }>(
      `select is_nullable from information_schema.columns
       where table_schema = 'public' and table_name = 'lesson_progress' and column_name = 'content_version_id'`,
    );
    expect(progressVersionColumn.rows).toEqual([{ is_nullable: 'YES' }]);

    const emptyVersionRows = await client.query<{ count: string }>(
      'select count(*)::text as count from content_versions where book_id = $1',
      [syntheticBookId],
    );
    expect(emptyVersionRows.rows[0]?.count).toBe('0');
  });

  it('reuses the same content hash and creates a new immutable version when the hash changes', async () => {
    try {
      await seedPublishedBook();
      const repository = createPostgresContentSyncRepository(pool);
      const firstBook = makeBook([syntheticLesson(lessonIds.exact, 1, revision.exact)]);
      const originalHash = createContentHash(firstBook.projection);
      const first = await repository.persistImmutableVersion(firstBook, originalHash);
      const assessmentRows = await client.query<{ count: string }>(
        'select count(*)::text as count from quiz_question_versions where content_version_id = $1',
        [first.contentVersionId],
      );
      const translations = await client.query<{ count: string }>(
        `select count(*)::text as count from quiz_question_translations qt
         join quiz_question_versions qv on qv.id = qt.question_version_id
         where qv.content_version_id = $1`,
        [first.contentVersionId],
      );
      const options = await client.query<{ count: string; correct_count: string }>(
        `select count(*)::text as count, count(*) filter (where ov.is_correct)::text as correct_count
         from quiz_option_versions ov
         join quiz_question_versions qv on qv.id = ov.question_version_id
         where qv.content_version_id = $1`,
        [first.contentVersionId],
      );
      const localizedPrompt = await client.query<{ prompt: string; correct_option_id: string }>(
        `select qt.prompt, ov.option_id as correct_option_id
         from quiz_question_versions qv
         join quiz_question_translations qt on qt.question_version_id = qv.id and qt.locale = 'vi'
         join quiz_option_versions ov on ov.question_version_id = qv.id and ov.locale = qt.locale and ov.is_correct
         where qv.content_version_id = $1 and qv.question_id = $2`,
        [first.contentVersionId, `${lessonIds.exact}-q01`],
      );
      expect(assessmentRows.rows[0]?.count).toBe('22');
      expect(translations.rows[0]?.count).toBe('44');
      expect(options.rows[0]).toEqual({ count: '176', correct_count: '44' });
      expect(localizedPrompt.rows[0]).toEqual({
        prompt: `vi prompt ${lessonIds.exact}-q01`,
        correct_option_id: `${lessonIds.exact}-q01-a`,
      });
      const repeatedBook = makeBook([syntheticLesson(lessonIds.exact, 1, revision.exact)]);
      const repeated = await repository.persistImmutableVersion(
        repeatedBook,
        createContentHash(repeatedBook.projection),
      );
      const changedBook = makeBook([syntheticLesson(lessonIds.exact, 1, revision.changed)]);
      const changedHash = createContentHash(changedBook.projection);
      const changed = await repository.persistImmutableVersion(changedBook, changedHash);

      expect(first).toMatchObject({ outcome: 'created', version: 1 });
      expect(repeated).toEqual({ ...first, outcome: 'reused' });
      expect(changed).toMatchObject({ outcome: 'created', version: 2 });
      expect(changed.contentVersionId).not.toBe(first.contentVersionId);

      const stored = await client.query<{ version: number; content_hash: string }>(
        'select version, content_hash from content_versions where book_id = $1 order by version',
        [syntheticBookId],
      );
      expect(stored.rows).toEqual([
        { version: 1, content_hash: originalHash },
        { version: 2, content_hash: changedHash },
      ]);
    } finally {
      await cleanupSyntheticRows();
    }
  });

  it('declares the content-version foreign keys and immutable identity uniqueness in PostgreSQL', async () => {
    const constraints = await client.query<{ table_name: string; constraint_type: string; definition: string }>(
      `select rel.relname as table_name,
              con.contype::text as constraint_type,
              pg_get_constraintdef(con.oid) as definition
       from pg_constraint con
       join pg_class rel on rel.oid = con.conrelid
       join pg_namespace ns on ns.oid = rel.relnamespace
       where ns.nspname = 'public'
         and rel.relname in ('content_versions', 'lesson_versions', 'lesson_translations', 'lesson_progress')`,
    );
    const definitions = constraints.rows.map(
      ({ table_name, definition }) => `${table_name}:${definition.toLowerCase().replaceAll('"', '')}`,
    );
    expect(
      definitions.some(
        (entry) => entry.includes('content_versions') && /foreign key \(book_id\) references books/.test(entry),
      ),
    ).toBe(true);
    expect(
      definitions.some(
        (entry) =>
          entry.includes('lesson_versions') &&
          /foreign key \(content_version_id\) references content_versions/.test(entry),
      ),
    ).toBe(true);
    expect(
      definitions.some(
        (entry) =>
          entry.includes('lesson_progress') &&
          /foreign key \(content_version_id\) references content_versions/.test(entry),
      ),
    ).toBe(true);

    const indexes = await client.query<{ tablename: string; indexdef: string }>(
      `select tablename, indexdef from pg_indexes
       where schemaname = 'public'
         and tablename in ('content_versions', 'lesson_versions', 'lesson_progress')`,
    );
    const uniqueIndexes = indexes.rows.map(
      ({ tablename, indexdef }) => `${tablename}:${indexdef.toLowerCase().replaceAll('"', '').replaceAll(/\s+/g, ' ')}`,
    );
    expect(
      uniqueIndexes.some(
        (entry) => entry.includes('content_versions:create unique index') && entry.includes('(book_id, version)'),
      ),
    ).toBe(true);
    expect(
      uniqueIndexes.some(
        (entry) => entry.includes('content_versions:create unique index') && entry.includes('(book_id, content_hash)'),
      ),
    ).toBe(true);
    expect(
      uniqueIndexes.some(
        (entry) =>
          entry.includes('lesson_versions:create unique index') && entry.includes('(content_version_id, lesson_id)'),
      ),
    ).toBe(true);
    expect(
      uniqueIndexes.some(
        (entry) =>
          entry.includes('lesson_versions:create unique index') && entry.includes('(content_version_id, lesson_order)'),
      ),
    ).toBe(true);
    expect(
      uniqueIndexes.some(
        (entry) =>
          entry.includes('lesson_progress:create unique index') &&
          entry.includes('(user_id, lesson_id, content_version_id)') &&
          entry.includes('where (content_version_id is not null)'),
      ),
    ).toBe(true);
  });

  it('backfills only a unique exact lesson-revision match and preserves unmatched legacy progress', async () => {
    try {
      await seedPublishedBook();
      await seedSyntheticUser();
      const repository = createPostgresContentSyncRepository(pool);
      const firstBook = makeBook([
        syntheticLesson(lessonIds.exact, 1, revision.exact),
        syntheticLesson(lessonIds.noMatch, 2, revision.noMatch),
        syntheticLesson(lessonIds.ambiguous, 3, revision.ambiguous),
      ]);
      const firstHash = createContentHash(firstBook.projection);
      const firstVersion = await repository.persistImmutableVersion(firstBook, firstHash);
      const secondBook = makeBook([
        syntheticLesson(lessonIds.exact, 1, revision.changed),
        syntheticLesson(lessonIds.noMatch, 2, revision.noMatch),
        syntheticLesson(lessonIds.ambiguous, 3, revision.ambiguous),
      ]);
      await repository.persistImmutableVersion(secondBook, createContentHash(secondBook.projection));

      const progress = [
        { lessonId: lessonIds.exact, hash: revision.exact },
        { lessonId: lessonIds.noMatch, hash: revision.absent },
        { lessonId: lessonIds.ambiguous, hash: revision.ambiguous },
      ];
      await client.query(
        `insert into lesson_progress (user_id, lesson_id, content_revision_hash, completed_at, updated_at)
         values ($1, $2, $3, $4, $5), ($1, $6, $7, $4, $5), ($1, $8, $9, $4, $5)`,
        [
          syntheticUserId,
          progress[0]!.lessonId,
          progress[0]!.hash,
          completedAt,
          updatedAt,
          progress[1]!.lessonId,
          progress[1]!.hash,
          progress[2]!.lessonId,
          progress[2]!.hash,
        ],
      );

      await expect(backfillLessonProgressVersions(pool)).resolves.toBe(1);

      const stored = await client.query<{
        lesson_id: string;
        content_revision_hash: string;
        content_version_id: string | null;
        completed_at: Date;
        updated_at: Date;
      }>(
        `select lesson_id, content_revision_hash, content_version_id, completed_at, updated_at
         from lesson_progress where user_id = $1 order by lesson_id`,
        [syntheticUserId],
      );
      expect(stored.rows).toEqual([
        {
          lesson_id: lessonIds.ambiguous,
          content_revision_hash: revision.ambiguous,
          content_version_id: null,
          completed_at: completedAt,
          updated_at: updatedAt,
        },
        {
          lesson_id: lessonIds.exact,
          content_revision_hash: revision.exact,
          content_version_id: firstVersion.contentVersionId,
          completed_at: completedAt,
          updated_at: updatedAt,
        },
        {
          lesson_id: lessonIds.noMatch,
          content_revision_hash: revision.absent,
          content_version_id: null,
          completed_at: completedAt,
          updated_at: updatedAt,
        },
      ]);
    } finally {
      await cleanupSyntheticRows();
    }
  });
});
