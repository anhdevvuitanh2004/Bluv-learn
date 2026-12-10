'use client';

import { useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';

function subscribeTheme(onChange: () => void) {
  document.documentElement.addEventListener('themechange', onChange);
  return () => document.documentElement.removeEventListener('themechange', onChange);
}

function isDarkTheme() {
  return document.documentElement.dataset.theme === 'dark';
}

export function ThemeToggle() {
  const t = useTranslations('navigation');
  const dark = useSyncExternalStore(subscribeTheme, isDarkTheme, () => false);
  function toggleTheme() {
    const nextDark = !isDarkTheme();
    document.documentElement.dataset.theme = nextDark ? 'dark' : 'light';
    document.documentElement.dispatchEvent(new Event('themechange'));
  }
  return (
    <button className="theme-toggle" type="button" onClick={toggleTheme}>
      {t(dark ? 'themeLight' : 'themeDark')}
    </button>
  );
}
