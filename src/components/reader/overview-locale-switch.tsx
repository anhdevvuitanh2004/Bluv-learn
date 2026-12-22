'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useOverviewSearch } from './overview-search-context';
import { overviewLocaleRoute } from './search';

export function OverviewLocaleSwitch({ locale, slug }: { locale: 'en' | 'vi'; slug: string }) {
  const t = useTranslations('reader');
  const { query } = useOverviewSearch();
  const otherLocale = locale === 'en' ? 'vi' : 'en';
  return (
    <Link href={overviewLocaleRoute(otherLocale, slug, query)} lang={otherLocale}>
      {t(locale === 'en' ? 'switchToVietnamese' : 'switchToEnglish')}
    </Link>
  );
}
