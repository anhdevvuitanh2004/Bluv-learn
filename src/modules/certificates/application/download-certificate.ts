type DownloadRecord = {
  certificateId: string;
  userId: string;
  bookId: string;
  issueLocale: 'en' | 'vi';
  displayNameSnapshot: string;
  publicNameConsentAt: Date | null;
  issuedAt: Date;
  status: 'valid' | 'revoked';
};

export class CertificateDownloadError extends Error {
  constructor(readonly code: 'session_required' | 'input_invalid' | 'certificate_not_found') {
    super(code);
    this.name = 'CertificateDownloadError';
  }
}

export function createCertificateDownloadService(dependencies: {
  repository: { getDownloadForOwner(certificateId: string, userId: string): Promise<DownloadRecord | null> };
  content: { getPublishedBookSlugsById(bookIds: readonly string[]): Promise<Record<string, string>> };
}) {
  const { repository, content } = dependencies;
  return {
    async get(input: { userId: string; certificateId: string }) {
      if (typeof input.userId !== 'string' || input.userId.length === 0) {
        throw new CertificateDownloadError('session_required');
      }
      if (!isUuid(input.certificateId)) throw new CertificateDownloadError('input_invalid');

      const record = await repository.getDownloadForOwner(input.certificateId, input.userId);
      if (!record || record.userId !== input.userId || record.certificateId !== input.certificateId) {
        throw new CertificateDownloadError('certificate_not_found');
      }
      const bookSlugs = await content.getPublishedBookSlugsById([record.bookId]);

      return {
        certificateId: record.certificateId,
        issueLocale: record.issueLocale,
        bookSlug: bookSlugs[record.bookId] ?? record.bookId,
        displayName: record.publicNameConsentAt === null ? null : record.displayNameSnapshot,
        issuedAt: record.issuedAt,
        status: record.status,
      };
    },
  };
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
