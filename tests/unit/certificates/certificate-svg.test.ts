import { describe, expect, it } from 'vitest';
import { renderCertificateSvg } from '../../../src/modules/certificates/application/render-certificate-svg';

const copy = {
  title: 'Completion certificate',
  book: 'Book',
  issued: 'Issued',
  valid: 'Valid',
  revoked: 'Revoked',
  disclaimer: 'Platform certificate; not accredited.',
};

describe('certificate SVG rendering', () => {
  it('escapes user-controlled text and emits fixed non-active markup', () => {
    const svg = renderCertificateSvg(
      {
        bookSlug: 'testing',
        displayName: '<script>alert("x")</script> & Example',
        issuedAt: '2026-12-17',
        status: 'valid',
      },
      copy,
    );

    expect(svg).toContain('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; Example');
    expect(svg).not.toContain('<script>');
    expect(svg).not.toMatch(/<\/?(?:a|image|foreignObject|script)\b/i);
    expect(svg).not.toMatch(/\son\w+\s*=/i);
    expect(svg).not.toMatch(/(?:href|src)=/i);
    expect(svg).toContain('Platform certificate; not accredited.');
  });

  it('omits the learner name when current public-name consent is absent', () => {
    const svg = renderCertificateSvg(
      { bookSlug: 'testing', displayName: null, issuedAt: '2026-12-17', status: 'revoked' },
      copy,
    );

    expect(svg).not.toContain('Lan Example');
    expect(svg).toContain('Revoked');
  });
});
