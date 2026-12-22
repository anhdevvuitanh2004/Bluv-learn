import { z } from 'zod';
import { consumeApplicationRateLimit, getValidatedRequestSession } from '@/modules/identity';
import { AssessmentServiceError, getAssessmentAttemptHistory } from '@/modules/quiz';
import { isLocale } from '@/i18n';
import { apiJson, rateLimitJson } from '@/app/api/route-utils';

type RouteContext = { params: Promise<{ locale: string; assessmentId: string }> };

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  const { locale, assessmentId } = await context.params;
  if (!isLocale(locale)) return apiJson({ error: 'not_found' }, 404);
  const parsedId = z.string().min(1).max(160).safeParse(assessmentId);
  if (!parsedId.success) return apiJson({ error: 'assessment_unavailable' }, 404);

  const session = await getValidatedRequestSession(request.headers);
  if (!session) return apiJson({ error: 'unauthenticated' }, 401);
  const limit = await consumeApplicationRateLimit('GET /api/assessments/[assessmentId]/history', session.userId);
  if (!limit.allowed) return rateLimitJson(limit.retryAfterSeconds);

  try {
    return apiJson(await getAssessmentAttemptHistory({ userId: session.userId, assessmentId, locale }));
  } catch (error) {
    if (error instanceof AssessmentServiceError) {
      const status = error.code === 'session_required' ? 401 : 404;
      return apiJson({ error: error.code }, status);
    }
    throw error;
  }
}
