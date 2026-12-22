import { headers } from 'next/headers';
import { ThemeBootstrap } from '../components/theme-bootstrap';
import { RouteFocus } from '../components/route-focus';
import './globals.css';

export const dynamic = 'force-dynamic';

export default async function RootLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ locale?: string }>;
}>) {
  const requestHeaders = await headers();
  const { locale: routeLocale } = await params;
  const locale =
    routeLocale === 'en' || routeLocale === 'vi' ? routeLocale : requestHeaders.get('x-locale') === 'vi' ? 'vi' : 'en';
  const nonce = requestHeaders.get('x-nonce') ?? undefined;
  if (!nonce) throw new Error('Security nonce is missing.');
  return (
    <html lang={locale} data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <ThemeBootstrap locale={locale} nonce={nonce} />
      </head>
      <body>
        <RouteFocus />
        {children}
      </body>
    </html>
  );
}
