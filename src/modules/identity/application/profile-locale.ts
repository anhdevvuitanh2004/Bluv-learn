import { z } from 'zod';
import type { ValidatedSessionContext } from './session-context';

const preferredLocaleUpdateSchema = z.object({ preferredLocale: z.enum(['en', 'vi']) }).strict();

export type PublicIdentityProfile = {
  name: string;
  email: string;
  preferredLocale: 'en' | 'vi';
};

type IdentityProfileRepository = {
  findProfile(userId: string): Promise<PublicIdentityProfile | null>;
  updatePreferredLocale(userId: string, preferredLocale: 'en' | 'vi'): Promise<PublicIdentityProfile | null>;
};

export function parsePreferredLocaleUpdate(input: unknown): { preferredLocale: 'en' | 'vi' } {
  return preferredLocaleUpdateSchema.parse(input);
}

export function createIdentityProfileService(repository: IdentityProfileRepository) {
  return {
    getProfile(session: ValidatedSessionContext | null): Promise<PublicIdentityProfile | null> {
      if (!session) return Promise.resolve(null);
      return repository.findProfile(session.userId);
    },

    async updatePreferredLocale(
      session: ValidatedSessionContext | null,
      input: unknown,
    ): Promise<PublicIdentityProfile | null> {
      if (!session) return null;
      const { preferredLocale } = parsePreferredLocaleUpdate(input);
      const profile = await repository.updatePreferredLocale(session.userId, preferredLocale);
      if (!profile) return null;
      return {
        name: profile.name,
        email: profile.email,
        preferredLocale: profile.preferredLocale,
      };
    },
  };
}
