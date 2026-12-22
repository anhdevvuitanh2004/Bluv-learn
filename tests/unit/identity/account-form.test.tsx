import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';
import en from '../../../messages/en.json';
import vi from '../../../messages/vi.json';
import { AccountForm } from '../../../src/components/identity/account-form';

function renderAccountForm(locale: 'en' | 'vi', flow: 'sign-in' | 'sign-up', githubAvailable: boolean) {
  const messages = locale === 'en' ? en : vi;
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={messages}>
      <AccountForm flow={flow} locale={locale} githubAvailable={githubAvailable} />
    </NextIntlClientProvider>,
  );
}

describe('localized GitHub account entry', () => {
  it.each([
    ['en', 'sign-in', 'Continue with GitHub'],
    ['en', 'sign-up', 'Continue with GitHub'],
    ['vi', 'sign-in', 'Tiếp tục bằng GitHub'],
    ['vi', 'sign-up', 'Tiếp tục bằng GitHub'],
  ] as const)('%s %s entry shows the provider action only when configured', (locale, flow, label) => {
    const available = renderAccountForm(locale, flow, true);
    const unavailable = renderAccountForm(locale, flow, false);

    expect(available).toContain(`>${label}</button>`);
    expect(available).not.toContain(
      locale === 'en' ? en.identityAccount.githubUnavailable : vi.identityAccount.githubUnavailable,
    );
    expect(unavailable).not.toContain('account-github-button');
    expect(unavailable).toContain(
      locale === 'en' ? en.identityAccount.githubUnavailable : vi.identityAccount.githubUnavailable,
    );
  });
});
