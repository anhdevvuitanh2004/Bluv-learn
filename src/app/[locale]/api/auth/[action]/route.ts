import { NextResponse } from 'next/server';
import { z } from 'zod';
import { callLocalizedAuthAction, signUpWithRouteLocale } from '@/modules/identity';
import { isLocale } from '@/i18n';
import { getAuthEnv } from '@/shared';

const signUpSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.email().max(254),
  password: z.string().min(12).max(128),
});

const emailSchema = z.object({ email: z.email().max(254) });
const signInSchema = z.object({ email: z.email().max(254), password: z.string().min(1).max(128) });
const resetSchema = z.object({ token: z.string().min(1), newPassword: z.string().min(12).max(128) });

type RouteContext = { params: Promise<{ locale: string; action: string }> };

export async function POST(request: Request, context: RouteContext): Promise<Response> {
  const { locale, action } = await context.params;
  if (!isLocale(locale)) return NextResponse.json({ message: 'Not found' }, { status: 404 });

  const contentType = request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase();
  if (contentType !== 'application/json') {
    return NextResponse.json({ message: 'JSON requests are required' }, { status: 415 });
  }
  const trustedOrigin = new URL(getAuthEnv().BETTER_AUTH_URL).origin;
  if (request.headers.get('origin') !== trustedOrigin) {
    return NextResponse.json({ message: 'Cross-origin requests are not allowed' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: 'Invalid request' }, { status: 400 });
  }

  if (action === 'sign-up') {
    const parsed = signUpSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ message: 'Invalid request' }, { status: 400 });
    return signUpWithRouteLocale(locale, parsed.data);
  }

  if (action === 'sign-in') {
    const parsed = signInSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ message: 'Invalid request' }, { status: 400 });
    return callLocalizedAuthAction(locale, { action, ...parsed.data });
  }

  if (action === 'resend-verification' || action === 'request-password-reset') {
    const parsed = emailSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ message: 'Invalid request' }, { status: 400 });
    return callLocalizedAuthAction(locale, { action, email: parsed.data.email });
  }

  if (action === 'reset-password') {
    const parsed = resetSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ message: 'Invalid request' }, { status: 400 });
    return callLocalizedAuthAction(locale, { action, ...parsed.data });
  }

  return NextResponse.json({ message: 'Not found' }, { status: 404 });
}
