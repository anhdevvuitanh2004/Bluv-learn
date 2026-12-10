import { afterEach, describe, expect, it, vi } from 'vitest';
import { contentSecurityPolicy } from '../../../src/shared';

describe('content security policy', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('emits the exact production nonce policy without development exceptions', () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect(contentSecurityPolicy('nonce-sentinel')).toBe(
      "default-src 'self'; script-src 'self' 'nonce-nonce-sentinel' 'strict-dynamic'; style-src 'self' 'nonce-nonce-sentinel'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests",
    );
  });

  it('adds only the approved development script and style exceptions', () => {
    vi.stubEnv('NODE_ENV', 'development');
    expect(contentSecurityPolicy('nonce-sentinel')).toBe(
      "default-src 'self'; script-src 'self' 'nonce-nonce-sentinel' 'strict-dynamic' 'unsafe-eval'; style-src 'self' 'nonce-nonce-sentinel' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
    );
  });
});
