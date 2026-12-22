import { sql } from 'drizzle-orm';
import { check, index, pgTable, primaryKey, smallint, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

// Cross-module foreign keys are owned by additive SQL migrations to avoid importing other modules' schema internals.
// tests/integration/certificates.test.ts verifies that all migration-owned constraints remain present.

export const certificateAdminGrants = pgTable(
  'certificate_admin_grants',
  {
    slot: smallint('slot').notNull(),
    userId: text('user_id').notNull(),
    grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ name: 'certificate_admin_grants_pkey', columns: [table.slot] }),
    uniqueIndex('certificate_admin_grants_user_unique').on(table.userId),
    check('certificate_admin_grants_slot_check', sql`${table.slot} in (1, 2)`),
  ],
);

export const certificates = pgTable(
  'certificates',
  {
    certificateId: uuid('certificate_id').defaultRandom().primaryKey(),
    userId: text('user_id').notNull(),
    bookId: text('book_id').notNull(),
    contentVersionId: uuid('content_version_id').notNull(),
    finalTestAttemptId: uuid('final_test_attempt_id').notNull(),
    issueLocale: text('issue_locale').notNull(),
    displayNameSnapshot: text('display_name_snapshot').notNull(),
    publicNameConsentAt: timestamp('public_name_consent_at', { withTimezone: true }),
    verificationCodeDigest: text('verification_code_digest').notNull(),
    issuedAt: timestamp('issued_at', { withTimezone: true }).notNull().defaultNow(),
    status: text('status').notNull().default('valid'),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    revokedBy: text('revoked_by'),
    revocationReason: text('revocation_reason'),
  },
  (table) => [
    uniqueIndex('certificates_user_book_version_unique').on(table.userId, table.bookId, table.contentVersionId),
    uniqueIndex('certificates_verification_digest_unique').on(table.verificationCodeDigest),
    index('certificates_user_issued_idx').on(table.userId, table.issuedAt),
    check('certificates_issue_locale_check', sql`${table.issueLocale} in ('en', 'vi')`),
    check('certificates_display_name_length_check', sql`char_length(${table.displayNameSnapshot}) between 1 and 120`),
    check('certificates_digest_check', sql`${table.verificationCodeDigest} ~ '^[a-f0-9]{64}$'`),
    check(
      'certificates_status_metadata_check',
      sql`(${table.status} = 'valid' and ${table.revokedAt} is null and ${table.revokedBy} is null and ${table.revocationReason} is null)
          or (${table.status} = 'revoked' and ${table.revokedAt} is not null and ${table.revocationReason} is not null and char_length(btrim(${table.revocationReason})) between 1 and 500)`,
    ),
    check('certificates_status_check', sql`${table.status} in ('valid', 'revoked')`),
  ],
);

export const certificateAuditEvents = pgTable(
  'certificate_audit_events',
  {
    eventId: uuid('event_id').defaultRandom().primaryKey(),
    certificateId: uuid('certificate_id')
      .notNull()
      .references(() => certificates.certificateId, { onDelete: 'cascade' }),
    actorUserId: text('actor_user_id').notNull(),
    eventType: text('event_type').notNull(),
    reason: text('reason'),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('certificate_audit_events_certificate_time_idx').on(table.certificateId, table.occurredAt),
    index('certificate_audit_events_actor_time_idx').on(table.actorUserId, table.occurredAt),
    check(
      'certificate_audit_events_type_reason_check',
      sql`(${table.eventType} = 'public_name_consent_withdrawn' and ${table.reason} is null)
          or (${table.eventType} = 'certificate_revoked' and ${table.reason} is not null and char_length(btrim(${table.reason})) between 1 and 500)`,
    ),
  ],
);
