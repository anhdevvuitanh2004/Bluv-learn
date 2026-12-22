import 'server-only';
import { AsyncLocalStorage } from 'node:async_hooks';
import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { toNextJsHandler } from 'better-auth/next-js';
import { eq } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { NextRequest } from 'next/server';
import { Pool } from 'pg';
import { z } from 'zod';
import { getAuthEnv, getEnv, type AuthEnv } from '../../../shared';
import { buildIdentityEmail, emailLocaleForUser, type EmailSender } from '../application/email-sender';
import { sessionContextFromBetterAuth } from '../application/session-context';
import type { ValidatedSessionContext } from '../application/session-context';
import {
  resolveAuthSecurityPolicy,
  trustedClientAddressHeaders,
  type AuthSecurityPolicy,
  type RuntimeMode,
} from './auth-security-policy';
import { createGitHubProviderOptions } from './github-user-info';
import { AUTH_RATE_LIMIT_DEFAULT, AUTH_RATE_LIMIT_RULES } from './auth-rate-rules';
import { unconfiguredEmailSender } from './email-sender';
import * as schema from './schema';

type AuthHandlers = ReturnType<typeof toNextJsHandler>;

let authHandlers: AuthHandlers | undefined;
let authInstance: ReturnType<typeof createIdentityAuth> | undefined;
let authSecurityPolicy: AuthSecurityPolicy | undefined;
const signUpRouteLocaleSchema = z.enum(['en', 'vi']);
const signUpRouteLocale = new AsyncLocalStorage<z.infer<typeof signUpRouteLocaleSchema>>();

type SignUpInput = { name: string; email: string; password: string };
type LocalizedAuthActionInput =
  | { action: 'sign-in'; email: string; password: string }
  | { action: 'resend-verification'; email: string }
  | { action: 'request-password-reset'; email: string }
  | { action: 'reset-password'; token: string; newPassword: string };

export function createIdentityAuth(dependencies: {
  authEnv: AuthEnv;
  database: NodePgDatabase<typeof schema>;
  emailSender: EmailSender;
  runtimeMode: RuntimeMode;
}) {
  const { authEnv, database, emailSender, runtimeMode } = dependencies;
  const securityPolicy = resolveAuthSecurityPolicy(authEnv.BETTER_AUTH_URL, runtimeMode);
  const githubIsConfigured = Boolean(authEnv.GITHUB_CLIENT_ID && authEnv.GITHUB_CLIENT_SECRET);

  return betterAuth({
    database: drizzleAdapter(database, { provider: 'pg', schema }),
    secret: authEnv.BETTER_AUTH_SECRET,
    baseURL: authEnv.BETTER_AUTH_URL,
    trustedOrigins: [new URL(authEnv.BETTER_AUTH_URL).origin],
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        await emailSender.send(
          await buildIdentityEmail({
            kind: 'passwordReset',
            locale: emailLocaleForUser(user),
            recipient: user.email,
            url,
          }),
        );
      },
    },
    emailVerification: {
      expiresIn: 60 * 60,
      sendOnSignUp: true,
      sendOnSignIn: true,
      sendVerificationEmail: async ({ user, url }) => {
        await emailSender.send(
          await buildIdentityEmail({
            kind: 'verification',
            locale: emailLocaleForUser(user),
            recipient: user.email,
            url,
          }),
        );
      },
    },
    session: {
      expiresIn: 7 * 24 * 60 * 60,
      updateAge: 24 * 60 * 60,
    },
    socialProviders: githubIsConfigured
      ? {
          github: createGitHubProviderOptions(authEnv.GITHUB_CLIENT_ID ?? '', authEnv.GITHUB_CLIENT_SECRET ?? ''),
        }
      : {},
    user: {
      additionalFields: {
        preferredLocale: {
          type: 'string',
          required: false,
          defaultValue: 'en',
          input: false,
        },
        deletedAt: {
          type: 'date',
          required: false,
          input: false,
        },
      },
      changeEmail: { enabled: false },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const locale = signUpRouteLocale.getStore();
            if (!locale) return;
            return { data: { ...user, preferredLocale: locale } };
          },
        },
      },
      session: {
        create: {
          before: async (session) => {
            const [account] = await database
              .select({ deletedAt: schema.user.deletedAt })
              .from(schema.user)
              .where(eq(schema.user.id, session.userId))
              .limit(1);
            if (!account || account.deletedAt !== null) {
              throw APIError.from('FORBIDDEN', {
                message: 'Account is unavailable.',
                code: 'ACCOUNT_UNAVAILABLE',
              });
            }
          },
        },
      },
    },
    account: {
      accountLinking: { enabled: false },
    },
    rateLimit: {
      enabled: true,
      storage: 'database',
      ...AUTH_RATE_LIMIT_DEFAULT,
      customRules: AUTH_RATE_LIMIT_RULES,
    },
    advanced: {
      trustedProxyHeaders: false,
      ipAddress: {
        ipAddressHeaders: securityPolicy.ipAddressHeaders,
      },
      useSecureCookies: securityPolicy.secureCookies,
      defaultCookieAttributes: {
        httpOnly: true,
        secure: securityPolicy.secureCookies,
        sameSite: 'lax',
      },
    },
  });
}

function getAuthHandlers(): AuthHandlers {
  if (!authHandlers) authHandlers = toNextJsHandler(getAuthInstance());
  return authHandlers;
}

function getAuthInstance() {
  if (!authInstance) {
    const authEnv = getAuthEnv();
    const { DATABASE_URL, NODE_ENV } = getEnv();
    authSecurityPolicy = resolveAuthSecurityPolicy(authEnv.BETTER_AUTH_URL, NODE_ENV);
    const pool = new Pool({ connectionString: DATABASE_URL, connectionTimeoutMillis: 5_000 });
    const database = drizzle(pool, { schema });
    authInstance = createIdentityAuth({
      authEnv,
      database,
      emailSender: unconfiguredEmailSender,
      runtimeMode: NODE_ENV,
    });
  }
  return authInstance;
}

export async function getValidatedRequestSession(headers: Headers): Promise<ValidatedSessionContext | null> {
  const session = await getAuthInstance().api.getSession({ headers });
  return sessionContextFromBetterAuth(session);
}

function applyRequestAddressPolicy(request: Request): NextRequest {
  if (!authSecurityPolicy) throw new Error('auth_security_policy_not_initialized');
  const init: Omit<RequestInit, 'signal'> & { signal?: AbortSignal; duplex?: 'half' } = {
    method: request.method,
    headers: trustedClientAddressHeaders(request.headers, authSecurityPolicy),
    redirect: request.redirect,
    signal: request.signal ?? undefined,
  };
  if (request.body !== null) {
    init.body = request.body;
    init.duplex = 'half';
  }
  return new NextRequest(request.url, init);
}

export const GET = (request: Request) => getAuthHandlers().GET(applyRequestAddressPolicy(request));
export const POST = (request: Request) => getAuthHandlers().POST(applyRequestAddressPolicy(request));

export function signUpWithRouteLocale(locale: string, input: SignUpInput): Promise<Response> {
  const validatedLocale = signUpRouteLocaleSchema.parse(locale);
  const authEnv = getAuthEnv();
  const baseURL = new URL(authEnv.BETTER_AUTH_URL);
  const authRequest = new Request(new URL('/api/auth/sign-up/email', baseURL), {
    method: 'POST',
    headers: {
      origin: baseURL.origin,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      ...input,
      callbackURL: verificationCallbackURL(validatedLocale, baseURL),
    }),
  });
  const handlers = getAuthHandlers();

  return signUpRouteLocale.run(validatedLocale, () => handlers.POST(applyRequestAddressPolicy(authRequest)));
}

export function callLocalizedAuthAction(locale: string, input: LocalizedAuthActionInput): Promise<Response> {
  const validatedLocale = signUpRouteLocaleSchema.parse(locale);
  const authEnv = getAuthEnv();
  const baseURL = new URL(authEnv.BETTER_AUTH_URL);
  let path: string;
  let body: Record<string, string>;

  switch (input.action) {
    case 'sign-in':
      path = '/api/auth/sign-in/email';
      body = {
        email: input.email,
        password: input.password,
        callbackURL: verificationCallbackURL(validatedLocale, baseURL),
      };
      break;
    case 'resend-verification':
      path = '/api/auth/send-verification-email';
      body = {
        email: input.email,
        callbackURL: verificationCallbackURL(validatedLocale, baseURL),
      };
      break;
    case 'request-password-reset':
      path = '/api/auth/request-password-reset';
      body = {
        email: input.email,
        redirectTo: new URL(`/${validatedLocale}/account/reset-password`, baseURL).toString(),
      };
      break;
    case 'reset-password':
      path = '/api/auth/reset-password';
      body = { token: input.token, newPassword: input.newPassword };
      break;
  }

  const authRequest = new Request(new URL(path, baseURL), {
    method: 'POST',
    headers: {
      origin: baseURL.origin,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  return getAuthHandlers().POST(applyRequestAddressPolicy(authRequest));
}

function verificationCallbackURL(locale: z.infer<typeof signUpRouteLocaleSchema>, baseURL: URL): string {
  const callbackURL = new URL(`/${locale}/account/verification`, baseURL);
  callbackURL.searchParams.set('email_verified', 'true');
  return callbackURL.toString();
}
