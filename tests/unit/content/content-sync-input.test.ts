import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { contentFileAllowlistForManifest } from '../../../scripts/content-validation.mjs';
import { loadPublishedContentSyncBooks } from '../../../scripts/content-sync-input.mjs';
import { createContentHash } from '../../../src/modules/content/application/content-sync';
import { hashCanonicalEnglishLesson } from '../../../src/modules/content/application/content-revision-hash';
import { getLessonSectionOutline } from '../../../src/modules/content/domain/lesson-sections';

const temporaryRoots: string[] = [];

function makeQuestion(id: string, lessonId: string, locale: 'en' | 'vi', type: 'knowledge' | 'scenario') {
  const label = locale === 'en' ? 'Answer' : 'Đáp án';
  const options = ['a', 'b', 'c', 'd'].map((suffix) => ({ id: `${id}-${suffix}`, text: `${label} ${suffix}` }));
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

async function makePublishedBook(root: string) {
  const bookRoot = join(root, 'sync-sample');
  const lessonId = '01-sync-sample';
  await Promise.all(
    ['en/lessons', 'en/quizzes', 'vi/lessons', 'vi/quizzes'].map((directory) =>
      mkdir(join(bookRoot, directory), { recursive: true }),
    ),
  );
  await writeFile(
    join(bookRoot, 'book.json'),
    JSON.stringify({
      id: 'sync-sample',
      slug: 'sync-sample',
      order: 1,
      level: 'beginner',
      prerequisites: [],
      status: 'published',
      lessons: [lessonId],
    }),
  );
  await writeFile(join(bookRoot, 'resources.json'), JSON.stringify([]));
  const metadata = {
    en: { title: 'Sync sample', description: 'English description.' },
    vi: { title: 'Mẫu đồng bộ', description: 'Mô tả tiếng Việt.' },
  };
  for (const locale of ['en', 'vi'] as const) {
    await writeFile(join(bookRoot, `${locale}/book.meta.json`), JSON.stringify(metadata[locale]));
    await writeFile(join(bookRoot, `${locale}/roadmap.mdx`), `# ${metadata[locale].title}\n`);
  }

  const enFrontmatter = {
    title: 'Stable rows',
    summary: 'A short summary.',
    level: 'beginner',
    estimatedMinutes: 5,
    prerequisites: [],
    tags: ['sync', 'test'],
    lastVerified: '2026-12-15',
    sources: ['https://example.test/stable-rows'],
  };
  const viFrontmatter = {
    ...enFrontmatter,
    title: 'Hàng ổn định',
    summary: 'Tóm tắt ngắn.',
  };
  const toMdx = (frontmatter: Record<string, unknown>, body: string) =>
    `---\n${Object.entries(frontmatter)
      .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
      .join('\n')}\n---\n\n${body}`;
  const enBody = '<h2 id="outcomes">Outcomes</h2>\n\nA row has a stable identity.\n';
  const enSource = toMdx(enFrontmatter, enBody);
  const enSourceHash = createHash('sha256').update(enSource, 'utf8').digest('hex');
  const viSource = toMdx(
    { ...viFrontmatter, sourceHash: enSourceHash },
    '<h2 id="outcomes">Kết quả</h2>\n\nMột hàng có định danh ổn định.\n',
  );
  await writeFile(join(bookRoot, `en/lessons/${lessonId}.mdx`), enSource);
  await writeFile(join(bookRoot, `vi/lessons/${lessonId}.mdx`), viSource);

  for (const locale of ['en', 'vi'] as const) {
    const questions = [
      makeQuestion('sync-q01', lessonId, locale, 'knowledge'),
      makeQuestion('sync-q02', lessonId, locale, 'scenario'),
    ];
    await writeFile(
      join(bookRoot, `${locale}/quizzes/${lessonId}.json`),
      JSON.stringify({ id: 'sync-lesson-quiz', lessonId, questions }),
    );
    const finalQuestions = Array.from({ length: 20 }, (_, index) =>
      makeQuestion(
        `sync-final-${String(index + 1).padStart(2, '0')}`,
        lessonId,
        locale,
        index < 6 ? 'scenario' : 'knowledge',
      ),
    );
    await writeFile(
      join(bookRoot, `${locale}/final-test.json`),
      JSON.stringify({ id: 'sync-final', version: '1', questions: finalQuestions }),
    );
  }
  await writeFile(join(bookRoot, 'vi/roadmap.mdx'), '# Mẫu đồng bộ\n');
  return { bookRoot, lessonId, enSourceHash, enFrontmatter, enBody, metadata };
}

afterEach(async () => {
  await Promise.all(temporaryRoots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe('content sync source inventory', () => {
  it('derives the exact file and directory allowlists from the manifest lesson IDs', () => {
    const inventory = contentFileAllowlistForManifest({
      lessons: ['01-relational-foundations', '02-modeling-keys-and-constraints'],
    });

    expect([...inventory.directories].sort()).toEqual([
      'en',
      'en/lessons',
      'en/quizzes',
      'vi',
      'vi/lessons',
      'vi/quizzes',
    ]);
    expect([...inventory.files].sort()).toEqual(
      [
        'book.json',
        'resources.json',
        'en/book.meta.json',
        'en/roadmap.mdx',
        'en/final-test.json',
        'en/lessons/01-relational-foundations.mdx',
        'en/lessons/02-modeling-keys-and-constraints.mdx',
        'en/quizzes/01-relational-foundations.json',
        'en/quizzes/02-modeling-keys-and-constraints.json',
        'vi/book.meta.json',
        'vi/roadmap.mdx',
        'vi/final-test.json',
        'vi/lessons/01-relational-foundations.mdx',
        'vi/lessons/02-modeling-keys-and-constraints.mdx',
        'vi/quizzes/01-relational-foundations.json',
        'vi/quizzes/02-modeling-keys-and-constraints.json',
      ].sort(),
    );
  });

  it('returns no sync input for a draft book even when all bilingual lessons are present', async () => {
    const parent = await mkdtemp(join(tmpdir(), 'bluv-content-sync-draft-'));
    temporaryRoots.push(parent);
    const contentRoot = join(parent, 'books');
    await mkdir(contentRoot);
    await cp(resolve('content/books/database'), join(contentRoot, 'draft-database'), { recursive: true });

    await expect(
      loadPublishedContentSyncBooks(contentRoot, { trustedRoot: parent, sourceHashWaivers: [] }),
    ).resolves.toEqual([]);
  });

  it('loads only validated published inputs and computes the same canonical lesson revision used by progress', async () => {
    const parent = await mkdtemp(join(tmpdir(), 'bluv-content-sync-published-'));
    temporaryRoots.push(parent);
    const contentRoot = join(parent, 'books');
    await mkdir(contentRoot);
    const { lessonId, enSourceHash, enFrontmatter, enBody, metadata } = await makePublishedBook(contentRoot);

    const books = await loadPublishedContentSyncBooks(contentRoot, {
      trustedRoot: parent,
      sourceHashWaivers: [],
    });

    expect(books).toHaveLength(1);
    expect(books[0]).toMatchObject({ id: 'sync-sample', slug: 'sync-sample', status: 'published' });
    expect(books[0]?.projection).toMatchObject({
      book: {
        translations: {
          en: { title: metadata.en.title },
          vi: { title: metadata.vi.title },
        },
      },
      lessons: [{ id: lessonId, sourceHash: enSourceHash }],
      finalTests: { en: { id: 'sync-final' }, vi: { id: 'sync-final' } },
    });
    const projection = books[0]?.projection as unknown as {
      lessons: Array<{
        contentRevisionHash: string;
        translations: { en: { frontmatter: Record<string, unknown>; content: string } };
      }>;
    };
    const expectedRevision = hashCanonicalEnglishLesson({
      id: 'sync-sample',
      slug: 'sync-sample',
      firstLessonId: lessonId,
      title: metadata.en.title,
      description: metadata.en.description,
      contentLocale: 'en',
      availableLocales: ['en', 'vi'],
      lessonId,
      lessonTitle: enFrontmatter.title,
      summary: enFrontmatter.summary,
      level: 'beginner',
      estimatedMinutes: 5,
      prerequisites: [],
      tags: ['sync', 'test'],
      lastVerified: '2026-12-15',
      sectionOutline: getLessonSectionOutline(enBody),
      content: enBody,
    });
    expect(projection.lessons[0]?.contentRevisionHash).toBe(expectedRevision);
    expect(projection.lessons[0]?.translations.en.frontmatter).not.toHaveProperty('sourceHash', undefined);
    expect(projection.lessons[0]?.translations.en.content).toBe(enBody);
    expect(createContentHash(books[0]?.projection)).toMatch(/^[a-f0-9]{64}$/);
  });
});
