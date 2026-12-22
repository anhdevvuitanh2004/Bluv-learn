import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from './schema';
import type { PublicIdentityProfile } from '../application/profile-locale';

export function createIdentityProfileRepository(database: NodePgDatabase<typeof schema>) {
  return {
    async findProfile(userId: string): Promise<PublicIdentityProfile | null> {
      const [profile] = await database
        .select({ name: schema.user.name, email: schema.user.email, preferredLocale: schema.user.preferredLocale })
        .from(schema.user)
        .where(eq(schema.user.id, userId))
        .limit(1);
      return profile ? publicProfile(profile) : null;
    },

    async updatePreferredLocale(userId: string, preferredLocale: 'en' | 'vi'): Promise<PublicIdentityProfile | null> {
      const [profile] = await database
        .update(schema.user)
        .set({ preferredLocale, updatedAt: new Date() })
        .where(eq(schema.user.id, userId))
        .returning({ name: schema.user.name, email: schema.user.email, preferredLocale: schema.user.preferredLocale });
      return profile ? publicProfile(profile) : null;
    },
  };
}

function publicProfile(profile: { name: string; email: string; preferredLocale: string }): PublicIdentityProfile {
  if (profile.preferredLocale !== 'en' && profile.preferredLocale !== 'vi') {
    throw new Error('identity_profile_locale_invalid_in_storage');
  }
  return { name: profile.name, email: profile.email, preferredLocale: profile.preferredLocale };
}
