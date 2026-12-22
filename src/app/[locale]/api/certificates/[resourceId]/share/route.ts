import { z } from 'zod';
import { CertificateIssueError, refreshCertificateShareLink } from '@/modules/certificates';
import { consumeApplicationRateLimit, getValidatedRequestSession } from '@/modules/identity';
import { apiJson, rateLimitJson, readJsonBody, sameOriginJsonWrite } from '../../../../../api/route-utils';

const emptyBodySchema = z.object({}).strict();

export async function POST(request: Request, context: { params: Promise<{ resourceId: string }> }): Promise<Response> {
  if (!sameOriginJsonWrite(request)) return apiJson({ error: 'same_origin_json_required' }, 403);
  const session = await getValidatedRequestSession(request.headers);
  if (!session) return apiJson({ error: 'unauthenticated' }, 401);
  const limit = await consumeApplicationRateLimit('POST /api/certificates/[certificateId]/share', session.userId);
  if (!limit.allowed) return rateLimitJson(limit.retryAfterSeconds);

  const body = await readJsonBody(request);
  if (!emptyBodySchema.safeParse(body).success) return apiJson({ error: 'invalid_share_request' }, 400);
  const { resourceId: certificateId } = await context.params;
  try {
    return apiJson(await refreshCertificateShareLink({ userId: session.userId, certificateId }));
  } catch (error) {
    if (error instanceof CertificateIssueError) {
      const status = error.code === 'session_required' ? 401 : error.code === 'input_invalid' ? 400 : 404;
      return apiJson({ error: error.code }, status);
    }
    const errorCode = typeof error === 'object' && error !== null ? Reflect.get(error, 'code') : null;
    if (errorCode === 'certificate_revoked') return apiJson({ error: 'certificate_revoked' }, 409);
    if (errorCode === 'certificate_not_found') return apiJson({ error: 'certificate_not_found' }, 404);
    return apiJson({ error: 'certificate_unavailable' }, 409);
  }
}
