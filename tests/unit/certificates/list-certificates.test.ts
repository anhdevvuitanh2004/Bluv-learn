import { describe, expect, it, vi } from 'vitest';
import { createCertificateListService } from '../../../src/modules/certificates/application/list-certificates';

const issuedAt = new Date('2026-12-17T08:00:00.000Z');

const privateRecord = {
  certificateId: '00000000-0000-4000-8000-000000000001',
  userId: 'user-a',
  bookId: 's1-fixture-book',
  bookSlug: 's1-fixture-book',
  contentVersionId: '00000000-0000-4000-8000-000000000002',
  finalTestAttemptId: '00000000-0000-4000-8000-000000000003',
  issueLocale: 'vi' as const,
  displayNameSnapshot: 'Lan Example',
  publicNameConsentAt: issuedAt,
  verificationCodeDigest: 'a'.repeat(64),
  issuedAt,
  status: 'valid' as const,
  revokedAt: null,
  revokedBy: null,
  revocationReason: null,
};

describe('certificate list application service', () => {
  it('returns only the owner-facing allowlist and formats dates safely', async () => {
    const repository = { listByUser: vi.fn(async () => [privateRecord]) };
    const content = { getPublishedBookSlugsById: vi.fn(async () => ({ [privateRecord.bookId]: 's1-fixture-book' })) };
    const service = createCertificateListService({ repository, content });

    await expect(service.list({ userId: 'user-a' })).resolves.toEqual([
      {
        certificateId: privateRecord.certificateId,
        bookSlug: privateRecord.bookSlug,
        issueLocale: 'vi',
        displayNameSnapshot: 'Lan Example',
        publicNameConsent: true,
        issuedAt: issuedAt.toISOString(),
        status: 'valid',
      },
    ]);
    expect(repository.listByUser).toHaveBeenCalledWith('user-a');
    expect(content.getPublishedBookSlugsById).toHaveBeenCalledWith([privateRecord.bookId]);
  });

  it('requires a server-derived account identity', async () => {
    const service = createCertificateListService({
      repository: { listByUser: vi.fn(async () => []) },
      content: { getPublishedBookSlugsById: vi.fn(async () => ({})) },
    });

    await expect(service.list({ userId: '' })).rejects.toMatchObject({ code: 'session_required' });
  });
});
