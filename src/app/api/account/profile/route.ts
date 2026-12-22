import { z } from 'zod';
import {
  consumeApplicationRateLimit,
  getValidatedRequestSession,
  updateIdentityPreferredLocale,
} from '@/modules/identity';
import { apiJson, readJsonBody, rateLimitJson, sameOriginJsonWrite } from '../../route-utils';

export async function PATCH(request: Request): Promise<Response> {
  if (!sameOriginJsonWrite(request)) return apiJson({ error: 'same_origin_json_required' }, 403);
  const session = await getValidatedRequestSession(request.headers);
  if (!session) return apiJson({ error: 'unauthenticated' }, 401);
  const limit = await consumeApplicationRateLimit('PATCH /api/account/profile', session.userId);
  if (!limit.allowed) return rateLimitJson(limit.retryAfterSeconds);

  const body = await readJsonBody(request);
  if (body === null) return apiJson({ error: 'invalid_profile' }, 400);
  const validBody = z
    .object({ preferredLocale: z.enum(['en', 'vi']) })
    .strict()
    .safeParse(body);
  if (!validBody.success) return apiJson({ error: 'invalid_profile' }, 400);

  const profile = await updateIdentityPreferredLocale(session, validBody.data);
  return profile ? apiJson(profile) : apiJson({ error: 'profile_unavailable' }, 404);
}
