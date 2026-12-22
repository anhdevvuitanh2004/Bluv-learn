import { describe, expect, it } from 'vitest';
import {
  resolveAuthSecurityPolicy,
  trustedClientAddressHeaders,
} from '../../../src/modules/identity/infrastructure/auth-security-policy';

describe('Better Auth local security policy', () => {
  it('keeps local HTTP usable with an overwritten loopback address and ignores forwarded input', () => {
    const policy = resolveAuthSecurityPolicy('http://localhost:3000', 'development');

    expect(policy).toEqual({
      secureCookies: false,
      ipAddressHeaders: ['x-real-ip'],
      loopbackAddress: '127.0.0.1',
    });

    const request = new Request('http://localhost:3000/api/auth/get-session', {
      headers: {
        'x-real-ip': '203.0.113.9',
        'x-forwarded-for': '198.51.100.10',
        forwarded: 'for=192.0.2.11',
      },
    });
    const trustedHeaders = trustedClientAddressHeaders(request.headers, policy);

    expect(trustedHeaders.get('x-real-ip')).toBe('127.0.0.1');
    expect(trustedHeaders.has('x-forwarded-for')).toBe(false);
    expect(trustedHeaders.has('forwarded')).toBe(false);
  });

  it('fails closed for production until a trusted server address source is configured', () => {
    expect(() => resolveAuthSecurityPolicy('https://accounts.example.test', 'production')).toThrow(
      'trusted_client_address_source_required',
    );
  });

  it('keeps the loopback address fallback restricted to development and test', () => {
    expect(resolveAuthSecurityPolicy('http://127.0.0.1:3200', 'test').loopbackAddress).toBe('127.0.0.1');
    expect(resolveAuthSecurityPolicy('http://[::1]:3200', 'development')).toEqual({
      secureCookies: false,
      ipAddressHeaders: ['x-real-ip'],
      loopbackAddress: '127.0.0.1',
    });
    expect(() => resolveAuthSecurityPolicy('http://accounts.example.test', 'development')).toThrow(
      'http_auth_url_must_use_localhost',
    );
    expect(() => resolveAuthSecurityPolicy('https://accounts.example.test', 'development')).toThrow(
      'trusted_client_address_source_required',
    );
  });
});
