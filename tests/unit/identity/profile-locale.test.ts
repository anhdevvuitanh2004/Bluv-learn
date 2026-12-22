import { describe, expect, it, vi } from 'vitest';
import {
  createIdentityProfileService,
  parsePreferredLocaleUpdate,
} from '../../../src/modules/identity/application/profile-locale';
import { sessionContextFromBetterAuth } from '../../../src/modules/identity/application/session-context';

const profile = { name: 'Synthetic Learner', email: 'learner@example.test', preferredLocale: 'en' as const };

describe('identity profile locale', () => {
  it.each(['en', 'vi'] as const)('accepts the exact supported locale %s', (preferredLocale) => {
    expect(parsePreferredLocaleUpdate({ preferredLocale })).toEqual({ preferredLocale });
  });

  it.each([
    { preferredLocale: 'fr' },
    { preferredLocale: 'EN' },
    { preferredLocale: 'en', userId: 'forged-user' },
    { preferredLocale: 'vi', contentRevisionHash: 'forged-revision' },
    { preferredLocale: 'vi', name: 'Changed name' },
  ])('rejects unsupported locales and every field outside the profile contract', (input) => {
    expect(() => parsePreferredLocaleUpdate(input)).toThrow();
  });

  it('updates only the session-owned saved locale and returns the public profile fields', async () => {
    const repository = {
      findProfile: vi.fn(async () => profile),
      updatePreferredLocale: vi.fn(async (_userId: string, preferredLocale: 'en' | 'vi') => ({
        ...profile,
        preferredLocale,
      })),
    };
    const service = createIdentityProfileService(repository);

    await expect(
      service.updatePreferredLocale({ sessionId: 'session-a', userId: 'user-a' }, { preferredLocale: 'vi' }),
    ).resolves.toEqual({ name: profile.name, email: profile.email, preferredLocale: 'vi' });
    expect(repository.updatePreferredLocale).toHaveBeenCalledOnce();
    expect(repository.updatePreferredLocale).toHaveBeenCalledWith('user-a', 'vi');
  });

  it('does not read or update a profile without a validated session context', async () => {
    const repository = {
      findProfile: vi.fn(async () => profile),
      updatePreferredLocale: vi.fn(async () => profile),
    };
    const service = createIdentityProfileService(repository);

    await expect(service.getProfile(null)).resolves.toBeNull();
    await expect(service.updatePreferredLocale(null, { preferredLocale: 'vi' })).resolves.toBeNull();
    expect(repository.findProfile).not.toHaveBeenCalled();
    expect(repository.updatePreferredLocale).not.toHaveBeenCalled();
  });
});

describe('validated Better Auth session context', () => {
  it('projects only the validated session ID and matching session user ID', () => {
    expect(
      sessionContextFromBetterAuth({
        session: { id: 'session-a', userId: 'user-a', token: 'private-token' },
        user: { id: 'user-a', email: 'learner@example.test' },
      }),
    ).toEqual({ sessionId: 'session-a', userId: 'user-a' });
  });

  it.each([
    null,
    undefined,
    {},
    { session: { id: 'session-a', userId: 'user-a' }, user: { id: 'user-b' } },
    { session: { id: '', userId: 'user-a' }, user: { id: 'user-a' } },
  ])('rejects an absent, malformed, or mismatched Better Auth session', (session) => {
    expect(sessionContextFromBetterAuth(session)).toBeNull();
  });

  it('rejects a session whose current user is pending deletion', () => {
    expect(
      sessionContextFromBetterAuth({
        session: { id: 'session-a', userId: 'user-a' },
        user: { id: 'user-a', deletedAt: new Date('2026-12-14T05:00:00.000Z') },
      }),
    ).toBeNull();
  });
});
