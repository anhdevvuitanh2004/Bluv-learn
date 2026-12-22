import { can } from './policy';

type RevocationResult = {
  certificateId: string;
  status: 'revoked';
  changed: boolean;
};

export class CertificateRevocationError extends Error {
  constructor(
    readonly code:
      | 'session_required'
      | 'input_invalid'
      | 'not_authorized'
      | 'certificate_not_found'
      | 'cache_invalidation_failed'
      | 'certificate_unavailable',
  ) {
    super(code);
    this.name = 'CertificateRevocationError';
  }
}

export function createCertificateRevocationService(dependencies: {
  repository: {
    getRevocationAccess(
      certificateId: string,
      actorUserId: string,
    ): Promise<{ ownerUserId: string; certificateAdmin: boolean } | null>;
    revokeCertificate(input: {
      certificateId: string;
      actorUserId: string;
      reason: string;
      revokedAt: Date;
    }): Promise<RevocationResult>;
  };
  cache: { expireCertificate(certificateId: string): Promise<void> };
  clock: { now(): Date };
}) {
  const { repository, cache, clock } = dependencies;

  return {
    async revoke(input: { actorUserId: string; certificateId: string; reason: unknown }) {
      if (typeof input.actorUserId !== 'string' || input.actorUserId.length === 0) {
        throw new CertificateRevocationError('session_required');
      }

      const reason = normalizeReason(input.reason);
      if (!isUuid(input.certificateId) || reason === null) {
        throw new CertificateRevocationError('input_invalid');
      }

      const access = await repository.getRevocationAccess(input.certificateId, input.actorUserId);
      if (!access) throw new CertificateRevocationError('certificate_not_found');

      const principal = { userId: input.actorUserId, certificateAdmin: access.certificateAdmin };
      if (!can(principal, 'revoke', { ownerUserId: access.ownerUserId })) {
        throw new CertificateRevocationError('not_authorized');
      }

      let result: RevocationResult;
      try {
        result = await repository.revokeCertificate({
          certificateId: input.certificateId,
          actorUserId: input.actorUserId,
          reason,
          revokedAt: clock.now(),
        });
      } catch (error) {
        const code = typeof error === 'object' && error !== null ? Reflect.get(error, 'code') : null;
        if (code === 'certificate_not_found') throw new CertificateRevocationError('certificate_not_found');
        if (code === 'certificate_not_authorized') throw new CertificateRevocationError('not_authorized');
        throw new CertificateRevocationError('certificate_unavailable');
      }

      if (result.certificateId !== input.certificateId || result.status !== 'revoked') {
        throw new CertificateRevocationError('certificate_unavailable');
      }

      try {
        await cache.expireCertificate(result.certificateId);
      } catch {
        throw new CertificateRevocationError('cache_invalidation_failed');
      }

      return result;
    },
  };
}

function normalizeReason(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const normalized = value.normalize('NFC').trim();
  const length = Array.from(normalized).length;
  if (length < 1 || length > 500 || /\p{Cc}/u.test(normalized)) return null;
  return normalized;
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
