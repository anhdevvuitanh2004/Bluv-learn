import { listOwnerCertificates } from '@/modules/certificates';
import { consumeApplicationRateLimit, getValidatedRequestSession } from '@/modules/identity';
import { apiJson, rateLimitJson } from '../../../api/route-utils';

export async function GET(request: Request): Promise<Response> {
  const session = await getValidatedRequestSession(request.headers);
  if (!session) return apiJson({ error: 'unauthenticated' }, 401);
  const limit = await consumeApplicationRateLimit('GET /api/certificates', session.userId);
  if (!limit.allowed) return rateLimitJson(limit.retryAfterSeconds);

  return apiJson(await listOwnerCertificates(session.userId));
}
