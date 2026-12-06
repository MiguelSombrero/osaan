'use client';

import { useEffect } from 'react';
import i18n from '@/i18n';

// The server renders <html lang="fi"> (the default language); the chosen language is the
// browser's, so it is kept on the element here for screen readers and hyphenation.
export function I18nProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const apply = (language: string) => {
      document.documentElement.lang = language;
    };
    apply(i18n.language);
    i18n.on('languageChanged', apply);
    return () => i18n.off('languageChanged', apply);
  }, []);

  return <>{children}</>;
}
