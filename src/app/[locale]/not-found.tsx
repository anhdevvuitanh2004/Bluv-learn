import { getTranslations } from 'next-intl/server';

export default async function NotFoundPage() {
  const t = await getTranslations('errors');
  return (
    <main className="site-shell">
      <h1>{t('notFound')}</h1>
    </main>
  );
}
