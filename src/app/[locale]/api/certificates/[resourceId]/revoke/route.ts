import { z } from 'zod';
import { CertificateRevocationError, revokeCertificate } from '@/modules/certificates';
import { consumeApplicationRateLimit, getValidatedRequestSession } from '@/modules/identity';
import { apiJson, rateLimitJson, readJsonBody, sameOriginJsonWrite } from '../../../../../api/route-utils';

const revokeBodySchema = z.object({ reason: z.string().min(1).max(500) }).strict();

export async function POST(request: Request, context: { params: Promise<{ resourceId: string }> }): Promise<Response> {
  if (!sameOriginJsonWrite(request)) return apiJson({ error: 'same_origin_json_required' }, 403);
  const session = await getValidatedRequestSession(request.headers);
  if (!session) return apiJson({ error: 'unauthenticated' }, 401);
  const limit = await consumeApplicationRateLimit('POST /api/certificates/[certificateId]/revoke', session.userId);
  if (!limit.allowed) return rateLimitJson(limit.retryAfterSeconds);

  const body = revokeBodySchema.safeParse(await readJsonBody(request));
  if (!body.success) return apiJson({ error: 'invalid_certificate_revocation_request' }, 400);
  const { resourceId: certificateId } = await context.params;
  try {
    return apiJson(await revokeCertificate({ actorUserId: session.userId, certificateId, reason: body.data.reason }));
  } catch (error) {
    if (error instanceof CertificateRevocationError) {
      const status =
        error.code === 'session_required'
          ? 401
          : error.code === 'input_invalid'
            ? 400
            : error.code === 'not_authorized'
              ? 403
              : error.code === 'certificate_not_found'
                ? 404
                : 503;
      return apiJson({ error: error.code }, status);
    }
    return apiJson({ error: 'certificate_unavailable' }, 503);
  }
}
