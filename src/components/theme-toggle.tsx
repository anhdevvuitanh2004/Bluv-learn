'use client';

import { useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import { themeStorageKey } from './theme-preference';

type Theme = 'light' | 'dark';

const systemThemeQuery = '(prefers-color-scheme: dark)';

function subscribeTheme(onChange: () => void) {
  document.documentElement.addEventListener('themechange', onChange);
  const systemTheme = window.matchMedia(systemThemeQuery);
  systemTheme.addEventListener('change', onChange);
  return () => {
    document.documentElement.removeEventListener('themechange', onChange);
    systemTheme.removeEventListener('change', onChange);
  };
}

function getCurrentTheme(): Theme {
  const explicitTheme = document.documentElement.dataset.theme;
  if (explicitTheme === 'light' || explicitTheme === 'dark') return explicitTheme;
  return window.matchMedia(systemThemeQuery).matches ? 'dark' : 'light';
}

function persistTheme(theme: Theme) {
  try {
    window.localStorage.setItem(themeStorageKey, theme);
    return true;
  } catch {
    return false;
  }
}

export function ThemeToggle() {
  const t = useTranslations('navigation');
  const dark = useSyncExternalStore(
    subscribeTheme,
    () => getCurrentTheme() === 'dark',
    () => false,
  );

  function toggleTheme() {
    const nextTheme = getCurrentTheme() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = nextTheme;
    document.documentElement.dispatchEvent(new Event('themechange'));
    persistTheme(nextTheme);
  }

  return (
    <button
      className="theme-toggle"
      type="button"
      onClick={toggleTheme}
      data-theme-toggle
      data-theme-action-light={t('themeLight')}
      data-theme-action-dark={t('themeDark')}
      suppressHydrationWarning
    >
      {t(dark ? 'themeLight' : 'themeDark')}
    </button>
  );
}
