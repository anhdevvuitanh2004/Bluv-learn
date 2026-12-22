import { describe, expect, it } from 'vitest';
import {
  AUTH_RATE_LIMIT_DEFAULT,
  AUTH_RATE_LIMIT_RULES,
} from '../../../src/modules/identity/infrastructure/auth-rate-rules';

describe('Better Auth HTTP rate rules', () => {
  it('matches the approved exact path and window mapping', () => {
    expect(AUTH_RATE_LIMIT_DEFAULT).toEqual({ window: 60, max: 100 });
    expect(AUTH_RATE_LIMIT_RULES).toEqual({
      '/sign-up/email': { window: 3_600, max: 5 },
      '/sign-in/email': { window: 900, max: 10 },
      '/request-password-reset': { window: 3_600, max: 3 },
      '/send-verification-email': { window: 3_600, max: 3 },
      '/verify-email': { window: 300, max: 10 },
      '/sign-in/social': { window: 300, max: 10 },
    });
    expect(AUTH_RATE_LIMIT_RULES).not.toHaveProperty('/forget-password');
  });
});
