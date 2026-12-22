CREATE TABLE "progress_imports" (
	"user_id" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"payload_digest" text NOT NULL,
	"accepted_count" integer DEFAULT 0 NOT NULL,
	"already_complete_count" integer DEFAULT 0 NOT NULL,
	"rejected_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "progress_imports_pkey" PRIMARY KEY("user_id","idempotency_key"),
	CONSTRAINT "progress_imports_digest_check" CHECK ("progress_imports"."payload_digest" ~ '^[a-f0-9]{64}$'),
	CONSTRAINT "progress_imports_idempotency_key_check" CHECK (length("progress_imports"."idempotency_key") between 1 and 128),
	CONSTRAINT "progress_imports_counts_check" CHECK ("progress_imports"."accepted_count" >= 0 and "progress_imports"."already_complete_count" >= 0 and "progress_imports"."rejected_count" >= 0)
);
--> statement-breakpoint
CREATE INDEX "progress_imports_user_created_idx" ON "progress_imports" USING btree ("user_id","created_at");
--> statement-breakpoint
ALTER TABLE "progress_imports" ADD CONSTRAINT "progress_imports_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;
