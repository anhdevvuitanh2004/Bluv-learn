import { describe, expect, it, vi } from 'vitest';
import { createCertificateDownloadService } from '../../../src/modules/certificates/application/download-certificate';

const record = {
  certificateId: '00000000-0000-4000-8000-000000000001',
  userId: 'owner-a',
  bookId: 'book-private-id',
  bookSlug: 'testing',
  contentVersionId: '00000000-0000-4000-8000-000000000002',
  finalTestAttemptId: '00000000-0000-4000-8000-000000000003',
  issueLocale: 'vi' as const,
  displayNameSnapshot: 'Lan Example',
  publicNameConsentAt: new Date('2026-12-17T08:00:00.000Z'),
  verificationCodeDigest: 'a'.repeat(64),
  issuedAt: new Date('2026-12-17T08:00:00.000Z'),
  status: 'valid' as const,
  revokedAt: null,
  revokedBy: null,
  revocationReason: null,
};

describe('owner certificate download data', () => {
  it('returns only current consent-controlled display data for the owner', async () => {
    const repository = { getDownloadForOwner: vi.fn(async () => record) };
    const content = { getPublishedBookSlugsById: vi.fn(async () => ({ [record.bookId]: 'testing' })) };
    const service = createCertificateDownloadService({ repository, content });
    const certificateId = record.certificateId;

    await expect(service.get({ userId: 'owner-a', certificateId })).resolves.toEqual({
      certificateId,
      issueLocale: 'vi',
      bookSlug: 'testing',
      displayName: 'Lan Example',
      issuedAt: record.issuedAt,
      status: 'valid',
    });
    expect(repository.getDownloadForOwner).toHaveBeenCalledWith(certificateId, 'owner-a');
    expect(content.getPublishedBookSlugsById).toHaveBeenCalledWith([record.bookId]);
  });

  it('omits the current name when consent is withdrawn and uses a uniform missing result', async () => {
    const repository = {
      getDownloadForOwner: vi.fn(async (_certificateId: string, userId: string) =>
        userId === 'owner-a' ? { ...record, publicNameConsentAt: null } : null,
      ),
    };
    const content = { getPublishedBookSlugsById: vi.fn(async () => ({ [record.bookId]: 'testing' })) };
    const service = createCertificateDownloadService({ repository, content });

    await expect(service.get({ userId: 'owner-a', certificateId: record.certificateId })).resolves.toEqual({
      certificateId: record.certificateId,
      issueLocale: 'vi',
      bookSlug: 'testing',
      displayName: null,
      issuedAt: record.issuedAt,
      status: 'valid',
    });
    await expect(service.get({ userId: 'owner-b', certificateId: record.certificateId })).rejects.toMatchObject({
      code: 'certificate_not_found',
    });
  });
});
