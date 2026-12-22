import { z } from 'zod';
import { getValidatedRequestSession, consumeApplicationRateLimit } from '@/modules/identity';
import { startAssessmentSession, AssessmentServiceError } from '@/modules/quiz';
import { isLocale } from '@/i18n';
import { apiJson, rateLimitJson, readJsonBody, sameOriginJsonWrite } from '@/app/api/route-utils';

type RouteContext = { params: Promise<{ locale: string; assessmentId: string }> };

export async function POST(request: Request, context: RouteContext): Promise<Response> {
  if (!sameOriginJsonWrite(request)) return apiJson({ error: 'same_origin_json_required' }, 403);
  const { locale, assessmentId } = await context.params;
  if (!isLocale(locale)) return apiJson({ error: 'not_found' }, 404);

  const session = await getValidatedRequestSession(request.headers);
  if (!session) return apiJson({ error: 'unauthenticated' }, 401);
  const limit = await consumeApplicationRateLimit('POST /api/assessments/[assessmentId]/sessions', session.userId);
  if (!limit.allowed) return rateLimitJson(limit.retryAfterSeconds);

  const body = await readJsonBody(request);
  if (body === null || !z.object({}).strict().safeParse(body).success)
    return apiJson({ error: 'invalid_request' }, 400);
  const parsedId = z.string().min(1).max(160).safeParse(assessmentId);
  if (!parsedId.success) return apiJson({ error: 'assessment_unavailable' }, 404);

  try {
    return apiJson(await startAssessmentSession({ userId: session.userId, assessmentId, locale }));
  } catch (error) {
    if (error instanceof AssessmentServiceError) return assessmentErrorResponse(error);
    throw error;
  }
}

function assessmentErrorResponse(error: AssessmentServiceError): Response {
  const status =
    error.code === 'session_required'
      ? 401
      : error.code === 'assessment_unavailable' || error.code === 'session_unavailable'
        ? 404
        : error.code === 'submission_conflict'
          ? 409
          : 400;
  return apiJson({ error: error.code }, status);
}
