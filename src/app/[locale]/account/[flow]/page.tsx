import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { getGitHubOAuthAvailability } from '@/modules/identity';
import { AccountForm, type AccountFlow, type AccountMessage } from '@/components/identity/account-form';
import { isLocale } from '@/i18n';

export const dynamic = 'force-dynamic';

const accountFlows = ['sign-up', 'sign-in', 'verification', 'request-password-reset', 'reset-password'] as const;
export default async function AccountPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; flow: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ locale, flow }, query] = await Promise.all([params, searchParams]);
  if (!isLocale(locale) || !accountFlows.includes(flow as AccountFlow)) notFound();
  const selectedFlow = flow as AccountFlow;
  const t = await getTranslations({ locale, namespace: 'identityAccount' });
  let initialMessage: AccountMessage | undefined;
  let title: string;
  let description: string;

  switch (selectedFlow) {
    case 'sign-up':
      title = t('signUpTitle');
      description = t('signUpDescription');
      break;
    case 'sign-in':
      title = t('signInTitle');
      description = t('signInDescription');
      break;
    case 'verification':
      title = t('verificationTitle');
      description = t('verificationDescription');
      break;
    case 'request-password-reset':
      title = t('resetRequestTitle');
      description = t('resetRequestDescription');
      break;
    case 'reset-password':
      title = t('resetTitle');
      description = t('resetDescription');
      break;
  }

  if (selectedFlow === 'verification' && query.error !== undefined) {
    initialMessage = 'verificationFailed';
  } else if (selectedFlow === 'verification' && query.email_verified === 'true') {
    initialMessage = 'verificationSuccess';
  } else if (selectedFlow === 'sign-in' && query.error === 'oauth_failed') {
    initialMessage = 'githubFailed';
  } else if (selectedFlow === 'reset-password' && query.error) {
    initialMessage = 'invalidResetLink';
  }

  const token = typeof query.token === 'string' ? query.token : undefined;
  const showSignInLink =
    selectedFlow === 'sign-up' ||
    selectedFlow === 'verification' ||
    selectedFlow === 'request-password-reset' ||
    selectedFlow === 'reset-password';
  const showSignInNavigation = selectedFlow === 'sign-in';

  return (
    <main className="account-page" tabIndex={-1}>
      <section className="account-card" aria-labelledby="account-title">
        <a className="account-brand" href={`/${locale}`}>
          {t('brand')}
        </a>
        <h1 id="account-title">{title}</h1>
        <p className="account-description">{description}</p>
        <AccountForm
          flow={selectedFlow}
          locale={locale}
          initialMessage={initialMessage}
          token={token}
          githubAvailable={getGitHubOAuthAvailability()}
        />
        <nav className="account-links" aria-label={t('brand')}>
          {showSignInLink && <a href={`/${locale}/account/sign-in`}>{t('linkSignIn')}</a>}
          {showSignInNavigation && (
            <>
              <a href={`/${locale}/account/sign-up`}>{t('linkSignUp')}</a>
              <a href={`/${locale}/account/request-password-reset`}>{t('linkRequestReset')}</a>
              <a href={`/${locale}/account/verification`}>{t('linkVerification')}</a>
            </>
          )}
        </nav>
        <a className="account-home-link" href={`/${locale}`}>
          {t('backToHome')}
        </a>
      </section>
    </main>
  );
}
