import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import type { Locale } from '@/i18n';
import { ThemeToggle } from './theme-toggle';

export async function PublicHeader({ locale, localeSwitch }: { locale: Locale; localeSwitch: ReactNode }) {
  const t = await getTranslations({ locale, namespace: 'navigation' });

  return (
    <header className="site-header">
      <Link href={`/${locale}`} aria-label={t('home')}>
        {t('home')}
      </Link>
      <nav className="site-actions" aria-label={t('siteActions')}>
        {localeSwitch}
        <Link href={`/${locale}/account/profile`}>{t('accountProfile')}</Link>
        <Link href={`/${locale}/account/sign-in`}>{t('accountSignIn')}</Link>
        <ThemeToggle />
      </nav>
    </header>
  );
}
