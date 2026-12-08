import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import type { Language } from '@/lib/language';
import fiTranslations from '../public/locales/fi.json';
import enTranslations from '../public/locales/en.json';

// Static imports (not HttpBackend) ensure server and client render the same
// translated text, and initialize the instance at once, preventing hydration mismatches.
// Each caller gets its own: the server renders requests with different languages.
export function createI18n(language: Language) {
  const instance = i18next.createInstance();
  instance.use(initReactI18next).init({
    lng: language,
    fallbackLng: 'fi',
    interpolation: { escapeValue: false },
    resources: {
      fi: { translation: fiTranslations },
      en: { translation: enTranslations },
    },
  });
  return instance;
}
