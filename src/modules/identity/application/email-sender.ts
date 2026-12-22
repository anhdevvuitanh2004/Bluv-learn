import { getIdentityEmailCopy } from '../../../i18n';

export type EmailLocale = 'en' | 'vi';
export type IdentityEmailKind = 'verification' | 'passwordReset' | 'accountDeletion';

export type LocalizedEmail = {
  recipient: string;
  subject: string;
  text: string;
};

export type EmailSender = {
  send(email: LocalizedEmail): Promise<void>;
};

export async function buildIdentityEmail(input: {
  kind: IdentityEmailKind;
  locale: EmailLocale;
  recipient: string;
  url: string;
}): Promise<LocalizedEmail> {
  const copy = await getIdentityEmailCopy(input.locale, input.kind, input.url);

  return {
    recipient: input.recipient,
    subject: copy.subject,
    text: copy.body,
  };
}

export function emailLocaleForUser(user: object): EmailLocale {
  return 'preferredLocale' in user && user.preferredLocale === 'vi' ? 'vi' : 'en';
}
