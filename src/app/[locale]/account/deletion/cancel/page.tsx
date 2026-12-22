import { notFound } from 'next/navigation';
import { AccountDeletionCancellation } from '@/components/identity/account-deletion';
import { isLocale } from '@/i18n';

export default async function AccountDeletionCancellationPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <AccountDeletionCancellation />;
}
