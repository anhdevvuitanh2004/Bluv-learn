import { createHash } from 'node:crypto';
import { lstat, readdir, readFile, realpath } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import {
  bookManifestSchema,
  bookMetadataSchema,
  finalTestSchema,
  lessonFrontmatterSchema,
  quizSchema,
} from '../src/modules/content/schemas.ts';
import { validatePrerequisites } from '../src/modules/content/domain/prerequisites.ts';
import { validateS1LessonSections } from '../src/modules/content/domain/lesson-sections.ts';

export function duplicateJsonKeys(source) {
  let index = 0;
  const duplicates = [];
  const skipSpace = () => {
    while (/\s/.test(source[index] ?? '')) index += 1;
  };
  const parseString = () => {
    const start = index;
    index += 1;
    while (index < source.length) {
      if (source[index] === '\\') index += 2;
      else if (source[index++] === '"') break;
    }
    return JSON.parse(source.slice(start, index));
  };
  const parseValue = () => {
    skipSpace();
    if (source[index] === '{') {
      index += 1;
      const keys = new Set();
      skipSpace();
      while (source[index] !== '}') {
        skipSpace();
        const key = parseString();
        if (keys.has(key)) duplicates.push(key);
        keys.add(key);
        skipSpace();
        index += 1;
        parseValue();
        skipSpace();
        if (source[index] === ',') {
          index += 1;
          continue;
        }
        break;
      }
      index += 1;
      return;
    }
    if (source[index] === '[') {
      index += 1;
      skipSpace();
      while (source[index] !== ']') {
        parseValue();
        skipSpace();
        if (source[index] === ',') {
          index += 1;
          continue;
        }
        break;
      }
      index += 1;
      return;
    }
    if (source[index] === '"') {
      parseString();
      return;
    }
    while (index < source.length && !/[\s,}\]]/.test(source[index])) index += 1;
  };
  try {
    parseValue();
  } catch {
    return ['<invalid JSON>'];
  }
  return duplicates;
}

async function parseJsonFile(path, errors) {
  const source = await readFile(path, 'utf8');
  for (const key of duplicateJsonKeys(source)) errors.push(`${path}: duplicate JSON key ${key}.`);
  try {
    return JSON.parse(source);
  } catch {
    errors.push(`${path}: invalid JSON.`);
    return null;
  }
}

function parseFrontmatter(source) {
  const match = source.match(/^---\s*\n([\s\S]*?)\n---\s*\n/);
  if (!match) throw new Error('Missing YAML frontmatter.');
  const yaml = match[1];
  const readString = (name) => yaml.match(new RegExp(`^${name}:\\s*"([^"]*)"$`, 'm'))?.[1];
  const readArray = (name) => {
    const raw = yaml.match(new RegExp(`^${name}:\\s*(\\[[^\\n]*\\])$`, 'm'))?.[1];
    if (!raw) return undefined;
    try {
      return JSON.parse(raw);
    } catch {
      return undefined;
    }
  };
  const minutes = yaml.match(/^estimatedMinutes:\s*(\d+(?:\.\d+)?)$/m)?.[1];
  return {
    frontmatter: {
      title: readString('title'),
      summary: readString('summary'),
      level: readString('level'),
      estimatedMinutes: minutes ? Number(minutes) : undefined,
      prerequisites: readArray('prerequisites'),
      tags: readArray('tags'),
      lastVerified: readString('lastVerified'),
      sources: readArray('sources'),
      sourceHash: readString('sourceHash'),
    },
    body: source.slice(match[0].length),
  };
}

function addSchemaErrors(schema, data, path, errors) {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    for (const issue of parsed.error.issues)
      errors.push(`${path}: ${issue.path.join('.') || '<root>'}: ${issue.message}`);
  }
  return parsed.success ? parsed.data : null;
}

function validateAssessmentParity(english, vietnamese, path, errors) {
  if (!english || !vietnamese) return;
  if (english.id !== vietnamese.id || english.questions.length !== vietnamese.questions.length) {
    errors.push(`${path}: localized assessment ids or question counts differ.`);
    return;
  }
  if (english.version !== vietnamese.version) {
    errors.push(`${path}: localized assessment versions differ.`);
    return;
  }
  for (let index = 0; index < english.questions.length; index += 1) {
    const en = english.questions[index];
    const vi = vietnamese.questions[index];
    const enOptions = en.options.map((option) => option.id).sort();
    const viOptions = vi.options.map((option) => option.id).sort();
    if (
      en.id !== vi.id ||
      en.lessonId !== vi.lessonId ||
      en.correctOptionId !== vi.correctOptionId ||
      JSON.stringify(enOptions) !== JSON.stringify(viOptions)
    ) {
      errors.push(`${path}: question ${index + 1} has different locale-stable ids or correct option.`);
    }
  }
}

function validateBookQuestionIds(assessment, path, directory, questionIds, errors) {
  if (!assessment) return;
  const relativePath = relative(directory, path).split(sep).join('/');
  for (const question of assessment.questions) {
    const previousPath = questionIds.get(question.id);
    if (previousPath) {
      errors.push(`${relativePath}: question id ${question.id} is already used in ${previousPath}.`);
    } else {
      questionIds.set(question.id, relativePath);
    }
  }
}

function validateFinalTestCoverage(finalTest, lessons, path, errors) {
  if (!finalTest) return;
  const counts = new Map(lessons.map((lesson) => [lesson, 0]));
  let scenarioQuestions = 0;
  for (const question of finalTest.questions) {
    if (!counts.has(question.lessonId))
      errors.push(`${path}: question ${question.id} references unknown lesson ${question.lessonId}.`);
    else counts.set(question.lessonId, (counts.get(question.lessonId) ?? 0) + 1);
    if (question.type === 'scenario') scenarioQuestions += 1;
  }
  const values = [...counts.values()];
  if (values.some((count) => count === 0) || Math.max(...values) - Math.min(...values) > 1) {
    errors.push(`${path}: each lesson must be represented and question counts may differ by at most one.`);
  }
  if (scenarioQuestions / finalTest.questions.length < 0.3)
    errors.push(`${path}: at least 30% of questions must be scenarios.`);
}

async function validateBook(directory, errors, warnings, options) {
  if (!(await hasSafePathComponents(options.trustedRoot, directory))) {
    errors.push(`${directory}: symlinked content root or book path is not allowed.`);
    return null;
  }
  if (!(await isDirectory(directory))) {
    errors.push(`${directory}: a book entry must be a directory.`);
    return null;
  }
  if (await reportSymlinkedEntries(directory, errors)) return null;
  const manifestPath = join(directory, 'book.json');
  const rawManifest = await parseJsonFile(manifestPath, errors);
  if (!rawManifest) return null;
  const manifest = addSchemaErrors(bookManifestSchema, rawManifest, manifestPath, errors);
  if (!manifest) return null;
  await validateUnlistedFiles(directory, manifest, errors);
  const publicationRequired = manifest.status === 'published' || options.promote;
  const englishRoot = join(directory, 'en');
  const hasEnglishRoot = await isDirectory(englishRoot);
  if (publicationRequired && !hasEnglishRoot) {
    errors.push(`${join(directory, 'en')}: published book requires valid English content.`);
  }
  if (publicationRequired && hasEnglishRoot) {
    const roadmapPath = join(englishRoot, 'roadmap.mdx');
    if (!(await isFile(roadmapPath))) {
      errors.push(`${roadmapPath}: publication requires a regular English roadmap.`);
    } else {
      try {
        const roadmap = await readFile(roadmapPath, 'utf8');
        if (roadmap.trim().length === 0) {
          errors.push(`${roadmapPath}: publication requires a nonempty English roadmap.`);
        }
      } catch {
        errors.push(`${roadmapPath}: publication requires a readable English roadmap.`);
      }
    }
  }
  const locales = {};
  for (const locale of ['en', 'vi']) {
    const localeRoot = join(directory, locale);
    if (!(await isDirectory(localeRoot))) {
      if (publicationRequired) {
        const language = locale === 'en' ? 'English' : 'Vietnamese';
        errors.push(`${localeRoot}: published book requires valid ${language} content.`);
      }
      continue;
    }
    const metadataPath = join(localeRoot, 'book.meta.json');
    const metadataExists = await isFile(metadataPath);
    const metadata = metadataExists ? await parseJsonFile(metadataPath, errors) : null;
    if (metadata) addSchemaErrors(bookMetadataSchema, metadata, metadataPath, errors);
    const lessons = new Map();
    const quizzes = new Map();
    const questionIds = new Map();
    for (const lessonId of manifest.lessons) {
      const lessonPath = join(localeRoot, 'lessons', `${lessonId}.mdx`);
      if (!(await isFile(lessonPath))) {
        if (publicationRequired) {
          const language = locale === 'en' ? 'English' : 'Vietnamese';
          errors.push(`${lessonPath}: required ${language} lesson is missing.`);
        }
        continue;
      }
      try {
        const source = await readFile(lessonPath, 'utf8');
        const parsed = parseFrontmatter(source);
        if (manifest.slug === 'database') {
          const relativeLessonPath = relative(directory, lessonPath).split(sep).join('/');
          for (const sectionError of validateS1LessonSections(parsed.body)) {
            errors.push(`${relativeLessonPath}: ${sectionError}`);
          }
        }
        const frontmatter = addSchemaErrors(lessonFrontmatterSchema, parsed.frontmatter, lessonPath, errors);
        lessons.set(lessonId, { ...parsed, frontmatter, source });
        if (locale === 'vi' && locales.en?.lessons.has(lessonId) && !frontmatter?.sourceHash) {
          errors.push(`${lessonPath}: translated lesson is missing sourceHash.`);
        }
        if (locale === 'vi' && frontmatter?.sourceHash) {
          const english = locales.en?.lessons.get(lessonId);
          if (english) {
            const expected = createHash('sha256').update(english.source.replace(/\r\n?/g, '\n'), 'utf8').digest('hex');
            if (expected !== frontmatter.sourceHash) {
              warnings.push(`${lessonPath}: stale sourceHash (warning 1).`);
              const hasApprovedWaiver = (options.sourceHashWaivers ?? []).some(
                (waiver) =>
                  waiver.bookSlug === manifest.slug &&
                  waiver.lessonId === lessonId &&
                  waiver.locale === 'vi' &&
                  waiver.staleHash === frontmatter.sourceHash &&
                  Boolean(waiver.approvedBy?.trim()) &&
                  Boolean(waiver.approvalReference?.trim()) &&
                  Boolean(waiver.rationale?.trim()),
              );
              if (options.promote && !hasApprovedWaiver) {
                errors.push(
                  `${lessonPath}: stale sourceHash blocks promotion without an exact approved waiver in docs/assumptions.md.`,
                );
              } else if (manifest.status === 'published' && !hasApprovedWaiver) {
                errors.push(
                  `${lessonPath}: stale sourceHash blocks published validation without an exact approved waiver in docs/assumptions.md.`,
                );
              }
            }
          }
        }
      } catch (error) {
        errors.push(`${lessonPath}: ${error instanceof Error ? error.message : 'lesson could not be read.'}`);
      }
      const quizPath = join(localeRoot, 'quizzes', `${lessonId}.json`);
      if (!(await isFile(quizPath))) {
        if (publicationRequired) {
          const language = locale === 'en' ? 'English' : 'Vietnamese';
          errors.push(`${quizPath}: required ${language} quiz is missing.`);
        }
        continue;
      }
      try {
        const rawQuiz = await parseJsonFile(quizPath, errors);
        if (rawQuiz) {
          const quiz = addSchemaErrors(quizSchema, rawQuiz, quizPath, errors);
          if (quiz) {
            if (quiz.lessonId !== lessonId) errors.push(`${quizPath}: quiz lessonId must match the lesson file.`);
            if (quiz.questions.some((question) => question.lessonId !== lessonId)) {
              errors.push(`${quizPath}: question lessonId must match the containing lesson.`);
            }
            validateBookQuestionIds(quiz, quizPath, directory, questionIds, errors);
            if (
              quiz.questions.filter((question) => question.type === 'scenario').length / quiz.questions.length <
              0.3
            ) {
              errors.push(`${quizPath}: at least 30% of questions must be scenarios.`);
            }
            quizzes.set(lessonId, quiz);
          }
        }
      } catch {
        if (publicationRequired) {
          const language = locale === 'en' ? 'English' : 'Vietnamese';
          errors.push(`${quizPath}: required ${language} quiz could not be read.`);
        }
      }
    }
    let finalTest = null;
    const finalTestPath = join(localeRoot, 'final-test.json');
    if (await isFile(finalTestPath)) {
      const rawFinalTest = await parseJsonFile(finalTestPath, errors);
      if (rawFinalTest) {
        finalTest = addSchemaErrors(finalTestSchema, rawFinalTest, finalTestPath, errors);
        validateBookQuestionIds(finalTest, finalTestPath, directory, questionIds, errors);
        validateFinalTestCoverage(finalTest, manifest.lessons, finalTestPath, errors);
      }
    } else if (publicationRequired) {
      const language = locale === 'en' ? 'English' : 'Vietnamese';
      errors.push(`${finalTestPath}: required ${language} final test is missing.`);
    }
    if (publicationRequired) {
      const language = locale === 'en' ? 'English' : 'Vietnamese';
      if (!metadata) errors.push(`${metadataPath}: published books need ${language} metadata.`);
      if (lessons.size !== manifest.lessons.length) errors.push(`${localeRoot}: published book has missing lessons.`);
      if (quizzes.size !== manifest.lessons.length)
        errors.push(`${localeRoot}: published book has missing or invalid quizzes.`);
      if (!finalTest) errors.push(`${finalTestPath}: published books require a valid ${language} final test.`);
    }
    locales[locale] = { lessons, quizzes, finalTest };
  }
  if (locales.en && locales.vi) {
    for (const lessonId of manifest.lessons) {
      validateAssessmentParity(
        locales.en.quizzes.get(lessonId),
        locales.vi.quizzes.get(lessonId),
        `${directory}/${lessonId}.quiz`,
        errors,
      );
    }
    validateAssessmentParity(locales.en.finalTest, locales.vi.finalTest, `${directory}/final-test`, errors);
  }
  return manifest;
}

function isWithin(root, path) {
  const pathFromRoot = relative(root, path);
  return (
    pathFromRoot === '' || (!pathFromRoot.startsWith(`..${sep}`) && pathFromRoot !== '..' && !isAbsolute(pathFromRoot))
  );
}

async function hasSafePathComponents(trustedRoot, path) {
  const root = resolve(trustedRoot);
  const target = resolve(path);
  if (!isWithin(root, target)) return false;
  try {
    const rootDetails = await lstat(root);
    if (!rootDetails.isDirectory() || rootDetails.isSymbolicLink()) return false;
    let current = root;
    const components = relative(root, target).split(sep).filter(Boolean);
    for (const [index, component] of components.entries()) {
      current = resolve(current, component);
      const details = await lstat(current);
      if (details.isSymbolicLink()) return false;
      if (index < components.length - 1 && !details.isDirectory()) return false;
    }
    const [realRoot, realTarget] = await Promise.all([realpath(root), realpath(target)]);
    return isWithin(realRoot, realTarget);
  } catch {
    return false;
  }
}

async function isDirectory(path) {
  try {
    const details = await lstat(path);
    return details.isDirectory() && !details.isSymbolicLink();
  } catch {
    return false;
  }
}

async function isFile(path) {
  try {
    const details = await lstat(path);
    return details.isFile() && !details.isSymbolicLink();
  } catch {
    return false;
  }
}

async function reportSymlinkedEntries(directory, errors) {
  let found = false;
  async function visit(currentDirectory) {
    for (const entry of await readdir(currentDirectory, { withFileTypes: true })) {
      const absolutePath = join(currentDirectory, entry.name);
      if (entry.isSymbolicLink()) {
        errors.push(`${absolutePath}: symbolic links are not allowed in book content.`);
        found = true;
      } else if (entry.isDirectory()) {
        await visit(absolutePath);
      }
    }
  }
  await visit(directory);
  return found;
}

export function contentFileAllowlistForManifest(manifest) {
  const allowedDirectories = new Set(['en', 'vi', 'en/lessons', 'en/quizzes', 'vi/lessons', 'vi/quizzes']);
  const allowedFiles = new Set(['book.json', 'resources.json']);
  for (const locale of ['en', 'vi']) {
    allowedFiles.add(`${locale}/book.meta.json`);
    allowedFiles.add(`${locale}/roadmap.mdx`);
    allowedFiles.add(`${locale}/final-test.json`);
    for (const lessonId of manifest.lessons) {
      allowedFiles.add(`${locale}/lessons/${lessonId}.mdx`);
      allowedFiles.add(`${locale}/quizzes/${lessonId}.json`);
    }
  }
  return { directories: allowedDirectories, files: allowedFiles };
}

async function validateUnlistedFiles(directory, manifest, errors) {
  const { directories: allowedDirectories, files: allowedFiles } = contentFileAllowlistForManifest(manifest);
  async function visit(currentDirectory) {
    for (const entry of await readdir(currentDirectory, { withFileTypes: true })) {
      const absolutePath = join(currentDirectory, entry.name);
      const path = relative(directory, absolutePath).split(sep).join('/');
      if (entry.isSymbolicLink()) {
        errors.push(`${absolutePath}: symbolic links are not allowed in book content.`);
      } else if (entry.isDirectory()) {
        if (!allowedDirectories.has(path)) errors.push(`${absolutePath}: unlisted content directory.`);
        await visit(absolutePath);
      } else if (entry.isFile() && !allowedFiles.has(path)) {
        errors.push(`${absolutePath}: unlisted content file.`);
      }
    }
  }
  await visit(directory);
  const resourcesPath = join(directory, 'resources.json');
  try {
    const details = await lstat(resourcesPath);
    if (!details.isFile() || details.isSymbolicLink()) {
      errors.push(`${resourcesPath}: resources must be a regular file.`);
      return;
    }
    await parseJsonFile(resourcesPath, errors);
  } catch {
    // The shared resources file is optional for a draft and is validated when present.
  }
}

export { parseFrontmatter as parseContentLessonSource };

export async function runContentValidation(rootPath, options = {}) {
  const errors = [];
  const warnings = [];
  const absoluteRoot = resolve(rootPath);
  const settings = {
    promote: false,
    sourceHashWaivers: [],
    ...options,
    trustedRoot: resolve(options.trustedRoot ?? process.cwd()),
  };
  if (!(await hasSafePathComponents(settings.trustedRoot, absoluteRoot))) {
    return { errors: [`${rootPath}: symlinked content root or path is not allowed.`], warnings };
  }
  let entries = [];
  let rootIsBook = false;
  try {
    const manifestDetails = await lstat(join(absoluteRoot, 'book.json'));
    rootIsBook = manifestDetails.isFile() || manifestDetails.isSymbolicLink();
  } catch {
    rootIsBook = false;
  }
  try {
    entries = rootIsBook ? [''] : await readdir(absoluteRoot);
  } catch {
    return { errors: [`${rootPath}: content directory is missing.`], warnings };
  }
  const books = [];
  const globalLessonIds = new Map();
  for (const entry of entries) {
    if (entry.startsWith('.')) continue;
    const directory = rootIsBook ? absoluteRoot : join(absoluteRoot, entry);
    if (!(await hasSafePathComponents(settings.trustedRoot, directory))) {
      errors.push(`${directory}: symlinked content root or book path is not allowed.`);
      continue;
    }
    const manifest = await validateBook(directory, errors, warnings, settings);
    if (manifest) {
      const manifestPath = relative(settings.trustedRoot, join(directory, 'book.json')).split(sep).join('/');
      for (const lessonId of manifest.lessons) {
        const firstManifestPath = globalLessonIds.get(lessonId);
        if (firstManifestPath) {
          errors.push(`${manifestPath}: lesson id ${lessonId} is already used in ${firstManifestPath}.`);
        } else {
          globalLessonIds.set(lessonId, manifestPath);
        }
      }
      books.push(manifest);
    }
  }
  errors.push(...validatePrerequisites(books.map((book) => ({ id: book.id, prerequisites: book.prerequisites }))));
  return { errors, warnings };
}

export async function loadDocumentedSourceHashWaivers(path = resolve('docs/assumptions.md')) {
  const source = await readFile(path, 'utf8');
  const startMarker = '<!-- source-hash-waivers:start -->';
  const endMarker = '<!-- source-hash-waivers:end -->';
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start + startMarker.length);
  if (start === -1 || end === -1) return [];
  const block = source.slice(start + startMarker.length, end);
  const json = block.match(/```json\s*([\s\S]*?)\s*```/);
  if (!json) throw new Error('The documented sourceHash waiver block must contain a JSON array.');
  const waivers = JSON.parse(json[1]);
  if (!Array.isArray(waivers)) throw new Error('The documented sourceHash waivers must be a JSON array.');
  for (const [index, waiver] of waivers.entries()) {
    if (
      !waiver ||
      typeof waiver.bookSlug !== 'string' ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(waiver.bookSlug) ||
      typeof waiver.lessonId !== 'string' ||
      !/^\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(waiver.lessonId) ||
      waiver.locale !== 'vi' ||
      typeof waiver.staleHash !== 'string' ||
      !/^[a-f0-9]{64}$/.test(waiver.staleHash) ||
      typeof waiver.approvedBy !== 'string' ||
      !waiver.approvedBy.trim() ||
      typeof waiver.approvalReference !== 'string' ||
      !waiver.approvalReference.trim() ||
      typeof waiver.rationale !== 'string' ||
      !waiver.rationale.trim()
    ) {
      throw new Error(`Documented sourceHash waiver ${index + 1} is incomplete or invalid.`);
    }
  }
  return waivers;
}
