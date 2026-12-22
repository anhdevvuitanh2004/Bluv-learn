ALTER TABLE "identity_application_rate_limit_buckets" DROP CONSTRAINT "identity_application_rate_limit_buckets_route_key_check";--> statement-breakpoint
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
        'GET /api/assessments/[assessmentId]/history',
        'GET /api/certificates',
        'GET /api/certificates/[certificateId]/download',
        'POST /api/certificates/[bookId]',
        'POST /api/certificates/[certificateId]/share',
        'POST /api/certificates/[certificateId]/consent/withdraw',
        'POST /api/certificates/[certificateId]/revoke',
        'GET /api/certificates/verify/[code]'
      ));