import { cp, mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readRepositoryLesson } from '../../../src/modules/content/infrastructure/content-files';

const book = {
  id: 's0-fixture-book',
  slug: 'e2e-sample-book',
  firstLessonId: '01-introduction',
  title: 'Fixture book',
  description: 'Fixture content.',
};

const stableHeadings = [
  ['outcomes', 'Learning outcomes', 'Mục tiêu học tập'],
  ['setup-disposable-session', 'Set up a disposable session', 'Thiết lập phiên dùng một lần'],
  ['concepts-mental-model', 'Concepts and mental model', 'Khái niệm và mô hình tư duy'],
  ['contextual-worked-example', 'Contextual worked example', 'Ví dụ có ngữ cảnh'],
  ['guided-practice', 'Guided practice', 'Thực hành có hướng dẫn'],
  ['checkable-result', 'Checkable result', 'Kết quả có thể kiểm tra'],
  ['pitfalls-diagnosis', 'Pitfalls and diagnosis', 'Lỗi thường gặp và chẩn đoán'],
  ['recap-reflection', 'Recap and reflection', 'Ôn tập và suy ngẫm'],
  ['working-with-ai-agents', 'Working with AI agents', 'Làm việc với AI agent'],
  ['sources', 'Sources', 'Nguồn'],
] as const;

async function copyPublishedFixture(contentRoot: string) {
  const bookDirectory = join(contentRoot, book.slug);
  await cp(resolve('tests/fixtures/content/reader'), bookDirectory, { recursive: true });
  const manifestPath = join(bookDirectory, 'book.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as { status: string };
  await writeFile(manifestPath, JSON.stringify({ ...manifest, status: 'published' }));
  return bookDirectory;
}

describe('content file containment', () => {
  it('maps stable HTML section ids to locale-neutral keys and skips non-outline setup headings', async () => {
    const trustedRoot = await mkdtemp(join(tmpdir(), 'bluv-content-stable-section-root-'));
    const root = join(trustedRoot, 'content/books');
    try {
      await mkdir(root, { recursive: true });
      const bookDirectory = await copyPublishedFixture(root);
      await mkdir(join(bookDirectory, 'vi/lessons'), { recursive: true });
      const englishPath = join(bookDirectory, 'en/lessons/01-introduction.mdx');
      const source = await readFile(englishPath, 'utf8');
      const frontmatter = source.match(/^---[\s\S]*?---\n/)?.[0];
      if (!frontmatter) throw new Error('The reader fixture must retain valid frontmatter.');
      for (const locale of ['en', 'vi'] as const) {
        const path = join(bookDirectory, `${locale}/lessons/01-introduction.mdx`);
        const headings = stableHeadings
          .map(([id, english, vietnamese]) => `<h2 id="${id}">${locale === 'en' ? english : vietnamese}</h2>`)
          .join('\n\n');
        await writeFile(path, `${frontmatter}\n${headings}\n`);
      }

      const english = await readRepositoryLesson(root, book, 'en', '01-introduction', trustedRoot);
      const vietnamese = await readRepositoryLesson(root, book, 'vi', '01-introduction', trustedRoot);

      expect(english?.sectionOutline.map(({ key, title }) => ({ key, title }))).toEqual([
        { key: 'outcomes', title: 'Learning outcomes' },
        { key: 'concepts', title: 'Concepts and mental model' },
        { key: 'worked-example', title: 'Contextual worked example' },
        { key: 'guided-practice', title: 'Guided practice' },
        { key: 'checkable-result', title: 'Checkable result' },
        { key: 'pitfalls', title: 'Pitfalls and diagnosis' },
        { key: 'recap', title: 'Recap and reflection' },
        { key: 'ai-review', title: 'Working with AI agents' },
        { key: 'sources', title: 'Sources' },
      ]);
      expect(vietnamese?.sectionOutline.map(({ key, title }) => ({ key, title }))).toEqual([
        { key: 'outcomes', title: 'Mục tiêu học tập' },
        { key: 'concepts', title: 'Khái niệm và mô hình tư duy' },
        { key: 'worked-example', title: 'Ví dụ có ngữ cảnh' },
        { key: 'guided-practice', title: 'Thực hành có hướng dẫn' },
        { key: 'checkable-result', title: 'Kết quả có thể kiểm tra' },
        { key: 'pitfalls', title: 'Lỗi thường gặp và chẩn đoán' },
        { key: 'recap', title: 'Ôn tập và suy ngẫm' },
        { key: 'ai-review', title: 'Làm việc với AI agent' },
        { key: 'sources', title: 'Nguồn' },
      ]);
    } finally {
      await rm(trustedRoot, { recursive: true, force: true });
    }
  });

  it('continues to extract the existing Markdown fixture headings positionally', async () => {
    const trustedRoot = await mkdtemp(join(tmpdir(), 'bluv-content-markdown-outline-root-'));
    const root = join(trustedRoot, 'content/books');
    try {
      await mkdir(root, { recursive: true });
      await copyPublishedFixture(root);

      const lesson = await readRepositoryLesson(root, book, 'en', '01-introduction', trustedRoot);

      expect(lesson?.sectionOutline[0]).toEqual({ key: 'outcomes', title: 'Read the lesson' });
    } finally {
      await rm(trustedRoot, { recursive: true, force: true });
    }
  });

  it.each(['locale', 'lessons'] as const)(
    'falls back to English when the %s ancestor is a symlink',
    async (ancestor) => {
      const trustedRoot = await mkdtemp(join(tmpdir(), 'bluv-content-symlink-root-'));
      const root = join(trustedRoot, 'content/books');
      const outside = await mkdtemp(join(tmpdir(), 'bluv-content-symlink-outside-'));
      try {
        await mkdir(root, { recursive: true });
        const bookDirectory = await copyPublishedFixture(root);

        const englishSource = await readFile(join(bookDirectory, 'en/lessons/01-introduction.mdx'), 'utf8');
        await mkdir(join(outside, 'lessons'), { recursive: true });
        await writeFile(
          join(outside, 'lessons/01-introduction.mdx'),
          englishSource.replace('This fixture-only paragraph', 'SYMLINK_ESCAPE_SENTINEL'),
        );
        await rm(join(bookDirectory, 'vi'), { recursive: true, force: true });

        if (ancestor === 'locale') {
          await symlink(outside, join(bookDirectory, 'vi'), 'dir');
        } else {
          await mkdir(join(bookDirectory, 'vi'));
          await symlink(join(outside, 'lessons'), join(bookDirectory, 'vi/lessons'), 'dir');
        }

        const lesson = await readRepositoryLesson(root, book, 'vi', '01-introduction', trustedRoot);
        expect(lesson?.contentLocale).toBe('en');
        expect(lesson?.content).not.toContain('SYMLINK_ESCAPE_SENTINEL');
      } finally {
        await rm(trustedRoot, { recursive: true, force: true });
        await rm(outside, { recursive: true, force: true });
      }
    },
  );

  it('rejects a supplied content root that is a symlink', async () => {
    const trustedRoot = await mkdtemp(join(tmpdir(), 'bluv-content-root-symlink-'));
    const realRoot = join(trustedRoot, 'real/books');
    const linkedRoot = join(trustedRoot, 'linked-books');
    try {
      await mkdir(realRoot, { recursive: true });
      await copyPublishedFixture(realRoot);
      await symlink(realRoot, linkedRoot, 'dir');

      await expect(readRepositoryLesson(linkedRoot, book, 'en', '01-introduction', trustedRoot)).resolves.toBeNull();
    } finally {
      await rm(trustedRoot, { recursive: true, force: true });
    }
  });

  it('rejects a symlinked ancestor between the trusted root and content root', async () => {
    const trustedRoot = await mkdtemp(join(tmpdir(), 'bluv-content-ancestor-symlink-'));
    const realProject = join(trustedRoot, 'project');
    const linkedProject = join(trustedRoot, 'project-alias');
    const realContentRoot = join(realProject, 'content/books');
    const linkedContentRoot = join(linkedProject, 'content/books');
    try {
      await mkdir(realContentRoot, { recursive: true });
      await copyPublishedFixture(realContentRoot);
      await symlink(realProject, linkedProject, 'dir');

      await expect(
        readRepositoryLesson(linkedContentRoot, book, 'en', '01-introduction', trustedRoot),
      ).resolves.toBeNull();
    } finally {
      await rm(trustedRoot, { recursive: true, force: true });
    }
  });

  it('rejects a symlinked top-level book entry', async () => {
    const trustedRoot = await mkdtemp(join(tmpdir(), 'bluv-content-book-symlink-'));
    const root = join(trustedRoot, 'content/books');
    const outsideBook = join(trustedRoot, 'outside/e2e-sample-book');
    try {
      await mkdir(root, { recursive: true });
      await copyPublishedFixture(outsideBook);
      await symlink(outsideBook, join(root, book.slug), 'dir');

      await expect(readRepositoryLesson(root, book, 'en', '01-introduction', trustedRoot)).resolves.toBeNull();
    } finally {
      await rm(trustedRoot, { recursive: true, force: true });
    }
  });
});
