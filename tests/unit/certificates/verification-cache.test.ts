import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createCachedPublicVerificationReader } from '../../../src/modules/certificates/infrastructure/public-verification-reader';
import { createCertificateVerificationService } from '../../../src/modules/certificates/application/verify-certificate';

const certificateId = 'certificate-a';
const verificationCode = 'A'.repeat(43);
const digest = createHash('sha256').update(verificationCode, 'utf8').digest('hex');
const issuedAt = new Date('2026-12-17T08:00:00.000Z');
const consentAt = new Date('2026-12-17T08:00:00.000Z');
const cached = {
  certificateId,
  bookId: 'book-a',
  issueLocale: 'en' as const,
  displayNameSnapshot: 'Sam Example',
  publicNameConsentAt: consentAt,
  issuedAt,
  status: 'valid' as const,
};

describe('cached public certificate verification reader', () => {
  it('uses consent and status read after the cache lookup when withdrawal races verification', async () => {
    let currentPolicy: {
      verificationCodeDigest: string;
      publicNameConsentAt: Date | null;
      status: 'valid' | 'revoked';
    } = {
      verificationCodeDigest: digest,
      publicNameConsentAt: consentAt,
      status: 'valid',
    };
    const reader = createCachedPublicVerificationReader({
      findByVerificationCodeDigest: async () => ({ certificateId, verificationCodeDigest: digest }),
      getCachedById: async () => {
        currentPolicy = { ...currentPolicy, publicNameConsentAt: null };
        return cached;
      },
      getCurrentPolicy: async () => currentPolicy,
    });

    const result = await reader.findByVerificationCodeDigest(digest);

    expect(result?.publicNameConsentAt).toBeNull();
    expect(result?.status).toBe('valid');

    const verification = createCertificateVerificationService({
      repository: {
        findByVerificationCodeDigest: async () => result,
        getCurrentPublicVerificationPolicy: async () => currentPolicy,
      },
      content: { getPublishedBookSlugsById: async () => ({ [cached.bookId]: 's1-fixture-book' }) },
    });
    const publicDto = await verification.verify(verificationCode);
    expect(publicDto).not.toHaveProperty('displayName');
    expect(JSON.stringify(publicDto)).not.toContain(cached.displayNameSnapshot);
  });

  it('uses the current revoked status after a cached valid projection was read', async () => {
    let currentPolicy: {
      verificationCodeDigest: string;
      publicNameConsentAt: Date | null;
      status: 'valid' | 'revoked';
    } = {
      verificationCodeDigest: digest,
      publicNameConsentAt: consentAt,
      status: 'valid',
    };
    const reader = createCachedPublicVerificationReader({
      findByVerificationCodeDigest: async () => ({ certificateId, verificationCodeDigest: digest }),
      getCachedById: async () => {
        currentPolicy = { ...currentPolicy, status: 'revoked' };
        return cached;
      },
      getCurrentPolicy: async () => currentPolicy,
    });

    const result = await reader.findByVerificationCodeDigest(digest);

    expect(result?.status).toBe('revoked');
    expect(result?.publicNameConsentAt).toEqual(consentAt);
  });

  it('rejects a code that was rotated while the cached projection was loading', async () => {
    const reader = createCachedPublicVerificationReader({
      findByVerificationCodeDigest: async () => ({ certificateId, verificationCodeDigest: digest }),
      getCachedById: async () => cached,
      getCurrentPolicy: async () => ({
        verificationCodeDigest: 'b'.repeat(64),
        publicNameConsentAt: consentAt,
        status: 'valid',
      }),
    });

    await expect(reader.findByVerificationCodeDigest(digest)).resolves.toBeNull();
  });
});
