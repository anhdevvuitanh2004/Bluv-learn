export type CertificateSvgCopy = {
  title: string;
  book: string;
  issued: string;
  valid: string;
  revoked: string;
  disclaimer: string;
};

export function renderCertificateSvg(
  certificate: {
    bookSlug: string;
    displayName: string | null;
    issuedAt: string;
    status: 'valid' | 'revoked';
  },
  copy: CertificateSvgCopy,
): string {
  const title = escapeXml(copy.title);
  const bookLabel = escapeXml(copy.book);
  const issuedLabel = escapeXml(copy.issued);
  const status = escapeXml(certificate.status === 'valid' ? copy.valid : copy.revoked);
  const disclaimer = escapeXml(copy.disclaimer);
  const bookSlug = escapeXml(certificate.bookSlug);
  const issuedAt = escapeXml(certificate.issuedAt);
  const displayName =
    certificate.displayName === null
      ? ''
      : `<text x="80" y="265" class="learner">${escapeXml(certificate.displayName)}</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="760" viewBox="0 0 1200 760" role="img" aria-labelledby="title description">
  <title id="title">${title}</title>
  <desc id="description">${status}</desc>
  <rect width="1200" height="760" rx="28" fill="#fffefa" stroke="#145e57" stroke-width="8" />
  <path d="M54 54h1092v652H54z" rx="20" fill="none" stroke="#c9d8d1" stroke-width="2" />
  <text x="80" y="125" class="eyebrow">BLUV LEARN</text>
  <text x="80" y="205" class="title">${title}</text>
  ${displayName}
  <text x="80" y="365" class="label">${bookLabel}</text>
  <text x="80" y="410" class="value">${bookSlug}</text>
  <text x="80" y="490" class="label">${issuedLabel}</text>
  <text x="80" y="535" class="value">${issuedAt}</text>
  <text x="80" y="615" class="status">${status}</text>
  <text x="80" y="675" class="disclaimer">${disclaimer}</text>
  <style>
    text{font-family:Arial,Helvetica,sans-serif;fill:#202c2a}
    .eyebrow{font-size:24px;font-weight:700;letter-spacing:4px;fill:#145e57}
    .title{font-family:Georgia,serif;font-size:54px;font-weight:700}
    .learner{font-family:Georgia,serif;font-size:46px;font-weight:700}
    .label{font-size:22px;font-weight:700;fill:#52615c}
    .value{font-size:32px}
    .status{font-size:28px;font-weight:700}
    .disclaimer{font-size:18px;fill:#52615c}
  </style>
</svg>`;
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}
