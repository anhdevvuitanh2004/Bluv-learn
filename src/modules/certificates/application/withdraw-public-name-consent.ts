import type { Clock } from '../../../shared';

type CertificateConsentResult = {
  certificateId: string;
  status: 'valid' | 'revoked';
  changed: boolean;
};

export class CertificateConsentWithdrawalError extends Error {
  constructor(
    readonly code: 'session_required' | 'input_invalid' | 'certificate_not_found' | 'cache_invalidation_failed',
  ) {
    super(code);
    this.name = 'CertificateConsentWithdrawalError';
  }
}

export function createCertificateConsentWithdrawalService(dependencies: {
  repository: {
    withdrawPublicNameConsent(input: {
      certificateId: string;
      userId: string;
      withdrawnAt: Date;
    }): Promise<CertificateConsentResult>;
  };
  cache: { expireCertificate(certificateId: string): Promise<void> };
  clock: Clock;
}) {
  const { repository, cache, clock } = dependencies;

  return {
    async withdraw(input: { userId: string; certificateId: string }) {
      if (typeof input.userId !== 'string' || input.userId.length === 0) {
        throw new CertificateConsentWithdrawalError('session_required');
      }
      if (!isUuid(input.certificateId)) throw new CertificateConsentWithdrawalError('input_invalid');

      let result: CertificateConsentResult;
      try {
        result = await repository.withdrawPublicNameConsent({
          certificateId: input.certificateId,
          userId: input.userId,
          withdrawnAt: clock.now(),
        });
      } catch (error) {
        const code = typeof error === 'object' && error !== null ? Reflect.get(error, 'code') : null;
        if (code === 'certificate_not_found') throw new CertificateConsentWithdrawalError('certificate_not_found');
        throw error;
      }

      try {
        await cache.expireCertificate(result.certificateId);
      } catch {
        throw new CertificateConsentWithdrawalError('cache_invalidation_failed');
      }

      return {
        certificateId: result.certificateId,
        publicNameConsent: false as const,
        status: result.status,
        changed: result.changed,
      };
    },
  };
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
