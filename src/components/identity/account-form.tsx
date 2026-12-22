'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';

export type AccountFlow = 'sign-up' | 'sign-in' | 'verification' | 'request-password-reset' | 'reset-password';
export type AccountMessage =
  | 'verifyPending'
  | 'emailNotVerified'
  | 'invalidCredentials'
  | 'resendGeneric'
  | 'signedIn'
  | 'resetGeneric'
  | 'passwordReset'
  | 'passwordMismatch'
  | 'invalidResetLink'
  | 'requestFailed'
  | 'githubRequestFailed'
  | 'githubFailed'
  | 'verificationFailed'
  | 'verificationSuccess';

type AuthError = { code?: string; message?: string };

function readError(value: unknown): AuthError {
  if (typeof value !== 'object' || value === null) return {};
  const record = value as Record<string, unknown>;
  const nested =
    typeof record.error === 'object' && record.error !== null ? (record.error as Record<string, unknown>) : record;
  return {
    ...(typeof nested.code === 'string' ? { code: nested.code } : {}),
    ...(typeof nested.message === 'string' ? { message: nested.message } : {}),
  };
}

export function AccountForm({
  flow,
  locale,
  initialMessage,
  token,
  githubAvailable,
}: {
  flow: AccountFlow;
  locale: string;
  initialMessage?: AccountMessage;
  token?: string;
  githubAvailable: boolean;
}) {
  const t = useTranslations('identityAccount');
  const [message, setMessage] = useState<AccountMessage | undefined>(initialMessage);
  const [submitting, setSubmitting] = useState(false);
  const [githubSubmitting, setGithubSubmitting] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const showSignUpPasswordHelp = flow === 'sign-up';
  const messageCopy: Record<AccountMessage, string> = {
    verifyPending: t('verifyPending'),
    emailNotVerified: t('emailNotVerified'),
    invalidCredentials: t('invalidCredentials'),
    resendGeneric: t('resendGeneric'),
    signedIn: t('signedIn'),
    resetGeneric: t('resetGeneric'),
    passwordReset: t('passwordReset'),
    passwordMismatch: t('passwordMismatch'),
    invalidResetLink: t('invalidResetLink'),
    requestFailed: t('requestFailed'),
    verificationFailed: t('verificationFailed'),
    verificationSuccess: t('verificationSuccess'),
    githubRequestFailed: t('githubRequestFailed'),
    githubFailed: t('githubFailed'),
  };
  const buttonCopy: Record<AccountFlow, string> = {
    'sign-up': t('createAccountButton'),
    'sign-in': t('signInButton'),
    verification: t('resendVerificationButton'),
    'request-password-reset': t('sendResetButton'),
    'reset-password': t('savePasswordButton'),
  };
  const isPasswordMismatch = message === 'passwordMismatch';
  const hasFormError =
    message === 'emailNotVerified' ||
    message === 'invalidCredentials' ||
    message === 'passwordMismatch' ||
    message === 'invalidResetLink' ||
    message === 'verificationFailed' ||
    message === 'requestFailed' ||
    message === 'githubRequestFailed' ||
    message === 'githubFailed';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(undefined);
    const formData = new FormData(event.currentTarget);
    const email = String(formData.get('email') ?? '');
    const password = String(formData.get('password') ?? '');
    const newPassword = String(formData.get('newPassword') ?? '');
    if (flow === 'reset-password' && newPassword !== String(formData.get('confirmPassword') ?? '')) {
      setMessage('passwordMismatch');
      return;
    }

    let path: string;
    let body: Record<string, string>;
    switch (flow) {
      case 'sign-up':
        path = `/${locale}/api/auth/sign-up`;
        body = {
          name: String(formData.get('name') ?? ''),
          email,
          password,
        };
        break;
      case 'sign-in':
        path = `/${locale}/api/auth/sign-in`;
        body = { email, password };
        break;
      case 'verification':
        path = `/${locale}/api/auth/resend-verification`;
        body = { email };
        break;
      case 'request-password-reset':
        path = `/${locale}/api/auth/request-password-reset`;
        body = { email };
        break;
      case 'reset-password':
        path = `/${locale}/api/auth/reset-password`;
        body = { token: token ?? '', newPassword };
        break;
    }

    setSubmitting(true);
    try {
      const response = await fetch(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      let responseBody: unknown = null;
      try {
        responseBody = await response.json();
      } catch {
        responseBody = null;
      }

      if (flow === 'sign-up') {
        setMessage(response.ok ? 'verifyPending' : 'requestFailed');
      } else if (flow === 'sign-in') {
        if (response.ok) {
          setMessage('signedIn');
        } else {
          const authError = readError(responseBody);
          const isUnverified =
            authError.code === 'EMAIL_NOT_VERIFIED' || authError.message?.toLowerCase().includes('not verified');
          setMessage(isUnverified ? 'emailNotVerified' : 'invalidCredentials');
        }
      } else if (flow === 'verification') {
        setMessage(response.ok ? 'resendGeneric' : 'requestFailed');
      } else if (flow === 'request-password-reset') {
        setMessage(response.ok ? 'resetGeneric' : 'requestFailed');
      } else {
        setMessage(response.ok ? 'passwordReset' : 'invalidResetLink');
      }
    } catch {
      setMessage('requestFailed');
    } finally {
      setSubmitting(false);
    }
  }

  async function signInWithGitHub() {
    setMessage(undefined);
    setGithubSubmitting(true);
    try {
      const callbackURL = new URL(`/${locale}/account/profile`, window.location.origin).toString();
      const errorCallbackURL = new URL(
        `/${locale}/account/sign-in?error=oauth_failed`,
        window.location.origin,
      ).toString();
      const response = await fetch('/api/auth/sign-in/social', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          provider: 'github',
          callbackURL,
          errorCallbackURL,
          disableRedirect: true,
        }),
      });
      const result: unknown = await response.json();
      const record = typeof result === 'object' && result !== null ? (result as Record<string, unknown>) : {};
      const authorizationURL = typeof record.url === 'string' ? new URL(record.url) : null;
      if (
        !response.ok ||
        record.redirect !== true ||
        !authorizationURL ||
        authorizationURL.origin !== 'https://github.com' ||
        authorizationURL.pathname !== '/login/oauth/authorize'
      ) {
        setMessage('githubRequestFailed');
        return;
      }
      window.location.assign(authorizationURL.toString());
    } catch {
      setMessage('githubRequestFailed');
    } finally {
      setGithubSubmitting(false);
    }
  }

  const showName = flow === 'sign-up';
  const showEmail = flow !== 'reset-password';
  const showPassword = flow === 'sign-up' || flow === 'sign-in';
  const showResetPassword = flow === 'reset-password';
  const showGitHubEntry = flow === 'sign-in' || flow === 'sign-up';
  const messageText = message ? messageCopy[message] : '';
  const describedBy = hasFormError ? 'account-form-message' : undefined;

  if (showResetPassword && !token) {
    return (
      <p className="account-message" role="status">
        {t('invalidResetLink')}
      </p>
    );
  }

  return (
    <form className="account-form" method="post" onSubmit={submit} noValidate={false}>
      {message && (
        <p
          id="account-form-message"
          className={`account-message${hasFormError ? ' account-message-error' : ''}`}
          role="status"
          aria-live={hasFormError ? 'assertive' : 'polite'}
        >
          {messageText}
        </p>
      )}
      {showName && (
        <div className="account-field">
          <label htmlFor="account-name">{t('nameLabel')}</label>
          <input id="account-name" name="name" type="text" autoComplete="name" minLength={1} maxLength={100} required />
        </div>
      )}
      {showEmail && (
        <div className="account-field">
          <label htmlFor="account-email">{t('emailLabel')}</label>
          <input
            id="account-email"
            name="email"
            type="email"
            autoComplete="email"
            aria-describedby={describedBy}
            aria-invalid={hasFormError || undefined}
            maxLength={254}
            required
          />
        </div>
      )}
      {showPassword && (
        <div className="account-field">
          <label htmlFor="account-password">{t('passwordLabel')}</label>
          <input
            id="account-password"
            name="password"
            type="password"
            autoComplete={flow === 'sign-up' ? 'new-password' : 'current-password'}
            minLength={12}
            maxLength={128}
            aria-describedby="account-password-help"
            required
          />
          {showSignUpPasswordHelp && (
            <p id="account-password-help" className="account-help">
              {t('passwordHelp')}
            </p>
          )}
        </div>
      )}
      {showResetPassword && (
        <>
          <div className="account-field">
            <label htmlFor="account-new-password">{t('newPasswordLabel')}</label>
            <input
              id="account-new-password"
              name="newPassword"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              aria-describedby="account-password-help account-form-message"
              required
            />
            <p id="account-password-help" className="account-help">
              {t('passwordHelp')}
            </p>
          </div>
          <div className="account-field">
            <label htmlFor="account-confirm-password">{t('confirmPasswordLabel')}</label>
            <input
              id="account-confirm-password"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              aria-describedby={isPasswordMismatch ? 'account-form-message' : undefined}
              aria-invalid={isPasswordMismatch || undefined}
              required
            />
          </div>
        </>
      )}
      <button className="account-submit" type="submit" disabled={submitting || !hydrated}>
        {submitting ? t('submitting') : buttonCopy[flow]}
      </button>
      {showGitHubEntry &&
        (githubAvailable ? (
          <button
            className="account-github-button"
            type="button"
            onClick={signInWithGitHub}
            disabled={!hydrated || githubSubmitting}
          >
            {githubSubmitting ? t('githubSubmitting') : t('githubButton')}
          </button>
        ) : (
          <p className="account-help account-provider-unavailable">{t('githubUnavailable')}</p>
        ))}
    </form>
  );
}
