'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

export function CodeCopyButton({
  code,
  locale,
  accessibleName,
}: {
  code: string;
  locale: 'en' | 'vi';
  accessibleName: string;
}) {
  const t = useTranslations('reader');
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const feedback = copied ? t('codeCopied') : failed ? t('codeCopyFailed') : null;

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setFailed(false);
    } catch {
      setCopied(false);
      setFailed(true);
    }
  }

  return (
    <span>
      <button type="button" onClick={copy} lang={locale} aria-label={accessibleName}>
        {t('copyCode')}
      </button>
      <span role="status" aria-live="polite" lang={locale}>
        {feedback}
      </span>
    </span>
  );
}
