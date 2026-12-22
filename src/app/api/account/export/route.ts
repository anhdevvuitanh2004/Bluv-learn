import { exportAccountProgress } from '@/modules/learning';
import { consumeApplicationRateLimit, getIdentityProfile, getValidatedRequestSession } from '@/modules/identity';
import { apiJson, rateLimitJson } from '../../route-utils';

export async function GET(request: Request): Promise<Response> {
  const session = await getValidatedRequestSession(request.headers);
  if (!session) return apiJson({ error: 'unauthenticated' }, 401);
  const limit = await consumeApplicationRateLimit('GET /api/account/export', session.userId);
  if (!limit.allowed) return rateLimitJson(limit.retryAfterSeconds);

  const profile = await getIdentityProfile(session);
  if (!profile) return apiJson({ error: 'profile_unavailable' }, 404);
  const data = await exportAccountProgress({ userId: session.userId, profile });
  return apiJson(data, 200, { 'content-disposition': 'attachment; filename="bluv-account-export.json"' });
}
