import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';

export default async function NotFoundPage() {
  const [locale, t] = await Promise.all([getLocale(), getTranslations()]);
  return (
    <main className="site-shell">
      <h1>{t('errors.notFound')}</h1>
      <p>
        <Link href={`/${locale}`}>{t('navigation.home')}</Link>
      </p>
    </main>
  );
}
