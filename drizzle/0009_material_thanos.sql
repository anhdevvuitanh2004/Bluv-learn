CREATE TABLE "content_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"book_id" text NOT NULL,
	"version" integer NOT NULL,
	"content_hash" text NOT NULL,
	"source_revision" text NOT NULL,
	"snapshot" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "content_versions_version_check" CHECK ("content_versions"."version" > 0),
	CONSTRAINT "content_versions_hash_check" CHECK ("content_versions"."content_hash" ~ '^[a-f0-9]{64}$')
);
--> statement-breakpoint
CREATE TABLE "lesson_translations" (
	"lesson_version_id" uuid NOT NULL,
	"locale" text NOT NULL,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"content" text NOT NULL,
	"frontmatter" jsonb NOT NULL,
	"source_hash" text NOT NULL,
	CONSTRAINT "lesson_translations_lesson_version_id_locale_pk" PRIMARY KEY("lesson_version_id","locale"),
	CONSTRAINT "lesson_translations_locale_check" CHECK ("lesson_translations"."locale" in ('en', 'vi')),
	CONSTRAINT "lesson_translations_source_hash_check" CHECK ("lesson_translations"."source_hash" ~ '^[a-f0-9]{64}$')
);
--> statement-breakpoint
CREATE TABLE "lesson_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"content_version_id" uuid NOT NULL,
	"lesson_id" text NOT NULL,
	"lesson_order" integer NOT NULL,
	"source_hash" text NOT NULL,
	"content_revision_hash" text NOT NULL,
	CONSTRAINT "lesson_versions_order_positive" CHECK ("lesson_versions"."lesson_order" > 0),
	CONSTRAINT "lesson_versions_lesson_id_check" CHECK ("lesson_versions"."lesson_id" ~ '^\d{2}-[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "lesson_versions_source_hash_check" CHECK ("lesson_versions"."source_hash" ~ '^[a-f0-9]{64}$'),
	CONSTRAINT "lesson_versions_revision_hash_check" CHECK ("lesson_versions"."content_revision_hash" ~ '^[a-f0-9]{64}$')
);
--> statement-breakpoint
ALTER TABLE "lesson_progress" ADD COLUMN "content_version_id" uuid;--> statement-breakpoint
ALTER TABLE "lesson_progress" ADD CONSTRAINT "lesson_progress_content_version_id_fk" FOREIGN KEY ("content_version_id") REFERENCES "public"."content_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_versions" ADD CONSTRAINT "content_versions_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_translations" ADD CONSTRAINT "lesson_translations_lesson_version_id_lesson_versions_id_fk" FOREIGN KEY ("lesson_version_id") REFERENCES "public"."lesson_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_versions" ADD CONSTRAINT "lesson_versions_content_version_id_content_versions_id_fk" FOREIGN KEY ("content_version_id") REFERENCES "public"."content_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "content_versions_book_version_unique" ON "content_versions" USING btree ("book_id","version");--> statement-breakpoint
CREATE UNIQUE INDEX "content_versions_book_hash_unique" ON "content_versions" USING btree ("book_id","content_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "lesson_versions_content_lesson_unique" ON "lesson_versions" USING btree ("content_version_id","lesson_id");--> statement-breakpoint
CREATE UNIQUE INDEX "lesson_versions_content_order_unique" ON "lesson_versions" USING btree ("content_version_id","lesson_order");--> statement-breakpoint
CREATE UNIQUE INDEX "lesson_versions_id_content_lesson_unique" ON "lesson_versions" USING btree ("id","content_version_id","lesson_id");--> statement-breakpoint
CREATE INDEX "lesson_versions_revision_hash_idx" ON "lesson_versions" USING btree ("lesson_id","content_revision_hash");--> statement-breakpoint
CREATE INDEX "lesson_progress_user_content_version_completed_idx" ON "lesson_progress" USING btree ("user_id","content_version_id","completed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "lesson_progress_user_lesson_version_unique" ON "lesson_progress" USING btree ("user_id","lesson_id","content_version_id") WHERE "lesson_progress"."content_version_id" is not null;
