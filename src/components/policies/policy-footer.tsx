import type { Locale } from '@/i18n';
import { PolicyNavigation } from './policy-navigation';

export async function PolicyFooter({ locale }: { locale: Locale }) {
  return (
    <footer className="site-footer">
      <PolicyNavigation locale={locale} />
    </footer>
  );
}
