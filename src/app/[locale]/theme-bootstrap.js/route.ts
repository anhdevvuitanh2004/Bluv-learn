import { themeStorageKey } from '../../../components/theme-preference';

export const dynamic = 'force-dynamic';

const bootstrapSource = `(() => {
  const root = document.documentElement;
  try {
    const theme = window.localStorage.getItem(${JSON.stringify(themeStorageKey)});
    if (theme === 'light' || theme === 'dark') root.dataset.theme = theme;
  } catch {
    root.removeAttribute('data-theme');
  }

  const updateActionLabel = () => {
    const toggle = document.querySelector('[data-theme-toggle]');
    if (!toggle) return false;

    const theme = root.dataset.theme || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    const actionLabel = theme === 'dark' ? toggle.dataset.themeActionLight : toggle.dataset.themeActionDark;
    if (actionLabel) toggle.textContent = actionLabel;
    return true;
  };

  if (!updateActionLabel()) {
    const observer = new MutationObserver(() => {
      if (updateActionLabel()) observer.disconnect();
    });
    observer.observe(root, { childList: true, subtree: true });
  }
})();`;

export function GET() {
  return new Response(bootstrapSource, {
    headers: { 'Cache-Control': 'no-store', 'Content-Type': 'application/javascript; charset=utf-8' },
  });
}
