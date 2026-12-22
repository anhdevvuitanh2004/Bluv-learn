import { z } from 'zod';
import { getValidatedRequestSession, consumeApplicationRateLimit } from '@/modules/identity';
import { AssessmentServiceError, submitAssessmentSession } from '@/modules/quiz';
import { isLocale } from '@/i18n';
import { apiJson, rateLimitJson, readJsonBody, sameOriginJsonWrite } from '../../../../../api/route-utils';

type RouteContext = { params: Promise<{ locale: string; sessionId: string }> };
const submitSchema = z
  .object({
    answers: z
      .array(z.object({ questionId: z.string().min(1).max(160), optionId: z.string().min(1).max(160) }).strict())
      .min(1)
      .max(100),
  })
  .strict();

export async function POST(request: Request, context: RouteContext): Promise<Response> {
  if (!sameOriginJsonWrite(request)) return apiJson({ error: 'same_origin_json_required' }, 403);
  const { locale, sessionId } = await context.params;
  if (!isLocale(locale)) return apiJson({ error: 'not_found' }, 404);

  const session = await getValidatedRequestSession(request.headers);
  if (!session) return apiJson({ error: 'unauthenticated' }, 401);
  const limit = await consumeApplicationRateLimit('POST /api/assessment-sessions/[sessionId]/submit', session.userId);
  if (!limit.allowed) return rateLimitJson(limit.retryAfterSeconds);

  const parsedSessionId = z.uuid().safeParse(sessionId);
  const idempotencyKey = z.uuid().safeParse(request.headers.get('idempotency-key'));
  if (!parsedSessionId.success || !idempotencyKey.success) {
    return apiJson({ error: 'invalid_submission_identity' }, 400);
  }
  const body = await readJsonBody(request);
  const parsedBody = submitSchema.safeParse(body);
  if (!parsedBody.success) return apiJson({ error: 'invalid_submission' }, 400);

  try {
    const result = await submitAssessmentSession({
      userId: session.userId,
      sessionId: parsedSessionId.data,
      locale,
      idempotencyKey: idempotencyKey.data,
      answers: parsedBody.data.answers,
    });
    if (result.outcome === 'rate_limited') {
      return apiJson({ error: 'assessment_attempt_limit', remainingAttempts: result.remainingAttempts }, 429, {
        'retry-after': String(result.retryAfterSeconds),
      });
    }
    return apiJson(result);
  } catch (error) {
    if (error instanceof AssessmentServiceError) return assessmentErrorResponse(error);
    throw error;
  }
}

function assessmentErrorResponse(error: AssessmentServiceError): Response {
  const status =
    error.code === 'session_required'
      ? 401
      : error.code === 'submission_conflict'
        ? 409
        : error.code === 'session_unavailable' || error.code === 'assessment_unavailable'
          ? 404
          : 400;
  return apiJson({ error: error.code }, status);
}
