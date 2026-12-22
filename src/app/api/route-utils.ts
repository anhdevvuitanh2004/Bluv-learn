import { getAuthEnv } from '../../shared';

export function sameOriginJsonWrite(request: Request): boolean {
  const origin = request.headers.get('origin');
  const contentType = request.headers.get('content-type') ?? '';
  const configuredOrigin = new URL(getAuthEnv().BETTER_AUTH_URL).origin;
  const isJson = /^application\/json(?:\s*;|$)/i.test(contentType);
  return origin === configuredOrigin && isJson;
}

export async function readJsonBody(request: Request, maximumBytes = 4_096): Promise<unknown | null> {
  const body = request.body;
  if (!body) return null;

  const contentLength = request.headers.get('content-length');
  if (contentLength !== null) {
    const declaredBytes = Number(contentLength);
    if (!/^\d+$/.test(contentLength) || !Number.isSafeInteger(declaredBytes) || declaredBytes > maximumBytes) {
      await body.cancel().catch(() => undefined);
      return null;
    }
  }

  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  let text: string;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      totalBytes += value.byteLength;
      if (totalBytes > maximumBytes) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      chunks.push(value);
    }

    const bytes = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    text = new TextDecoder().decode(bytes);
  } catch {
    await reader.cancel().catch(() => undefined);
    return null;
  } finally {
    reader.releaseLock();
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

export function apiJson(body: unknown, status = 200, headers?: HeadersInit): Response {
  const responseHeaders = new Headers(headers);
  responseHeaders.set('cache-control', 'no-store');
  return Response.json(body, { status, headers: responseHeaders });
}

export function rateLimitJson(retryAfterSeconds: number): Response {
  return apiJson({ error: 'rate_limited' }, 429, { 'retry-after': String(retryAfterSeconds) });
}
