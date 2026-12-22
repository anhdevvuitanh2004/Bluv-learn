import { afterEach, describe, expect, it, vi } from 'vitest';
import { readJsonBody, sameOriginJsonWrite } from '../../../src/app/api/route-utils';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('readJsonBody', () => {
  it('accepts valid JSON whose raw UTF-8 bytes exactly meet the limit', async () => {
    const json = '{"note":"é"}';
    const bytes = new TextEncoder().encode(json);
    const request = new Request('http://localhost/api/write', { method: 'POST', body: bytes });

    expect(bytes.byteLength).toBeGreaterThan(json.length);
    expect(request.headers.has('content-length')).toBe(false);
    await expect(readJsonBody(request, bytes.byteLength)).resolves.toEqual({ note: 'é' });
  });

  it('rejects streamed overflow without Content-Length and cancels before reading more chunks', async () => {
    const encoder = new TextEncoder();
    let pulls = 0;
    let canceled = false;
    const body = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          pulls += 1;
          if (pulls === 1) {
            controller.enqueue(encoder.encode('1234'));
          } else if (pulls === 2) {
            controller.enqueue(encoder.encode('56'));
          } else {
            controller.enqueue(encoder.encode('unread'));
            controller.close();
          }
        },
        cancel() {
          canceled = true;
        },
      },
      { highWaterMark: 0 },
    );
    const request = new Request('http://localhost/api/write', {
      method: 'POST',
      body,
      duplex: 'half',
    } as RequestInit & { duplex: 'half' });

    expect(request.headers.has('content-length')).toBe(false);
    await expect(readJsonBody(request, 5)).resolves.toBeNull();
    expect(canceled).toBe(true);
    expect(pulls).toBe(2);
  });

  it.each([
    ['oversized', '6'],
    ['malformed', '5x'],
    ['unsafe integer', '9007199254740992'],
  ])('rejects %s Content-Length and cancels before reading', async (_caseName, contentLength) => {
    let pulls = 0;
    let canceled = false;
    const body = new ReadableStream<Uint8Array>(
      {
        pull() {
          pulls += 1;
        },
        cancel() {
          canceled = true;
        },
      },
      { highWaterMark: 0 },
    );
    const request = new Request('http://localhost/api/write', {
      method: 'POST',
      headers: { 'content-length': contentLength },
      body,
      duplex: 'half',
    } as RequestInit & { duplex: 'half' });

    await expect(readJsonBody(request, 5)).resolves.toBeNull();
    expect(canceled).toBe(true);
    expect(pulls).toBe(0);
  });
});

describe('sameOriginJsonWrite', () => {
  it('matches the exact configured site origin instead of Next’s internal request URL origin', () => {
    vi.stubEnv('BETTER_AUTH_URL', 'http://127.0.0.1:3210');
    vi.stubEnv('BETTER_AUTH_SECRET', 'test'.repeat(8));

    const request = new Request('http://localhost:3210/api/progress/01-guest-progress', {
      method: 'PUT',
      headers: {
        origin: 'http://127.0.0.1:3210',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ lessonId: '01-guest-progress' }),
    });

    expect(sameOriginJsonWrite(request)).toBe(true);
  });

  it.each([
    ['a different origin', { origin: 'https://attacker.example', 'content-type': 'application/json' }],
    ['a missing origin', { 'content-type': 'application/json' }],
    ['a non-JSON content type', { origin: 'http://127.0.0.1:3210', 'content-type': 'text/plain' }],
  ])('rejects %s', (_caseName, headers) => {
    vi.stubEnv('BETTER_AUTH_URL', 'http://127.0.0.1:3210');
    vi.stubEnv('BETTER_AUTH_SECRET', 'test'.repeat(8));

    const request = new Request('http://localhost:3210/api/progress/01-guest-progress', {
      method: 'PUT',
      headers,
      body: JSON.stringify({ lessonId: '01-guest-progress' }),
    });

    expect(sameOriginJsonWrite(request)).toBe(false);
  });
});
