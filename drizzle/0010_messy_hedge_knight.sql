CREATE TABLE "quiz_option_versions" (
	"question_version_id" uuid NOT NULL,
	"locale" text NOT NULL,
	"option_id" text NOT NULL,
	"text" text NOT NULL,
	"is_correct" boolean NOT NULL,
	"explanation" text NOT NULL,
	CONSTRAINT "quiz_option_versions_question_version_id_locale_option_id_pk" PRIMARY KEY("question_version_id","locale","option_id"),
	CONSTRAINT "quiz_option_versions_locale_check" CHECK ("quiz_option_versions"."locale" in ('en', 'vi')),
	CONSTRAINT "quiz_option_versions_id_check" CHECK (length("quiz_option_versions"."option_id") between 1 and 160),
	CONSTRAINT "quiz_option_versions_text_check" CHECK (length(btrim("quiz_option_versions"."text")) > 0),
	CONSTRAINT "quiz_option_versions_explanation_check" CHECK (length(btrim("quiz_option_versions"."explanation")) > 0)
);
--> statement-breakpoint
CREATE TABLE "quiz_question_translations" (
	"question_version_id" uuid NOT NULL,
	"locale" text NOT NULL,
	"prompt" text NOT NULL,
	CONSTRAINT "quiz_question_translations_question_version_id_locale_pk" PRIMARY KEY("question_version_id","locale"),
	CONSTRAINT "quiz_question_translations_locale_check" CHECK ("quiz_question_translations"."locale" in ('en', 'vi'))
);
--> statement-breakpoint
CREATE TABLE "quiz_question_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"content_version_id" uuid NOT NULL,
	"question_id" text NOT NULL,
	"assessment_id" text NOT NULL,
	"assessment_kind" text NOT NULL,
	"book_id" text NOT NULL,
	"lesson_id" text NOT NULL,
	"question_order" integer NOT NULL,
	"question_type" text NOT NULL,
	CONSTRAINT "quiz_question_versions_kind_check" CHECK ("quiz_question_versions"."assessment_kind" in ('lesson_quiz', 'book_final')),
	CONSTRAINT "quiz_question_versions_order_check" CHECK ("quiz_question_versions"."question_order" > 0),
	CONSTRAINT "quiz_question_versions_type_check" CHECK ("quiz_question_versions"."question_type" in ('knowledge', 'scenario')),
	CONSTRAINT "quiz_question_versions_question_id_check" CHECK (length("quiz_question_versions"."question_id") between 1 and 160),
	CONSTRAINT "quiz_question_versions_assessment_id_check" CHECK (length("quiz_question_versions"."assessment_id") between 1 and 160)
);
--> statement-breakpoint
CREATE TABLE "lesson_mastery" (
	"user_id" text NOT NULL,
	"lesson_id" text NOT NULL,
	"content_version_id" uuid NOT NULL,
	"qualifying_attempt_id" uuid NOT NULL,
	"score_numerator" integer NOT NULL,
	"score_denominator" integer NOT NULL,
	"mastered_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lesson_mastery_user_id_lesson_id_content_version_id_pk" PRIMARY KEY("user_id","lesson_id","content_version_id"),
	CONSTRAINT "lesson_mastery_lesson_id_check" CHECK ("lesson_mastery"."lesson_id" ~ '^\d{2}-[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "lesson_mastery_numerator_check" CHECK ("lesson_mastery"."score_numerator" >= 0),
	CONSTRAINT "lesson_mastery_denominator_check" CHECK ("lesson_mastery"."score_denominator" > 0),
	CONSTRAINT "lesson_mastery_qualifying_score_check" CHECK ("lesson_mastery"."score_numerator" * 100 >= "lesson_mastery"."score_denominator" * 70)
);
--> statement-breakpoint
CREATE TABLE "quiz_attempt_answers" (
	"attempt_id" uuid NOT NULL,
	"question_id" text NOT NULL,
	"selected_option_id" text NOT NULL,
	"correct_option_id" text NOT NULL,
	"is_correct" boolean NOT NULL,
	CONSTRAINT "quiz_attempt_answers_question_id_check" CHECK (length("quiz_attempt_answers"."question_id") between 1 and 160),
	CONSTRAINT "quiz_attempt_answers_selected_id_check" CHECK (length("quiz_attempt_answers"."selected_option_id") between 1 and 160),
	CONSTRAINT "quiz_attempt_answers_correct_id_check" CHECK (length("quiz_attempt_answers"."correct_option_id") between 1 and 160)
);
--> statement-breakpoint
CREATE TABLE "quiz_attempt_sessions" (
	"session_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"content_version_id" uuid NOT NULL,
	"assessment_kind" text NOT NULL,
	"assessment_id" text NOT NULL,
	"book_id" text NOT NULL,
	"lesson_id" text,
	"question_order" jsonb NOT NULL,
	"option_order" jsonb NOT NULL,
	"state" text DEFAULT 'ready' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_activity_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	CONSTRAINT "quiz_attempt_sessions_kind_check" CHECK ("quiz_attempt_sessions"."assessment_kind" in ('lesson_quiz', 'book_final')),
	CONSTRAINT "quiz_attempt_sessions_state_check" CHECK ("quiz_attempt_sessions"."state" in ('ready', 'consumed', 'expired')),
	CONSTRAINT "quiz_attempt_sessions_lifecycle_check" CHECK (("quiz_attempt_sessions"."state" = 'ready' and "quiz_attempt_sessions"."consumed_at" is null) or ("quiz_attempt_sessions"."state" = 'consumed' and "quiz_attempt_sessions"."consumed_at" is not null) or "quiz_attempt_sessions"."state" = 'expired')
);
--> statement-breakpoint
CREATE TABLE "quiz_attempts" (
	"attempt_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"content_version_id" uuid NOT NULL,
	"assessment_kind" text NOT NULL,
	"assessment_id" text NOT NULL,
	"book_id" text NOT NULL,
	"lesson_id" text,
	"idempotency_key" uuid NOT NULL,
	"answer_digest" text NOT NULL,
	"submitted_at" timestamp with time zone NOT NULL,
	"score_numerator" integer NOT NULL,
	"score_denominator" integer NOT NULL,
	"passed" boolean NOT NULL,
	"mastery_recorded" boolean DEFAULT false NOT NULL,
	CONSTRAINT "quiz_attempts_kind_check" CHECK ("quiz_attempts"."assessment_kind" in ('lesson_quiz', 'book_final')),
	CONSTRAINT "quiz_attempts_digest_check" CHECK ("quiz_attempts"."answer_digest" ~ '^[a-f0-9]{64}$'),
	CONSTRAINT "quiz_attempts_score_denominator_check" CHECK ("quiz_attempts"."score_denominator" > 0),
	CONSTRAINT "quiz_attempts_score_numerator_check" CHECK ("quiz_attempts"."score_numerator" >= 0 and "quiz_attempts"."score_numerator" <= "quiz_attempts"."score_denominator")
);
--> statement-breakpoint
ALTER TABLE "identity_application_rate_limit_buckets" DROP CONSTRAINT "identity_application_rate_limit_buckets_route_key_check";--> statement-breakpoint
ALTER TABLE "quiz_option_versions" ADD CONSTRAINT "quiz_option_versions_question_version_id_quiz_question_versions_id_fk" FOREIGN KEY ("question_version_id") REFERENCES "public"."quiz_question_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_question_translations" ADD CONSTRAINT "quiz_question_translations_question_version_id_quiz_question_versions_id_fk" FOREIGN KEY ("question_version_id") REFERENCES "public"."quiz_question_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_question_versions" ADD CONSTRAINT "quiz_question_versions_content_version_id_content_versions_id_fk" FOREIGN KEY ("content_version_id") REFERENCES "public"."content_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "quiz_question_versions_version_question_unique" ON "quiz_question_versions" USING btree ("content_version_id","question_id");--> statement-breakpoint
CREATE UNIQUE INDEX "quiz_question_versions_order_unique" ON "quiz_question_versions" USING btree ("content_version_id","assessment_id","question_order");--> statement-breakpoint
CREATE UNIQUE INDEX "quiz_question_versions_identity_unique" ON "quiz_question_versions" USING btree ("id","content_version_id","assessment_id","assessment_kind");--> statement-breakpoint
CREATE INDEX "quiz_question_versions_assessment_idx" ON "quiz_question_versions" USING btree ("assessment_id","content_version_id","question_order");--> statement-breakpoint
CREATE UNIQUE INDEX "lesson_mastery_qualifying_attempt_unique" ON "lesson_mastery" USING btree ("qualifying_attempt_id");--> statement-breakpoint
CREATE INDEX "lesson_mastery_user_version_idx" ON "lesson_mastery" USING btree ("user_id","content_version_id");--> statement-breakpoint
CREATE UNIQUE INDEX "quiz_attempt_answers_attempt_question_unique" ON "quiz_attempt_answers" USING btree ("attempt_id","question_id");--> statement-breakpoint
CREATE UNIQUE INDEX "quiz_attempt_sessions_one_ready_unique" ON "quiz_attempt_sessions" USING btree ("user_id","assessment_id","content_version_id") WHERE "quiz_attempt_sessions"."state" = 'ready';--> statement-breakpoint
CREATE INDEX "quiz_attempt_sessions_expiry_idx" ON "quiz_attempt_sessions" USING btree ("state","expires_at");--> statement-breakpoint
CREATE INDEX "quiz_attempt_sessions_user_activity_idx" ON "quiz_attempt_sessions" USING btree ("user_id","last_activity_at");--> statement-breakpoint
CREATE UNIQUE INDEX "quiz_attempts_session_unique" ON "quiz_attempts" USING btree ("session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "quiz_attempts_user_idempotency_unique" ON "quiz_attempts" USING btree ("user_id","idempotency_key");--> statement-breakpoint
CREATE UNIQUE INDEX "quiz_attempts_attempt_user_version_unique" ON "quiz_attempts" USING btree ("attempt_id","user_id","content_version_id");--> statement-breakpoint
CREATE INDEX "quiz_attempts_user_assessment_version_time_idx" ON "quiz_attempts" USING btree ("user_id","assessment_id","content_version_id","submitted_at");--> statement-breakpoint
CREATE INDEX "quiz_attempts_user_book_time_idx" ON "quiz_attempts" USING btree ("user_id","book_id","submitted_at");--> statement-breakpoint
ALTER TABLE "identity_application_rate_limit_buckets" ADD CONSTRAINT "identity_application_rate_limit_buckets_route_key_check" CHECK ("identity_application_rate_limit_buckets"."route_key" in (
        'GET /api/progress',
        'PUT /api/progress/[lessonId]',
        'POST /api/progress/import',
        'GET /api/account/export',
        'PATCH /api/account/profile',
        'POST /api/account/deletion',
        'POST /api/account/deletion/cancel',
        'POST /api/assessments/[assessmentId]/sessions',
        'POST /api/assessment-sessions/[sessionId]/submit',
        'GET /api/assessments/[assessmentId]/history'
      ));