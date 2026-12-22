import 'server-only';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { getEnv } from '../../../shared/index.ts';
import { createIdentityProfileService } from '../application/profile-locale';
import type { ValidatedSessionContext } from '../application/session-context';
import { createIdentityProfileRepository } from './profile-repository';
import * as schema from './schema';

let profileService: ReturnType<typeof createIdentityProfileService> | undefined;

export function getIdentityProfile(session: ValidatedSessionContext | null) {
  return getService().getProfile(session);
}

export function updateIdentityPreferredLocale(session: ValidatedSessionContext | null, input: unknown) {
  return getService().updatePreferredLocale(session, input);
}

function getService() {
  if (!profileService) {
    const { DATABASE_URL } = getEnv();
    const pool = new Pool({ connectionString: DATABASE_URL, connectionTimeoutMillis: 5_000 });
    profileService = createIdentityProfileService(createIdentityProfileRepository(drizzle(pool, { schema })));
  }
  return profileService;
}
