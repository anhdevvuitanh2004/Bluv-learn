import { ProgressTransferError, importGuestProgress } from '@/modules/learning';
import { consumeApplicationRateLimit, getValidatedRequestSession } from '@/modules/identity';
import { apiJson, readJsonBody, rateLimitJson, sameOriginJsonWrite } from '../../route-utils';

const MAX_GUEST_PROGRESS_BYTES = 16 * 1024;

export async function POST(request: Request): Promise<Response> {
  if (!sameOriginJsonWrite(request)) return apiJson({ error: 'same_origin_json_required' }, 403);
  const session = await getValidatedRequestSession(request.headers);
  if (!session) return apiJson({ error: 'unauthenticated' }, 401);
  const limit = await consumeApplicationRateLimit('POST /api/progress/import', session.userId);
  if (!limit.allowed) return rateLimitJson(limit.retryAfterSeconds);

  const idempotencyKey = request.headers.get('idempotency-key') ?? '';
  const payload = await readJsonBody(request, MAX_GUEST_PROGRESS_BYTES);
  if (payload === null) return apiJson({ error: 'invalid_guest_progress' }, 400);

  try {
    return apiJson(await importGuestProgress({ userId: session.userId, idempotencyKey, payload }));
  } catch (error) {
    if (error instanceof ProgressTransferError) {
      const status = error.code === 'session_required' ? 401 : error.code === 'idempotency_conflict' ? 409 : 400;
      return apiJson({ error: error.code }, status);
    }
    throw error;
  }
}
