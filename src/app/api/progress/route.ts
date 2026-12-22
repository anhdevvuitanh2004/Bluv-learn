import { z } from 'zod';
import { getServerLessonProgress, ServerProgressError } from '@/modules/learning';
import { consumeApplicationRateLimit, getValidatedRequestSession } from '@/modules/identity';
import { apiJson, rateLimitJson } from '../route-utils';

const progressQuerySchema = z
  .object({
    bookId: z.string().min(1).max(128),
    lessonId: z.string().regex(/^\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/),
  })
  .strict();

export async function GET(request: Request): Promise<Response> {
  const session = await getValidatedRequestSession(request.headers);
  if (!session) return apiJson({ error: 'unauthenticated' }, 401);
  const limit = await consumeApplicationRateLimit('GET /api/progress', session.userId);
  if (!limit.allowed) return rateLimitJson(limit.retryAfterSeconds);

  const parameters = [...new URL(request.url).searchParams.entries()];
  if (parameters.length !== 2) return apiJson({ error: 'invalid_progress_query' }, 400);
  const query = progressQuerySchema.safeParse(Object.fromEntries(parameters));
  if (!query.success) return apiJson({ error: 'invalid_progress_query' }, 400);

  try {
    return apiJson(await getServerLessonProgress({ userId: session.userId, ...query.data }));
  } catch (error) {
    if (error instanceof ServerProgressError) {
      const status = error.code === 'session_required' ? 401 : error.code === 'lesson_id_ambiguous' ? 409 : 404;
      return apiJson({ error: error.code }, status);
    }
    throw error;
  }
}
