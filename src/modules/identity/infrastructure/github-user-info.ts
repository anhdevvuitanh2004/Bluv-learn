import { z } from 'zod';
import type { GithubOptions, GithubProfile } from 'better-auth/social-providers';

const githubProfileSchema = z
  .object({
    id: z.union([z.string().min(1), z.number().int().positive()]),
    login: z.string().min(1),
    name: z.string().nullable().optional(),
    email: z.string().email().nullable().optional(),
    avatar_url: z.string().url().nullable().optional(),
  })
  .passthrough();

const githubEmailSchema = z.array(
  z.object({
    email: z.string().email(),
    primary: z.boolean(),
    verified: z.boolean(),
  }),
);

export function createGitHubGetUserInfo(fetcher: typeof fetch = fetch) {
  return async ({ accessToken }: { accessToken?: string }) => {
    if (!accessToken) return null;

    const headers = new Headers({
      authorization: `Bearer ${accessToken}`,
      'user-agent': 'better-auth',
      accept: 'application/vnd.github+json',
    });

    const profileResponse = await fetcher('https://api.github.com/user', {
      headers,
      redirect: 'error',
    });
    if (!profileResponse.ok) return null;

    const profileResult = githubProfileSchema.safeParse(await profileResponse.json());
    if (!profileResult.success) return null;

    const emailsResponse = await fetcher('https://api.github.com/user/emails', {
      headers,
      redirect: 'error',
    });
    if (!emailsResponse.ok) return null;

    const emailsResult = githubEmailSchema.safeParse(await emailsResponse.json());
    if (!emailsResult.success) return null;

    const profile = profileResult.data;
    const selectedEmail =
      profile.email ?? emailsResult.data.find((email) => email.primary)?.email ?? emailsResult.data[0]?.email;
    if (!selectedEmail) return null;

    const selectedEmailClaim = emailsResult.data.find((email) => email.email === selectedEmail);
    if (selectedEmailClaim?.verified !== true) return null;

    const data = { ...profile, id: String(profile.id) } as GithubProfile;
    return {
      user: {
        name: profile.name || profile.login,
        email: selectedEmail,
        image: profile.avatar_url ?? undefined,
        emailVerified: true,
      },
      data,
    };
  };
}

export function createGitHubProviderOptions(
  clientId: string,
  clientSecret: string,
  fetcher: typeof fetch = fetch,
): GithubOptions {
  return {
    clientId,
    clientSecret,
    scope: ['user:email'],
    getUserInfo: createGitHubGetUserInfo(fetcher),
  };
}
