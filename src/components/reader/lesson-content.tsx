import { Children, cloneElement, Fragment, isValidElement, type ReactElement, type ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';
import type { LessonSection, LessonSectionKey } from '../../modules/content/client';
import { renderApprovedMdx } from '../lesson-body';
import { CodeCopyButton } from './code-copy-button';
import { CodeOverflowHint } from './code-overflow-hint';
import styles from './reader.module.css';

type ElementProps = { children?: ReactNode; className?: string } & Record<string, unknown>;

const pedagogySectionClasses: Record<LessonSectionKey, string> = {
  outcomes: styles.pedagogySection,
  concepts: styles.pedagogySection,
  'worked-example': `${styles.pedagogySection} ${styles.workedExampleSection}`,
  'guided-practice': `${styles.pedagogySection} ${styles.guidedPracticeSection}`,
  'checkable-result': `${styles.pedagogySection} ${styles.checkableResultSection}`,
  pitfalls: styles.pedagogySection,
  recap: styles.pedagogySection,
  'ai-review': styles.pedagogySection,
  sources: styles.pedagogySection,
};

const codeLanguageLabels: Record<string, string> = {
  bash: 'Bash',
  css: 'CSS',
  html: 'HTML',
  javascript: 'JavaScript',
  js: 'JavaScript',
  json: 'JSON',
  md: 'Markdown',
  markdown: 'Markdown',
  postgresql: 'PostgreSQL',
  py: 'Python',
  python: 'Python',
  sh: 'Shell',
  sql: 'SQL',
  ts: 'TypeScript',
  tsx: 'TypeScript JSX',
  typescript: 'TypeScript',
  xml: 'XML',
};

export function humanReadableCodeLanguage(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const token = value.match(/(?:^|\s)language-([\w+#.-]+)/)?.[1]?.toLocaleLowerCase();
  if (!token) return undefined;
  return (
    codeLanguageLabels[token] ??
    token
      .split(/[-_.]+/u)
      .map((part) => (part ? `${part[0]?.toLocaleUpperCase()}${part.slice(1)}` : ''))
      .join(' ')
  );
}

export function codeLanguageFromNode(node: ReactNode): string | undefined {
  if (Array.isArray(node)) {
    for (const child of node) {
      const language = codeLanguageFromNode(child);
      if (language) return language;
    }
  }
  if (!isValidElement<ElementProps>(node)) return undefined;
  const language = humanReadableCodeLanguage(node.props.className);
  return language ?? codeLanguageFromNode(node.props.children);
}

function textContent(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textContent).join('');
  if (isValidElement<ElementProps>(node)) return textContent(node.props.children);
  return '';
}

export function codeCopyAccessibleName(copyLabel: string, sampleLabel: string, sampleIndex: number): string {
  return `${copyLabel}: ${sampleLabel}, ${sampleIndex}`;
}

function expandMdxContent(node: ReactNode): ReactNode {
  if (!isValidElement<ElementProps>(node) || typeof node.type !== 'function') return node;
  const renderMdx = node.type as (props: Record<string, unknown>) => ReactNode;
  return renderMdx(node.props);
}

function sectionKeyFromHeading(node: ReactNode): LessonSectionKey | undefined {
  if (!isValidElement<ElementProps>(node) || node.type !== 'h2') return undefined;
  const key = node.props['data-section-key'];
  return typeof key === 'string' && key in pedagogySectionClasses ? (key as LessonSectionKey) : undefined;
}

function groupPedagogySections(node: ReactNode): ReactNode {
  if (Array.isArray(node)) {
    return (
      <>
        {node.map((child, index) => (
          <Fragment key={`reader-node-${index}`}>{groupPedagogySections(child)}</Fragment>
        ))}
      </>
    );
  }
  if (!isValidElement<ElementProps>(node) || node.type !== Fragment) return node;
  const output: ReactNode[] = [];
  let activeSection: { key: LessonSectionKey; headingId: string; children: ReactNode[] } | null = null;

  function flushSection() {
    if (!activeSection) return;
    output.push(
      <section
        key={`pedagogy-${activeSection.key}`}
        data-section-key={activeSection.key}
        aria-labelledby={activeSection.headingId}
        className={pedagogySectionClasses[activeSection.key]}
      >
        {activeSection.children}
      </section>,
    );
    activeSection = null;
  }

  for (const child of Children.toArray(node.props.children)) {
    if (isValidElement<ElementProps>(child) && child.type === 'h2') {
      flushSection();
      const key = sectionKeyFromHeading(child);
      const headingId = child.props.id;
      if (key && typeof headingId === 'string') {
        activeSection = { key, headingId, children: [child] };
        continue;
      }
    }
    if (activeSection) activeSection.children.push(child);
    else output.push(child);
  }
  flushSection();

  return <>{Children.toArray(output)}</>;
}

export function prepareLessonContent(
  rendered: ReactNode,
  outline: LessonSection[],
  codeSampleLabel: (language: string | undefined) => string,
  locale: 'en' | 'vi',
  copyButtonLabel: string,
): ReactNode {
  let markdownHeadingIndex = 0;
  let codeSampleIndex = 0;
  const markdownSections = outline.filter((section) => !section.sourceId);
  const usedStableSections = new Set<LessonSectionKey>();

  function addNavigation(node: ReactNode): ReactNode {
    return Children.map(node, (child) => {
      if (!isValidElement<ElementProps>(child)) return child;
      const children =
        child.props.children === undefined ? undefined : Children.toArray(addNavigation(child.props.children));
      if (child.type === 'h1') return <h2>{children}</h2>;
      if (child.type === 'h2') {
        const sourceId = typeof child.props.id === 'string' ? child.props.id : undefined;
        const candidate = sourceId
          ? outline.find((section) => section.sourceId === sourceId)
          : markdownSections[markdownHeadingIndex++];
        const section = candidate && !usedStableSections.has(candidate.key) ? candidate : undefined;
        if (sourceId && section) usedStableSections.add(section.key);
        return cloneElement(child as ReactElement<ElementProps>, {
          id: section ? `section-${section.key}` : sourceId,
          'data-section-key': section?.key,
          children,
        });
      }
      if (child.type === 'pre') {
        const text = textContent(child.props.children);
        const language = codeLanguageFromNode(child);
        const sampleLabel = codeSampleLabel(language);
        const sampleIndex = ++codeSampleIndex;
        return (
          <div className={styles.codeBlock}>
            <span className={styles.codeLabel} lang={locale}>
              {sampleLabel}
            </span>
            {cloneElement(child as ReactElement<ElementProps>, { children, tabIndex: 0 })}
            <div className={styles.codeToolbar}>
              <CodeCopyButton
                code={text}
                locale={locale}
                accessibleName={codeCopyAccessibleName(copyButtonLabel, sampleLabel, sampleIndex)}
              />
            </div>
          </div>
        );
      }
      return cloneElement(child as ReactElement<ElementProps>, { children });
    });
  }

  return groupPedagogySections(addNavigation(expandMdxContent(rendered)));
}

export async function LessonContent({
  source,
  outline,
  locale,
}: {
  source: string;
  outline: LessonSection[];
  locale: 'en' | 'vi';
}) {
  const t = await getTranslations('reader');
  const rendered = await renderApprovedMdx(source);

  return (
    <div className={styles.article} data-reader-content>
      <CodeOverflowHint locale={locale} />
      {prepareLessonContent(
        rendered,
        outline,
        (language) => t('codeSample', { language: language ?? t('codeSampleUnspecified') }),
        locale,
        t('copyCode'),
      )}
    </div>
  );
}
