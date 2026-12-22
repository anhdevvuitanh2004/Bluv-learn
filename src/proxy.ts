import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n';
import { contentSecurityPolicy } from './shared';

const localeMiddleware = createMiddleware(routing);
const certificateDownloadContentSecurityPolicy = "default-src 'none'; style-src 'unsafe-inline'; sandbox";

export function proxy(request: NextRequest) {
  const nonce = randomBytes(18).toString('base64');
  const policy = contentSecurityPolicy(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('content-security-policy', policy);
  requestHeaders.set('x-nonce', nonce);
  const locale = request.nextUrl.pathname.split('/')[1];
  if (locale === 'en' || locale === 'vi') requestHeaders.set('x-locale', locale);
  const path = request.nextUrl.pathname;
  const isLocalizedApi = /^\/(?:en|vi)\/api(?:\/|$)/.test(path);
  const response =
    path === '/api' || path.startsWith('/api/') || isLocalizedApi
      ? NextResponse.next({ request: { headers: requestHeaders } })
      : localeMiddleware(
          new NextRequest(request.url, {
            method: request.method,
            headers: requestHeaders,
          }),
        );
  response.headers.set('Content-Security-Policy', policy);
  if (/^\/(?:en|vi)\/api\/certificates\/[^/]+\/download$/.test(path)) {
    response.headers.set('Content-Security-Policy', certificateDownloadContentSecurityPolicy);
  }
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'no-referrer');
  response.headers.set('Permissions-Policy', 'camera=(), geolocation=(), microphone=(), payment=(), usb=()');
  if (/^\/(?:en|vi)\/verify\/[A-Za-z0-9_-]{43}$/.test(path)) {
    response.headers.set('Cache-Control', 'no-store');
  }
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)'],
};
