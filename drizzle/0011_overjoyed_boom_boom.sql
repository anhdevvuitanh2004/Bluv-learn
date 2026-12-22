ALTER TABLE "quiz_attempt_answers" ADD COLUMN "content_version_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "quiz_attempt_answers" ADD COLUMN "assessment_kind" text NOT NULL;--> statement-breakpoint
ALTER TABLE "quiz_attempt_answers" ADD COLUMN "assessment_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "quiz_attempt_answers" ADD CONSTRAINT "quiz_attempt_answers_attempt_id_quiz_attempts_attempt_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."quiz_attempts"("attempt_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_session_id_quiz_attempt_sessions_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."quiz_attempt_sessions"("session_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "quiz_question_versions_content_assessment_question_unique" ON "quiz_question_versions" USING btree ("content_version_id","assessment_id","assessment_kind","question_id");--> statement-breakpoint
CREATE UNIQUE INDEX "quiz_attempt_sessions_identity_unique" ON "quiz_attempt_sessions" USING btree ("session_id","user_id","content_version_id","assessment_id","assessment_kind");--> statement-breakpoint
ALTER TABLE "quiz_attempt_answers" ADD CONSTRAINT "quiz_attempt_answers_kind_check" CHECK ("quiz_attempt_answers"."assessment_kind" in ('lesson_quiz', 'book_final'));--> statement-breakpoint
ALTER TABLE "quiz_attempt_answers" ADD CONSTRAINT "quiz_attempt_answers_assessment_id_check" CHECK (length("quiz_attempt_answers"."assessment_id") between 1 and 160);