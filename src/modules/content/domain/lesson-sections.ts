export const requiredS1LessonSections = [
  { id: 'outcomes', key: 'outcomes' },
  { id: 'concepts-mental-model', key: 'concepts' },
  { id: 'contextual-worked-example', key: 'worked-example' },
  { id: 'guided-practice', key: 'guided-practice' },
  { id: 'checkable-result', key: 'checkable-result' },
  { id: 'pitfalls-diagnosis', key: 'pitfalls' },
  { id: 'recap-reflection', key: 'recap' },
  { id: 'working-with-ai-agents', key: 'ai-review' },
  { id: 'sources', key: 'sources' },
] as const;

export type RequiredLessonSectionKey = (typeof requiredS1LessonSections)[number]['key'];
type InstructionalSectionId = Exclude<(typeof requiredS1LessonSections)[number]['id'], 'sources'>;

export const minimumTeachingSectionWords: Readonly<Record<InstructionalSectionId, number>> = {
  outcomes: 20,
  'concepts-mental-model': 40,
  'contextual-worked-example': 30,
  'guided-practice': 30,
  'checkable-result': 15,
  'pitfalls-diagnosis': 25,
  'recap-reflection': 20,
  'working-with-ai-agents': 25,
};

export type LessonSectionOutlineEntry = {
  key: RequiredLessonSectionKey;
  title: string;
  sourceId?: string;
};

type HtmlHeading = { id?: string; title: string; start: number; end: number };

const requiredSectionById = new Map<string, (typeof requiredS1LessonSections)[number]>(
  requiredS1LessonSections.map((section) => [section.id, section]),
);
const placeholderSourcePattern = /\b(?:fake|placeholder|todo|tbd|lorem ipsum)\b|\bsource\s*(?:goes here|here|\d+)\b/i;
const placeholderHostPattern = /(?:^|\.)(?:example|invalid|test|localhost)(?:\.|$)/i;

function maskFencedCode(source: string): string {
  let openFence: { character: string; length: number } | null = null;
  return source
    .split('\n')
    .map((line) => {
      const fence = line.match(/^\s{0,3}(`{3,}|~{3,})/)?.[1];
      if (openFence) {
        if (fence && fence[0] === openFence.character && fence.length >= openFence.length) openFence = null;
        return ' '.repeat(line.length);
      }
      if (fence) {
        openFence = { character: fence[0], length: fence.length };
        return ' '.repeat(line.length);
      }
      return line;
    })
    .join('\n');
}

function maskMatches(source: string, pattern: RegExp): string {
  return source.replace(pattern, (match) => match.replace(/[^\r\n]/g, ' '));
}

function maskInlineCodeSpans(source: string): string {
  const characters = source.split('');
  let index = 0;
  while (index < characters.length) {
    if (characters[index] !== '`') {
      index += 1;
      continue;
    }

    let delimiterEnd = index + 1;
    while (characters[delimiterEnd] === '`') delimiterEnd += 1;
    const delimiterLength = delimiterEnd - index;
    let searchIndex = delimiterEnd;
    let closingEnd = -1;
    while (searchIndex < characters.length) {
      if (characters[searchIndex] !== '`') {
        searchIndex += 1;
        continue;
      }
      let runEnd = searchIndex + 1;
      while (characters[runEnd] === '`') runEnd += 1;
      if (runEnd - searchIndex === delimiterLength) {
        closingEnd = runEnd;
        break;
      }
      searchIndex = runEnd;
    }

    if (closingEnd === -1) {
      index = delimiterEnd;
      continue;
    }
    for (let cursor = index; cursor < closingEnd; cursor += 1) {
      if (characters[cursor] !== '\n' && characters[cursor] !== '\r') characters[cursor] = ' ';
    }
    index = closingEnd;
  }
  return characters.join('');
}

function maskNonRenderedContent(source: string): string {
  const withoutComments = maskMatches(source, /<!--[\s\S]*?(?:-->|$)/g);
  const withoutRawCode = maskMatches(withoutComments, /<(pre|code)\b[^>]*>[\s\S]*?<\/\1\s*>/gi);
  return maskInlineCodeSpans(withoutRawCode);
}

function parseHtmlH2Headings(source: string): HtmlHeading[] {
  const visibleSource = maskNonRenderedContent(maskFencedCode(source));
  return [...visibleSource.matchAll(/<h2\b([^>]*)>([\s\S]*?)<\/h2\s*>/gi)].map((match) => {
    const start = match.index ?? 0;
    const originalHeading = source.slice(start, start + match[0].length).match(/^<h2\b([^>]*)>([\s\S]*?)<\/h2\s*>$/i);
    const [, attributes, rawTitle] = originalHeading ?? match;
    const id = attributes.match(/\bid\s*=\s*(["'])(.*?)\1/i)?.[2];
    const title = rawTitle
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return { id, title, start, end: start + match[0].length };
  });
}

function substantiveWordCount(source: string): number {
  const text = maskNonRenderedContent(maskFencedCode(source))
    .replace(/<pre\b[^>]*>[\s\S]*?<\/pre\s*>/gi, ' ')
    .replace(/<code\b[^>]*>[\s\S]*?<\/code\s*>/gi, ' ')
    .replace(/^(?: {4,}|\t).*$/gm, ' ')
    .replace(/<h[1-6]\b[^>]*>[\s\S]*?<\/h[1-6]\s*>/gi, ' ')
    .replace(/^\s{0,3}#{1,6}\s+.*$/gm, ' ')
    .replace(/`+[^`]*`+/g, ' ')
    .replace(/!?\[[^\]]+\]\([^)]*\)/g, ' ')
    .replace(/(?:https?:\/\/|www\.)[^\s<>)]+/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(?:[a-z]+|#\d+|#x[\da-f]+);/gi, ' ');
  return text.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)?.length ?? 0;
}

function normalizedUrl(candidate: string): URL | null {
  const trimmed = candidate.replace(/[.,;:!?]+$/, '');
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'https:' || !url.hostname.includes('.') || placeholderHostPattern.test(url.hostname))
      return null;
    return url;
  } catch {
    return null;
  }
}

function isValidSourceCitation(item: string): boolean {
  const trimmed = item.trim();
  if (!trimmed || placeholderSourcePattern.test(trimmed)) return false;

  const markdownLinks = [...trimmed.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)];
  const rawUrls = [...trimmed.matchAll(/https?:\/\/[^\s<>)]+/gi)].map((match) => match[0]);
  const urls = markdownLinks.map((match) => match[2]).concat(rawUrls);
  if (urls.length > 0) {
    if (urls.some((candidate) => normalizedUrl(candidate) === null)) return false;
    return markdownLinks.every((match) => {
      const label = match[1].replace(/[*_~`]/g, '').trim();
      const words = label.match(/[\p{L}\p{N}]+/gu) ?? [];
      return words.length >= 2 && !/^(?:here|link|source|click here)$/i.test(label);
    });
  }

  const words = trimmed.match(/[\p{L}\p{N}]+/gu) ?? [];
  const hasBibliographicMarker = /\b(?:1[89]\d{2}|20\d{2}|doi)\b/i.test(trimmed);
  return words.length >= 5 && hasBibliographicMarker;
}

function validateSourceList(source: string): string[] {
  const visible = maskNonRenderedContent(maskFencedCode(source));
  const entries = [...visible.matchAll(/^\s{0,3}(?:[-*+]|\d+[.)])\s+(.+?)\s*$/gm)].map((match) => match[1]);
  if (entries.length === 0) return ['section "sources" requires at least one valid citation or link.'];
  if (entries.some((entry) => !isValidSourceCitation(entry))) {
    return ['section "sources" contains an invalid or placeholder citation.'];
  }
  return [];
}

export function getLessonSectionOutline(source: string): LessonSectionOutlineEntry[] {
  const headings = parseHtmlH2Headings(source);
  const stableHeadings = headings.filter((heading) => heading.id && requiredSectionById.has(heading.id));
  if (stableHeadings.length > 0) {
    const firstHeadingById = new Map<string, HtmlHeading>();
    for (const heading of stableHeadings) {
      if (heading.id && !firstHeadingById.has(heading.id)) firstHeadingById.set(heading.id, heading);
    }
    return requiredS1LessonSections.flatMap((section) => {
      const heading = firstHeadingById.get(section.id);
      return heading ? [{ key: section.key, title: heading.title, sourceId: section.id }] : [];
    });
  }

  return [...maskFencedCode(source).matchAll(/^##\s+(.+?)\s*#*\s*$/gm)]
    .slice(0, requiredS1LessonSections.length)
    .map((match, index) => ({
      key: requiredS1LessonSections[index].key,
      title: match[1].trim(),
    }));
}

export function validateS1LessonSections(source: string): string[] {
  const headings = parseHtmlH2Headings(source);
  const requiredHeadings = headings.filter((heading) => heading.id && requiredSectionById.has(heading.id));
  const counts = new Map<string, number>();
  for (const heading of requiredHeadings) {
    if (heading.id) counts.set(heading.id, (counts.get(heading.id) ?? 0) + 1);
  }

  const errors: string[] = [];
  for (const section of requiredS1LessonSections) {
    const count = counts.get(section.id) ?? 0;
    if (count === 0) errors.push(`missing required section id "${section.id}".`);
    if (count > 1) errors.push(`duplicate required section id "${section.id}".`);
  }

  const hasEveryUniqueRequiredId = requiredS1LessonSections.every((section) => counts.get(section.id) === 1);
  if (
    hasEveryUniqueRequiredId &&
    requiredHeadings.some((heading, index) => heading.id !== requiredS1LessonSections[index]?.id)
  ) {
    errors.push('required section ids must appear in canonical S1 order.');
  }

  for (const heading of requiredHeadings) {
    if (!heading.id) continue;
    const section = requiredSectionById.get(heading.id);
    if (!section) continue;
    const headingIndex = headings.indexOf(heading);
    const nextHeading = headings[headingIndex + 1];
    const sectionBody = source.slice(heading.end, nextHeading?.start ?? source.length);
    if (section.id === 'sources') {
      errors.push(...validateSourceList(sectionBody));
      continue;
    }

    const minimumWords = minimumTeachingSectionWords[section.id];
    const wordCount = substantiveWordCount(sectionBody);
    if (wordCount < minimumWords) {
      errors.push(
        `section "${section.id}" requires at least ${minimumWords} words of substantive prose (found ${wordCount}).`,
      );
    }
  }

  return errors;
}
