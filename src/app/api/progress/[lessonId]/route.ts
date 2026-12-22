import { z } from 'zod';
import { completeServerLesson, ServerProgressError } from '@/modules/learning';
import { consumeApplicationRateLimit, getValidatedRequestSession } from '@/modules/identity';
import { apiJson, readJsonBody, rateLimitJson, sameOriginJsonWrite } from '../../route-utils';

const progressInputSchema = z
  .object({
    bookId: z.string().min(1).max(128),
    lessonId: z.string().regex(/^\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/),
  })
  .strict();

export async function PUT(request: Request, context: { params: Promise<{ lessonId: string }> }): Promise<Response> {
  if (!sameOriginJsonWrite(request)) return apiJson({ error: 'same_origin_json_required' }, 403);
  const session = await getValidatedRequestSession(request.headers);
  if (!session) return apiJson({ error: 'unauthenticated' }, 401);
  const limit = await consumeApplicationRateLimit('PUT /api/progress/[lessonId]', session.userId);
  if (!limit.allowed) return rateLimitJson(limit.retryAfterSeconds);

  const body = await readJsonBody(request);
  const input = progressInputSchema.safeParse(body);
  if (!input.success || input.data.lessonId !== (await context.params).lessonId) {
    return apiJson({ error: 'invalid_progress' }, 400);
  }

  try {
    return apiJson(await completeServerLesson({ userId: session.userId, ...input.data }));
  } catch (error) {
    if (error instanceof ServerProgressError) {
      const status = error.code === 'session_required' ? 401 : error.code === 'lesson_id_ambiguous' ? 409 : 404;
      return apiJson({ error: error.code }, status);
    }
    throw error;
  }
}
