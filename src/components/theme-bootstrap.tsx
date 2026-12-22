'use client';

import { useServerInsertedHTML } from 'next/navigation';
import { useRef } from 'react';

export function ThemeBootstrap({ locale, nonce }: { locale: string; nonce: string }) {
  const inserted = useRef(false);

  useServerInsertedHTML(() => {
    if (inserted.current) return null;
    inserted.current = true;
    // This nonce-authorized same-origin script must block parsing to apply the saved theme before first paint.
    return <script id="theme-bootstrap" src={`/${locale}/theme-bootstrap.js`} nonce={nonce} />;
  });

  return null;
}
