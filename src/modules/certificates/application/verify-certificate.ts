import { createHash } from 'node:crypto';

type VerificationRecord = {
  certificateId: string;
  bookId: string;
  issueLocale: 'en' | 'vi';
  displayNameSnapshot: string;
  publicNameConsentAt: Date | null;
  issuedAt: Date;
  status: 'valid' | 'revoked';
};

export type PublicCertificateVerification = {
  bookSlug: string;
  issueLocale: 'en' | 'vi';
  issuedAt: string;
  status: 'valid' | 'revoked';
  displayName?: string;
};

const verificationCodePattern = /^[A-Za-z0-9_-]{43}$/;

export function createCertificateVerificationService(dependencies: {
  repository: {
    findByVerificationCodeDigest(digest: string): Promise<VerificationRecord | null>;
    getCurrentPublicVerificationPolicy(certificateId: string): Promise<{
      verificationCodeDigest: string;
      publicNameConsentAt: Date | null;
      status: 'valid' | 'revoked';
    } | null>;
  };
  content: { getPublishedBookSlugsById(bookIds: readonly string[]): Promise<Record<string, string>> };
}) {
  const { repository, content } = dependencies;
  return {
    async verify(code: string): Promise<PublicCertificateVerification | null> {
      if (typeof code !== 'string' || !verificationCodePattern.test(code)) return null;
      const digest = createHash('sha256').update(code, 'utf8').digest('hex');
      const certificate = await repository.findByVerificationCodeDigest(digest);
      if (!certificate) return null;
      const bookSlugs = await content.getPublishedBookSlugsById([certificate.bookId]);
      const currentPolicy = await repository.getCurrentPublicVerificationPolicy(certificate.certificateId);
      if (!currentPolicy || currentPolicy.verificationCodeDigest !== digest) return null;

      return {
        bookSlug: bookSlugs[certificate.bookId] ?? certificate.bookId,
        issueLocale: certificate.issueLocale,
        issuedAt: certificate.issuedAt.toISOString(),
        status: currentPolicy.status,
        ...(currentPolicy.publicNameConsentAt === null ? {} : { displayName: certificate.displayNameSnapshot }),
      };
    },
  };
}
