import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { createCertificateVerificationService } from '../../../src/modules/certificates/application/verify-certificate';
import { createCertificateConsentWithdrawalService } from '../../../src/modules/certificates/application/withdraw-public-name-consent';

const record = {
  certificateId: '00000000-0000-4000-8000-000000000001',
  userId: 'private-user-id',
  bookId: 'book-private-id',
  bookSlug: 's1-fixture-book',
  contentVersionId: '00000000-0000-4000-8000-000000000002',
  finalTestAttemptId: '00000000-0000-4000-8000-000000000003',
  issueLocale: 'vi' as const,
  displayNameSnapshot: 'Lan Example',
  publicNameConsentAt: new Date('2026-12-17T08:00:00.000Z'),
  verificationCodeDigest: createHash('sha256').update('A'.repeat(43), 'utf8').digest('hex'),
  issuedAt: new Date('2026-12-17T08:00:00.000Z'),
  status: 'valid' as const,
  revokedAt: null,
  revokedBy: null,
  revocationReason: null,
};

function createService(publicNameConsentAt: Date | null = record.publicNameConsentAt) {
  const repository = {
    findByVerificationCodeDigest: vi.fn(async () => ({ ...record, publicNameConsentAt })),
    getCurrentPublicVerificationPolicy: vi.fn(async () => ({
      verificationCodeDigest: record.verificationCodeDigest,
      publicNameConsentAt,
      status: record.status,
    })),
  };
  const content = {
    getPublishedBookSlugsById: vi.fn(async () => ({ [record.bookId]: record.bookSlug })),
  };
  return { repository, content, service: createCertificateVerificationService({ repository, content }) };
}

describe('public certificate verification', () => {
  it('looks up only the SHA-256 digest and returns the minimal consented public DTO', async () => {
    const code = 'A'.repeat(43);
    const { repository, content, service } = createService();

    await expect(service.verify(code)).resolves.toEqual({
      bookSlug: record.bookSlug,
      issueLocale: 'vi',
      issuedAt: record.issuedAt.toISOString(),
      status: 'valid',
      displayName: 'Lan Example',
    });
    expect(repository.findByVerificationCodeDigest).toHaveBeenCalledWith(
      createHash('sha256').update(code).digest('hex'),
    );
    expect(content.getPublishedBookSlugsById).toHaveBeenCalledWith([record.bookId]);
    expect(JSON.stringify(await service.verify(code))).not.toContain('private-user-id');
    expect(JSON.stringify(await service.verify(code))).not.toContain(record.verificationCodeDigest);
  });

  it('omits the displayName property when public-name consent is absent', async () => {
    const { service } = createService(null);
    const result = await service.verify('A'.repeat(43));

    expect(result).toEqual({
      bookSlug: record.bookSlug,
      issueLocale: 'vi',
      issuedAt: record.issuedAt.toISOString(),
      status: 'valid',
    });
    expect(result).not.toHaveProperty('displayName');
  });

  it('returns the same not-found result for malformed codes without querying storage', async () => {
    const { repository, service } = createService();

    await expect(service.verify('not-a-verification-code')).resolves.toBeNull();
    expect(repository.findByVerificationCodeDigest).not.toHaveBeenCalled();
  });

  it('rechecks consent after asynchronous book resolution before returning a public DTO', async () => {
    let currentPolicy: {
      verificationCodeDigest: string;
      publicNameConsentAt: Date | null;
      status: 'valid' | 'revoked';
    } = {
      verificationCodeDigest: record.verificationCodeDigest,
      publicNameConsentAt: record.publicNameConsentAt,
      status: record.status,
    };
    let markBookLookupStarted!: () => void;
    let resumeBookLookup!: () => void;
    const bookLookupStarted = new Promise<void>((resolve) => {
      markBookLookupStarted = resolve;
    });
    const bookLookupGate = new Promise<void>((resolve) => {
      resumeBookLookup = resolve;
    });
    const repository = {
      findByVerificationCodeDigest: async () => ({ ...record }),
      getCurrentPublicVerificationPolicy: async () => currentPolicy,
      withdrawPublicNameConsent: async () => {
        currentPolicy = { ...currentPolicy, publicNameConsentAt: null };
        return { certificateId: record.certificateId, status: 'valid' as const, changed: true };
      },
    };
    const cache = { expireCertificate: vi.fn(async () => undefined) };
    const content = {
      getPublishedBookSlugsById: async () => {
        markBookLookupStarted();
        await bookLookupGate;
        return { [record.bookId]: record.bookSlug };
      },
    };
    const service = createCertificateVerificationService({ repository, content });
    const withdrawal = createCertificateConsentWithdrawalService({
      repository,
      cache,
      clock: { now: () => new Date('2026-12-17T12:00:00.000Z') },
    });

    const pendingVerification = service.verify('A'.repeat(43));
    await bookLookupStarted;
    await expect(
      withdrawal.withdraw({ userId: record.userId, certificateId: record.certificateId }),
    ).resolves.toMatchObject({ publicNameConsent: false, status: 'valid', changed: true });
    expect(cache.expireCertificate).toHaveBeenCalledWith(record.certificateId);
    resumeBookLookup();
    const verification = await pendingVerification;

    expect(verification).toMatchObject({ status: 'valid', issueLocale: 'vi' });
    expect(verification).not.toHaveProperty('displayName');
  });

  it('rejects a code rotated during asynchronous book resolution', async () => {
    let currentPolicy: {
      verificationCodeDigest: string;
      publicNameConsentAt: Date | null;
      status: 'valid' | 'revoked';
    } = {
      verificationCodeDigest: record.verificationCodeDigest,
      publicNameConsentAt: record.publicNameConsentAt,
      status: record.status,
    };
    const repository = {
      findByVerificationCodeDigest: async () => ({ ...record }),
      getCurrentPublicVerificationPolicy: async () => currentPolicy,
    };
    const content = {
      getPublishedBookSlugsById: async () => {
        currentPolicy = { ...currentPolicy, verificationCodeDigest: 'b'.repeat(64) };
        return { [record.bookId]: record.bookSlug };
      },
    };
    const service = createCertificateVerificationService({ repository, content });

    await expect(service.verify('A'.repeat(43))).resolves.toBeNull();
  });
});
