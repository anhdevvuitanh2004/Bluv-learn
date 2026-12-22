import { z } from 'zod';
import { consumeApplicationRateLimit, getValidatedRequestSession, requestAccountDeletion } from '@/modules/identity';
import { apiJson, readJsonBody, rateLimitJson, sameOriginJsonWrite } from '../../route-utils';

const confirmationSchema = z.object({ confirmation: z.literal(true) }).strict();

export async function POST(request: Request): Promise<Response> {
  if (!sameOriginJsonWrite(request)) return apiJson({ error: 'same_origin_json_required' }, 403);
  const session = await getValidatedRequestSession(request.headers);
  if (!session) return apiJson({ error: 'unauthenticated' }, 401);
  const limit = await consumeApplicationRateLimit('POST /api/account/deletion', session.userId);
  if (!limit.allowed) return rateLimitJson(limit.retryAfterSeconds);

  const body = await readJsonBody(request);
  const parsed = confirmationSchema.safeParse(body);
  if (!parsed.success) return apiJson({ error: 'deletion_confirmation_required' }, 400);

  try {
    const result = await requestAccountDeletion(session.userId);
    return apiJson(result);
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    if (error.message === 'email_sender_not_configured') return apiJson({ error: 'email_unavailable' }, 503);
    if (error.message === 'account_deletion_requires_verified_email') {
      return apiJson({ error: 'verified_email_required' }, 403);
    }
    throw error;
  }
}
