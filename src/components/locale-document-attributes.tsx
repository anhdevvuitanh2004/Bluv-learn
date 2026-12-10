'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

export function LocaleDocumentAttributes() {
  const pathname = usePathname();

  useEffect(() => {
    const routeLocale = pathname.split('/')[1];
    if (routeLocale === 'en' || routeLocale === 'vi') document.documentElement.lang = routeLocale;
  }, [pathname]);

  return null;
}
