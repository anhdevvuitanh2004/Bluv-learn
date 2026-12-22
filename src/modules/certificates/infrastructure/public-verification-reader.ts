import type {
  CertificatePublicVerificationPolicy,
  CertificatePublicVerificationRecord,
} from './certificate-repository';

type VerificationCodeMatch = { certificateId: string; verificationCodeDigest: string };

export function createCachedPublicVerificationReader(dependencies: {
  findByVerificationCodeDigest(digest: string): Promise<VerificationCodeMatch | null>;
  getCachedById(certificateId: string): Promise<CertificatePublicVerificationRecord | null>;
  getCurrentPolicy(certificateId: string): Promise<CertificatePublicVerificationPolicy | null>;
}) {
  return {
    async findByVerificationCodeDigest(digest: string): Promise<CertificatePublicVerificationRecord | null> {
      const matched = await dependencies.findByVerificationCodeDigest(digest);
      if (!matched || matched.verificationCodeDigest !== digest) return null;

      const cached = await dependencies.getCachedById(matched.certificateId);
      if (!cached) return null;

      const currentPolicy = await dependencies.getCurrentPolicy(matched.certificateId);
      if (!currentPolicy || currentPolicy.verificationCodeDigest !== digest) return null;

      return {
        ...cached,
        publicNameConsentAt: currentPolicy.publicNameConsentAt,
        status: currentPolicy.status,
      };
    },
  };
}
