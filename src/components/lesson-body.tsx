import { createProcessor, evaluate } from '@mdx-js/mdx';
import * as jsxRuntime from 'react/jsx-runtime';
import { createElement, type ReactNode } from 'react';

type MdxAstNode = {
  type?: string;
  name?: string | null;
  url?: string;
  children?: MdxAstNode[];
  attributes?: MdxAstAttribute[];
};
type MdxAstAttribute = {
  type?: string;
  name?: string | null;
  value?: string | boolean | { type?: string } | null;
};

const allowedJsxElements = new Set([
  'Callout',
  'a',
  'abbr',
  'b',
  'blockquote',
  'br',
  'code',
  'del',
  'em',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'i',
  'kbd',
  'li',
  'ol',
  'p',
  'pre',
  's',
  'small',
  'span',
  'strong',
  'sub',
  'sup',
  'table',
  'tbody',
  'td',
  'th',
  'thead',
  'tr',
  'ul',
]);
const allowedJsxAttributes = new Set([
  'alt',
  'className',
  'colSpan',
  'height',
  'href',
  'id',
  'lang',
  'rel',
  'rowSpan',
  'scope',
  'src',
  'start',
  'target',
  'title',
  'type',
  'width',
]);

function Callout({ children }: { children: ReactNode }) {
  return createElement('aside', { role: 'note' }, children);
}

function safeHref(value: string): boolean {
  if (
    !value ||
    value.trim() !== value ||
    /[\u0000-\u001f\u007f]/.test(value) ||
    value.includes('\\') ||
    value.startsWith('//')
  )
    return false;
  if (value.startsWith('#') || (value.startsWith('/') && !value.startsWith('//'))) return true;
  if (value.startsWith('./') || value.startsWith('../')) return true;
  if (/^[a-z][a-z\d+.-]*:/i.test(value)) return /^https:\/\//i.test(value);
  return true;
}

function visitMdxAst(node: MdxAstNode): void {
  if (node.type === 'mdxjsEsm' || node.type === 'mdxFlowExpression' || node.type === 'mdxTextExpression') {
    throw new Error('MDX JavaScript and ESM are not permitted in repository lessons.');
  }
  if ((node.type === 'link' || node.type === 'image') && (!node.url || !safeHref(node.url))) {
    throw new Error('Markdown link and image URLs must use a safe relative form or HTTPS.');
  }
  if (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') {
    if (node.name !== null && node.name !== undefined && !allowedJsxElements.has(node.name)) {
      throw new Error(`MDX JSX element ${node.name} is not permitted.`);
    }
    for (const attribute of node.attributes ?? []) {
      if (attribute.type !== 'mdxJsxAttribute' || !attribute.name) {
        throw new Error('MDX spread and expression attributes are not permitted.');
      }
      if (
        typeof attribute.value === 'object' &&
        attribute.value !== null &&
        attribute.value.type === 'mdxJsxAttributeValueExpression'
      ) {
        throw new Error('MDX expression attributes are not permitted.');
      }
      if (
        attribute.name.toLowerCase().startsWith('on') ||
        (!allowedJsxAttributes.has(attribute.name) &&
          !attribute.name.startsWith('aria-') &&
          !attribute.name.startsWith('data-'))
      ) {
        throw new Error(`MDX JSX attribute ${attribute.name} is not permitted.`);
      }
      if (
        (attribute.name === 'href' || attribute.name === 'src') &&
        typeof attribute.value === 'string' &&
        !safeHref(attribute.value)
      ) {
        throw new Error('MDX links and images must use a safe relative form or HTTPS URL.');
      }
      if (node.name === 'Callout') throw new Error('Callout does not accept attributes.');
    }
  }
  for (const child of node.children ?? []) visitMdxAst(child);
}

export function assertApprovedMdx(source: string): void {
  const tree = createProcessor().parse(source) as unknown as MdxAstNode;
  visitMdxAst(tree);
}

export async function renderApprovedMdx(source: string): Promise<ReactNode> {
  assertApprovedMdx(source);
  const evaluatedMdx = await evaluate(source, { ...jsxRuntime });
  return createElement(evaluatedMdx.default, { components: { Callout } });
}

export async function LessonBody({ source }: { source: string }) {
  return <div className="lesson-copy">{await renderApprovedMdx(source)}</div>;
}
