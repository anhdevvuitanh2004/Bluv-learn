CREATE TABLE "identity_application_rate_limit_buckets" (
	"route_key" text NOT NULL,
	"subject_hash" text NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"count" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "identity_application_rate_limit_buckets_pkey" PRIMARY KEY("route_key","subject_hash","window_start"),
	CONSTRAINT "identity_application_rate_limit_buckets_route_key_check" CHECK ("identity_application_rate_limit_buckets"."route_key" in (
        'GET /api/progress',
        'PUT /api/progress/[lessonId]',
        'POST /api/progress/import',
        'GET /api/account/export',
        'PATCH /api/account/profile',
        'POST /api/account/deletion',
        'POST /api/account/deletion/cancel'
      )),
	CONSTRAINT "identity_application_rate_limit_buckets_count_check" CHECK ("identity_application_rate_limit_buckets"."count" > 0),
	CONSTRAINT "identity_application_rate_limit_buckets_expiry_check" CHECK ("identity_application_rate_limit_buckets"."expires_at" > "identity_application_rate_limit_buckets"."window_start")
);
--> statement-breakpoint
CREATE INDEX "identity_application_rate_limit_buckets_expires_at_idx" ON "identity_application_rate_limit_buckets" USING btree ("expires_at");