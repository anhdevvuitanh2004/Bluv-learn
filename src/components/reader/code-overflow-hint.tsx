'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import styles from './reader.module.css';

export function CodeOverflowHint({ locale }: { locale: 'en' | 'vi' }) {
  const t = useTranslations('reader');
  const hintRef = useRef<HTMLParagraphElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const article = hintRef.current?.closest('[data-reader-content]');
    if (!article) return;

    const samples = [...article.querySelectorAll('pre')];
    const narrowScreen = window.matchMedia('(max-width: 42rem)');
    const updateVisibility = () => {
      setVisible(narrowScreen.matches && samples.some((sample) => sample.scrollWidth > sample.clientWidth + 1));
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateVisibility);

    samples.forEach((sample) => observer?.observe(sample));
    window.addEventListener('resize', updateVisibility);
    narrowScreen.addEventListener('change', updateVisibility);
    updateVisibility();

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateVisibility);
      narrowScreen.removeEventListener('change', updateVisibility);
    };
  }, []);

  return (
    <p ref={hintRef} className={styles.codeScrollHint} hidden={!visible} role="note" lang={locale}>
      <svg className={styles.codeScrollIcon} aria-hidden="true" viewBox="0 0 24 24" focusable="false">
        <path d="M4 12h16m-4-4 4 4-4 4M8 8l-4 4 4 4" />
      </svg>
      {t('codeScrollHint')}
    </p>
  );
}
