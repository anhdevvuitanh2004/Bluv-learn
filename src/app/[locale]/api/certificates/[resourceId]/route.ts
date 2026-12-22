import { z } from 'zod';
import { CertificateIssueError, issueCertificate } from '@/modules/certificates';
import { consumeApplicationRateLimit, getIdentityProfile, getValidatedRequestSession } from '@/modules/identity';
import { apiJson, readJsonBody, rateLimitJson, sameOriginJsonWrite } from '../../../../api/route-utils';

const issueBodySchema = z
  .object({
    issueLocale: z.enum(['en', 'vi']).optional(),
    displayName: z.string().trim().min(1).max(120),
    publicNameConsent: z.boolean(),
  })
  .strict();

export async function POST(request: Request, context: { params: Promise<{ resourceId: string }> }): Promise<Response> {
  if (!sameOriginJsonWrite(request)) return apiJson({ error: 'same_origin_json_required' }, 403);
  const session = await getValidatedRequestSession(request.headers);
  if (!session) return apiJson({ error: 'unauthenticated' }, 401);
  const limit = await consumeApplicationRateLimit('POST /api/certificates/[bookId]', session.userId);
  if (!limit.allowed) return rateLimitJson(limit.retryAfterSeconds);

  const body = issueBodySchema.safeParse(await readJsonBody(request));
  if (!body.success) return apiJson({ error: 'invalid_certificate_request' }, 400);
  const profile = await getIdentityProfile(session);
  if (!profile) return apiJson({ error: 'account_unavailable' }, 404);
  const { resourceId: bookId } = await context.params;

  try {
    const result = await issueCertificate({
      userId: session.userId,
      bookId,
      issueLocale: body.data.issueLocale ?? profile.preferredLocale,
      displayName: body.data.displayName,
      publicNameConsent: body.data.publicNameConsent,
    });
    if (!result.eligible) return apiJson(result);

    return apiJson({
      eligible: true,
      alreadyIssued: result.alreadyIssued,
      certificate: {
        certificateId: result.certificate.certificateId,
        bookId: result.certificate.bookId,
        issueLocale: result.certificate.issueLocale,
        displayNameSnapshot: result.certificate.displayNameSnapshot,
        publicNameConsent: result.certificate.publicNameConsentAt !== null,
        issuedAt: result.certificate.issuedAt.toISOString(),
        status: result.certificate.status,
      },
      verificationCode: result.verificationCode,
    });
  } catch (error) {
    if (error instanceof CertificateIssueError) {
      const status =
        error.code === 'session_required'
          ? 401
          : error.code === 'input_invalid'
            ? 400
            : error.code === 'book_unavailable'
              ? 404
              : 409;
      return apiJson({ error: error.code }, status);
    }
    return apiJson({ error: 'certificate_unavailable' }, 409);
  }
}
