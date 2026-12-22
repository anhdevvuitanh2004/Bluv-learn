CREATE TABLE "certificate_admin_grants" (
	"slot" smallint NOT NULL,
	"user_id" text NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "certificate_admin_grants_pkey" PRIMARY KEY("slot"),
	CONSTRAINT "certificate_admin_grants_slot_check" CHECK ("certificate_admin_grants"."slot" in (1, 2))
);
--> statement-breakpoint
CREATE TABLE "certificate_audit_events" (
	"event_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"certificate_id" uuid NOT NULL,
	"actor_user_id" text NOT NULL,
	"event_type" text NOT NULL,
	"reason" text,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "certificate_audit_events_type_reason_check" CHECK (("certificate_audit_events"."event_type" = 'public_name_consent_withdrawn' and "certificate_audit_events"."reason" is null)
          or ("certificate_audit_events"."event_type" = 'certificate_revoked' and "certificate_audit_events"."reason" is not null and char_length(btrim("certificate_audit_events"."reason")) between 1 and 500))
);
--> statement-breakpoint
CREATE TABLE "certificates" (
	"certificate_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"book_id" text NOT NULL,
	"content_version_id" uuid NOT NULL,
	"final_test_attempt_id" uuid NOT NULL,
	"issue_locale" text NOT NULL,
	"display_name_snapshot" text NOT NULL,
	"public_name_consent_at" timestamp with time zone,
	"verification_code_digest" text NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status" text DEFAULT 'valid' NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_by" text,
	"revocation_reason" text,
	CONSTRAINT "certificates_issue_locale_check" CHECK ("certificates"."issue_locale" in ('en', 'vi')),
	CONSTRAINT "certificates_display_name_length_check" CHECK (char_length("certificates"."display_name_snapshot") between 1 and 120),
	CONSTRAINT "certificates_digest_check" CHECK ("certificates"."verification_code_digest" ~ '^[a-f0-9]{64}$'),
	CONSTRAINT "certificates_status_metadata_check" CHECK (("certificates"."status" = 'valid' and "certificates"."revoked_at" is null and "certificates"."revoked_by" is null and "certificates"."revocation_reason" is null)
          or ("certificates"."status" = 'revoked' and "certificates"."revoked_at" is not null and "certificates"."revocation_reason" is not null and char_length(btrim("certificates"."revocation_reason")) between 1 and 500)),
	CONSTRAINT "certificates_status_check" CHECK ("certificates"."status" in ('valid', 'revoked'))
);
--> statement-breakpoint
ALTER TABLE "certificate_audit_events" ADD CONSTRAINT "certificate_audit_events_certificate_id_certificates_certificate_id_fk" FOREIGN KEY ("certificate_id") REFERENCES "public"."certificates"("certificate_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "certificate_admin_grants_user_unique" ON "certificate_admin_grants" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "certificate_audit_events_certificate_time_idx" ON "certificate_audit_events" USING btree ("certificate_id","occurred_at");--> statement-breakpoint
CREATE INDEX "certificate_audit_events_actor_time_idx" ON "certificate_audit_events" USING btree ("actor_user_id","occurred_at");--> statement-breakpoint
CREATE UNIQUE INDEX "certificates_user_book_version_unique" ON "certificates" USING btree ("user_id","book_id","content_version_id");--> statement-breakpoint
CREATE UNIQUE INDEX "certificates_verification_digest_unique" ON "certificates" USING btree ("verification_code_digest");--> statement-breakpoint
CREATE INDEX "certificates_user_issued_idx" ON "certificates" USING btree ("user_id","issued_at");
--> statement-breakpoint
ALTER TABLE "certificate_admin_grants" ADD CONSTRAINT "certificate_admin_grants_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_content_version_id_content_versions_id_fk" FOREIGN KEY ("content_version_id") REFERENCES "public"."content_versions"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_final_test_attempt_owner_version_fk" FOREIGN KEY ("final_test_attempt_id", "user_id", "content_version_id") REFERENCES "public"."quiz_attempts"("attempt_id", "user_id", "content_version_id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_revoked_by_user_id_fk" FOREIGN KEY ("revoked_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "certificate_audit_events" ADD CONSTRAINT "certificate_audit_events_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
