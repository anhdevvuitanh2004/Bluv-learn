import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import type { Locale } from '@/i18n';

export async function PolicyNavigation({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: 'policies' });

  return (
    <nav className="site-policy-nav" aria-label={t('navigationLabel')}>
      <Link href={`/${locale}/privacy`}>{t('privacy.navigationTitle')}</Link>
      <Link href={`/${locale}/terms`}>{t('terms.navigationTitle')}</Link>
      <Link href={`/${locale}/about`}>{t('about.navigationTitle')}</Link>
    </nav>
  );
}
