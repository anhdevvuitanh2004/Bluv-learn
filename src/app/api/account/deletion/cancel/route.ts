import { z } from 'zod';
import {
  cancellationProofDigest,
  cancelAccountDeletion,
  consumeDeletionCancellationRateLimit,
} from '@/modules/identity';
import { apiJson, readJsonBody, rateLimitJson, sameOriginJsonWrite } from '../../../route-utils';

const cancellationSchema = z.object({ proof: z.string().min(1).max(128) }).strict();

export async function POST(request: Request): Promise<Response> {
  if (!sameOriginJsonWrite(request)) return apiJson({ error: 'same_origin_json_required' }, 403);
  const body = await readJsonBody(request);
  const parsed = cancellationSchema.safeParse(body);
  if (!parsed.success) return apiJson({ error: 'invalid_cancellation_proof' }, 400);

  let proofDigest: string;
  try {
    proofDigest = cancellationProofDigest(parsed.data.proof);
  } catch {
    return apiJson({ error: 'invalid_cancellation_proof' }, 400);
  }
  const limit = await consumeDeletionCancellationRateLimit(request, proofDigest);
  if (!limit.allowed) return rateLimitJson(limit.retryAfterSeconds);

  try {
    const result = await cancelAccountDeletion({
      proof: parsed.data.proof,
      origin: request.headers.get('origin') ?? '',
    });
    return apiJson(result);
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    if (error.message === 'account_deletion_same_origin_required') {
      return apiJson({ error: 'same_origin_json_required' }, 403);
    }
    if (error.message === 'account_deletion_cancellation_unavailable') {
      return apiJson({ error: 'cancellation_unavailable' }, 409);
    }
    throw error;
  }
}
