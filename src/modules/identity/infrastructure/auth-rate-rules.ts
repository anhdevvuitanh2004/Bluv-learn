export const AUTH_RATE_LIMIT_RULES = {
  '/sign-up/email': { window: 3_600, max: 5 },
  '/sign-in/email': { window: 900, max: 10 },
  '/request-password-reset': { window: 3_600, max: 3 },
  '/send-verification-email': { window: 3_600, max: 3 },
  '/verify-email': { window: 300, max: 10 },
  '/sign-in/social': { window: 300, max: 10 },
} as const;

export const AUTH_RATE_LIMIT_DEFAULT = { window: 60, max: 100 } as const;
