'use client';

import { useEffect, useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { createI18n } from '@/i18n';
import { LANGUAGE_COOKIE, type Language } from '@/lib/language';

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

export function I18nProvider({ language, children }: { language: Language; children: React.ReactNode }) {
  const [i18n] = useState(() => createI18n(language));

  // The server renders the page in the cookie's language; a change in the browser
  // goes to <html lang> at once, and to the cookie for the next request
  useEffect(() => {
    const remember = (chosen: string) => {
      document.documentElement.lang = chosen;
      document.cookie = `${LANGUAGE_COOKIE}=${chosen}; path=/; max-age=${ONE_YEAR_SECONDS}; samesite=lax`;
    };
    i18n.on('languageChanged', remember);
    return () => i18n.off('languageChanged', remember);
  }, [i18n]);

  return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>;
}
