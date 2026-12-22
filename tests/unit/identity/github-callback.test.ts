import { getTestInstance } from 'better-auth/test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createGitHubGetUserInfo,
  createGitHubProviderOptions,
} from '../../../src/modules/identity/infrastructure/github-user-info';

const localBaseURL = 'http://localhost:3000';

async function invokeReturningGitHubCallback(freshEmailVerified: boolean) {
  const githubApiFetch: typeof fetch = async (input) => {
    const requestURL = input instanceof Request ? input.url : String(input);
    if (requestURL === 'https://api.github.com/user') {
      return Response.json({
        id: 4242,
        login: 'learner',
        name: 'Fresh GitHub Name',
        avatar_url: 'https://avatars.example.test/4242',
        email: 'learner@example.test',
      });
    }
    if (requestURL === 'https://api.github.com/user/emails') {
      return Response.json([
        { email: 'learner@example.test', primary: true, verified: freshEmailVerified, visibility: 'private' },
      ]);
    }
    throw new Error('Unexpected GitHub API request');
  };

  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const requestURL = input instanceof Request ? input.url : String(input);
    if (requestURL === 'https://github.com/login/oauth/access_token') {
      return Response.json({
        access_token: 'synthetic-github-access-token',
        token_type: 'bearer',
        scope: 'read:user,user:email',
      });
    }
    throw new Error('Unexpected outbound request');
  });

  const instance = await getTestInstance(
    {
      baseURL: localBaseURL,
      socialProviders: {
        github: createGitHubProviderOptions(
          'synthetic-github-client-id',
          'synthetic-github-client-secret',
          githubApiFetch,
        ),
      },
      account: { accountLinking: { enabled: false } },
      rateLimit: { enabled: false },
    },
    { disableTestUser: true },
  );

  const now = new Date();
  const existingUser = await instance.db.create<{
    id: string;
    email: string;
    emailVerified: boolean;
    name: string;
    createdAt: Date;
    updatedAt: Date;
  }>({
    model: 'user',
    data: {
      email: 'learner@example.test',
      emailVerified: true,
      name: 'Already Verified Locally',
      createdAt: now,
      updatedAt: now,
    },
  });
  await instance.db.create({
    model: 'account',
    data: {
      accountId: '4242',
      providerId: 'github',
      userId: existingUser.id,
      createdAt: now,
      updatedAt: now,
    },
  });

  const signInResponse = await instance.auth.handler(
    new Request(`${localBaseURL}/api/auth/sign-in/social`, {
      method: 'POST',
      headers: {
        origin: localBaseURL,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ provider: 'github', callbackURL: `${localBaseURL}/after-sign-in` }),
    }),
  );
  expect(signInResponse.status).toBe(200);

  const signInData = (await signInResponse.json()) as { url: string };
  const authorizationURL = new URL(signInData.url);
  const state = authorizationURL.searchParams.get('state');
  const stateCookie = signInResponse.headers.get('set-cookie')?.split(';')[0];
  expect(state).toBeTruthy();
  expect(stateCookie).toBeTruthy();

  const callbackResponse = await instance.auth.handler(
    new Request(
      `${localBaseURL}/api/auth/callback/github?code=synthetic-code&state=${encodeURIComponent(state ?? '')}`,
      { headers: { cookie: stateCookie ?? '' } },
    ),
  );

  return {
    callbackResponse,
    sessionCount: await instance.db.count({ model: 'session', where: [] }),
  };
}

describe('Better Auth GitHub callback verification', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('rejects an unverified fresh claim for an already linked, locally verified user without issuing a session', async () => {
    const { callbackResponse, sessionCount } = await invokeReturningGitHubCallback(false);

    expect(callbackResponse.status).toBe(302);
    expect(callbackResponse.headers.get('location')).toContain('error=unable_to_get_user_info');
    expect(sessionCount).toBe(0);
  });

  it('issues exactly one session when the fresh email for an already linked, locally verified user is verified', async () => {
    const { callbackResponse, sessionCount } = await invokeReturningGitHubCallback(true);

    expect(callbackResponse.status).toBe(302);
    expect(callbackResponse.headers.get('location')).toContain('/after-sign-in');
    expect(sessionCount).toBe(1);
  });
});

describe('fresh GitHub provider user info', () => {
  it('returns null when the currently selected email is unverified', async () => {
    const getUserInfo = createGitHubGetUserInfo(async (input) => {
      const requestURL = input instanceof Request ? input.url : String(input);
      if (requestURL === 'https://api.github.com/user') {
        return Response.json({
          id: 4242,
          login: 'learner',
          name: 'Learner',
          avatar_url: 'https://avatars.example.test/4242',
          email: null,
        });
      }
      if (requestURL === 'https://api.github.com/user/emails') {
        return Response.json([
          { email: 'unverified@example.test', primary: true, verified: false, visibility: 'private' },
        ]);
      }
      throw new Error('Unexpected GitHub API request');
    });

    await expect(getUserInfo({ accessToken: 'synthetic-access-token' })).resolves.toBeNull();
  });
});
