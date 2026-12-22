import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const user = pgTable(
  'user',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    emailVerified: boolean('email_verified').notNull().default(false),
    image: text('image'),
    preferredLocale: text('preferred_locale').notNull().default('en'),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('user_email_unique').on(table.email),
    check('user_preferred_locale_check', sql`${table.preferredLocale} in ('en', 'vi')`),
  ],
);

export const accountDeletionProofs = pgTable(
  'account_deletion_proofs',
  {
    proofDigest: text('proof_digest').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
  },
  (table) => [
    index('account_deletion_proofs_user_id_idx').on(table.userId),
    index('account_deletion_proofs_expires_at_idx').on(table.expiresAt),
    uniqueIndex('account_deletion_proofs_pending_user_unique')
      .on(table.userId)
      .where(sql`${table.consumedAt} is null`),
    check('account_deletion_proofs_digest_check', sql`${table.proofDigest} ~ '^[a-f0-9]{64}$'`),
    check(
      'account_deletion_proofs_consumed_before_expiry_check',
      sql`${table.consumedAt} is null or ${table.consumedAt} < ${table.expiresAt}`,
    ),
  ],
);

export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    token: text('token').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (table) => [uniqueIndex('session_token_unique').on(table.token), index('session_user_id_idx').on(table.userId)],
);

export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
    scope: text('scope'),
    password: text('password'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('account_provider_account_unique').on(table.providerId, table.accountId),
    index('account_user_id_idx').on(table.userId),
  ],
);

export const verification = pgTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('verification_identifier_idx').on(table.identifier)],
);

export const rateLimit = pgTable(
  'rateLimit',
  {
    id: text('id').primaryKey(),
    key: text('key').notNull(),
    count: integer('count').notNull(),
    lastRequest: bigint('last_request', { mode: 'number' }).notNull(),
  },
  (table) => [uniqueIndex('rate_limit_key_unique').on(table.key)],
);

export const identityApplicationRateLimitBuckets = pgTable(
  'identity_application_rate_limit_buckets',
  {
    routeKey: text('route_key').notNull(),
    subjectHash: text('subject_hash').notNull(),
    windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
    count: integer('count').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({
      name: 'identity_application_rate_limit_buckets_pkey',
      columns: [table.routeKey, table.subjectHash, table.windowStart],
    }),
    index('identity_application_rate_limit_buckets_expires_at_idx').on(table.expiresAt),
    check(
      'identity_application_rate_limit_buckets_route_key_check',
      sql`${table.routeKey} in (
        'GET /api/progress',
        'PUT /api/progress/[lessonId]',
        'POST /api/progress/import',
        'GET /api/account/export',
        'PATCH /api/account/profile',
        'POST /api/account/deletion',
        'POST /api/account/deletion/cancel',
        'POST /api/assessments/[assessmentId]/sessions',
        'POST /api/assessment-sessions/[sessionId]/submit',
        'GET /api/assessments/[assessmentId]/history',
        'GET /api/certificates',
        'GET /api/certificates/[certificateId]/download',
        'POST /api/certificates/[bookId]',
        'POST /api/certificates/[certificateId]/share',
        'POST /api/certificates/[certificateId]/consent/withdraw',
        'POST /api/certificates/[certificateId]/revoke',
        'GET /api/certificates/verify/[code]'
      )`,
    ),
    check('identity_application_rate_limit_buckets_count_check', sql`${table.count} > 0`),
    check('identity_application_rate_limit_buckets_expiry_check', sql`${table.expiresAt} > ${table.windowStart}`),
  ],
);
