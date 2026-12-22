type CertificateListRecord = {
  certificateId: string;
  userId: string;
  bookId: string;
  contentVersionId: string;
  finalTestAttemptId: string;
  issueLocale: 'en' | 'vi';
  displayNameSnapshot: string;
  publicNameConsentAt: Date | null;
  verificationCodeDigest: string;
  issuedAt: Date;
  status: 'valid' | 'revoked';
  revokedAt: Date | null;
  revokedBy: string | null;
  revocationReason: string | null;
};

export type OwnerCertificateListItem = {
  certificateId: string;
  bookSlug: string;
  issueLocale: 'en' | 'vi';
  displayNameSnapshot: string;
  publicNameConsent: boolean;
  issuedAt: string;
  status: 'valid' | 'revoked';
};

export function createCertificateListService(dependencies: {
  repository: { listByUser(userId: string): Promise<CertificateListRecord[]> };
  content: { getPublishedBookSlugsById(bookIds: readonly string[]): Promise<Record<string, string>> };
}) {
  const { repository, content } = dependencies;
  return {
    async list(input: { userId: string }): Promise<OwnerCertificateListItem[]> {
      if (typeof input.userId !== 'string' || input.userId.length === 0) {
        throw Object.assign(new Error('session_required'), { code: 'session_required' });
      }

      const records = await repository.listByUser(input.userId);
      const bookSlugs = await content.getPublishedBookSlugsById(records.map(({ bookId }) => bookId));
      return records.map((certificate) => ({
        certificateId: certificate.certificateId,
        bookSlug: bookSlugs[certificate.bookId] ?? certificate.bookId,
        issueLocale: certificate.issueLocale,
        displayNameSnapshot: certificate.displayNameSnapshot,
        publicNameConsent: certificate.publicNameConsentAt !== null,
        issuedAt: certificate.issuedAt.toISOString(),
        status: certificate.status,
      }));
    },
  };
}
