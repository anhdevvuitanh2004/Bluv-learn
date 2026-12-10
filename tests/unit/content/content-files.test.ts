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

async function copyPublishedFixture(contentRoot: string) {
  const bookDirectory = join(contentRoot, book.slug);
  await cp(resolve('tests/fixtures/content/reader'), bookDirectory, { recursive: true });
  const manifestPath = join(bookDirectory, 'book.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as { status: string };
  await writeFile(manifestPath, JSON.stringify({ ...manifest, status: 'published' }));
  return bookDirectory;
}

describe('content file containment', () => {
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
