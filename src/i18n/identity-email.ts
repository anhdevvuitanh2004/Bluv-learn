import { getTranslations } from 'next-intl/server';
import type { Locale } from './routing';

export type IdentityEmailKind = 'verification' | 'passwordReset' | 'accountDeletion';

export async function getIdentityEmailCopy(
  locale: Locale,
  kind: IdentityEmailKind,
  url: string,
): Promise<{ subject: string; body: string }> {
  const t = await getTranslations({ locale, namespace: 'identityEmail' });

  switch (kind) {
    case 'verification':
      return {
        subject: t('verification.subject'),
        body: t('verification.body', { url }),
      };
    case 'passwordReset':
      return {
        subject: t('passwordReset.subject'),
        body: t('passwordReset.body', { url }),
      };
    case 'accountDeletion':
      return {
        subject: t('accountDeletion.subject'),
        body: t('accountDeletion.body', { url }),
      };
  }
}
