import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { routing } from '../../i18n';
import { LocaleDocumentAttributes } from '../../components/locale-document-attributes';
import { PolicyFooter } from '../../components/policies/policy-footer';
import type { Locale } from '../../i18n';

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!routing.locales.includes(locale as (typeof routing.locales)[number])) notFound();
  const t = await getTranslations({ locale, namespace: 'metadata' });
  return { title: t('title'), description: t('description') };
}

export default async function LocaleLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}>) {
  const { locale } = await params;
  if (!routing.locales.includes(locale as (typeof routing.locales)[number])) notFound();
  return (
    <NextIntlClientProvider>
      <LocaleDocumentAttributes />
      {children}
      <PolicyFooter locale={locale as Locale} />
    </NextIntlClientProvider>
  );
}
