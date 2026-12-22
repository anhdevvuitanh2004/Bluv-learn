CREATE TABLE "account_deletion_proofs" (
	"proof_digest" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	CONSTRAINT "account_deletion_proofs_digest_check" CHECK ("account_deletion_proofs"."proof_digest" ~ '^[a-f0-9]{64}$'),
	CONSTRAINT "account_deletion_proofs_consumed_before_expiry_check" CHECK ("account_deletion_proofs"."consumed_at" is null or "account_deletion_proofs"."consumed_at" < "account_deletion_proofs"."expires_at")
);
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "account_deletion_proofs" ADD CONSTRAINT "account_deletion_proofs_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_deletion_proofs_user_id_idx" ON "account_deletion_proofs" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "account_deletion_proofs_expires_at_idx" ON "account_deletion_proofs" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "account_deletion_proofs_pending_user_unique" ON "account_deletion_proofs" USING btree ("user_id") WHERE "account_deletion_proofs"."consumed_at" is null;
