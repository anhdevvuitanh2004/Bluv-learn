import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { parseAuthEnv } from '../../../src/modules/identity/infrastructure/auth-env';
import {
  getGitHubOAuthAvailability,
  isGitHubOAuthAvailable,
} from '../../../src/modules/identity/infrastructure/auth-env';

describe('authentication environment', () => {
  it('requires an explicit HTTP(S) base URL', () => {
    const secret = randomBytes(32).toString('base64url');

    expect(() => parseAuthEnv({ BETTER_AUTH_SECRET: secret })).toThrow();
    expect(() => parseAuthEnv({ BETTER_AUTH_URL: 'not a url', BETTER_AUTH_SECRET: secret })).toThrow();
    expect(() => parseAuthEnv({ BETTER_AUTH_URL: 'ftp://example.test', BETTER_AUTH_SECRET: secret })).toThrow();

    expect(
      parseAuthEnv({ BETTER_AUTH_URL: 'https://accounts.example.test', BETTER_AUTH_SECRET: secret }).BETTER_AUTH_URL,
    ).toBe('https://accounts.example.test');
  });

  it('requires a non-default secret with at least 32 characters', () => {
    expect(() =>
      parseAuthEnv({
        BETTER_AUTH_URL: 'http://localhost:3000',
        BETTER_AUTH_SECRET: 'too-short',
      }),
    ).toThrow();
    expect(() =>
      parseAuthEnv({
        BETTER_AUTH_URL: 'http://localhost:3000',
        BETTER_AUTH_SECRET: 'better-auth-secret-12345678901234567890',
      }),
    ).toThrow();

    expect(
      parseAuthEnv({
        BETTER_AUTH_URL: 'http://localhost:3000',
        BETTER_AUTH_SECRET: randomBytes(32).toString('base64url'),
      }).BETTER_AUTH_URL,
    ).toBe('http://localhost:3000');
  });

  it('accepts GitHub credentials only when both are absent or both are present', () => {
    const base = {
      BETTER_AUTH_URL: 'http://localhost:3000',
      BETTER_AUTH_SECRET: randomBytes(32).toString('base64url'),
    };

    const withoutCredentials = parseAuthEnv(base);
    expect(withoutCredentials.GITHUB_CLIENT_ID).toBeUndefined();
    expect(withoutCredentials.GITHUB_CLIENT_SECRET).toBeUndefined();
    expect(parseAuthEnv({ ...base, GITHUB_CLIENT_ID: '', GITHUB_CLIENT_SECRET: '' })).toMatchObject({
      GITHUB_CLIENT_ID: undefined,
      GITHUB_CLIENT_SECRET: undefined,
    });
    expect(() => parseAuthEnv({ ...base, GITHUB_CLIENT_ID: 'client-id' })).toThrow();
    expect(() => parseAuthEnv({ ...base, GITHUB_CLIENT_SECRET: 'client-secret' })).toThrow();
    expect(
      parseAuthEnv({
        ...base,
        GITHUB_CLIENT_ID: 'client-id',
        GITHUB_CLIENT_SECRET: 'client-secret',
      }),
    ).toMatchObject({ GITHUB_CLIENT_ID: 'client-id', GITHUB_CLIENT_SECRET: 'client-secret' });
  });

  it('exposes only whether the paired GitHub provider credentials are configured', () => {
    expect(isGitHubOAuthAvailable({})).toBe(false);
    expect(isGitHubOAuthAvailable({ clientId: '  ', clientSecret: 'secret' })).toBe(false);
    expect(isGitHubOAuthAvailable({ clientId: 'client-id', clientSecret: '' })).toBe(false);
    expect(isGitHubOAuthAvailable({ clientId: 'client-id', clientSecret: 'client-secret' })).toBe(true);
  });

  it('derives provider availability only from a fully validated auth environment', () => {
    const original = {
      url: process.env.BETTER_AUTH_URL,
      secret: process.env.BETTER_AUTH_SECRET,
      clientId: process.env.GITHUB_CLIENT_ID,
      clientSecret: process.env.GITHUB_CLIENT_SECRET,
    };
    try {
      process.env.BETTER_AUTH_URL = 'http://localhost:3000';
      process.env.BETTER_AUTH_SECRET = randomBytes(32).toString('base64url');
      delete process.env.GITHUB_CLIENT_ID;
      delete process.env.GITHUB_CLIENT_SECRET;
      expect(getGitHubOAuthAvailability()).toBe(false);

      process.env.GITHUB_CLIENT_ID = 'synthetic-client-id';
      process.env.GITHUB_CLIENT_SECRET = 'synthetic-client-secret';
      expect(getGitHubOAuthAvailability()).toBe(true);

      process.env.BETTER_AUTH_SECRET = 'too-short';
      expect(getGitHubOAuthAvailability()).toBe(false);
    } finally {
      if (original.url === undefined) delete process.env.BETTER_AUTH_URL;
      else process.env.BETTER_AUTH_URL = original.url;
      if (original.secret === undefined) delete process.env.BETTER_AUTH_SECRET;
      else process.env.BETTER_AUTH_SECRET = original.secret;
      if (original.clientId === undefined) delete process.env.GITHUB_CLIENT_ID;
      else process.env.GITHUB_CLIENT_ID = original.clientId;
      if (original.clientSecret === undefined) delete process.env.GITHUB_CLIENT_SECRET;
      else process.env.GITHUB_CLIENT_SECRET = original.clientSecret;
    }
  });
});
