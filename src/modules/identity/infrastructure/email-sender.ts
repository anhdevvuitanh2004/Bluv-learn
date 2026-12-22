import type { EmailSender } from '../application/email-sender';

export const unconfiguredEmailSender: EmailSender = {
  async send() {
    throw new Error('email_sender_not_configured');
  },
};
