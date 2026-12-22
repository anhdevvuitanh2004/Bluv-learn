import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import {
  loadDocumentedSourceHashWaivers,
  parseContentLessonSource,
  runContentValidation,
} from './content-validation.mjs';
import { getLessonSectionOutline } from '../src/modules/content/domain/lesson-sections.ts';
import { hashCanonicalEnglishLesson } from '../src/modules/content/application/content-revision-hash.ts';

function sha256(source) {
  return createHash('sha256').update(source.replace(/\r\n?/g, '\n'), 'utf8').digest('hex');
}

async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf8'));
}

export async function loadPublishedContentSyncBooks(contentRoot = 'content/books', options = {}) {
  const trustedRoot = resolve(options.trustedRoot ?? process.cwd());
  const absoluteRoot = resolve(contentRoot);
  const sourceHashWaivers = options.sourceHashWaivers ?? (await loadDocumentedSourceHashWaivers());
  const overall = await runContentValidation(absoluteRoot, { trustedRoot, sourceHashWaivers });
  if (overall.errors.length > 0) throw new Error(`Content validation failed:\n${overall.errors.join('\n')}`);

  const entries = await readdir(absoluteRoot, { withFileTypes: true });
  const books = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const bookDirectory = join(absoluteRoot, entry.name);
    const manifest = await readJson(join(bookDirectory, 'book.json'));
    if (manifest.status !== 'published') continue;

    const publication = await runContentValidation(bookDirectory, {
      promote: true,
      trustedRoot,
      sourceHashWaivers,
    });
    if (publication.errors.length > 0) {
      throw new Error(`Published content ${manifest.id} failed validation:\n${publication.errors.join('\n')}`);
    }

    const englishMetadata = await readJson(join(bookDirectory, 'en/book.meta.json'));
    const vietnameseMetadata = await readJson(join(bookDirectory, 'vi/book.meta.json'));
    const bookTranslations = {
      en: { ...englishMetadata, roadmap: await readFile(join(bookDirectory, 'en/roadmap.mdx'), 'utf8') },
      vi: { ...vietnameseMetadata, roadmap: await readFile(join(bookDirectory, 'vi/roadmap.mdx'), 'utf8') },
    };
    const availableLocales = ['en', 'vi'];
    const lessons = [];
    const quizTranslations = { en: [], vi: [] };
    for (const [index, lessonId] of manifest.lessons.entries()) {
      const sourceByLocale = {};
      const parsedByLocale = {};
      const lessonTranslations = {};
      for (const locale of ['en', 'vi']) {
        const source = await readFile(join(bookDirectory, locale, 'lessons', `${lessonId}.mdx`), 'utf8');
        const parsed = parseContentLessonSource(source);
        const frontmatter = Object.fromEntries(
          Object.entries(parsed.frontmatter).filter(([, value]) => value !== undefined),
        );
        sourceByLocale[locale] = source;
        parsedByLocale[locale] = parsed;
        lessonTranslations[locale] = {
          title: parsed.frontmatter.title,
          summary: parsed.frontmatter.summary,
          content: parsed.body,
          frontmatter,
          sourceHash: sha256(source),
        };
        quizTranslations[locale].push({
          lessonId,
          assessment: await readJson(join(bookDirectory, locale, 'quizzes', `${lessonId}.json`)),
        });
      }
      const english = parsedByLocale.en;
      const canonicalLesson = {
        id: manifest.id,
        slug: manifest.slug,
        firstLessonId: manifest.lessons[0],
        title: englishMetadata.title,
        description: englishMetadata.description,
        contentLocale: 'en',
        availableLocales,
        lessonId,
        lessonTitle: english.frontmatter.title,
        summary: english.frontmatter.summary,
        level: english.frontmatter.level,
        estimatedMinutes: english.frontmatter.estimatedMinutes,
        prerequisites: english.frontmatter.prerequisites,
        tags: english.frontmatter.tags,
        lastVerified: english.frontmatter.lastVerified,
        sectionOutline: getLessonSectionOutline(english.body),
        content: english.body,
      };
      lessons.push({
        id: lessonId,
        order: index + 1,
        sourceHash: sha256(sourceByLocale.en),
        contentRevisionHash: hashCanonicalEnglishLesson(canonicalLesson),
        translations: lessonTranslations,
      });
    }

    const finalTests = {
      en: await readJson(join(bookDirectory, 'en/final-test.json')),
      vi: await readJson(join(bookDirectory, 'vi/final-test.json')),
    };
    let resources = null;
    try {
      resources = await readJson(join(bookDirectory, 'resources.json'));
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }

    books.push({
      id: manifest.id,
      slug: manifest.slug,
      status: 'published',
      projection: {
        book: {
          id: manifest.id,
          slug: manifest.slug,
          order: manifest.order,
          level: manifest.level,
          prerequisites: manifest.prerequisites,
          translations: bookTranslations,
        },
        lessons,
        quizzes: quizTranslations,
        finalTests,
        resources,
      },
    });
  }
  return books;
}
