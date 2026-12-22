import type { Pool, PoolClient } from 'pg';
import type { SqlQueryExecutor } from '../../../shared';

export type CertificateRecord = {
  certificateId: string;
  userId: string;
  bookId: string;
  contentVersionId: string;
  finalTestAttemptId: string;
  issueLocale: 'en' | 'vi';
  displayNameSnapshot: string;
  publicNameConsentAt: Date | null;
  verificationCodeDigest: string;
  issuedAt: Date;
  status: 'valid' | 'revoked';
  revokedAt: Date | null;
  revokedBy: string | null;
  revocationReason: string | null;
};

export type IssueCertificateRecord = Omit<CertificateRecord, 'status' | 'revokedAt' | 'revokedBy' | 'revocationReason'>;

export type CertificateIssuePersistenceResult = {
  certificate: CertificateRecord;
  created: boolean;
};

export type CertificatePublicVerificationRecord = Pick<
  CertificateRecord,
  'certificateId' | 'bookId' | 'issueLocale' | 'displayNameSnapshot' | 'publicNameConsentAt' | 'issuedAt' | 'status'
>;

export type CertificatePublicVerificationPolicy = Pick<
  CertificateRecord,
  'verificationCodeDigest' | 'publicNameConsentAt' | 'status'
>;

export type CertificateDownloadRecord = Pick<
  CertificateRecord,
  | 'certificateId'
  | 'userId'
  | 'bookId'
  | 'issueLocale'
  | 'displayNameSnapshot'
  | 'publicNameConsentAt'
  | 'issuedAt'
  | 'status'
>;

export type CertificateDownloadPolicy = Pick<CertificateRecord, 'publicNameConsentAt' | 'status'>;

export type CertificateConsentWithdrawalResult = {
  certificateId: string;
  status: CertificateRecord['status'];
  changed: boolean;
};

export type CertificateRevocationResult = {
  certificateId: string;
  status: 'revoked';
  changed: boolean;
};

type CertificateRow = {
  certificate_id: string;
  user_id: string;
  book_id: string;
  content_version_id: string;
  final_test_attempt_id: string;
  issue_locale: 'en' | 'vi';
  display_name_snapshot: string;
  public_name_consent_at: Date | null;
  verification_code_digest: string;
  issued_at: Date;
  status: 'valid' | 'revoked';
  revoked_at: Date | null;
  revoked_by: string | null;
  revocation_reason: string | null;
};

type CertificateConsentRow = Pick<CertificateRow, 'certificate_id' | 'status'>;

type CertificatePublicVerificationRow = Pick<
  CertificateRow,
  | 'certificate_id'
  | 'book_id'
  | 'issue_locale'
  | 'display_name_snapshot'
  | 'public_name_consent_at'
  | 'issued_at'
  | 'status'
>;

type CertificatePublicVerificationPolicyRow = Pick<
  CertificateRow,
  'verification_code_digest' | 'public_name_consent_at' | 'status'
>;

type CertificateDownloadRow = Pick<
  CertificateRow,
  | 'certificate_id'
  | 'user_id'
  | 'book_id'
  | 'issue_locale'
  | 'display_name_snapshot'
  | 'public_name_consent_at'
  | 'issued_at'
  | 'status'
>;

type CertificateDownloadPolicyRow = Pick<CertificateRow, 'public_name_consent_at' | 'status'>;

export class CertificateRepositoryError extends Error {
  constructor(
    readonly code:
      'certificate_revoked' | 'certificate_conflict' | 'certificate_not_found' | 'certificate_not_authorized',
  ) {
    super(code);
    this.name = 'CertificateRepositoryError';
  }
}

const certificateColumns = `certificate_id, user_id, book_id, content_version_id, final_test_attempt_id,
  issue_locale, display_name_snapshot, public_name_consent_at, verification_code_digest, issued_at,
  status, revoked_at, revoked_by, revocation_reason`;
export function createPostgresCertificateRepository(pool: Pool) {
  return {
    async getForOwner(certificateId: string, userId: string): Promise<CertificateRecord | null> {
      const result = await pool.query<CertificateRow>(
        `select ${certificateColumns} from certificates
         where certificate_id = $1 and user_id = $2 limit 1`,
        [certificateId, userId],
      );
      const row = result.rows[0];
      return row ? mapCertificate(row) : null;
    },

    async getDownloadForOwner(certificateId: string, userId: string): Promise<CertificateDownloadRecord | null> {
      const result = await pool.query<CertificateDownloadRow>(
        `select certificate_id, user_id, book_id, issue_locale, display_name_snapshot,
                public_name_consent_at, issued_at, status
         from certificates where certificate_id = $1 and user_id = $2 limit 1`,
        [certificateId, userId],
      );
      const row = result.rows[0];
      return row ? mapDownloadRecord(row) : null;
    },

    async getCurrentDownloadPolicy(certificateId: string, userId: string): Promise<CertificateDownloadPolicy | null> {
      const result = await pool.query<CertificateDownloadPolicyRow>(
        `select public_name_consent_at, status
         from certificates where certificate_id = $1 and user_id = $2 limit 1`,
        [certificateId, userId],
      );
      const row = result.rows[0];
      return row ? { publicNameConsentAt: row.public_name_consent_at, status: row.status } : null;
    },

    async findByVerificationCodeDigest(digest: string): Promise<CertificateRecord | null> {
      const result = await pool.query<CertificateRow>(
        `select ${certificateColumns} from certificates where verification_code_digest = $1 limit 1`,
        [digest],
      );
      const row = result.rows[0];
      return row ? mapCertificate(row) : null;
    },

    async getPublicVerificationById(certificateId: string): Promise<CertificatePublicVerificationRecord | null> {
      const result = await pool.query<CertificatePublicVerificationRow>(
        `select certificate_id, book_id, issue_locale, display_name_snapshot,
                public_name_consent_at, issued_at, status
         from certificates where certificate_id = $1 limit 1`,
        [certificateId],
      );
      const row = result.rows[0];
      return row ? mapPublicVerificationRecord(row) : null;
    },

    async getCurrentPublicVerificationPolicy(
      certificateId: string,
    ): Promise<CertificatePublicVerificationPolicy | null> {
      const result = await pool.query<CertificatePublicVerificationPolicyRow>(
        `select verification_code_digest, public_name_consent_at, status
         from certificates where certificate_id = $1 limit 1`,
        [certificateId],
      );
      const row = result.rows[0];
      return row
        ? {
            verificationCodeDigest: row.verification_code_digest,
            publicNameConsentAt: row.public_name_consent_at,
            status: row.status,
          }
        : null;
    },

    async listByUser(userId: string): Promise<CertificateRecord[]> {
      const result = await pool.query<CertificateRow>(
        `select ${certificateColumns} from certificates where user_id = $1 order by issued_at desc, certificate_id asc`,
        [userId],
      );
      return result.rows.map(mapCertificate);
    },

    withIssuanceTransaction<T>(work: (transaction: SqlQueryExecutor) => Promise<T>): Promise<T> {
      return withCertificateIssuanceTransaction(pool, work);
    },

    async issue(
      input: IssueCertificateRecord,
      transaction?: SqlQueryExecutor,
    ): Promise<CertificateIssuePersistenceResult> {
      return transaction
        ? persistCertificateIssue(transaction, input)
        : withCertificateIssuanceTransaction(pool, (ownedTransaction) =>
            persistCertificateIssue(ownedTransaction, input),
          );
    },

    async refreshShareLink(input: {
      certificateId: string;
      userId: string;
      verificationCodeDigest: string;
    }): Promise<CertificateRecord> {
      const client = await pool.connect();
      try {
        await client.query('begin');
        const refreshed = await client.query<CertificateRow>(
          `update certificates
           set verification_code_digest = $3
           where certificate_id = $1 and user_id = $2 and status = 'valid'
           returning ${certificateColumns}`,
          [input.certificateId, input.userId, input.verificationCodeDigest],
        );
        const row = refreshed.rows[0];
        if (!row) {
          const existing = await client.query<{ status: CertificateRecord['status'] }>(
            `select status from certificates where certificate_id = $1 and user_id = $2 for update`,
            [input.certificateId, input.userId],
          );
          if (existing.rows[0]?.status === 'revoked') throw new CertificateRepositoryError('certificate_revoked');
          throw new CertificateRepositoryError('certificate_not_found');
        }
        await client.query('commit');
        return mapCertificate(row);
      } catch (error) {
        await rollback(client);
        throw error;
      } finally {
        client.release();
      }
    },

    async withdrawPublicNameConsent(input: {
      certificateId: string;
      userId: string;
      withdrawnAt: Date;
    }): Promise<CertificateConsentWithdrawalResult> {
      const client = await pool.connect();
      try {
        await client.query('begin');
        const updated = await client.query<CertificateConsentRow>(
          `update certificates
           set public_name_consent_at = null
           where certificate_id = $1 and user_id = $2 and public_name_consent_at is not null
           returning certificate_id, status`,
          [input.certificateId, input.userId],
        );
        let row = updated.rows[0];
        const changed = row !== undefined;

        if (row) {
          await client.query(
            `insert into certificate_audit_events
               (certificate_id, actor_user_id, event_type, reason, occurred_at)
             values ($1, $2, 'public_name_consent_withdrawn', null, $3)`,
            [input.certificateId, input.userId, input.withdrawnAt],
          );
        } else {
          const existing = await client.query<CertificateConsentRow>(
            `select certificate_id, status from certificates
             where certificate_id = $1 and user_id = $2
             for update`,
            [input.certificateId, input.userId],
          );
          row = existing.rows[0];
          if (!row) throw new CertificateRepositoryError('certificate_not_found');
        }

        await client.query('commit');
        return { certificateId: row.certificate_id, status: row.status, changed };
      } catch (error) {
        await rollback(client);
        throw error;
      } finally {
        client.release();
      }
    },

    async getRevocationAccess(
      certificateId: string,
      actorUserId: string,
    ): Promise<{ ownerUserId: string; certificateAdmin: boolean } | null> {
      const result = await pool.query<{ owner_user_id: string; certificate_admin: boolean }>(
        `select certificate.user_id as owner_user_id,
                exists (
                  select 1 from certificate_admin_grants grant_row where grant_row.user_id = $2
                ) as certificate_admin
         from certificates certificate where certificate.certificate_id = $1 limit 1`,
        [certificateId, actorUserId],
      );
      const row = result.rows[0];
      return row ? { ownerUserId: row.owner_user_id, certificateAdmin: row.certificate_admin } : null;
    },

    async revokeCertificate(input: {
      certificateId: string;
      actorUserId: string;
      reason: string;
      revokedAt: Date;
    }): Promise<CertificateRevocationResult> {
      const client = await pool.connect();
      try {
        await client.query('begin');
        const grant = await client.query<{ slot: number }>(
          'select slot from certificate_admin_grants where user_id = $1 limit 1',
          [input.actorUserId],
        );
        if (!grant.rows[0]) throw new CertificateRepositoryError('certificate_not_authorized');

        const existing = await client.query<{ certificate_id: string; status: CertificateRecord['status'] }>(
          `select certificate_id, status from certificates where certificate_id = $1 for update`,
          [input.certificateId],
        );
        const row = existing.rows[0];
        if (!row) throw new CertificateRepositoryError('certificate_not_found');
        if (row.status === 'revoked') {
          await client.query('commit');
          return { certificateId: row.certificate_id, status: 'revoked', changed: false };
        }

        const updated = await client.query<{ certificate_id: string }>(
          `update certificates
           set status = 'revoked', revoked_at = $2, revoked_by = $3, revocation_reason = $4
           where certificate_id = $1 and status = 'valid'
           returning certificate_id`,
          [input.certificateId, input.revokedAt, input.actorUserId, input.reason],
        );
        const revoked = updated.rows[0];
        if (!revoked) throw new CertificateRepositoryError('certificate_not_found');

        await client.query(
          `insert into certificate_audit_events
             (certificate_id, actor_user_id, event_type, reason, occurred_at)
           values ($1, $2, 'certificate_revoked', $3, $4)`,
          [revoked.certificate_id, input.actorUserId, input.reason, input.revokedAt],
        );
        await client.query('commit');
        return { certificateId: revoked.certificate_id, status: 'revoked', changed: true };
      } catch (error) {
        await rollback(client);
        throw error;
      } finally {
        client.release();
      }
    },
  };
}

function mapPublicVerificationRecord(row: CertificatePublicVerificationRow): CertificatePublicVerificationRecord {
  return {
    certificateId: row.certificate_id,
    bookId: row.book_id,
    issueLocale: row.issue_locale,
    displayNameSnapshot: row.display_name_snapshot,
    publicNameConsentAt: row.public_name_consent_at,
    issuedAt: row.issued_at,
    status: row.status,
  };
}

function mapDownloadRecord(row: CertificateDownloadRow): CertificateDownloadRecord {
  return {
    certificateId: row.certificate_id,
    userId: row.user_id,
    bookId: row.book_id,
    issueLocale: row.issue_locale,
    displayNameSnapshot: row.display_name_snapshot,
    publicNameConsentAt: row.public_name_consent_at,
    issuedAt: row.issued_at,
    status: row.status,
  };
}

function mapCertificate(row: CertificateRow): CertificateRecord {
  return {
    certificateId: row.certificate_id,
    userId: row.user_id,
    bookId: row.book_id,
    contentVersionId: row.content_version_id,
    finalTestAttemptId: row.final_test_attempt_id,
    issueLocale: row.issue_locale,
    displayNameSnapshot: row.display_name_snapshot,
    publicNameConsentAt: row.public_name_consent_at,
    verificationCodeDigest: row.verification_code_digest,
    issuedAt: row.issued_at,
    status: row.status,
    revokedAt: row.revoked_at,
    revokedBy: row.revoked_by,
    revocationReason: row.revocation_reason,
  };
}

async function withCertificateIssuanceTransaction<T>(
  pool: Pool,
  work: (transaction: SqlQueryExecutor) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const result = await work(createSqlQueryExecutor(client));
    await client.query('commit');
    return result;
  } catch (error) {
    await rollback(client);
    throw error;
  } finally {
    client.release();
  }
}

function createSqlQueryExecutor(client: PoolClient): SqlQueryExecutor {
  return {
    async query<Row extends Record<string, unknown>>(text: string, values?: readonly unknown[]) {
      const result = await client.query<Row>(text, values ? [...values] : undefined);
      return { rows: result.rows };
    },
  };
}

async function persistCertificateIssue(
  transaction: SqlQueryExecutor,
  input: IssueCertificateRecord,
): Promise<CertificateIssuePersistenceResult> {
  const inserted = await transaction.query<CertificateRow>(
    `insert into certificates
       (certificate_id, user_id, book_id, content_version_id, final_test_attempt_id, issue_locale,
        display_name_snapshot, public_name_consent_at, verification_code_digest, issued_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     on conflict do nothing
     returning ${certificateColumns}`,
    [
      input.certificateId,
      input.userId,
      input.bookId,
      input.contentVersionId,
      input.finalTestAttemptId,
      input.issueLocale,
      input.displayNameSnapshot,
      input.publicNameConsentAt,
      input.verificationCodeDigest,
      input.issuedAt,
    ],
  );

  let row = inserted.rows[0];
  const created = row !== undefined;
  if (!row) {
    const existing = await transaction.query<CertificateRow>(
      `select ${certificateColumns} from certificates
       where user_id = $1 and book_id = $2 and content_version_id = $3
       for update`,
      [input.userId, input.bookId, input.contentVersionId],
    );
    row = existing.rows[0];
    if (!row) throw new CertificateRepositoryError('certificate_conflict');
    if (row.status === 'revoked') throw new CertificateRepositoryError('certificate_revoked');
  }

  return { certificate: mapCertificate(row), created };
}

async function rollback(client: PoolClient): Promise<void> {
  try {
    await client.query('rollback');
  } catch {
    // Preserve the original repository error; the client is released below.
  }
}
