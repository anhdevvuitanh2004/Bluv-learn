ALTER TABLE "quiz_attempts" DROP CONSTRAINT "quiz_attempts_session_id_quiz_attempt_sessions_session_id_fk";
--> statement-breakpoint
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_session_id_quiz_attempt_sessions_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."quiz_attempt_sessions"("session_id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "quiz_attempt_sessions" ADD CONSTRAINT "quiz_attempt_sessions_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "quiz_attempt_sessions" ADD CONSTRAINT "quiz_attempt_sessions_content_version_id_content_versions_id_fk" FOREIGN KEY ("content_version_id") REFERENCES "public"."content_versions"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_content_version_id_content_versions_id_fk" FOREIGN KEY ("content_version_id") REFERENCES "public"."content_versions"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_session_identity_fk" FOREIGN KEY ("session_id", "user_id", "content_version_id", "assessment_id", "assessment_kind") REFERENCES "public"."quiz_attempt_sessions"("session_id", "user_id", "content_version_id", "assessment_id", "assessment_kind") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "quiz_attempt_answers" ADD CONSTRAINT "quiz_attempt_answers_versioned_question_fk" FOREIGN KEY ("content_version_id", "assessment_id", "assessment_kind", "question_id") REFERENCES "public"."quiz_question_versions"("content_version_id", "assessment_id", "assessment_kind", "question_id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "lesson_mastery" ADD CONSTRAINT "lesson_mastery_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "lesson_mastery" ADD CONSTRAINT "lesson_mastery_content_version_lesson_fk" FOREIGN KEY ("content_version_id", "lesson_id") REFERENCES "public"."lesson_versions"("content_version_id", "lesson_id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "lesson_mastery" ADD CONSTRAINT "lesson_mastery_qualifying_attempt_fk" FOREIGN KEY ("qualifying_attempt_id", "user_id", "content_version_id") REFERENCES "public"."quiz_attempts"("attempt_id", "user_id", "content_version_id") ON DELETE cascade ON UPDATE no action;
