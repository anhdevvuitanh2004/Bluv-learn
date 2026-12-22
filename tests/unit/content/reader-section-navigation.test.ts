import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { renderApprovedMdx } from '../../../src/components/lesson-body';
import { prepareLessonContent } from '../../../src/components/reader/lesson-content';
import { getLessonSectionOutline } from '../../../src/modules/content/domain/lesson-sections';

const source = [
  '<h2 id="outcomes">Learning outcomes</h2><p>Recognize the lesson goal.</p>',
  '<h2 id="setup-disposable-session">Set up a disposable session</h2><p>Prepare the local environment.</p>',
  '<h2 id="concepts-mental-model">Concepts and mental model</h2><p>Reason about the core model.</p>',
  '<h2 id="contextual-worked-example">Contextual worked example</h2><p>Follow the example.</p>',
  '<h2 id="guided-practice">Guided practice</h2><p>Apply the method.</p>',
  '<h2 id="checkable-result">Checkable result</h2><p>Verify the result.</p>',
  '<h2 id="pitfalls-diagnosis">Pitfalls and diagnosis</h2><p>Diagnose a common issue.</p>',
  '<h2 id="recap-reflection">Recap and reflection</h2><p>Review the key idea.</p>',
  '<h2 id="working-with-ai-agents">Working with AI agents</h2><p>Review agent output.</p>',
  '<h2 id="sources">Sources</h2><p>Read the reference.</p>',
].join('\n\n');

describe('reader section navigation', () => {
  it('renders stable locale-neutral heading IDs and groups the pedagogical sections', async () => {
    const outline = getLessonSectionOutline(source);
    const rendered = await renderApprovedMdx(source);
    const prepared = prepareLessonContent(
      rendered,
      outline,
      (language) => `Code sample (${language ?? 'code'})`,
      'en',
      'Copy code',
    );
    const markup = renderToStaticMarkup(createElement('div', null, prepared));

    expect(outline.map((section) => section.key)).toEqual([
      'outcomes',
      'concepts',
      'worked-example',
      'guided-practice',
      'checkable-result',
      'pitfalls',
      'recap',
      'ai-review',
      'sources',
    ]);
    for (const section of outline) {
      expect(markup).toContain(`id="section-${section.key}"`);
      expect(markup).toContain(`data-section-key="${section.key}"`);
    }
    for (const key of ['worked-example', 'guided-practice', 'checkable-result']) {
      expect(markup).toMatch(new RegExp(`<section[^>]*data-section-key="${key}"[^>]*aria-labelledby="section-${key}"`));
    }

    const setupHeading = markup.match(/<h2[^>]*id="setup-disposable-session"[^>]*>/)?.[0];
    expect(setupHeading).toBeDefined();
    expect(setupHeading).not.toContain('data-section-key');
  });

  it('keeps legacy Markdown fixture headings mapped by their outline order', async () => {
    const markdown = '## Read the lesson\n\nThis is a fixture-only reading paragraph.';
    const outline = getLessonSectionOutline(markdown);
    const rendered = await renderApprovedMdx(markdown);
    const prepared = prepareLessonContent(
      rendered,
      outline,
      (language) => `Code sample (${language ?? 'code'})`,
      'en',
      'Copy code',
    );
    const markup = renderToStaticMarkup(createElement('div', null, prepared));

    expect(markup).toContain('id="section-outcomes"');
    expect(markup).toContain('data-section-key="outcomes"');
  });
});
