import { verifyPublicCertificate } from '@/modules/certificates';
import { consumeTrustedAddressRateLimit } from '@/modules/identity';
import { apiJson, rateLimitJson } from '../../../../../api/route-utils';

export async function GET(request: Request, context: { params: Promise<{ code: string }> }): Promise<Response> {
  let limit: Awaited<ReturnType<typeof consumeTrustedAddressRateLimit>>;
  try {
    limit = await consumeTrustedAddressRateLimit('GET /api/certificates/verify/[code]', request.headers);
  } catch {
    return apiJson({ error: 'verification_unavailable' }, 503);
  }
  if (!limit.allowed) return rateLimitJson(limit.retryAfterSeconds);

  const { code } = await context.params;
  const certificate = await verifyPublicCertificate(code);
  return certificate ? apiJson(certificate) : apiJson({ error: 'certificate_not_found' }, 404);
}
