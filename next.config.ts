import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  poweredByHeader: false,
  output: 'standalone',
  outputFileTracingExcludes: {
    '/*': ['./content/books/**/*'],
  },
};

export default withNextIntl(nextConfig);
