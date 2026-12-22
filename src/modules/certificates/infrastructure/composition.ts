import 'server-only';
import { randomBytes, randomUUID } from 'node:crypto';
import { revalidateTag, unstable_cache } from 'next/cache';
import { Pool } from 'pg';
import { getPublishedBookSlugsById, getPublishedBookVersionContext } from '../../content/index.ts';
import { listCertificateCompletions } from '../../learning/index.ts';
import { listCertificateFinalTestAttempts } from '../../quiz/index.ts';
import { getEnv, systemClock } from '../../../shared/index.ts';
import { createCertificateIssuanceService } from '../application/issue-certificate';
import { createCertificateListService } from '../application/list-certificates';
import { createCertificateDownloadService } from '../application/download-certificate';
import { createCertificateVerificationService } from '../application/verify-certificate';
import { createCertificateConsentWithdrawalService } from '../application/withdraw-public-name-consent';
import { createCertificateRevocationService } from '../application/revoke-certificate';
import { certificateCacheTag } from '../application/cache-tags';
import { createPostgresCertificateRepository } from './certificate-repository';
import { createCachedPublicVerificationReader } from './public-verification-reader';

let poolInstance: Pool | undefined;
let repositoryInstance: ReturnType<typeof createPostgresCertificateRepository> | undefined;
let certificateService: ReturnType<typeof createCertificateIssuanceService> | undefined;
let certificateListService: ReturnType<typeof createCertificateListService> | undefined;
let certificateDownloadService: ReturnType<typeof createCertificateDownloadService> | undefined;
let certificateVerificationService: ReturnType<typeof createCertificateVerificationService> | undefined;
let certificateConsentWithdrawalService: ReturnType<typeof createCertificateConsentWithdrawalService> | undefined;
let certificateRevocationService: ReturnType<typeof createCertificateRevocationService> | undefined;

export function issueCertificate(input: {
  userId: string;
  bookId: string;
  issueLocale: 'en' | 'vi';
  displayName: string;
  publicNameConsent: boolean;
}) {
  return getService().issue(input);
}

export function refreshCertificateShareLink(input: { userId: string; certificateId: string }) {
  return getService().refreshShareLink(input);
}

export function listOwnerCertificates(userId: string) {
  certificateListService ??= createCertificateListService({
    repository: getRepository(),
    content: { getPublishedBookSlugsById },
  });
  return certificateListService.list({ userId });
}

export function verifyPublicCertificate(code: string) {
  if (!certificateVerificationService) {
    const cachedReader = createCachedPublicVerificationReader({
      async findByVerificationCodeDigest(digest) {
        const matched = await getRepository().findByVerificationCodeDigest(digest);
        return matched
          ? { certificateId: matched.certificateId, verificationCodeDigest: matched.verificationCodeDigest }
          : null;
      },
      async getCachedById(certificateId) {
        const cached = await unstable_cache(
          () => getRepository().getPublicVerificationById(certificateId),
          ['certificate-public-verification-v1', certificateId],
          { tags: [certificateCacheTag(certificateId)] },
        )();
        return restoreCertificateCacheDates(cached);
      },
      getCurrentPolicy(certificateId) {
        return getRepository().getCurrentPublicVerificationPolicy(certificateId);
      },
    });
    certificateVerificationService = createCertificateVerificationService({
      repository: {
        findByVerificationCodeDigest: cachedReader.findByVerificationCodeDigest,
        getCurrentPublicVerificationPolicy(certificateId) {
          return getRepository().getCurrentPublicVerificationPolicy(certificateId);
        },
      },
      content: { getPublishedBookSlugsById },
    });
  }
  return certificateVerificationService.verify(code);
}

export function getOwnerCertificateDownload(input: { userId: string; certificateId: string }) {
  certificateDownloadService ??= createCertificateDownloadService({
    repository: {
      async getDownloadForOwner(certificateId, userId) {
        const cached = await unstable_cache(
          () => getRepository().getDownloadForOwner(certificateId, userId),
          ['certificate-owner-download-v1', userId, certificateId],
          { tags: [certificateCacheTag(certificateId)] },
        )();
        if (!cached) return null;
        const currentPolicy = await getRepository().getCurrentDownloadPolicy(certificateId, userId);
        if (!currentPolicy) return null;
        const restored = restoreCertificateCacheDates(cached);
        return restored ? { ...restored, ...currentPolicy } : null;
      },
    },
    content: { getPublishedBookSlugsById },
  });
  return certificateDownloadService.get(input);
}

export function withdrawCertificatePublicNameConsent(input: { userId: string; certificateId: string }) {
  certificateConsentWithdrawalService ??= createCertificateConsentWithdrawalService({
    repository: getRepository(),
    cache: {
      async expireCertificate(certificateId) {
        revalidateTag(certificateCacheTag(certificateId), { expire: 0 });
      },
    },
    clock: systemClock,
  });
  return certificateConsentWithdrawalService.withdraw(input);
}

export function revokeCertificate(input: { actorUserId: string; certificateId: string; reason: unknown }) {
  certificateRevocationService ??= createCertificateRevocationService({
    repository: getRepository(),
    cache: {
      async expireCertificate(certificateId) {
        revalidateTag(certificateCacheTag(certificateId), { expire: 0 });
      },
    },
    clock: systemClock,
  });
  return certificateRevocationService.revoke(input);
}

function getService() {
  if (!certificateService) {
    certificateService = createCertificateIssuanceService({
      repository: getRepository(),
      content: { getPublishedBookVersionContext },
      progress: { listCertificateCompletions },
      attempts: { listFinalTestAttempts: listCertificateFinalTestAttempts },
      clock: systemClock,
      createId: randomUUID,
      randomBytes,
    });
  }
  return certificateService;
}

function getRepository() {
  repositoryInstance ??= createPostgresCertificateRepository(getPool());
  return repositoryInstance;
}

function getPool() {
  if (!poolInstance) {
    const { DATABASE_URL } = getEnv();
    poolInstance = new Pool({ connectionString: DATABASE_URL, connectionTimeoutMillis: 5_000 });
  }
  return poolInstance;
}

function restoreCertificateCacheDates<T extends { issuedAt: Date; publicNameConsentAt: Date | null }>(
  record: T | null,
): T | null {
  if (!record) return null;
  const serialized = record as T & {
    issuedAt: Date | string;
    publicNameConsentAt: Date | string | null;
  };
  return {
    ...serialized,
    issuedAt: restoreDate(serialized.issuedAt),
    publicNameConsentAt: serialized.publicNameConsentAt === null ? null : restoreDate(serialized.publicNameConsentAt),
  } as T;
}

function restoreDate(value: Date | string): Date {
  return value instanceof Date ? new Date(value.getTime()) : new Date(value);
}
