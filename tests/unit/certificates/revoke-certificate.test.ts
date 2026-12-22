import { describe, expect, it, vi } from 'vitest';
import { createCertificateRevocationService } from '../../../src/modules/certificates/application/revoke-certificate';

const certificateId = '00000000-0000-4000-8000-000000000001';
const actorUserId = 'certificate-admin-a';
const fixedTime = new Date('2026-12-17T14:00:00.000Z');

function createService(options: { certificateAdmin?: boolean; ownerUserId?: string | null; changed?: boolean } = {}) {
  const repository = {
    getRevocationAccess: vi.fn(async () =>
      options.ownerUserId === null
        ? null
        : {
            ownerUserId: options.ownerUserId ?? 'certificate-owner-a',
            certificateAdmin: options.certificateAdmin ?? true,
          },
    ),
    revokeCertificate: vi.fn(async () => ({
      certificateId,
      status: 'revoked' as const,
      changed: options.changed ?? true,
    })),
  };
  const cache = { expireCertificate: vi.fn(async () => undefined) };
  const service = createCertificateRevocationService({
    repository,
    cache,
    clock: { now: () => fixedTime },
  });
  return { repository, cache, service };
}

describe('administrator certificate revocation', () => {
  it('requires a session, a certificate UUID, and a trimmed reason within the database bound', async () => {
    const { repository, cache, service } = createService();

    await expect(service.revoke({ actorUserId: '', certificateId, reason: 'Valid reason' })).rejects.toMatchObject({
      code: 'session_required',
    });
    await expect(
      service.revoke({ actorUserId, certificateId: 'not-a-uuid', reason: 'Valid reason' }),
    ).rejects.toMatchObject({
      code: 'input_invalid',
    });
    await expect(service.revoke({ actorUserId, certificateId, reason: '   ' })).rejects.toMatchObject({
      code: 'input_invalid',
    });
    await expect(service.revoke({ actorUserId, certificateId, reason: 'x'.repeat(501) })).rejects.toMatchObject({
      code: 'input_invalid',
    });
    expect(repository.getRevocationAccess).not.toHaveBeenCalled();
    expect(repository.revokeCertificate).not.toHaveBeenCalled();
    expect(cache.expireCertificate).not.toHaveBeenCalled();
  });

  it('denies non-granted users and unknown certificates before attempting the transaction', async () => {
    const nonAdmin = createService({ certificateAdmin: false });
    await expect(
      nonAdmin.service.revoke({ actorUserId, certificateId, reason: 'Policy violation' }),
    ).rejects.toMatchObject({ code: 'not_authorized' });
    expect(nonAdmin.repository.revokeCertificate).not.toHaveBeenCalled();

    const unknown = createService({ ownerUserId: null });
    await expect(
      unknown.service.revoke({ actorUserId, certificateId, reason: 'Policy violation' }),
    ).rejects.toMatchObject({
      code: 'certificate_not_found',
    });
  });

  it('applies the central revoke policy, stores the server actor and normalized reason, then expires the cache', async () => {
    const { repository, cache, service } = createService();

    await expect(
      service.revoke({ actorUserId, certificateId, reason: '  Confirmed policy violation  ' }),
    ).resolves.toEqual({ certificateId, status: 'revoked', changed: true });
    expect(repository.revokeCertificate).toHaveBeenCalledWith({
      actorUserId,
      certificateId,
      reason: 'Confirmed policy violation',
      revokedAt: fixedTime,
    });
    expect(cache.expireCertificate).toHaveBeenCalledWith(certificateId);
  });

  it('keeps an idempotent retry safe and does not report success if cache invalidation fails', async () => {
    const { repository, cache, service } = createService({ changed: false });
    cache.expireCertificate.mockRejectedValueOnce(new Error('synthetic cache outage'));

    await expect(
      service.revoke({ actorUserId, certificateId, reason: 'Confirmed policy violation' }),
    ).rejects.toMatchObject({
      code: 'cache_invalidation_failed',
    });
    await expect(service.revoke({ actorUserId, certificateId, reason: 'Changed retry reason' })).resolves.toEqual({
      certificateId,
      status: 'revoked',
      changed: false,
    });
    expect(repository.revokeCertificate).toHaveBeenCalledTimes(2);
    expect(cache.expireCertificate).toHaveBeenCalledTimes(2);
  });
});
