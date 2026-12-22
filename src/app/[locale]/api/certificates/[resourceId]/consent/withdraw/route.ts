import { z } from 'zod';
import { CertificateConsentWithdrawalError, withdrawCertificatePublicNameConsent } from '@/modules/certificates';
import { consumeApplicationRateLimit, getValidatedRequestSession } from '@/modules/identity';
import { apiJson, rateLimitJson, readJsonBody, sameOriginJsonWrite } from '../../../../../../api/route-utils';

const emptyBodySchema = z.object({}).strict();

export async function POST(request: Request, context: { params: Promise<{ resourceId: string }> }): Promise<Response> {
  if (!sameOriginJsonWrite(request)) return apiJson({ error: 'same_origin_json_required' }, 403);
  const session = await getValidatedRequestSession(request.headers);
  if (!session) return apiJson({ error: 'unauthenticated' }, 401);
  const limit = await consumeApplicationRateLimit(
    'POST /api/certificates/[certificateId]/consent/withdraw',
    session.userId,
  );
  if (!limit.allowed) return rateLimitJson(limit.retryAfterSeconds);

  if (!emptyBodySchema.safeParse(await readJsonBody(request)).success) {
    return apiJson({ error: 'invalid_consent_withdrawal_request' }, 400);
  }

  const { resourceId: certificateId } = await context.params;
  try {
    return apiJson(await withdrawCertificatePublicNameConsent({ userId: session.userId, certificateId }));
  } catch (error) {
    if (error instanceof CertificateConsentWithdrawalError) {
      const status =
        error.code === 'session_required'
          ? 401
          : error.code === 'input_invalid'
            ? 400
            : error.code === 'certificate_not_found'
              ? 404
              : 503;
      return apiJson({ error: error.code }, status);
    }
    return apiJson({ error: 'certificate_consent_unavailable' }, 503);
  }
}
