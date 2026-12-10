import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { assertApprovedMdx, renderApprovedMdx } from '../../../src/components/lesson-body';

describe('repository MDX allowlist', () => {
  it('renders Markdown and the approved Callout component', async () => {
    const body = await renderApprovedMdx(
      '# Lesson title\n\nA **bold** and *emphasized* phrase.\n\n- first\n- second\n\n1. numbered first\n2. numbered second\n\n```ts\nconst ready = true;\n```\n\n<Callout>Safe note</Callout>',
    );
    const html = renderToStaticMarkup(body);
    expect(html).toContain('<h1>Lesson title</h1>');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('<em>emphasized</em>');
    expect(html).toContain('<li>first</li>');
    expect(html).toContain('<li>second</li>');
    expect(html).toContain('<ul>');
    expect(html).toContain('<ol>');
    expect(html).toContain('<li>numbered first</li>');
    expect(html).toContain('<li>numbered second</li>');
    expect(html).toContain('<pre><code class="language-ts">const ready = true;');
    expect(html).toContain('<aside role="note">Safe note</aside>');
  });

  it('rejects ESM imports before evaluation', () => {
    expect(() => assertApprovedMdx('import fs from "node:fs"\n\n# Lesson')).toThrow(/JavaScript and ESM/);
  });

  it('rejects JavaScript expressions before evaluation', () => {
    expect(() => assertApprovedMdx('Environment value: {process.env.DATABASE_URL}')).toThrow(/JavaScript and ESM/);
  });

  it('rejects custom components, expression props, event handlers, and unsafe links', () => {
    for (const source of [
      '<NotApproved />',
      '<a href={process.env.DATABASE_URL}>link</a>',
      '<a onClick="alert(1)">link</a>',
      '<a href="javascript:alert(1)">link</a>',
      '[unsafe](javascript:alert(1))',
      '![unsafe](data:image/svg+xml,unsafe)',
      '[protocol relative](//example.invalid/path)',
    ]) {
      expect(() => assertApprovedMdx(source)).toThrow();
    }
  });

  it('allows relative and HTTPS Markdown links and images', () => {
    expect(() =>
      assertApprovedMdx('[local](../guide) [external](https://example.com/guide) ![cover](/cover.png)'),
    ).not.toThrow();
  });
});
