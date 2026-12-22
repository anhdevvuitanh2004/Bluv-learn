import { describe, expect, it, vi } from 'vitest';
import { createCertificateConsentWithdrawalService } from '../../../src/modules/certificates/application/withdraw-public-name-consent';

const certificateId = '00000000-0000-4000-8000-000000000001';
const withdrawnAt = new Date('2026-12-17T12:00:00.000Z');

function createService() {
  const repository = {
    withdrawPublicNameConsent: vi.fn(async () => ({ certificateId, status: 'valid' as const, changed: true })),
  };
  const cache = { expireCertificate: vi.fn(async () => undefined) };
  const clock = { now: () => withdrawnAt };
  const service = createCertificateConsentWithdrawalService({ repository, cache, clock });
  return { repository, cache, service };
}

describe('certificate public-name consent withdrawal', () => {
  it('clears consent, invalidates the certificate tag, and returns only safe state', async () => {
    const { repository, cache, service } = createService();

    await expect(service.withdraw({ userId: 'session-user-a', certificateId })).resolves.toEqual({
      certificateId,
      publicNameConsent: false,
      status: 'valid',
      changed: true,
    });
    expect(repository.withdrawPublicNameConsent).toHaveBeenCalledWith({
      userId: 'session-user-a',
      certificateId,
      withdrawnAt,
    });
    expect(cache.expireCertificate).toHaveBeenCalledWith(certificateId);
  });

  it('does not report success after cache invalidation fails and lets the owner retry safely', async () => {
    const { repository, cache, service } = createService();
    repository.withdrawPublicNameConsent
      .mockResolvedValueOnce({ certificateId, status: 'valid', changed: true })
      .mockResolvedValueOnce({ certificateId, status: 'valid', changed: false });
    cache.expireCertificate.mockRejectedValueOnce(new Error('synthetic cache outage'));

    await expect(service.withdraw({ userId: 'session-user-a', certificateId })).rejects.toMatchObject({
      code: 'cache_invalidation_failed',
    });
    await expect(service.withdraw({ userId: 'session-user-a', certificateId })).resolves.toEqual({
      certificateId,
      publicNameConsent: false,
      status: 'valid',
      changed: false,
    });
    expect(repository.withdrawPublicNameConsent).toHaveBeenCalledTimes(2);
    expect(cache.expireCertificate).toHaveBeenCalledTimes(2);
  });

  it('rejects missing session identity and invalid certificate IDs before storage access', async () => {
    const { repository, cache, service } = createService();

    await expect(service.withdraw({ userId: '', certificateId })).rejects.toMatchObject({ code: 'session_required' });
    await expect(service.withdraw({ userId: 'session-user-a', certificateId: 'not-a-uuid' })).rejects.toMatchObject({
      code: 'input_invalid',
    });
    expect(repository.withdrawPublicNameConsent).not.toHaveBeenCalled();
    expect(cache.expireCertificate).not.toHaveBeenCalled();
  });
});
