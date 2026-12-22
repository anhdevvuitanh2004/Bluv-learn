import { lstat, readFile, realpath } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { bookManifestSchema, bookSlugSchema, lessonFrontmatterSchema } from '../schemas';
import { getLessonSectionOutline } from '../domain/lesson-sections';
import type { LessonSection, Locale } from '../application/content-reader';

export type BookManifest = ReturnType<typeof bookManifestSchema.parse>;

export type RepositoryBook = {
  id: string;
  slug: string;
  firstLessonId: string;
  title: string;
  description: string;
};

export type RepositoryLesson = {
  lessonId: string;
  lessonTitle: string;
  summary: string;
  level: 'beginner' | 'intermediate' | 'advanced';
  estimatedMinutes: number;
  prerequisites: string[];
  tags: string[];
  lastVerified: string;
  sectionOutline: LessonSection[];
  content: string;
  contentLocale: Locale;
  availableLocales: Locale[];
};

type LessonSource = {
  title: string;
  summary: string;
  level: 'beginner' | 'intermediate' | 'advanced';
  estimatedMinutes: number;
  prerequisites: string[];
  tags: string[];
  lastVerified: string;
  body: string;
};

function isWithin(root: string, path: string): boolean {
  const pathFromRoot = relative(root, path);
  return (
    pathFromRoot === '' || (!pathFromRoot.startsWith(`..${sep}`) && pathFromRoot !== '..' && !isAbsolute(pathFromRoot))
  );
}

async function readRegularFile(path: string): Promise<string | null> {
  try {
    const details = await lstat(path);
    if (!details.isFile() || details.isSymbolicLink()) return null;
    return await readFile(path, 'utf8');
  } catch {
    return null;
  }
}

async function hasSafePathComponents(root: string, path: string): Promise<boolean> {
  if (!isWithin(root, path)) return false;
  try {
    const rootDetails = await lstat(root);
    if (!rootDetails.isDirectory() || rootDetails.isSymbolicLink()) return false;
    let current = root;
    for (const component of relative(root, path).split(sep).filter(Boolean)) {
      current = resolve(current, component);
      const details = await lstat(current);
      if (details.isSymbolicLink()) return false;
    }
    const [realRoot, realPath] = await Promise.all([realpath(root), realpath(path)]);
    return isWithin(realRoot, realPath);
  } catch {
    return false;
  }
}

async function readRegularFileWithin(root: string, path: string): Promise<string | null> {
  if (!(await hasSafePathComponents(root, path))) return null;
  return readRegularFile(path);
}

async function readManifest(contentRoot: string, id: string, slug: string, trustedRoot: string) {
  if (!bookSlugSchema.safeParse(slug).success) return null;
  const root = resolve(contentRoot);
  const safeRoot = resolve(trustedRoot);
  const bookDirectory = resolve(root, slug);
  if (!isWithin(safeRoot, bookDirectory)) return null;
  try {
    if (!(await hasSafePathComponents(safeRoot, bookDirectory))) return null;
    if (!(await lstat(bookDirectory)).isDirectory()) return null;
  } catch {
    return null;
  }
  const source = await readRegularFileWithin(safeRoot, resolve(bookDirectory, 'book.json'));
  if (!source) return null;
  try {
    const manifest = bookManifestSchema.parse(JSON.parse(source));
    if (manifest.id !== id || manifest.slug !== slug || manifest.status !== 'published') return null;
    return { bookDirectory, safeRoot, manifest };
  } catch {
    return null;
  }
}

function parseFrontmatter(source: string): LessonSource | null {
  const match = source.match(/^---\s*\n([\s\S]*?)\n---\s*\n/);
  if (!match) return null;
  const frontmatter: Record<string, unknown> = {};
  for (const line of match[1].split('\n')) {
    const field = line.match(/^([A-Za-z][A-Za-z0-9]*):\s*(.*)$/);
    if (!field) return null;
    const [, key, raw] = field;
    const value = raw.trim();
    if (/^\[.*\]$/.test(value)) {
      frontmatter[key] = value.slice(1, -1).trim()
        ? value
            .slice(1, -1)
            .split(',')
            .map((item) => item.trim().replace(/^(?:"(.*)"|'(.*)')$/, '$1$2'))
        : [];
    } else if (/^".*"$/.test(value) || /^'.*'$/.test(value)) {
      frontmatter[key] = value.slice(1, -1);
    } else if (/^\d+(?:\.\d+)?$/.test(value)) {
      frontmatter[key] = Number(value);
    } else {
      frontmatter[key] = value;
    }
  }
  const parsed = lessonFrontmatterSchema.safeParse(frontmatter);
  if (!parsed.success) return null;
  return {
    title: parsed.data.title,
    summary: parsed.data.summary,
    level: parsed.data.level,
    estimatedMinutes: parsed.data.estimatedMinutes,
    prerequisites: parsed.data.prerequisites,
    tags: parsed.data.tags,
    lastVerified: parsed.data.lastVerified,
    body: source.slice(match[0].length),
  };
}

async function readLessonSource(
  trustedRoot: string,
  bookDirectory: string,
  locale: 'en' | 'vi',
  lessonId: string,
): Promise<LessonSource | null> {
  const path = resolve(bookDirectory, locale, 'lessons', `${lessonId}.mdx`);
  if (!isWithin(trustedRoot, path)) return null;
  const source = await readRegularFileWithin(trustedRoot, path);
  return source ? parseFrontmatter(source) : null;
}

export async function readPublishedBook(
  contentRoot: string,
  id: string,
  slug: string,
  trustedRoot = process.cwd(),
): Promise<BookManifest | null> {
  const book = await readManifest(contentRoot, id, slug, trustedRoot);
  if (!book) return null;
  const englishLessons = await Promise.all(
    book.manifest.lessons.map((lessonId) => readLessonSource(book.safeRoot, book.bookDirectory, 'en', lessonId)),
  );
  return englishLessons.every((lesson) => lesson !== null) ? book.manifest : null;
}

export async function readRepositoryLesson(
  contentRoot: string,
  book: RepositoryBook,
  locale: 'en' | 'vi',
  lessonId: string,
  trustedRoot = process.cwd(),
): Promise<RepositoryLesson | null> {
  const trustedBook = await readManifest(contentRoot, book.id, book.slug, trustedRoot);
  if (!trustedBook || !trustedBook.manifest.lessons.includes(lessonId)) return null;
  const englishSource = await readLessonSource(trustedBook.safeRoot, trustedBook.bookDirectory, 'en', lessonId);
  if (!englishSource) return null;
  const translatedSource =
    locale === 'vi' ? await readLessonSource(trustedBook.safeRoot, trustedBook.bookDirectory, 'vi', lessonId) : null;
  const selectedSource = translatedSource ?? englishSource;
  const contentLocale = translatedSource ? 'vi' : 'en';
  const availableLocales: Array<'en' | 'vi'> = translatedSource ? ['en', 'vi'] : ['en'];
  return {
    lessonId,
    lessonTitle: selectedSource.title,
    summary: selectedSource.summary,
    level: selectedSource.level,
    estimatedMinutes: selectedSource.estimatedMinutes,
    prerequisites: selectedSource.prerequisites,
    tags: selectedSource.tags,
    lastVerified: selectedSource.lastVerified,
    sectionOutline: getLessonSectionOutline(selectedSource.body) satisfies LessonSection[],
    content: selectedSource.body,
    contentLocale,
    availableLocales,
  };
}
